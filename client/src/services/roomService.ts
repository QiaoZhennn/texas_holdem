import {
  collection,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore'
import { nanoid } from 'nanoid'
import { db } from '../firebase'
import type {
  ActionEvent,
  ActionEventType,
  Player,
  RoomDoc,
  RoundSummaryEntry,
  Settlement,
} from '../types'

const MAX_ACTIONS = 200
const ROOM_COLLECTION = 'rooms'

const roomRef = (roomCode: string) => doc(db, ROOM_COLLECTION, roomCode)
const playersCollection = (roomCode: string) =>
  collection(roomRef(roomCode), 'players')
const playerRef = (roomCode: string, playerId: string) =>
  doc(playersCollection(roomCode), playerId)
const roundsCollection = (roomCode: string) =>
  collection(roomRef(roomCode), 'rounds')
const roundDocRef = (roomCode: string, roundId: string) =>
  doc(roundsCollection(roomCode), roundId)
const betsCollection = (roomCode: string, roundId: string) =>
  collection(roundDocRef(roomCode, roundId), 'bets')

const ensureRoom = (data: RoomDoc | undefined) => {
  if (!data) {
    throw new Error('Room not found')
  }
  return data
}

const ensurePlayer = (data: Player | undefined) => {
  if (!data) {
    throw new Error('Player not found')
  }
  return data
}

const pushAction = (stack: ActionEvent[] = [], action: ActionEvent) => {
  return [...stack, action].slice(-MAX_ACTIONS)
}

const createAction = (
  room: RoomDoc,
  playerId: string,
  amount: number,
  type: ActionEventType,
) => {
  const nextCounter = (room.actionCounter ?? 0) + 1
  return {
    action: {
      id: nanoid(),
      playerId,
      amount,
      type,
      timestamp: Date.now(),
      sequence: nextCounter,
    },
    nextCounter,
  }
}

const toCents = (value: number) => Math.round(value * 100)

const calculateSettlement = (
  players: Player[],
  room: RoomDoc,
): Omit<Settlement, 'finalizedAt'> => {
  const finalStacks = players.map((player) => {
    const buyIns = player.buyCount ?? 1
    const totalBought = buyIns * room.buyIn
    const netChips = player.stack - totalBought
    const netUsdCents = toCents(netChips * room.chipValue)
    return {
      playerId: player.id,
      name: player.name,
      stack: player.stack,
      buyIns,
      totalBought,
      netChips,
      netUsd: netUsdCents / 100,
    }
  })

  const debtors = finalStacks
    .filter((entry) => entry.netUsd < -0.005)
    .map((entry) => ({
      name: entry.name,
      amount: Math.abs(toCents(entry.netUsd)),
    }))

  const creditors = finalStacks
    .filter((entry) => entry.netUsd > 0.005)
    .map((entry) => ({
      name: entry.name,
      amount: toCents(entry.netUsd),
    }))

  const transfers = []
  let debtorIndex = 0
  let creditorIndex = 0

  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const debtor = debtors[debtorIndex]
    const creditor = creditors[creditorIndex]
    const payment = Math.min(debtor.amount, creditor.amount)
    if (payment <= 0) break

    transfers.push({
      from: debtor.name,
      to: creditor.name,
      amountUsd: payment / 100,
    })

    debtor.amount -= payment
    creditor.amount -= payment

    if (debtor.amount === 0) debtorIndex += 1
    if (creditor.amount === 0) creditorIndex += 1
  }

  return {
    finalStacks: finalStacks.map((entry) => ({
      ...entry,
      netUsd: Math.round(entry.netUsd * 100) / 100,
    })),
    transfers: transfers.map((transfer) => ({
      ...transfer,
      amountUsd: Math.round(transfer.amountUsd * 100) / 100,
    })),
  }
}

