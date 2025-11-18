const STORAGE_KEY = 'texasHoldem.players'

type StoredMap = Record<string, string>

const readStore = (): StoredMap => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    return JSON.parse(raw) as StoredMap
  } catch {
    return {}
  }
}

const writeStore = (map: StoredMap) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(map))
}

export const storePlayerId = (roomCode: string, playerId: string) => {
  const map = readStore()
  map[roomCode] = playerId
  writeStore(map)
}

export const getStoredPlayerId = (roomCode?: string) => {
  if (!roomCode) return undefined
  const map = readStore()
  return map[roomCode]
}

export const clearPlayerId = (roomCode: string) => {
  const map = readStore()
  delete map[roomCode]
  writeStore(map)
}
