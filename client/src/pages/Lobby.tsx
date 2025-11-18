import { useEffect, useMemo, useState } from 'react'
import {
  Badge,
  Box,
  Button,
  Card,
  CardBody,
  CardHeader,
  Container,
  Divider,
  Flex,
  FormControl,
  FormLabel,
  Heading,
  HStack,
  Input,
  NumberInput,
  NumberInputField,
  NumberInputStepper,
  NumberDecrementStepper,
  NumberIncrementStepper,
  SimpleGrid,
  Stack,
  Stat,
  StatLabel,
  StatNumber,
  Tag,
  TagLabel,
  Text,
  useToast,
} from '@chakra-ui/react'
import { useNavigate } from 'react-router-dom'
import { useRoom } from '../hooks/useRoom'
import { CHIP_SET } from '../constants/chips'
import {
  createRoom,
  joinRoom,
  startGame,
} from '../services/roomService'
import { storePlayerId, getStoredPlayerId } from '../utils/storage'
import RoundHistory from '../components/RoundHistory'

const CURRENT_ROOM_KEY = 'texasHoldem.currentRoom'

const LobbyPage = () => {
  const [hostName, setHostName] = useState('')
  const [buyIn, setBuyIn] = useState(200)
  const [chipValue, setChipValue] = useState(1)
  const [roomCode, setRoomCode] = useState<string | undefined>(() =>
    localStorage.getItem(CURRENT_ROOM_KEY) ?? undefined,
  )
  const [joinName, setJoinName] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [pending, setPending] = useState(false)
  const toast = useToast()
  const navigate = useNavigate()

  const { room } = useRoom(roomCode)
  const currentPlayerId = useMemo(
    () => getStoredPlayerId(roomCode),
    [roomCode],
  )

  useEffect(() => {
    if (roomCode) {
      localStorage.setItem(CURRENT_ROOM_KEY, roomCode)
    }
  }, [roomCode])

  const handleCreateRoom = async () => {
    if (!hostName.trim()) {
      toast({ title: 'Host name required', status: 'warning' })
      return
    }
    try {
      setPending(true)
      const { roomCode: code, playerId } = await createRoom(
        hostName.trim(),
        buyIn,
        chipValue,
      )
      storePlayerId(code, playerId)
      setRoomCode(code)
      setJoinCode(code)
      toast({
        title: 'Room ready',
        description: `Share code ${code} so players can join.`,
        status: 'success',
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to create room'
      toast({ title: 'Unable to create room', description: message, status: 'error' })
    } finally {
      setPending(false)
    }
  }

  const handleJoin = async () => {
    if (!joinCode || joinCode.length !== 4) {
      toast({ title: 'Enter valid room code', status: 'warning' })
      return
    }
    if (!joinName.trim()) {
      toast({ title: 'Player name required', status: 'warning' })
      return
    }
    try {
      setPending(true)
      const { playerId } = await joinRoom(joinCode, joinName.trim())
      storePlayerId(joinCode, playerId)
      setRoomCode(joinCode)
      toast({
        title: 'Joined room',
        description: `Welcome to table ${joinCode}`,
        status: 'success',
      })
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to join room'
      toast({ title: 'Join failed', description: message, status: 'error' })
    } finally {
      setPending(false)
    }
  }

  const handleStart = async () => {
    if (!room || room.status === 'active') {
      navigate(`/table/${room?.code}`)
      return
    }
    try {
      setPending(true)
      await startGame(room.code)
      navigate(`/table/${room.code}`)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to start game'
      toast({ title: 'Start failed', description: message, status: 'error' })
    } finally {
      setPending(false)
    }
  }

  const canStart = room && room.players.length >= 2 && room.hostId === currentPlayerId

  return (
    <Box className="table-cloth" minH="100vh" py={12}>
      <Container maxW="6xl">
        <Stack spacing={10}>
          <Stack spacing={3} textAlign="center">
            <Heading size="2xl">Texas Hold&apos;em Chip Manager</Heading>
            <Text color="whiteAlpha.700" maxW="3xl" mx="auto">
              Create a 4-digit room, let players join from any device through Firebase sync,
              and manage chips before hopping into the round-table simulator.
            </Text>
          </Stack>

          <SimpleGrid columns={{ base: 1, md: 2 }} spacing={6}>
            <Card bg="rgba(8,32,50,0.85)" border="1px solid" borderColor="whiteAlpha.200">
              <CardHeader pb={4}>
                <Heading size="md">Host Setup</Heading>
                <Text fontSize="sm" color="whiteAlpha.700">
                  Host auto-joins the table after room creation.
                </Text>
              </CardHeader>
              <CardBody>
                <Stack spacing={4}>
                  <FormControl>
                    <FormLabel>Host display name</FormLabel>
                    <Input
                      value={hostName}
                      onChange={(event) => setHostName(event.target.value)}
                      placeholder="Dealer Dan"
                    />
                  </FormControl>
                  <FormControl>
                    <FormLabel>Buy-in per player (chips)</FormLabel>
                    <NumberInput
                      value={buyIn}
                      min={1}
                      onChange={(_, valueNumber) => setBuyIn(valueNumber || 0)}
                    >
                      <NumberInputField />
                      <NumberInputStepper>
                        <NumberIncrementStepper />
                        <NumberDecrementStepper />
                      </NumberInputStepper>
                    </NumberInput>
                  </FormControl>
                  <FormControl>
                    <FormLabel>USD per chip</FormLabel>
                    <NumberInput
                      step={0.5}
                      precision={2}
                      value={chipValue}
                      min={0.01}
                      onChange={(_, valueNumber) =>
                        setChipValue(valueNumber || 0)
                      }
                    >
                      <NumberInputField />
                      <NumberInputStepper>
                        <NumberIncrementStepper />
                        <NumberDecrementStepper />
                      </NumberInputStepper>
                    </NumberInput>
                  </FormControl>
                  <Button
                    onClick={handleCreateRoom}
                    colorScheme="teal"
                    size="lg"
                    isLoading={pending}
                  >
                    {roomCode ? 'Recreate Room' : 'Create Room'}
                  </Button>
                </Stack>
              </CardBody>
            </Card>

            <Card bg="rgba(8,32,50,0.85)" border="1px solid" borderColor="whiteAlpha.200">
              <CardHeader pb={4}>
                <Heading size="md">Join Room</Heading>
                <Text fontSize="sm" color="whiteAlpha.700">
                  Other devices use this section to enter the Firebase-synced room.
                </Text>
              </CardHeader>
              <CardBody>
                <Stack spacing={4}>
                  <FormControl>
                    <FormLabel>Player name</FormLabel>
                    <Input
                      value={joinName}
                      onChange={(event) => setJoinName(event.target.value)}
                      placeholder="Jane Q."
                    />
                  </FormControl>
                  <FormControl>
                    <FormLabel>Room code</FormLabel>
                    <Input
                      value={joinCode}
                      onChange={(event) => setJoinCode(event.target.value)}
                      placeholder="1234"
                      maxLength={4}
                    />
                  </FormControl>
                  <Button
                    colorScheme="teal"
                    onClick={handleJoin}
                    isDisabled={!joinCode}
                    isLoading={pending}
                  >
                    Join Room
                  </Button>
                </Stack>
              </CardBody>
            </Card>
          </SimpleGrid>

          {room && (
            <SimpleGrid columns={{ base: 1, md: 2 }} spacing={6}>
              <Card bg="rgba(8,32,50,0.85)" border="1px solid" borderColor="whiteAlpha.200">
                <CardHeader pb={4}>
                  <Heading size="md">Room {room.code}</Heading>
                  <Text fontSize="sm" color="whiteAlpha.700">
                    Status:{' '}
                    <Badge colorScheme={room.status === 'active' ? 'green' : 'yellow'}>
                      {room.status === 'active' ? 'Live' : 'Lobby'}
                    </Badge>
                  </Text>
                </CardHeader>
                <CardBody>
                  <Stack spacing={3}>
                    <Stat>
                      <StatLabel>Buy-in snapshot</StatLabel>
                      <StatNumber>
                        {room.buyIn} chips · $
                        {(room.buyIn * room.chipValue).toFixed(2)}
                      </StatNumber>
                    </Stat>
                    <HStack spacing={2} wrap="wrap">
                      {CHIP_SET.map((chip) => (
                        <Tag
                          key={chip.name}
                          bg={chip.color}
                          color={chip.value >= 100 ? 'white' : 'gray.900'}
                        >
                          <TagLabel>
                            {chip.name} · {chip.value}
                          </TagLabel>
                        </Tag>
                      ))}
                    </HStack>
                    <Divider borderColor="whiteAlpha.200" />
                    <Stack spacing={3}>
                      <Button
                        colorScheme="purple"
                        onClick={handleStart}
                        isDisabled={!canStart}
                        isLoading={pending}
                      >
                        {room.status === 'active' ? 'Enter Table' : 'Start Game'}
                      </Button>
                      <Text color="whiteAlpha.600" fontSize="sm">
                        Share this link with players once live:{' '}
                        {`${window.location.origin}/table/${room.code}`}
                      </Text>
                    </Stack>
                  </Stack>
                </CardBody>
              </Card>

              <Card bg="rgba(8,32,50,0.85)" border="1px solid" borderColor="whiteAlpha.200">
                <CardHeader pb={4}>
                  <Heading size="md">Players ({room.players.length})</Heading>
                  <Text fontSize="sm" color="whiteAlpha.700">
                    Everyone sees stacks update in real time via Firebase.
                  </Text>
                </CardHeader>
                <CardBody>
                  {room.players.map((player) => (
                    <Flex
                      key={player.id}
                      justify="space-between"
                      align="center"
                      borderRadius="md"
                      border="1px solid"
                      borderColor="whiteAlpha.100"
                      p={3}
                      mb={2}
                    >
                      <Box>
                        <Text fontWeight="bold">{player.name}</Text>
                        <Text fontSize="sm" color="whiteAlpha.600">
                          Seat {player.seatIndex + 1}
                        </Text>
                      </Box>
                      <Text>{player.stack} chips</Text>
                    </Flex>
                  ))}
                </CardBody>
              </Card>
            </SimpleGrid>
          )}

          {room && room.history && room.history.length > 0 && (
            <RoundHistory history={room.history} />
          )}
        </Stack>
      </Container>
    </Box>
  )
}

export default LobbyPage
