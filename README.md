# Decorate the Tree Together
Node WebSocket server (`server.js`) + single-file canvas client (`public/index.html`). Rooms live in memory and expire after 24h.

## Run locally
    npm install
    npm start        # http://localhost:3000  (open in two tabs to test)

## Deploy free (one service, easiest)
1. Push this folder to a GitHub repo.
2. Render.com > New > Web Service > pick the repo.
3. Build command: `npm install`  Start command: `npm start`  Instance: Free.
4. Open the `https://<name>.onrender.com` URL. Share links look like `/?room=ABCDE`.
Render's free tier sleeps after 15 min idle, so the first visit takes ~30s to wake. Railway works with the same two commands.
Note: rooms are stored in memory, so a server restart clears them (use one instance only).
