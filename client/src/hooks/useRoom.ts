import { useEffect, useState } from 'react'
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore'
import { db } from '../firebase'
import type { Player, RoomDoc, RoundDoc } from '../types'

export const useRoom = (roomCode?: string) => {
  const [room, setRoom] = useState<RoomDoc | null>(null)
  const [players, setPlayers] = useState<Player[]>([])
  const [rounds, setRounds] = useState<RoundDoc[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!roomCode) {
      setRoom(null)
      setPlayers([])
      setRounds([])
      return
    }
    setLoading(true)
    setError(null)
    const roomDocRef = doc(db, 'rooms', roomCode)
    const playersRef = collection(roomDocRef, 'players')
    const roundsRef = collection(roomDocRef, 'rounds')

    const unsubRoom = onSnapshot(
      roomDocRef,
      (snapshot) => {
        if (!snapshot.exists()) {
          setRoom(null)
          setError('Room not found')
          setLoading(false)
          return
        }
        setRoom(snapshot.data() as RoomDoc)
        setLoading(false)
      },
      (err) => {
        setError(err.message)
        setLoading(false)
      },
    )

    const unsubPlayers = onSnapshot(
      query(playersRef, orderBy('seatIndex', 'asc')),
      (snapshot) => {
        setPlayers(
          snapshot.docs.map((docSnapshot) => {
            const data = docSnapshot.data() as Player
            return {
              ...data,
              id: data.id ?? docSnapshot.id,
              buyCount: data.buyCount ?? 1,
              isActive: data.isActive ?? true,
            }
          }),
        )
      },
    )

    const unsubRounds = onSnapshot(
      query(roundsRef, orderBy('roundNumber', 'desc'), limit(10)),
      (snapshot) => {
        setRounds(
          snapshot.docs.map((docSnapshot) => {
            const data = docSnapshot.data() as Omit<RoundDoc, 'id'>
            return {
              ...data,
              id: docSnapshot.id,
            }
          }),
        )
      },
    )

    return () => {
      unsubRoom()
      unsubPlayers()
      unsubRounds()
    }
  }, [roomCode])

  return { room, players, rounds, loading, error }
}
