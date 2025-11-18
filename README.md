# Texas Hold’em Chip Simulator

Host live cards at your table and let this web app automate the bankroll: rooms generate a 4‑digit code, Firebase sync keeps every device on the same page, chips fly across a virtual round table with Framer Motion, and you can even “regret” the last thrown chip by tapping a player’s stack.

Poker logic is intentionally excluded—only the buy-in, betting, pot, and payout mechanics are simulated.

## Highlights
- **Host auto-join** – When the host creates a room they are seated immediately; no double form entry.
- **Firebase-backed rooms** – Room state (players, pot, bets, history) persists in Firestore so any device can join by typing the 4-digit code.
- **Split lobby + table views** – The `/` route handles room creation/joining. Once the host starts, everyone can jump to `/table/:roomCode` to see a felt table layout.
- **Chip physics + regret** – Adding chips animates a throw from the player’s seat into the pot. Tap a seat’s chip stack to pull back the most recent chip that player contributed.
- **Color-coded denominations** – Standard casino colors (1/5/25/100/500/1000) with USD equivalents for quick conversions.
- **Round resolution + history** – Select single/multiple winners, auto-split pots (ties supported), and maintain a running log for accountability.

## Tech Stack
- [Vite](https://vitejs.dev/) + React + TypeScript
- [React Router](https://reactrouter.com/) for the lobby/table split
- [Chakra UI](https://chakra-ui.com/) for layout/components
- [Framer Motion](https://www.framer.com/motion/) for the chip throw animations
- [Firebase Firestore](https://firebase.google.com/products/firestore) for realtime multi-device sync

Source lives in `client/`.

## Firebase Configuration
Create a Firebase project (no auth needed) and enable Firestore in *Native* mode. Add a web app and copy its config into `client/.env.local`:

```bash
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

Restart `npm run dev` after changing environment variables.

## Local Development

```bash
cd client
npm install
npm run dev            # http://localhost:5173
```

### Testing Production Build Locally

```bash
cd client
npm run build          # type-check + Vite production bundle
npm run preview        # serve client/dist
```

## Deploying to Vercel
1. Push this repo to GitHub/GitLab/Bitbucket.
2. In Vercel, “Add New Project” → import the repo.
3. Framework preset: `Vite`.
4. Build command: `npm run build`.
5. Output directory: `client/dist`.
6. Root directory: `client`.
7. Configure the same `VITE_FIREBASE_*` env vars inside Vercel → Project Settings → Environment Variables.
8. Deploy. Every push triggers a fresh build.

## How Gameplay Works
1. **Create a room** – Host enters their display name, sets the buy-in + USD per chip, and hits *Create Room*. The host is added to the player list automatically and receives a 4-digit code to share.
2. **Players join** – Anyone on any device opens the lobby, types the room code + their name, and Firestore syncs their stack instantly.
3. **Start + jump to the table** – When at least two players are seated, the host taps *Start Game*, which navigates everyone to `/table/:code`. Seats ring the felt according to join order.
4. **Betting** – Select a seat, tap colored chips (or *All In*) to fire chips into the pot. A Framer Motion chip animates from the seat to center for every bet.
5. **Regret a chip** – Mistake? Tap the seat’s chip button to yank back the most recent chip that player contributed. The chip animates from the pot back to the seat.
6. **Resolve rounds** – With real cards at the table, press *Resolve Round*, pick one or multiple winners (ties OK), and the pot auto-splits. History updates so you can audit payouts later.

Only the host (or whoever owns the current browser session that created the room) can move chips, undo throws, reset bets, or resolve rounds. Other devices stay in perfect sync for transparency.

## Firestore Data Model
Firestore is set up with the default database (named `(default)`) and the following logical structure. All documents carry a `status` field whose value is either `inactive` (new room waiting for host to start) or `active` (table live and open for additional players):

```
rooms (collection)
│
├─ {roomCode} (document)
│   ├─ lobbyRoomId: string          # 4-digit room code shared in the lobby
│   ├─ status: "inactive" | "active"# inactive = setup only, active = players may join + play
│   ├─ hostId: string               # playerId of the host
│   ├─ buyIn: number                # starting stack (chips)
│   ├─ chipValue: number            # USD per chip
│   ├─ pot: number                  # live pot (chips)
│   ├─ roundNumber: number          # increments after every resolved hand
│   ├─ createdAt / updatedAt: ts
│   └─ meta... (table theme, etc.)
│
├─ players (sub-collection under each room)
│     └─ {playerId}
│          ├─ name: string
│          ├─ seatIndex: number
│          ├─ stack: number
│          ├─ currentBet: number
│          ├─ isAllIn: boolean
│          ├─ joinedAt: ts
│          └─ ownerDeviceId: string (optional for permissions)
│
├─ rounds (sub-collection under each room)
│     └─ {roundId}
│          ├─ roundNumber: number
│          ├─ status: "open" | "resolved"
│          ├─ totalPot: number
│          ├─ winners: PlayerRef[]          # playerIds who won
│          ├─ settledAt: ts
│          └─ summary:
│                └─ { playerId, totalBet, netChange }
│
└─ rounds/{roundId}/bets (sub-collection)
        └─ {betId}
             ├─ playerId: string
             ├─ amount: number
             ├─ action: "bet" | "allIn" | "revert" | "resolve"
             ├─ sequence: number           # order of actions within the round
             └─ createdAt: ts
```

- **Lobby join rules** – Clients query `rooms/{code}` and only allow joining when `status === "active"`. This matches the requirement that an *active* room remains open to additional players; an inactive one is host-only until they toggle it live.
- **Per-round audit** – Each `rounds/{roundId}` doc captures who won and the per-player totals, while the nested `bets` collection stores the chronological sequence (player A bet X, player B bet Y, etc.). After the host resolves the round, `round.summary` is populated so the UI can display chip deltas without scanning every action.
- **Room-level snapshots** – For quick rendering, the main room document can keep denormalized arrays such as the current `players` or a rolling `history` list, but Firestore remains the source of truth for high-fidelity logs (rounds + bets).

## Project Structure
```
texas_holdem/
├── README.md
└── client/
    ├── src/App.tsx              # Router wiring lobby/table routes
    ├── src/pages/Lobby.tsx      # Lobby setup + Firebase-backed player list
    ├── src/pages/Table.tsx      # Round-table visualizer + chip animations
    ├── src/services/roomService.ts
    ├── src/hooks/useRoom.ts
    ├── src/constants/chips.ts
    ├── src/utils/storage.ts
    ├── src/components/RoundHistory.tsx
    ├── src/theme.ts             # Chakra theme overrides
    └── ...
```

Future ideas: wire in Firebase Authentication for role-based access, stream chip activity to Cloud Functions for audit logs, or connect a full poker logic engine. The current structure keeps those options open. 
