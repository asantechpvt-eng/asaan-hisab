# Asaan Hisab Chat Server

The one online feature of Asaan Hisab: find friends by phone number,
send a friend request, and chat **only after the other side accepts**.
Everything else in the app stays offline and encrypted on the phone.

Free and light: Node builtins only (no npm packages), one JSON data
file, runs on the owner's own VPS. No paid service anywhere.

## How it works

- **Register**: phone number + display name (+ optional device public
  key, stored for a future encryption upgrade). The server gives the
  phone a secret token; only its SHA-256 hash is kept on the server.
- **Find**: by exact phone number, or by matching saved contacts —
  the app hashes each contact number (SHA-256) on the phone and the
  server only ever sees hashes, never the contact list.
- **Requests**: send / accept / decline / cancel. Chat opens only
  after accept — the server itself refuses messages before that (403).
- **Messages**: text, plus a special "khata reminder" card type.
  Status: sent → delivered (other side fetched it) → read (thread
  opened). Delete-for-everyone is supported; delete-for-me is local.
- **Block / unblock / unfriend**: blocked users cannot message or
  send requests. Unfriending stops chat both ways.
- **Polling**: the app asks the server every few seconds while chat
  is open. No WebSocket — deliberately light for v1.

## Honest limits (v1)

- **No SMS code.** There is no free SMS, so a phone number is
  *claimed*, not SMS-verified. The consent control is the friend
  request: nobody can chat with you until you accept them. If a
  number is already registered, registering again returns 409 —
  the number belongs to the first phone that claimed it.
- **Not end-to-end encrypted.** Messages pass through this server
  over HTTPS (Caddy). The app says this plainly. The stored device
  public key leaves the door open for E2E later.
- **Retention**: messages are deleted 30 days after sending, or 7
  days after being read — whichever comes first (hourly sweep).
- **No profile photos, no typing indicator** in v1 — kept light on
  purpose. Text only.

## Deploy (owner/parent does this on the VPS)

Option A — Docker (recommended):

```bash
cd server/chat-server
docker compose up -d --build
curl http://127.0.0.1:8787/health
```

Option B — plain Node + systemd:

```bash
mkdir -p /opt/asaan-hisab-chat
cp server.mjs package.json /opt/asaan-hisab-chat/
cp asaan-hisab-chat.service /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now asaan-hisab-chat
curl http://127.0.0.1:8787/health
```

Then:

1. Point a DNS name (e.g. `chat.asanaipos.com`) at the VPS.
2. Add the block from `Caddyfile.snippet` to the Caddyfile and reload
   Caddy (free HTTPS certificate).
3. In the app, set `CHAT_SERVER_URL` in `src/lib/chat.ts` to
   `https://chat.asanaipos.com` and ship a new app build.

Until step 3, the app shows "Chat is not ready yet" — it never
pretends chat works without the server.

## Data file

`data.json` holds users (hashed tokens only), requests and messages.
Back it up like any small file. Deleting it resets chat for everyone.
