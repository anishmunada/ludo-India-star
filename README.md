# Ludo India Star

An original, mobile-first online Ludo game. React + Vite client, Node.js + Express + Socket.IO server, JSON-file or MongoDB persistence. All game rules run on the server; clients only send "roll" and "move token N".

Coins are virtual and earned by playing. There is no real-money play and no purchases.

## What's included

| Area | Where |
|---|---|
| Rules engine (pure, tested) | `server/src/engine.js` |
| Rooms, matchmaking, reconnection, bots, timers | `server/src/rooms.js` |
| Socket.IO API, auth, rate limiting | `server/src/index.js` |
| Accounts, shop, daily reward, badges, levels | `server/src/users.js` |
| Game settlement (coins, XP, stats, history) | `server/src/rewards.js` |
| Storage (JSON file or MongoDB) | `server/src/store.js` |
| React app | `client/src` |
| Tests | `server/test` |

## Game modes

- **2 / 3 / 4 players (pass & play):** one device, every seat controlled by the host. Tested server-side like any other game.
- **Play with computer:** you vs 1–3 server-side bots.
- **Online multiplayer:** pick 2, 3 or 4; the server pairs real players from a queue.
- **Private room / Play with friends:** 5-letter room code, invite link (`/?room=CODE`), Web Share / WhatsApp. Host starts once 2+ players have joined.

## Rules implemented

- Roll a 6 to leave the yard. A 6, a capture, or reaching home gives another roll.
- Three sixes in a row forfeit the turn.
- Exact roll needed to reach home. If nothing can move, the turn passes automatically.
- Cutting: landing on a lone or stacked opponent on a non-safe cell sends those tokens back to the yard.
- Safe cells: the four start cells and the four star cells. No cutting on them.
- Finish order is ranked. The game ends when one player is left.
- 2 players sit opposite each other (red/yellow); 3 and 4 players use consecutive seats.

## Anti-cheat and networking

- Dice use `crypto.randomInt`, rolled on the server. The client can't choose a value.
- Every `game:roll` and `game:move` is checked: right player, right phase, token in the server's legal-move list.
- One live session per account; a second login replaces the first.
- Flood protection: 40 events/second/socket. Names are sanitised.
- Disconnects: the seat stays reserved. The server auto-plays for an absent player after about 1–2 s and the player can return at any time (the client re-authenticates on every reconnect and receives the full state). In pass-and-play and computer games the game pauses until the player returns.
- Turn timer (online and private rooms): 30 s. After 3 consecutive timeouts the seat is handed to a bot permanently.
- Leaving mid-game hands your seat to a bot. Idle rooms with nobody connected are removed after 10 minutes.

## Database structure

JSON-file store (default) keeps `{ users: {id: User}, games: Game[] }`. MongoDB uses two collections with the same documents.

```
users {
  id, tokenHash (sha256 of the secret kept in the browser), name, avatar, theme,
  coins, xp, streak, lastDaily (YYYY-MM-DD, UTC), inventory[], badges[],
  stats { played, won, captures, tokensHome }, createdAt
}
games {
  id, endedAt, mode, size, durationSec, moves, userIds[], winner,
  players[ { name, avatar, color, rank, isBot, userId } ]
}
```
MongoDB indexes are created automatically: `users.id` (unique), `users.tokenHash`, `users.stats.won + xp`, `games.userIds + endedAt`.

Accounts are guest accounts: the server issues a random secret on first visit, stored in `localStorage`. Clearing browser data loses the account. Email or Google sign-in would slot into `auth` in `server/src/index.js`.

## Rewards

| Event | Coins | XP |
|---|---|---|
| Daily login (7-day cycle) | 50, 75, 100, 150, 200, 300, 500 | – |
| Online/private win | 80 (2p) / 100 (3p) / 120 (4p) | 50 |
| Other ranks | down to 10 | 15–25 |
| Win vs computer | 30 (5 if you lose) | 30 (10) |
| Level up | 50 × new level | – |
| Badge | 25 | – |
| Pass & play | none | – |

Level = 1 + floor(sqrt(xp / 60)). The shop sells avatars and board themes for coins.

## Run it locally

Requires Node 18+.

```bash
npm run setup          # installs server + client dependencies
npm run dev:server     # terminal 1 → http://localhost:4000
npm run dev:client     # terminal 2 → http://localhost:5173  (proxies /socket.io to :4000)
```

Open `http://localhost:5173` on your computer. To test on an Android phone on the same Wi-Fi, open `http://<your-computer-LAN-IP>:5173` (Vite prints it). Open a second tab in a private window to play against yourself online.

## Production build

```bash
npm run setup && npm run build
PORT=4000 npm start    # the server also serves client/dist
```

### Docker

```bash
docker build -t ludo-india-star .
docker run -p 4000:4000 -v ludo-data:/data ludo-india-star
```

### Hosting on Render / Railway / Fly.io

1. Push the repo to GitHub and create a **Web Service** from it. WebSockets are supported on all three.
2. Easiest: use the Dockerfile. Without Docker: build command `npm run setup && npm run build`, start command `npm start`.
3. Persistence: either attach a persistent disk and set `DATA_FILE=/data/db.json`, or create a free MongoDB Atlas cluster and set `MONGODB_URI`. Without one of these, accounts reset on every deploy.
4. Run **one instance only**. Rooms live in server memory. To scale beyond one instance, add the Socket.IO Redis adapter and move room state into Redis.
5. Serve over HTTPS (all of the above do by default). Browsers require this for installing to the home screen.

Splitting hosting (e.g. client on Netlify/Vercel, server elsewhere): build the client with `VITE_SERVER_URL=https://your-api` and set `CORS_ORIGIN=https://your-site` on the server.

## Testing

```bash
npm test
```

- `engine.test.js`: yard exit, three sixes, capture, safe cells, exact home roll, illegal input, ranking, geometry, and 1000 random bot games checked for termination and valid state.
- `rooms.test.js`: complete pass-and-play game, private room lifecycle (join, full room, host-only start, wrong-turn rejection, rewards, rematch), server auto-play for a disconnected player and reconnection, quick-match pairing, daily reward and shop rules.

### Manual multiplayer checklist

1. Window A: Private room → note the code. Window B (private window): Join with the code. Host starts.
2. Roll and move in each window on its own turn. The other window should animate the same dice and moves.
3. Try rolling on the opponent's turn. Nothing happens and a message appears.
4. Disconnect: turn Wi-Fi off in B for 5 s during B's turn. The banner appears, the server plays for B, then B returns to the live game.
5. Close B's tab, reopen the site: it drops straight back into the game.
6. Win a game: coins, XP, level and badges update; the game appears under History and the Leaderboard.

## Known limits

- Guest accounts only (see above).
- Single server instance (see Hosting).
- Sounds and music are synthesised in the browser, so they are simple by design. Swap in your own audio in `client/src/sound.js`.
- The PWA manifest uses an SVG icon. For a polished Android install prompt, add 192/512 px PNG icons.
