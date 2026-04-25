# Number Difference Discord Bot

Two users each submit a number 1–1000 via `/setnumber`. The bot shows the
**circular difference** — the shortest path around the 1–1000 ring.

Examples:
- `999` and `2`  → difference is **3** (wraps: 999→1000→1→2)
- `400` and `600` → difference is **200** (direct)
- `1` and `1000`  → difference is **1** (adjacent on the ring)

---

## Setup

### 1. Create a Discord application
1. Go to https://discord.com/developers/applications
2. Click **New Application**, give it a name
3. Go to **Bot** → **Add Bot**
4. Under **Token**, click **Reset Token** and copy it
5. Enable **Server Members Intent** and **Message Content Intent** if needed
6. Go to **OAuth2 → URL Generator**, select `bot` + `applications.commands`,
   then tick **Send Messages** and **Use Slash Commands**
7. Open the generated URL to invite the bot to your server

### 2. Get your IDs
- **Application ID**: shown on the General Information page
- **Guild (Server) ID**: right-click your server icon → Copy Server ID  
  (you may need Developer Mode on: User Settings → Advanced → Developer Mode)

### 3. Install and run
```bash
npm install
DISCORD_TOKEN=your_token CLIENT_ID=your_app_id GUILD_ID=your_server_id node index.js
```

Or create a `.env` file and use a package like `dotenv`:
```
DISCORD_TOKEN=...
CLIENT_ID=...
GUILD_ID=...
```

---

## Usage

1. Any user runs `/setnumber value:500` — bot confirms and waits
2. A **different** user runs `/setnumber value:750` — bot posts the result

The bot resets after each round so you can play again immediately.
