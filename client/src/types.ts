export type RoomStatus = 'inactive' | 'active' | 'settled'

export type Player = {
  id: string
  name: string
  stack: number
  currentBet: number
  isAllIn: boolean
  seatIndex: number
  joinedAt?: unknown
  buyCount: number
  isActive?: boolean
  leftAt?: unknown
}

export type ActionEventType = 'bet' | 'revert' | 'reset' | 'resolve'

export type ActionEvent = {
  id: string
  playerId: string
  amount: number
  type: ActionEventType
  timestamp: number
  sequence: number
}

export type RoomDoc = {
  code: string
  lobbyRoomId: string
  status: RoomStatus
  hostId: string
  buyIn: number
  chipValue: number
  pot: number
  roundNumber: number
  currentRoundId: string
  playerDirectory: Record<string, string>
  playerCount: number
  actionCounter: number
  actionStack: ActionEvent[]
  lastActionEvent?: ActionEvent | null
  createdAt?: unknown
  updatedAt?: unknown
  settlement?: Settlement | null
}

export type RoundStatus = 'open' | 'resolved'

export type RoundSummaryEntry = {
  playerId: string
  name: string
  totalBet: number
  netChange: number
}

export type RoundDoc = {
  id: string
  roundNumber: number
  status: RoundStatus
  totalPot: number
  winners: string[]
  winnerNames: string[]
  settledAt?: unknown
  summary: RoundSummaryEntry[]
}

export type BetAction = {
  id: string
  playerId: string
  amount: number
  action: ActionEventType
  sequence: number
  createdAt?: unknown
}

export type FinalStack = {
  playerId: string
  name: string
  stack: number
  buyIns: number
  totalBought: number
  netChips: number
  netUsd: number
}

export type TransferInstruction = {
  from: string
  to: string
  amountUsd: number
}

export type Settlement = {
  finalizedAt?: unknown
  finalStacks: FinalStack[]
  transfers: TransferInstruction[]
}