export const createRoom = async (
  hostName: string,
  buyIn: number,
  chipValue: number,
) => {
  const code = Math.floor(1000 + Math.random() * 9000).toString()
  const playerId = nanoid()
  const roundRef = doc(roundsCollection(code))

  await runTransaction(db, async (transaction) => {
    transaction.set(roomRef(code), {
      code,
      lobbyRoomId: code,
      status: 'inactive',
      buyIn,
      chipValue,
      hostId: playerId,
      pot: 0,
      roundNumber: 1,
      currentRoundId: roundRef.id,
      playerCount: 1,
      playerDirectory: { [playerId]: hostName },
      actionStack: [],
      actionCounter: 0,
      lastActionEvent: null,
      settlement: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })

    transaction.set(playerRef(code, playerId), {
      id: playerId,
      name: hostName,
      stack: buyIn,
      currentBet: 0,
      isAllIn: false,
      seatIndex: 0,
      buyCount: 1,
      isActive: true,
      joinedAt: serverTimestamp(),
    })

    transaction.set(roundRef, {
      roundNumber: 1,
      status: 'open',
      totalPot: 0,
      winners: [],
      winnerNames: [],
      summary: [],
    })
  })

  return { roomCode: code, playerId }
}

export const joinRoom = async (roomCode: string, playerName: string) => {
  const newPlayerId = nanoid()
  await runTransaction(db, async (transaction) => {
    const roomSnap = await transaction.get(roomRef(roomCode))
    const room = ensureRoom(roomSnap.data() as RoomDoc | undefined)
    if (room.status === 'settled') {
      throw new Error('This game has already finished')
    }
    const names = Object.values(room.playerDirectory ?? {})
    if (
      names.some(
        (existing) =>
          existing.toLocaleLowerCase() === playerName.toLocaleLowerCase(),
      )
    ) {
      throw new Error('Name already taken in this room')
    }
    const seatIndex = room.playerCount
    transaction.set(playerRef(roomCode, newPlayerId), {
      id: newPlayerId,
      name: playerName,
      stack: room.buyIn,
      currentBet: 0,
      isAllIn: false,
      seatIndex,
      buyCount: 1,
      isActive: true,
      joinedAt: serverTimestamp(),
    })
    transaction.update(roomRef(roomCode), {
      playerCount: seatIndex + 1,
      playerDirectory: {
        ...room.playerDirectory,
        [newPlayerId]: playerName,
      },
      updatedAt: serverTimestamp(),
    })
  })
  return { playerId: newPlayerId }
}

export const startGame = (roomCode: string) =>
  runTransaction(db, async (transaction) => {
    const snap = await transaction.get(roomRef(roomCode))
    const room = ensureRoom(snap.data() as RoomDoc | undefined)
    if (room.status === 'settled') {
      throw new Error('This game has already been settled')
    }
    if (room.status === 'active') {
      return
    }
    if (room.playerCount < 2) {
      throw new Error('Need at least two players to start')
    }
    transaction.update(roomRef(roomCode), {
      status: 'active',
      updatedAt: serverTimestamp(),
    })
  })

export const placeBet = (
  roomCode: string,
  playerId: string,
  amount: number,
) =>
  runTransaction(db, async (transaction) => {
    if (amount <= 0) throw new Error('Amount must be positive')
    const roomDocRef = roomRef(roomCode)
    const playerDocRef = playerRef(roomCode, playerId)
    const roomSnap = await transaction.get(roomDocRef)
    const room = ensureRoom(roomSnap.data() as RoomDoc | undefined)
    if (room.status !== 'active') throw new Error('Game not running')
    const playerSnap = await transaction.get(playerDocRef)
    const player = ensurePlayer(playerSnap.data() as Player | undefined)
    if (player.isActive === false) throw new Error('Player already left the table')
    if (player.stack < amount) throw new Error('Not enough chips')
    const roundRef = roundDocRef(roomCode, room.currentRoundId)
    const roundSnap = await transaction.get(roundRef)
    const roundData = roundSnap.data()
    if (!roundData) {
      throw new Error('Active round missing')
    }
    const { action, nextCounter } = createAction(room, playerId, amount, 'bet')

    transaction.update(playerDocRef, {
      stack: player.stack - amount,
      currentBet: player.currentBet + amount,
      isAllIn: player.stack - amount === 0 ? true : player.isAllIn,
    })

    transaction.update(roomDocRef, {
      pot: room.pot + amount,
      actionStack: pushAction(room.actionStack, action),
      lastActionEvent: action,
      actionCounter: nextCounter,
      updatedAt: serverTimestamp(),
    })

    transaction.update(roundRef, {
      totalPot: (roundData.totalPot ?? 0) + amount,
    })

    transaction.set(doc(betsCollection(roomCode, room.currentRoundId)), {
      playerId,
      amount,
      action: 'bet',
      sequence: action.sequence,
      createdAt: serverTimestamp(),
    })
  })

