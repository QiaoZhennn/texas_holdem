import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Badge,
  Box,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  Divider,
  Flex,
  Heading,
  HStack,
  IconButton,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Stack,
  Stat,
  StatLabel,
  StatNumber,
  Text,
  Tooltip,
  useDisclosure,
  useToast,
} from '@chakra-ui/react'
import { AnimatePresence, motion } from 'framer-motion'
import { useNavigate, useParams } from 'react-router-dom'
import { RepeatIcon } from '@chakra-ui/icons'
import { CHIP_SET, findChipByAmount } from '../constants/chips'
import { useRoom } from '../hooks/useRoom'
import {
  goAllIn,
  placeBet,
  resetBets,
  resolveRound,
  revertChip,
  returnBet,
} from '../services/roomService'
import RoundHistory from '../components/RoundHistory'
import { getStoredPlayerId } from '../utils/storage'

const MotionBox = motion(Box)

const seatPosition = (index: number, total: number) => {
  if (total === 0) {
    return { xPercent: 50, yPercent: 50 }
  }
  const angle = (Math.PI * 2 * index) / total - Math.PI / 2
  const radius = 38
  return {
    xPercent: 50 + radius * Math.cos(angle),
    yPercent: 50 + radius * Math.sin(angle),
  }
}

type ChipFlight = {
  id: string
  playerId: string
  amount: number
  direction: 'forward' | 'backward'
}

