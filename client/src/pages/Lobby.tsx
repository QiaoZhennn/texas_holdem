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

  const { room, players, rounds } = useRoom(roomCode)
  const currentPlayerId = useMemo(
    () => getStoredPlayerId(roomCode),
    [roomCode],
  )
  const activePlayers = useMemo(
    () => players.filter((player) => player.isActive !== false),
    [players],
  )
  const finishedPlayers = useMemo(
    () => players.filter((player) => player.isActive === false),
    [players],
  )
  const isSettled = room?.status === 'settled'
  const formatTimestamp = (value?: unknown) => {
    if (value && typeof value === 'object' && 'toDate' in value) {
      return (value as { toDate: () => Date }).toDate().toLocaleString()
    }
    return ''
  }

  useEffect(() => {
    if (roomCode) {
      localStorage.setItem(CURRENT_ROOM_KEY, roomCode)
    }
  }, [roomCode])

  useEffect(() => {
    if (room && room.status === 'active') {
      navigate(`/table/${room.code}`)
    }
  }, [room?.status, room?.code, navigate])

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
    if (!room) return
    if (room.status === 'active' || room.status === 'settled') {
      navigate(`/table/${room.code}`)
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

  const canStart =
    room &&
    room.status === 'inactive' &&
    activePlayers.length >= 2 &&
    room.hostId === currentPlayerId

  const primaryActionLabel = room
    ? room.status === 'active'
      ? 'Enter Table'
      : room.status === 'settled'
        ? 'View Summary'
        : 'Start Game'
    : 'Start Game'

  const statusMeta = room
    ? room.status === 'active'
      ? { color: 'green', label: 'Live' }
      : room.status === 'settled'
        ? { color: 'purple', label: 'Settled' }
        : { color: 'yellow', label: 'Lobby' }
    : { color: 'gray', label: 'No room' }

  const settledAtText =
    room?.settlement && room.settlement.finalizedAt
      ? formatTimestamp(room.settlement.finalizedAt)
      : ''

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
                    isDisabled={!joinCode || isSettled}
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
                    <Badge colorScheme={statusMeta.color}>{statusMeta.label}</Badge>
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
                        isDisabled={!room || (room.status === 'inactive' && !canStart)}
                        isLoading={pending}
                      >
                        {primaryActionLabel}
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
                  <Heading size="md">Players ({activePlayers.length})</Heading>
                  <Text fontSize="sm" color="whiteAlpha.700">
                    Everyone sees stacks update in real time via Firebase.
                  </Text>
                </CardHeader>
                <CardBody>
                  {activePlayers.map((player) => (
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
                        <Text fontSize="xs" color="whiteAlpha.500">
                          Buy-ins: {player.buyCount}
                        </Text>
                      </Box>
                      <Text>{player.stack} chips</Text>
                    </Flex>
                  ))}
                  {activePlayers.length === 0 && (
                    <Text color="whiteAlpha.600">No active players.</Text>
                  )}
                </CardBody>
              </Card>

              {finishedPlayers.length > 0 && (
                <Card bg="rgba(32,8,40,0.85)" border="1px solid" borderColor="whiteAlpha.200">
                  <CardHeader pb={4}>
                    <Heading size="md">Finished players ({finishedPlayers.length})</Heading>
                    <Text fontSize="sm" color="whiteAlpha.700">
                      These players have left the table but their stacks remain in the final ledger.
                    </Text>
                  </CardHeader>
                  <CardBody>
                    {finishedPlayers.map((player) => (
                      <Flex
                        key={player.id}
                        justify="space-between"
                        align="center"
                        borderRadius="md"
                        border="1px dashed"
                        borderColor="whiteAlpha.200"
                        p={3}
                        mb={2}
                      >
                        <Box>
                          <Text fontWeight="bold">{player.name}</Text>
                          <Text fontSize="xs" color="whiteAlpha.500">
                            Buy-ins: {player.buyCount}
                          </Text>
                        </Box>
                        <Text>{player.stack} chips</Text>
                      </Flex>
                    ))}
                  </CardBody>
                </Card>
              )}
            </SimpleGrid>
          )}

          {rounds.length > 0 && <RoundHistory rounds={rounds} />}

          {room?.settlement && (
              <Card bg="rgba(8,32,50,0.85)" border="1px solid" borderColor="whiteAlpha.200">
              <CardHeader>
                <Heading size="md">Final accounting</Heading>
                <Text fontSize="sm" color="whiteAlpha.600">
                  {settledAtText
                    ? `Game settled at ${settledAtText}. `
                    : 'Game settled. '}
                  Here&apos;s who won what and the recommended transfers.
                </Text>
              </CardHeader>
              <CardBody>
                <Stack spacing={4}>
                  <Stack spacing={2}>
                    {room.settlement.finalStacks.map((entry) => (
                      <Flex
                        key={entry.playerId}
                        justify="space-between"
                        align="center"
                        border="1px solid"
                        borderColor="whiteAlpha.200"
                        borderRadius="md"
                        p={3}
                      >
                        <Box>
                          <Text fontWeight="bold">{entry.name}</Text>
                          <Text fontSize="sm" color="whiteAlpha.600">
                            Stack {entry.stack} chips
                          </Text>
                          <Text fontSize="xs" color="whiteAlpha.500">
                            Buy-ins: {entry.buyIns} · Net chips {entry.netChips}
                          </Text>
                        </Box>
                        <Badge
                          colorScheme={
                            entry.netUsd > 0
                              ? 'green'
                              : entry.netUsd < 0
                                ? 'red'
                                : 'gray'
                          }
                        >
                          {entry.netUsd >= 0 ? '+' : ''}
                          ${entry.netUsd.toFixed(2)}
                        </Badge>
                      </Flex>
                    ))}
                  </Stack>
                  <Box>
                    <Heading size="sm" mb={2}>
                      Transfers
                    </Heading>
                    {room.settlement.transfers.length === 0 ? (
                      <Text color="whiteAlpha.600">
                        Everyone is square—no payouts required.
                      </Text>
                    ) : (
                      <Stack spacing={1}>
                        {room.settlement.transfers.map((transfer, index) => (
                          <Text key={`${transfer.from}-${transfer.to}-${index}`}>
                            {transfer.from} pays ${transfer.amountUsd.toFixed(2)} to{' '}
                            {transfer.to}
                          </Text>
                        ))}
                      </Stack>
                    )}
                  </Box>
                </Stack>
              </CardBody>
            </Card>
          )}
        </Stack>
      </Container>
    </Box>
  )
}

export default LobbyPage