export const goAllIn = (roomCode: string, playerId: string) =>
  runTransaction(db, async (transaction) => {
    const roomDocRef = roomRef(roomCode)
    const playerDocRef = playerRef(roomCode, playerId)
    const roomSnap = await transaction.get(roomDocRef)
    const room = ensureRoom(roomSnap.data() as RoomDoc | undefined)
    if (room.status !== 'active') throw new Error('Game not running')
    const playerSnap = await transaction.get(playerDocRef)
    const player = ensurePlayer(playerSnap.data() as Player | undefined)
    if (player.isActive === false) throw new Error('Player already left the table')
    if (player.stack <= 0) throw new Error('No chips left')
    const roundRef = roundDocRef(roomCode, room.currentRoundId)
    const roundSnap = await transaction.get(roundRef)
    const roundData = roundSnap.data()
    if (!roundData) throw new Error('Active round missing')
    const amount = player.stack
    const { action, nextCounter } = createAction(room, playerId, amount, 'bet')

    transaction.update(playerDocRef, {
      stack: 0,
      currentBet: player.currentBet + amount,
      isAllIn: true,
    })

    transaction.update(roomDocRef, {
      pot: room.pot + amount,
      actionStack: pushAction(room.actionStack, action),
      lastActionEvent: action,
      actionCounter: nextCounter,
      updatedAt: serverTimestamp(),
    })

    transaction.update(roundRef, {
      totalPot: (roundData.totalPot ?? 0) + amount,
    })

    transaction.set(doc(betsCollection(roomCode, room.currentRoundId)), {
      playerId,
      amount,
      action: 'bet',
      sequence: action.sequence,
      createdAt: serverTimestamp(),
    })
  })

export const returnBet = (roomCode: string, playerId: string) =>
  runTransaction(db, async (transaction) => {
    const roomDocRef = roomRef(roomCode)
    const playerDocRef = playerRef(roomCode, playerId)
    const roomSnap = await transaction.get(roomDocRef)
    const room = ensureRoom(roomSnap.data() as RoomDoc | undefined)
    const playerSnap = await transaction.get(playerDocRef)
    const player = ensurePlayer(playerSnap.data() as Player | undefined)
    if (player.isActive === false) throw new Error('Player already left the table')
    if (player.currentBet === 0) return
    const roundDoc = roundDocRef(roomCode, room.currentRoundId)
    const roundSnap = await transaction.get(roundDoc)
    const roundData = roundSnap.data()
    if (!roundData) throw new Error('Active round missing')
    const refund = player.currentBet
    const { action, nextCounter } = createAction(room, playerId, refund, 'revert')

    transaction.update(playerDocRef, {
      stack: player.stack + refund,
      currentBet: 0,
      isAllIn: false,
    })

    transaction.update(roomDocRef, {
      pot: Math.max(0, room.pot - refund),
      actionStack: (room.actionStack ?? []).filter(
        (entry) => entry.playerId !== playerId,
      ),
      lastActionEvent: action,
      actionCounter: nextCounter,
      updatedAt: serverTimestamp(),
    })

    transaction.update(roundDoc, {
      totalPot: Math.max(0, (roundData.totalPot ?? 0) - refund),
    })

    transaction.set(doc(betsCollection(roomCode, room.currentRoundId)), {
      playerId,
      amount: refund,
      action: 'revert',
      sequence: action.sequence,
      createdAt: serverTimestamp(),
    })
  })

export const rebuy = (roomCode: string, playerId: string) =>
  runTransaction(db, async (transaction) => {
    const roomDocRef = roomRef(roomCode)
    const playerDocRef = playerRef(roomCode, playerId)
    const roomSnap = await transaction.get(roomDocRef)
    const room = ensureRoom(roomSnap.data() as RoomDoc | undefined)
    if (room.status !== 'active') throw new Error('Game not running')
    const playerSnap = await transaction.get(playerDocRef)
    const player = ensurePlayer(playerSnap.data() as Player | undefined)
    if (player.isActive === false) throw new Error('Player already left the table')
    const threshold = room.buyIn * 0.2
    if (player.stack >= threshold) {
      throw new Error('Stack is above rebuy threshold')
    }
    transaction.update(playerDocRef, {
      stack: player.stack + room.buyIn,
      buyCount: (player.buyCount ?? 1) + 1,
    })
  })

