import {
  doc,
  runTransaction,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore'
import { nanoid } from 'nanoid'
import { db } from '../firebase'
import type { ActionEvent, Player, RoomState, RoundRecord } from '../types'

const MAX_ACTIONS = 200
const ROOM_COLLECTION = 'rooms'

const roomRef = (roomCode: string) => doc(db, ROOM_COLLECTION, roomCode)

const ensureRoom = (data: RoomState | undefined) => {
  if (!data) {
    throw new Error('Room not found')
  }
  return data
}

export const createRoom = async (
  hostName: string,
  buyIn: number,
  chipValue: number,
) => {
  const code = Math.floor(1000 + Math.random() * 9000).toString()
  const playerId = nanoid()
  const hostPlayer: Player = {
    id: playerId,
    name: hostName,
    stack: buyIn,
    currentBet: 0,
    isAllIn: false,
    seatIndex: 0,
  }

  const payload: RoomState = {
    code,
    buyIn,
    chipValue,
    status: 'lobby',
    pot: 0,
    roundNumber: 1,
    players: [hostPlayer],
    history: [],
    actionStack: [],
    lastActionEvent: null,
    hostId: playerId,
    createdAt: serverTimestamp() as unknown as undefined,
  }

  await setDoc(roomRef(code), payload)
  return { roomCode: code, playerId }
}

export const joinRoom = async (roomCode: string, playerName: string) => {
  const newPlayerId = nanoid()
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(roomRef(roomCode))
    const room = ensureRoom(snapshot.data() as RoomState | undefined)
    if (room.status !== 'lobby') {
      throw new Error('Game already started')
    }
    if (
      room.players.some(
        (player) => player.name.toLowerCase() === playerName.toLowerCase(),
      )
    ) {
      throw new Error('Name already taken in this room')
    }
    const player: Player = {
      id: newPlayerId,
      name: playerName,
      stack: room.buyIn,
      currentBet: 0,
      isAllIn: false,
      seatIndex: room.players.length,
    }
    transaction.update(roomRef(roomCode), {
      players: [...room.players, player],
    })
  })
  return { playerId: newPlayerId }
}

export const startGame = (roomCode: string) =>
  runTransaction(db, async (transaction) => {
    const snap = await transaction.get(roomRef(roomCode))
    const room = ensureRoom(snap.data() as RoomState | undefined)
    if (room.players.length < 2) {
      throw new Error('Need at least two players to start')
    }
    transaction.update(roomRef(roomCode), {
      status: 'active',
    })
  })

const pushAction = (room: RoomState, action: ActionEvent) => {
  const stack = [...(room.actionStack ?? []), action]
  return stack.slice(-MAX_ACTIONS)
}

const updatePlayers = (room: RoomState, updater: (players: Player[]) => void) => {
  const players = room.players.map((player) => ({ ...player }))
  updater(players)
  return players
}

export const placeBet = (
  roomCode: string,
  playerId: string,
  amount: number,
) =>
  runTransaction(db, async (transaction) => {
    const snap = await transaction.get(roomRef(roomCode))
    const room = ensureRoom(snap.data() as RoomState | undefined)
    if (room.status !== 'active') throw new Error('Game not running')
    if (amount <= 0) throw new Error('Amount must be positive')

    const players = updatePlayers(room, (list) => {
      const target = list.find((player) => player.id === playerId)
      if (!target) throw new Error('Player not found')
      if (target.stack < amount) throw new Error('Not enough chips')
      target.stack -= amount
      target.currentBet += amount
    })
    const action: ActionEvent = {
      id: nanoid(),
      playerId,
      amount,
      type: 'bet',
      timestamp: Date.now(),
    }
    transaction.update(roomRef(roomCode), {
      players,
      pot: room.pot + amount,
      actionStack: pushAction(room, action),
      lastActionEvent: action,
    })
  })

export const goAllIn = (roomCode: string, playerId: string) =>
  runTransaction(db, async (transaction) => {
    const snap = await transaction.get(roomRef(roomCode))
    const room = ensureRoom(snap.data() as RoomState | undefined)
    let allInAmount = 0
    const players = updatePlayers(room, (list) => {
      const target = list.find((player) => player.id === playerId)
      if (!target) throw new Error('Player not found')
      if (target.stack === 0) throw new Error('No chips left')
      allInAmount = target.stack
      target.currentBet += target.stack
      target.stack = 0
      target.isAllIn = true
    })
    const action: ActionEvent = {
      id: nanoid(),
      playerId,
      amount: allInAmount,
      type: 'bet',
      timestamp: Date.now(),
    }
    transaction.update(roomRef(roomCode), {
      players,
      pot: room.pot + allInAmount,
      actionStack: pushAction(room, action),
      lastActionEvent: action,
    })
  })

