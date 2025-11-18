export type RoomPhase = 'lobby' | 'active'

export type Player = {
  id: string
  name: string
  stack: number
  currentBet: number
  isAllIn: boolean
  seatIndex: number
}

export type RoundRecord = {
  id: string
  round: number
  pot: number
  winners: string[]
  timestamp: string
}

export type ActionEventType = 'bet' | 'revert' | 'reset' | 'resolve'

export type ActionEvent = {
  id: string
  playerId: string
  amount: number
  type: ActionEventType
  timestamp: number
}

export type RoomState = {
  code: string
  buyIn: number
  chipValue: number
  status: RoomPhase
  pot: number
  roundNumber: number
  players: Player[]
  history: RoundRecord[]
  actionStack: ActionEvent[]
  lastActionEvent?: ActionEvent | null
  hostId: string
  createdAt?: unknown
}