export const revertChip = (roomCode: string, playerId: string) =>
  runTransaction(db, async (transaction) => {
    const roomDocRef = roomRef(roomCode)
    const playerDocRef = playerRef(roomCode, playerId)
    const roomSnap = await transaction.get(roomDocRef)
    const room = ensureRoom(roomSnap.data() as RoomDoc | undefined)
    const targetStack = [...(room.actionStack ?? [])]
    let removedIndex = -1
    for (let index = targetStack.length - 1; index >= 0; index -= 1) {
      if (targetStack[index].playerId === playerId) {
        removedIndex = index
        break
      }
    }
    if (removedIndex === -1) throw new Error('No chip to revert for this player')
    const actionToUndo = targetStack[removedIndex]
    const playerSnap = await transaction.get(playerDocRef)
    const player = ensurePlayer(playerSnap.data() as Player | undefined)
    if (player.isActive === false) throw new Error('Player already left the table')
    const roundDoc = roundDocRef(roomCode, room.currentRoundId)
    const roundSnap = await transaction.get(roundDoc)
    const roundData = roundSnap.data()
    if (!roundData) throw new Error('Active round missing')
    const { action, nextCounter } = createAction(
      room,
      playerId,
      actionToUndo.amount,
      'revert',
    )

    transaction.update(playerDocRef, {
      stack: player.stack + actionToUndo.amount,
      currentBet: Math.max(0, player.currentBet - actionToUndo.amount),
      isAllIn: player.stack + actionToUndo.amount === 0 ? player.isAllIn : false,
    })

    const newStack = targetStack.filter((_, idx) => idx !== removedIndex)

    transaction.update(roomDocRef, {
      pot: Math.max(0, room.pot - actionToUndo.amount),
      actionStack: newStack,
      lastActionEvent: action,
      actionCounter: nextCounter,
      updatedAt: serverTimestamp(),
    })

    transaction.update(roundDoc, {
      totalPot: Math.max(0, (roundData.totalPot ?? 0) - actionToUndo.amount),
    })

    transaction.set(doc(betsCollection(roomCode, room.currentRoundId)), {
      playerId,
      amount: actionToUndo.amount,
      action: 'revert',
      sequence: action.sequence,
      createdAt: serverTimestamp(),
    })
  })

export const resetBets = async (roomCode: string) => {
  const roomDocRef = roomRef(roomCode)
  const roomSnap = await getDoc(roomDocRef)
  const room = ensureRoom(roomSnap.data() as RoomDoc | undefined)
  const playersSnap = await getDocs(playersCollection(roomCode))
  const batch = writeBatch(db)
  playersSnap.forEach((docSnap) => {
    const data = docSnap.data() as Player
    if (data.isActive === false) {
      return
    }
    if (data.currentBet > 0 || data.isAllIn) {
      batch.update(docSnap.ref, {
        stack: data.stack + data.currentBet,
        currentBet: 0,
        isAllIn: false,
      })
    }
  })

  const { action, nextCounter } = createAction(room, '', 0, 'reset')
  batch.update(roomDocRef, {
    pot: 0,
    actionStack: [],
    lastActionEvent: action,
    actionCounter: nextCounter,
    updatedAt: serverTimestamp(),
  })
  batch.update(roundDocRef(roomCode, room.currentRoundId), {
    totalPot: 0,
  })
  batch.set(doc(betsCollection(roomCode, room.currentRoundId)), {
    playerId: '',
    amount: 0,
    action: 'reset',
    sequence: action.sequence,
    createdAt: serverTimestamp(),
  })

  await batch.commit()
}

