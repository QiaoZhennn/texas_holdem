import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogOverlay,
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
  leaveGame,
  placeBet,
  rebuy,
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
  const { room, players, rounds, loading } = useRoom(roomCode)
  const toast = useToast()
  const navigate = useNavigate()
  const [chipFlights, setChipFlights] = useState<ChipFlight[]>([])
  const {
    isOpen: isWinnerModalOpen,
    onOpen: openWinnerModal,
    onClose: closeWinnerModal,
  } = useDisclosure()
  const {
    isOpen: isLeaveOpen,
    onOpen: openLeaveModal,
    onClose: closeLeaveModal,
  } = useDisclosure()
  const [winnerSelection, setWinnerSelection] = useState<string[]>([])
  const cancelLeaveRef = useRef<HTMLButtonElement | null>(null)
  const eventCache = useRef(new Set<string>())
  const tableRef = useRef<HTMLDivElement | null>(null)
  const [tableSize, setTableSize] = useState({ width: 0, height: 0 })
  const [rebuyLoading, setRebuyLoading] = useState(false)
  const [leaveLoading, setLeaveLoading] = useState(false)
  const currentPlayerId = getStoredPlayerId(roomCode)

  const sortedPlayers = useMemo(
    () => [...players].sort((a, b) => a.seatIndex - b.seatIndex),
    [players],
  )

  const activePlayers = useMemo(
    () => sortedPlayers.filter((player) => player.isActive !== false),
    [sortedPlayers],
  )

  const mySeat =
    sortedPlayers.find((player) => player.id === currentPlayerId) || null
  const isHost = room?.hostId === currentPlayerId
  const canBet = Boolean(
    mySeat && mySeat.isActive !== false && room?.status === 'active',
  )
  const canHostControl = Boolean(isHost && room?.status === 'active')
  const settlement = room?.settlement ?? null
  const showSettlement = Boolean(room?.status === 'settled' && settlement)
  const rebuyThreshold = room ? room.buyIn * 0.2 : 0
  const canRebuy = Boolean(
    canBet && room && mySeat && mySeat.stack < rebuyThreshold,
  )
  const rebuyThresholdDisplay =
    room && rebuyThreshold ? Math.round(rebuyThreshold * 100) / 100 : 0
  const chipValue = room?.chipValue ?? 1

  useEffect(() => {
    setWinnerSelection((prev) => {
      const filtered = prev.filter((playerId) =>
        activePlayers.some((player) => player.id === playerId),
      )
      return filtered.length === prev.length ? prev : filtered
    })
  }, [activePlayers])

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
    const index = activePlayers.findIndex((player) => player.id === playerId)
    if (index === -1 || tableSize.width === 0) return center
    const pos = seatPosition(index, activePlayers.length)
    return {
      x: (pos.xPercent / 100) * tableSize.width,
      y: (pos.yPercent / 100) * tableSize.height,
    }
  }

  const removeFlight = (id: string) => {
    setChipFlights((prev) => prev.filter((flight) => flight.id !== id))
  }

  const handleChipPress = async (amount: number) => {
    if (!room || !mySeat || !canBet) return
    try {
      await placeBet(room.code, mySeat.id, amount)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to bet'
      toast({ title: 'Bet failed', description: message, status: 'error' })
    }
  }

  const handleAllIn = async () => {
    if (!room || !mySeat || !canBet) return
    try {
      await goAllIn(room.code, mySeat.id)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to go all in'
      toast({ title: 'All-in failed', description: message, status: 'error' })
    }
  }

  const handleReturn = async () => {
    if (!room || !mySeat || !canBet) return
    try {
      await returnBet(room.code, mySeat.id)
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

  const handleRebuy = async () => {
    if (!room || !mySeat || !canBet) return
    try {
      setRebuyLoading(true)
      await rebuy(room.code, mySeat.id)
      toast({
        title: 'Rebuy added',
        description: `+${room.buyIn} chips credited to ${mySeat.name}`,
        status: 'success',
      })
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to rebuy right now'
      toast({ title: 'Rebuy failed', description: message, status: 'error' })
    } finally {
      setRebuyLoading(false)
    }
  }

  const handleUndoSeat = async (playerId: string) => {
    if (!room || !mySeat || !canBet || playerId !== mySeat.id) return
    try {
      await revertChip(room.code, playerId)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'No chip to undo'
      toast({ title: 'Nothing to undo', description: message, status: 'info' })
    }
  }

  const handleResetBets = async () => {
    if (!room || !canHostControl) return
    try {
      await resetBets(room.code)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to reset'
      toast({ title: 'Reset failed', description: message, status: 'error' })
    }
  }

  const openResolve = () => {
    if (!room || room.pot === 0 || !canHostControl) {
      toast({
        title: 'Pot is empty',
        description: 'Collect chips before settling.',
        status: 'warning',
      })
      return
    }
    setWinnerSelection([])
    openWinnerModal()
  }

  const confirmResolve = async () => {
    if (!room || !canHostControl) return
    try {
      await resolveRound(room.code, winnerSelection)
      closeWinnerModal()
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to resolve'
      toast({ title: 'Resolve failed', description: message, status: 'error' })
    }
  }

  const handleLeaveTable = async () => {
    if (!room || !currentPlayerId) {
      closeLeaveModal()
      navigate('/')
      return
    }
    try {
      setLeaveLoading(true)
      await leaveGame(room.code, currentPlayerId)
      closeLeaveModal()
      navigate('/')
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to leave the table'
      toast({ title: 'Leave failed', description: message, status: 'error' })
    } finally {
      setLeaveLoading(false)
    }
  }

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

            {activePlayers.map((player, index) => {
              const pos = seatPosition(index, activePlayers.length)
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
                    player.id === mySeat?.id ? 'cyan.300' : 'whiteAlpha.200'
                  }
                  bg="rgba(2, 25, 44, 0.9)"
                  p={4}
                  minW="140px"
                  cursor={player.id === mySeat?.id ? 'pointer' : 'default'}
                  whileHover={{ scale: player.id === mySeat?.id ? 1.03 : 1 }}
                >
                  <Stack spacing={1}>
                    <Heading size="sm">{player.name}</Heading>
                    <Text fontSize="sm" color="whiteAlpha.700">
                      Stack {player.stack}
                    </Text>
                    <Text fontSize="sm" color="whiteAlpha.700">
                      Bet {player.currentBet}
                    </Text>
                    <Text fontSize="xs" color="whiteAlpha.500">
                      Buys used: {player.buyCount}
                    </Text>
                    {player.isAllIn && (
                      <Badge colorScheme="pink" variant="subtle" w="fit-content">
                        All in
                      </Badge>
                    )}
                  </Stack>
                  {player.id === mySeat?.id && canBet && (
                    <Tooltip label="Undo your most recent chip">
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
                Use this panel to manage your own stack. Host-only actions (reset / resolve)
                stay disabled for everyone else.
              </Text>
            </CardHeader>
            <CardBody>
              <Stack spacing={4}>
                <Stat>
                  <StatLabel>Round #{room?.roundNumber ?? 1}</StatLabel>
                  <StatNumber>{room?.pot ?? 0} chips in pot</StatNumber>
                </Stat>
                <Divider borderColor="whiteAlpha.200" />
                {mySeat ? (
                  <Stack spacing={3}>
                    <Text fontWeight="semibold">{mySeat.name}</Text>
                    <HStack spacing={2} wrap="wrap">
                      {CHIP_SET.map((chip) => (
                        <Button
                          key={chip.value}
                          onClick={() => handleChipPress(chip.value)}
                          isDisabled={
                            !canBet || mySeat.stack < chip.value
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
                        isDisabled={!canBet || mySeat.stack === 0}
                      >
                        All in
                      </Button>
                      <Button
                        variant="outline"
                        colorScheme="whiteAlpha"
                        flex={1}
                        onClick={handleReturn}
                        isDisabled={!canBet || mySeat.currentBet === 0}
                      >
                        Return bet
                      </Button>
                    </HStack>
                    <Text fontSize="sm" color="whiteAlpha.600">
                      Buy-ins used: {mySeat.buyCount}
                    </Text>
                    {canBet && (
                      <Stack spacing={2}>
                        {canRebuy ? (
                          <Button
                            colorScheme="teal"
                            variant="solid"
                            onClick={handleRebuy}
                            isLoading={rebuyLoading}
                          >
                            Rebuy {room?.buyIn ?? 0} chips
                          </Button>
                        ) : (
                          <Text fontSize="xs" color="whiteAlpha.500">
                            Rebuy unlocks when your stack drops below{' '}
                            {rebuyThresholdDisplay} chips (20% of the buy-in).
                          </Text>
                        )}
                      </Stack>
                    )}
                  </Stack>
                ) : (
                  <Text color="whiteAlpha.600">
                    Join the room on this device (Lobby → Join Room) to unlock chip controls.
                  </Text>
                )}
                <Divider borderColor="whiteAlpha.200" />
                <HStack>
                  <Button
                    colorScheme="purple"
                    flex={1}
                    onClick={openResolve}
                    isDisabled={!canHostControl || (room?.pot ?? 0) === 0}
                  >
                    Resolve round
                  </Button>
                  <Tooltip label="Return every bet back to stacks">
                    <IconButton
                      aria-label="Reset bets"
                      icon={<RepeatIcon />}
                      onClick={handleResetBets}
                      isDisabled={!canHostControl || (room?.pot ?? 0) === 0}
                    />
                  </Tooltip>
                </HStack>
                <Button
                  variant="ghost"
                  onClick={openLeaveModal}
                  isLoading={leaveLoading}
                >
                  Back to lobby
                </Button>
              </Stack>
            </CardBody>
          </Card>

          {rounds.length > 0 && (
            <Box mt={6}>
              <RoundHistory rounds={rounds} />
            </Box>
          )}
        </Box>
      </Flex>

      <Modal
        isOpen={isWinnerModalOpen}
        onClose={closeWinnerModal}
        isCentered
        size="lg"
      >
        <ModalOverlay />
        <ModalContent bg="rgba(6, 30, 50, 0.95)">
          <ModalHeader>Choose the winner(s)</ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            <Text mb={4} color="whiteAlpha.800">
              Tap every player that should split the pot. Extra chips go to the earliest picks.
            </Text>
            <Stack spacing={2}>
              {activePlayers.map((player) => (
                <Checkbox
                  key={player.id}
                  isChecked={winnerSelection.includes(player.id)}
                  isDisabled={!canHostControl}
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
            <Button variant="ghost" mr={3} onClick={closeWinnerModal}>
              Cancel
            </Button>
            <Button
              colorScheme="green"
              onClick={confirmResolve}
              isDisabled={winnerSelection.length === 0 || !canHostControl}
            >
              Award Pot
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <AlertDialog
        isOpen={isLeaveOpen}
        leastDestructiveRef={cancelLeaveRef}
        onClose={closeLeaveModal}
      >
        <AlertDialogOverlay />
        <AlertDialogContent bg="rgba(6, 30, 50, 0.95)">
          <AlertDialogHeader fontSize="lg" fontWeight="bold">
            Leave the table?
          </AlertDialogHeader>
          <AlertDialogBody>
            Leaving returns you to the lobby. If fewer than two active players remain, the game
            will settle immediately and everyone will see the final accounting summary.
          </AlertDialogBody>
          <AlertDialogFooter>
            <Button ref={cancelLeaveRef} onClick={closeLeaveModal}>
              Stay
            </Button>
            <Button
              colorScheme="red"
              onClick={handleLeaveTable}
              ml={3}
              isLoading={leaveLoading}
            >
              Leave table
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {showSettlement && settlement && (
        <Modal
          isOpen={showSettlement}
          onClose={() => {}}
          closeOnOverlayClick={false}
          isCentered
          size="4xl"
        >
          <ModalOverlay />
          <ModalContent bg="rgba(6, 30, 50, 0.95)">
            <ModalHeader>Game settled</ModalHeader>
            <ModalBody>
              <Stack spacing={6}>
                <Box>
                  <Heading size="sm" mb={3}>
                    Final stacks
                  </Heading>
                  <Stack spacing={3}>
                    {settlement.finalStacks.map((entry) => (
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
                          <Text fontSize="sm" color="whiteAlpha.700">
                            Stack {entry.stack} chips (
                            ${(entry.stack * chipValue).toFixed(2)})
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
                          fontSize="md"
                          px={3}
                        >
                          {entry.netUsd >= 0 ? '+' : ''}
                          ${entry.netUsd.toFixed(2)}
                        </Badge>
                      </Flex>
                    ))}
                  </Stack>
                </Box>

                <Box>
                  <Heading size="sm" mb={3}>
                    Recommended transfers
                  </Heading>
                  {settlement.transfers.length === 0 ? (
                    <Text color="whiteAlpha.600">
                      Everyone is even. No money needs to move.
                    </Text>
                  ) : (
                    <Stack spacing={2}>
                      {settlement.transfers.map((transfer, index) => (
                        <Text key={`${transfer.from}-${transfer.to}-${index}`}>
                          <strong>{transfer.from}</strong> pays{' '}
                          <strong>${transfer.amountUsd.toFixed(2)}</strong> to{' '}
                          <strong>{transfer.to}</strong>
                        </Text>
                      ))}
                    </Stack>
                  )}
                </Box>
              </Stack>
            </ModalBody>
            <ModalFooter>
              <Button onClick={() => navigate('/')}>Return to lobby</Button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      )}
    </Box>
  )
}

export default TablePage