const TablePage = () => {
  const { roomCode } = useParams()
  const { room, loading } = useRoom(roomCode)
  const toast = useToast()
  const navigate = useNavigate()
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null)
  const [chipFlights, setChipFlights] = useState<ChipFlight[]>([])
  const { isOpen, onOpen, onClose } = useDisclosure()
  const [winnerSelection, setWinnerSelection] = useState<string[]>([])
  const eventCache = useRef(new Set<string>())
  const tableRef = useRef<HTMLDivElement | null>(null)
  const [tableSize, setTableSize] = useState({ width: 0, height: 0 })
  const currentPlayerId = getStoredPlayerId(roomCode)

  const sortedPlayers = useMemo(
    () =>
      [...(room?.players ?? [])].sort(
        (a, b) => a.seatIndex - b.seatIndex,
      ),
    [room?.players],
  )

  useEffect(() => {
    if (sortedPlayers.length === 0) return
    if (
      !selectedPlayerId ||
      !sortedPlayers.some((player) => player.id === selectedPlayerId)
    ) {
      setSelectedPlayerId(sortedPlayers[0].id)
    }
  }, [sortedPlayers, selectedPlayerId])

  useEffect(() => {
    if (!tableRef.current) return
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      setTableSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      })
    })
    observer.observe(tableRef.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const event = room?.lastActionEvent
    if (!event) return
    if (!['bet', 'revert'].includes(event.type)) return
    if (eventCache.current.has(event.id)) return
    eventCache.current.add(event.id)
    setChipFlights((prev) => [
      ...prev,
      {
        id: event.id,
        playerId: event.playerId,
        amount: event.amount,
        direction: event.type === 'bet' ? 'forward' : 'backward',
      },
    ])
  }, [room?.lastActionEvent])

  const center = {
    x: tableSize.width / 2,
    y: tableSize.height / 2,
  }

  const getSeatCenter = (playerId: string) => {
    const index = sortedPlayers.findIndex((player) => player.id === playerId)
    if (index === -1 || tableSize.width === 0) return center
    const pos = seatPosition(index, sortedPlayers.length)
    return {
      x: (pos.xPercent / 100) * tableSize.width,
      y: (pos.yPercent / 100) * tableSize.height,
    }
  }

  const removeFlight = (id: string) => {
    setChipFlights((prev) => prev.filter((flight) => flight.id !== id))
  }

  const handleChipPress = async (amount: number) => {
    if (!room || !selectedPlayerId || !canInteract) return
    try {
      await placeBet(room.code, selectedPlayerId, amount)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to bet'
      toast({ title: 'Bet failed', description: message, status: 'error' })
    }
  }

  const handleAllIn = async () => {
    if (!room || !selectedPlayerId || !canInteract) return
    try {
      await goAllIn(room.code, selectedPlayerId)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to go all in'
      toast({ title: 'All-in failed', description: message, status: 'error' })
    }
  }

  const handleReturn = async () => {
    if (!room || !selectedPlayerId || !canInteract) return
    try {
      await returnBet(room.code, selectedPlayerId)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to return bet'
      toast({
        title: 'Return failed',
        description: message,
        status: 'error',
      })
    }
  }

  const handleUndoSeat = async (playerId: string) => {
    if (!room || !canInteract) return
    try {
      await revertChip(room.code, playerId)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'No chip to undo'
      toast({ title: 'Nothing to undo', description: message, status: 'info' })
    }
  }

  const handleResetBets = async () => {
    if (!room || !canInteract) return
    try {
      await resetBets(room.code)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to reset'
      toast({ title: 'Reset failed', description: message, status: 'error' })
    }
  }

  const openResolve = () => {
    if (!room || room.pot === 0 || !canInteract) {
      toast({
        title: 'Pot is empty',
        description: 'Collect chips before settling.',
        status: 'warning',
      })
      return
    }
    setWinnerSelection([])
    onOpen()
  }

  const confirmResolve = async () => {
    if (!room) return
    try {
      await resolveRound(room.code, winnerSelection)
      onClose()
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to resolve'
      toast({ title: 'Resolve failed', description: message, status: 'error' })
    }
  }

  const isHost = room?.hostId === currentPlayerId
  const canInteract = isHost && room?.status === 'active'
  const selectedPlayer = room?.players.find(
    (player) => player.id === selectedPlayerId,
  )

  if (!room && !loading) {
    return (
      <Flex
        minH="100vh"
        align="center"
        justify="center"
        direction="column"
        gap={6}
      >
        <Heading>Room not found</Heading>
        <Button onClick={() => navigate('/')}>Back to lobby</Button>
      </Flex>
    )
  }

  return (
    <Box className="table-cloth" minH="100vh" py={6}>
      <Flex maxW="7xl" mx="auto" px={4} gap={6} direction={{ base: 'column', lg: 'row' }}>
        <Box flex="2">
          <Box
            ref={tableRef}
            position="relative"
            borderRadius="full"
            border="2px solid rgba(255,255,255,0.1)"
            bg="radial-gradient(circle at center, rgba(34,197,94,0.4), rgba(3,7,18,0.8))"
            aspectRatio={1}
            minH="400px"
          >
            <Box
              position="absolute"
              top="50%"
              left="50%"
              transform="translate(-50%, -50%)"
              width="180px"
              height="180px"
              borderRadius="50%"
              border="3px dashed rgba(255,255,255,0.3)"
              display="flex"
              alignItems="center"
              justifyContent="center"
              textAlign="center"
            >
              <Stack spacing={1}>
                <Heading size="md">Pot</Heading>
                <Text fontSize="xl">{room?.pot ?? 0} chips</Text>
                <Text fontSize="sm" color="whiteAlpha.700">
                  $
                  {(
                    (room?.pot ?? 0) * (room?.chipValue ?? 1)
                  ).toFixed(2)}
                </Text>
              </Stack>
            </Box>

            {sortedPlayers.map((player, index) => {
              const pos = seatPosition(index, sortedPlayers.length)
              return (
                <MotionBox
                  key={player.id}
                  position="absolute"
                  top={`${pos.yPercent}%`}
                  left={`${pos.xPercent}%`}
                  transform="translate(-50%, -50%)"
                  borderRadius="lg"
                  border="1px solid"
                  borderColor={
                    selectedPlayerId === player.id
                      ? 'cyan.300'
                      : 'whiteAlpha.200'
                  }
                  bg="rgba(2, 25, 44, 0.9)"
                  p={4}
                  minW="140px"
                  cursor="pointer"
                  onClick={() => setSelectedPlayerId(player.id)}
                  whileHover={{ scale: 1.03 }}
                >
                  <Stack spacing={1}>
                    <Heading size="sm">{player.name}</Heading>
                    <Text fontSize="sm" color="whiteAlpha.700">
                      Stack {player.stack}
                    </Text>
                    <Text fontSize="sm" color="whiteAlpha.700">
                      Bet {player.currentBet}
                    </Text>
                    {player.isAllIn && (
                      <Badge colorScheme="pink" variant="subtle" w="fit-content">
                        All in
                      </Badge>
                    )}
                  </Stack>
                  {canInteract && (
                    <Tooltip label="Tap to undo the last chip thrown">
                      <Button
                        mt={3}
                        size="xs"
                        variant="outline"
                        colorScheme="whiteAlpha"
                        onClick={(event) => {
                          event.stopPropagation()
                          handleUndoSeat(player.id)
                        }}
                      >
                        Undo chip
                      </Button>
                    </Tooltip>
                  )}
                </MotionBox>
              )
            })}

            <AnimatePresence>
              {chipFlights.map((flight) => {
                const from =
                  flight.direction === 'forward'
                    ? getSeatCenter(flight.playerId)
                    : center
                const to =
                  flight.direction === 'forward'
                    ? center
                    : getSeatCenter(flight.playerId)
                const chip = findChipByAmount(flight.amount)
                return (
                  <MotionBox
                    key={flight.id}
                    position="absolute"
                    top={0}
                    left={0}
                    width="36px"
                    height="36px"
                    borderRadius="50%"
                    bg={chip.color}
                    border="4px solid"
                    borderColor={chip.accent}
                    initial={{ x: from.x, y: from.y, scale: 0.8, opacity: 1 }}
                    animate={{ x: to.x, y: to.y, scale: 1.1, opacity: 0 }}
                    transition={{ duration: 0.6, ease: 'easeOut' }}
                    onAnimationComplete={() => removeFlight(flight.id)}
                  />
                )
              })}
            </AnimatePresence>
          </Box>
        </Box>

        <Box flex="1">
          <Card bg="rgba(8,32,50,0.85)" border="1px solid" borderColor="whiteAlpha.200">
            <CardHeader>
              <Heading size="md">Controls</Heading>
              <Text fontSize="sm" color="whiteAlpha.600">
                Only the host can manipulate chips from this device.
              </Text>
            </CardHeader>
            <CardBody>
              <Stack spacing={4}>
                <Stat>
                  <StatLabel>Round #{room?.roundNumber ?? 1}</StatLabel>
                  <StatNumber>{room?.pot ?? 0} chips in pot</StatNumber>
                </Stat>
                <Divider borderColor="whiteAlpha.200" />
                {selectedPlayer ? (
                  <Stack spacing={3}>
                    <Text fontWeight="semibold">{selectedPlayer.name}</Text>
                    <HStack spacing={2} wrap="wrap">
                      {CHIP_SET.map((chip) => (
                        <Button
                          key={chip.value}
                          onClick={() => handleChipPress(chip.value)}
                          isDisabled={
                            !canInteract || selectedPlayer.stack < chip.value
                          }
                          colorScheme="whiteAlpha"
                          variant="outline"
                          borderWidth="3px"
                          borderColor={chip.accent}
                          color={chip.value >= 100 ? 'white' : 'gray.900'}
                          bg={chip.color}
                          _hover={{ filter: 'brightness(1.05)' }}
                        >
                          {chip.value}
                        </Button>
                      ))}
                    </HStack>
                    <HStack>
                      <Button
                        colorScheme="pink"
                        flex={1}
                        onClick={handleAllIn}
                        isDisabled={!canInteract || selectedPlayer.stack === 0}
                      >
                        All in
                      </Button>
                      <Button
                        variant="outline"
                        colorScheme="whiteAlpha"
                        flex={1}
                        onClick={handleReturn}
                        isDisabled={!canInteract || selectedPlayer.currentBet === 0}
                      >
                        Return bet
                      </Button>
                    </HStack>
                  </Stack>
                ) : (
                  <Text color="whiteAlpha.600">Select a player seat to control chips.</Text>
                )}
                <Divider borderColor="whiteAlpha.200" />
                <HStack>
                  <Button
                    colorScheme="purple"
                    flex={1}
                    onClick={openResolve}
                    isDisabled={!canInteract || (room?.pot ?? 0) === 0}
                  >
                    Resolve round
                  </Button>
                  <Tooltip label="Return every bet back to stacks">
                    <IconButton
                      aria-label="Reset bets"
                      icon={<RepeatIcon />}
                      onClick={handleResetBets}
                      isDisabled={!canInteract || (room?.pot ?? 0) === 0}
                    />
                  </Tooltip>
                </HStack>
                <Button variant="ghost" onClick={() => navigate('/')}>
                  Back to lobby
                </Button>
              </Stack>
            </CardBody>
          </Card>

          {room && room.history && room.history.length > 0 && (
            <Box mt={6}>
              <RoundHistory history={room.history} />
            </Box>
          )}
        </Box>
      </Flex>

      <Modal isOpen={isOpen} onClose={onClose} isCentered size="lg">
        <ModalOverlay />
        <ModalContent bg="rgba(6, 30, 50, 0.95)">
          <ModalHeader>Choose the winner(s)</ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            <Text mb={4} color="whiteAlpha.800">
              Tap every player that should split the pot. Extra chips go to the earliest picks.
            </Text>
            <Stack spacing={2}>
              {room?.players.map((player) => (
                <Checkbox
                  key={player.id}
                  isChecked={winnerSelection.includes(player.id)}
                  onChange={(event) => {
                    const checked = event.target.checked
                    setWinnerSelection((prev) =>
                      checked
                        ? [...prev, player.id]
                        : prev.filter((id) => id !== player.id),
                    )
                  }}
                >
                  {player.name} · {player.currentBet} in pot
                </Checkbox>
              ))}
            </Stack>
          </ModalBody>
          <ModalFooter>
            <Button variant="ghost" mr={3} onClick={onClose}>
              Cancel
            </Button>
            <Button
              colorScheme="green"
              onClick={confirmResolve}
              isDisabled={winnerSelection.length === 0}
            >
              Award Pot
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </Box>
  )
}

export default TablePage