export const resolveRound = async (roomCode: string, winnerIds: string[]) => {
  if (winnerIds.length === 0) throw new Error('Select at least one winner')
  const roomDocRef = roomRef(roomCode)
  const roomSnap = await getDoc(roomDocRef)
  const room = ensureRoom(roomSnap.data() as RoomDoc | undefined)
  if (room.pot === 0) throw new Error('Pot is empty')
  const playersSnap = await getDocs(playersCollection(roomCode))
  const players: Player[] = playersSnap.docs.map((snapshot) => {
    const data = snapshot.data() as Player
    return {
      ...data,
      id: data.id ?? snapshot.id,
    }
  })
  const activePlayers = players.filter((player) => player.isActive !== false)
  const winners = activePlayers.filter((player) => winnerIds.includes(player.id))
  if (winners.length === 0) {
    throw new Error('Winner must be seated at the table')
  }

  const pot = room.pot
  const chipShare = Math.floor(pot / winners.length)
  const remainder = pot % winners.length
  const summary: RoundSummaryEntry[] = []
  const batch = writeBatch(db)

  activePlayers.forEach((player) => {
    const winnerIndex = winnerIds.indexOf(player.id)
    const isWinner = winnerIndex !== -1
    const bonus = isWinner && remainder > 0 && winnerIndex < remainder ? 1 : 0
    const payout = isWinner ? chipShare + bonus : 0
    summary.push({
      playerId: player.id,
      name: player.name,
      totalBet: player.currentBet,
      netChange: payout - player.currentBet,
    })
    batch.update(playerRef(roomCode, player.id), {
      stack: player.stack + payout,
      currentBet: 0,
      isAllIn: false,
    })
  })

  const { action, nextCounter } = createAction(
    room,
    winnerIds[0],
    pot,
    'resolve',
  )

  const currentRoundRef = roundDocRef(roomCode, room.currentRoundId)
  batch.update(currentRoundRef, {
    status: 'resolved',
    totalPot: pot,
    winners: winnerIds,
    winnerNames: winners.map((winner) => winner.name),
    settledAt: serverTimestamp(),
    summary,
  })

  batch.set(doc(betsCollection(roomCode, room.currentRoundId)), {
    playerId: winnerIds[0],
    amount: pot,
    action: 'resolve',
    sequence: action.sequence,
    createdAt: serverTimestamp(),
  })

  const nextRoundRef = doc(roundsCollection(roomCode))
  batch.set(nextRoundRef, {
    roundNumber: room.roundNumber + 1,
    status: 'open',
    totalPot: 0,
    winners: [],
    winnerNames: [],
    summary: [],
  })

  batch.update(roomDocRef, {
    pot: 0,
    roundNumber: room.roundNumber + 1,
    currentRoundId: nextRoundRef.id,
    actionStack: [],
    lastActionEvent: action,
    actionCounter: nextCounter,
    updatedAt: serverTimestamp(),
  })

  await batch.commit()
}

export const leaveGame = async (roomCode: string, playerId: string) => {
  const shouldFinalize = await runTransaction(db, async (transaction) => {
    const roomDocRef = roomRef(roomCode)
    const playerDocRef = playerRef(roomCode, playerId)
    const roomSnap = await transaction.get(roomDocRef)
    const room = ensureRoom(roomSnap.data() as RoomDoc | undefined)
    const playerSnap = await transaction.get(playerDocRef)
    const player = ensurePlayer(playerSnap.data() as Player | undefined)
    if (player.isActive === false) {
      return false
    }

    const updatedCount = Math.max(0, room.playerCount - 1)
    transaction.update(playerDocRef, {
      isActive: false,
      leftAt: serverTimestamp(),
    })

    const shouldSettle = updatedCount < 2 && room.status === 'active'

    transaction.update(roomDocRef, {
      playerCount: updatedCount,
      status: shouldSettle ? 'settled' : room.status,
      updatedAt: serverTimestamp(),
    })

    return shouldSettle
  })

  if (!shouldFinalize) return

  const roomSnapshot = await getDoc(roomRef(roomCode))
  const roomData = ensureRoom(roomSnapshot.data() as RoomDoc | undefined)
  const playersSnap = await getDocs(playersCollection(roomCode))
  const players = playersSnap.docs.map((docSnap) => ({
    ...(docSnap.data() as Player),
    id: docSnap.id,
  }))
  const settlement = calculateSettlement(players, roomData)

  await runTransaction(db, async (transaction) => {
    const roomDocRef = roomRef(roomCode)
    const latestSnap = await transaction.get(roomDocRef)
    const latest = ensureRoom(latestSnap.data() as RoomDoc | undefined)
    if (latest.settlement) {
      return
    }
    transaction.update(roomDocRef, {
      settlement: {
        ...settlement,
        finalizedAt: serverTimestamp(),
      },
      updatedAt: serverTimestamp(),
    })
  })
}
