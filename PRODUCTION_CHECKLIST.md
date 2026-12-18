# Production hardening checklist

This repository is a playable multiplayer foundation, not a security-audited commercial launch.

Before opening public registration:
- Serve the site and Socket.IO over HTTPS/WSS.
- Set `MONGODB_URI` to a private database and restrict network access; otherwise mount a persistent disk for `DATA_FILE`.
- Keep secrets in the hosting provider's environment settings; never commit `.env`.
- Use one server instance. Rooms and matchmaking are currently in process memory; horizontal scaling needs shared room state and a Socket.IO Redis adapter.
- Add account recovery / verified identity if guest-only accounts are not sufficient.
- Add monitoring, backups, abuse reporting, operational alerts, and load tests.
- Review the rules against the exact regional/classic Ludo variant you intend to ship.
- Configure explicit allowed origins with `CORS_ORIGIN` when the client is hosted separately.

Current identity is anonymous guest-token authentication. Clearing browser storage loses the guest account. Virtual coins have no cash value and the game has no real-money gambling.