export const returnBet = (roomCode: string, playerId: string) =>
  runTransaction(db, async (transaction) => {
    const snap = await transaction.get(roomRef(roomCode))
    const room = ensureRoom(snap.data() as RoomState | undefined)
    let refunded = 0
    const players = updatePlayers(room, (list) => {
      const target = list.find((player) => player.id === playerId)
      if (!target) throw new Error('Player not found')
      refunded = target.currentBet
      target.stack += target.currentBet
      target.currentBet = 0
      target.isAllIn = false
    })
    transaction.update(roomRef(roomCode), {
      players,
      pot: Math.max(0, room.pot - refunded),
      actionStack: (room.actionStack ?? []).filter(
        (action) => action.playerId !== playerId,
      ),
      lastActionEvent: {
        id: nanoid(),
        playerId,
        amount: refunded,
        type: 'revert',
        timestamp: Date.now(),
      },
    })
  })

export const revertChip = (roomCode: string, playerId: string) =>
  runTransaction(db, async (transaction) => {
    const snap = await transaction.get(roomRef(roomCode))
    const room = ensureRoom(snap.data() as RoomState | undefined)
    const stack = [...(room.actionStack ?? [])]
    for (let index = stack.length - 1; index >= 0; index -= 1) {
      const action = stack[index]
      if (action.playerId !== playerId) continue
      const players = updatePlayers(room, (list) => {
        const target = list.find((player) => player.id === playerId)
        if (!target) throw new Error('Player not found')
        target.stack += action.amount
        target.currentBet = Math.max(0, target.currentBet - action.amount)
        if (target.stack > 0) {
          target.isAllIn = false
        }
      })
      const newStack = stack.filter((_, idx) => idx !== index)
      const event: ActionEvent = {
        id: nanoid(),
        playerId,
        amount: action.amount,
        type: 'revert',
        timestamp: Date.now(),
      }
      transaction.update(roomRef(roomCode), {
        players,
        pot: Math.max(0, room.pot - action.amount),
        actionStack: newStack,
        lastActionEvent: event,
      })
      return
    }
    throw new Error('No chip to revert for this player')
  })

export const resetBets = (roomCode: string) =>
  runTransaction(db, async (transaction) => {
    const snap = await transaction.get(roomRef(roomCode))
    const room = ensureRoom(snap.data() as RoomState | undefined)
    const players = room.players.map((player) => ({
      ...player,
      stack: player.stack + player.currentBet,
      currentBet: 0,
      isAllIn: false,
    }))
    transaction.update(roomRef(roomCode), {
      players,
      pot: 0,
      actionStack: [],
      lastActionEvent: {
        id: nanoid(),
        playerId: '',
        amount: 0,
        type: 'reset',
        timestamp: Date.now(),
      },
    })
  })

export const resolveRound = (
  roomCode: string,
  winnerIds: string[],
) =>
  runTransaction(db, async (transaction) => {
    if (winnerIds.length === 0) throw new Error('Select at least one winner')
    const snap = await transaction.get(roomRef(roomCode))
    const room = ensureRoom(snap.data() as RoomState | undefined)
    const pot = room.pot
    if (pot === 0) throw new Error('Pot is empty')
    const players = updatePlayers(room, (list) => {
      const winners = list.filter((player) => winnerIds.includes(player.id))
      const chipShare = Math.floor(pot / winners.length)
      const remainder = pot % winners.length
      list.forEach((player) => {
        if (winnerIds.includes(player.id)) {
          const bonus =
            remainder > 0
              ? winnerIds.indexOf(player.id) < remainder
                ? 1
                : 0
              : 0
          player.stack += chipShare + bonus
        }
        player.currentBet = 0
        player.isAllIn = false
      })
    })

    const winnersByName = players
      .filter((player) => winnerIds.includes(player.id))
      .map((player) => player.name)

    const record: RoundRecord = {
      id: nanoid(),
      round: room.roundNumber,
      pot,
      winners: winnersByName,
      timestamp: new Date().toLocaleTimeString(),
    }

    transaction.update(roomRef(roomCode), {
      players,
      pot: 0,
      roundNumber: room.roundNumber + 1,
      history: [record, ...(room.history ?? [])].slice(0, 20),
      actionStack: [],
      lastActionEvent: {
        id: nanoid(),
        playerId: winnerIds[0],
        amount: pot,
        type: 'resolve',
        timestamp: Date.now(),
      },
    })
  })
