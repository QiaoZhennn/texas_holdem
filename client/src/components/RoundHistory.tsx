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
import type { RoundRecord } from '../types'

type Props = {
  history: RoundRecord[]
}

const RoundHistory = ({ history }: Props) => (
  <Card bg="rgba(6, 22, 35, 0.85)" border="1px solid" borderColor="whiteAlpha.200">
    <CardHeader>
      <Heading size="md">Round History</Heading>
      <Text fontSize="sm" color="whiteAlpha.700">
        Manual log of how chips moved each round.
      </Text>
    </CardHeader>
    <CardBody>
      {history.length === 0 ? (
        <Text color="whiteAlpha.700">No hands resolved yet.</Text>
      ) : (
        <List spacing={3}>
          {history.map((entry) => (
            <ListItem
              key={entry.id}
              border="1px solid"
              borderColor="whiteAlpha.100"
              borderRadius="md"
              p={3}
            >
              <HStack justify="space-between" align="start">
                <div>
                  <Text fontWeight="bold">
                    Round {entry.round} · Pot {entry.pot} chips
                  </Text>
                  <Text fontSize="sm" color="whiteAlpha.700">
                    Awarded {entry.pot} chips to {entry.winners.join(', ')}
                  </Text>
                </div>
                <Tag colorScheme="green" size="sm" variant="subtle">
                  {entry.timestamp}
                </Tag>
              </HStack>
            </ListItem>
          ))}
        </List>
      )}
    </CardBody>
  </Card>
)

export default RoundHistory
