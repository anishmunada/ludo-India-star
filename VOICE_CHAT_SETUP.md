# Voice Chat setup

This update adds room-only, browser-to-browser audio chat using WebRTC and Socket.IO signaling.

## Run locally
1. Keep the project server running with `npm run dev:server`.
2. In a second terminal, run `npm run dev:client`.
3. Open the Vite URL shown in the terminal (for example `http://localhost:5175/`) in two browser windows.
4. Join the same online private room in both windows.
5. Click the microphone icon in the game header in both windows and allow microphone access.
6. Use the microphone button to leave voice chat and the speaker button to mute/unmute your microphone.

## Notes
- Voice chat is available in online private/friends rooms, not local pass-and-play or computer games.
- `localhost` is treated as a secure context by modern browsers. A deployed site must use HTTPS for microphone access.
- This build uses public STUN servers. Some restrictive networks may require a TURN relay server for reliable audio connectivity.
- Do not use speaker volume too high; headphones help prevent echo.
