import { useEffect, useState } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { db } from '../firebase'
import type { RoomState } from '../types'

export const useRoom = (roomCode?: string) => {
  const [room, setRoom] = useState<RoomState | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!roomCode) {
      setRoom(null)
      return
    }
    setLoading(true)
    setError(null)
    const roomRef = doc(db, 'rooms', roomCode)
    const unsubscribe = onSnapshot(
      roomRef,
      (snapshot) => {
        if (!snapshot.exists()) {
          setRoom(null)
          setError('Room not found')
          setLoading(false)
          return
        }
        setRoom(snapshot.data() as RoomState)
        setLoading(false)
      },
      (err) => {
        setError(err.message)
        setLoading(false)
      },
    )
    return () => unsubscribe()
  }, [roomCode])

  return { room, loading, error }
}
