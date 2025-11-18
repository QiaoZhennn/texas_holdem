import {
  Card,
  CardBody,
  CardHeader,
  HStack,
  Heading,
  List,
  ListItem,
  Tag,
  Text,
} from '@chakra-ui/react'
import type { RoundDoc } from '../types'

type Props = {
  rounds: RoundDoc[]
}

const formatTimestamp = (value?: unknown) => {
  if (value && typeof value === 'object' && 'toDate' in value) {
    const date = (value as { toDate: () => Date }).toDate()
    return date.toLocaleTimeString()
  }
  return ''
}

const RoundHistory = ({ rounds }: Props) => {
  const resolvedRounds = rounds.filter((round) => round.status === 'resolved')
  return (
    <Card bg="rgba(6, 22, 35, 0.85)" border="1px solid" borderColor="whiteAlpha.200">
      <CardHeader>
        <Heading size="md">Round History</Heading>
        <Text fontSize="sm" color="whiteAlpha.700">
          Automatic log of resolved hands pulled from Firestore.
        </Text>
      </CardHeader>
      <CardBody>
        {resolvedRounds.length === 0 ? (
          <Text color="whiteAlpha.700">No hands resolved yet.</Text>
        ) : (
          <List spacing={3}>
            {resolvedRounds.map((round) => {
              const label = formatTimestamp(round.settledAt)
              return (
                <ListItem
                  key={round.id}
                  border="1px solid"
                  borderColor="whiteAlpha.100"
                  borderRadius="md"
                  p={3}
                >
                  <HStack justify="space-between" align="start">
                    <div>
                      <Text fontWeight="bold">
                        Round {round.roundNumber} · Pot {round.totalPot} chips
                      </Text>
                      <Text fontSize="sm" color="whiteAlpha.700">
                        Winners:{' '}
                        {round.winnerNames.length > 0
                          ? round.winnerNames.join(', ')
                          : '—'}
                      </Text>
                    </div>
                    {label && (
                      <Tag colorScheme="green" size="sm" variant="subtle">
                        {label}
                      </Tag>
                    )}
                  </HStack>
                </ListItem>
              )
            })}
          </List>
        )}
      </CardBody>
    </Card>
  )
}

export default RoundHistory
