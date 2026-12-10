# Authoritative chess variant rooms

WILDCARD, CHORUS, CHIMERA, SIGNAL, VEIL, TWO-FACED, DOUBLES and BORROWED STRIKE use separate HTTP namespaces and SQLite files. The shared gateway delegates decisions to each exported pure game core. Existing chess guest cookies, WebSockets, platform accounts and save formats are unchanged.

## Browser contract

- `POST /api/{game}/rooms`, JSON `{name?: string}`, creates white's room. Response 201 is the snapshot plus `token`.
- `POST /api/{game}/rooms/{roomId}/join`, JSON `{name?: string}`, claims black and starts play. Response 200 is black's snapshot plus `token`.
- `GET /api/{game}/rooms/{roomId}` returns a private snapshot for the Bearer credential.
- `POST /api/{game}/rooms/{roomId}/commands`, JSON `{commandId, expectedRevision, command}`, applies a complete game command and returns a snapshot plus `ack: {commandId, revision}`.
- `GET /api/{game}/health` exposes protocol `{game}-online-v1` and rules version `{game}-v1`.

A snapshot has `roomId`, `game`, `protocol`, `rulesVersion`, `side`, `revision`, `status` (`waiting`/`playing`/`finished`), `players: {white: {name}, black: {name}|null}`, `state`, and `legalActions`. Actions appear only for the acting authorized side in a playing room. WILDCARD `state` is its explicit `PlayerView`, never its authoritative state. The player's own hand and public counts/discards are visible; the opponent's hand, both deck orders, repetition map and random generation inputs stay server-side. There is no spectator endpoint.

Credentials go only in `Authorization: Bearer TOKEN`. Neither query parameters nor the room link authenticate a player. The room ID is an unguessable invitation; the first successful join claims black. Poll once per second while visible and resume from the durable room credential after reload. Disconnect does not resign or hand control to the opponent. A new room preserves the previous result. VEIL, TWO-FACED, DOUBLES and BORROWED STRIKE also support a rematch in the same room: after the result, both seats send `{kind: "rematch"}`. Once both votes arrive, the server starts a fresh game and retains the seats and revision sequence. Both players can vote against the same result revision.

For retryable setup, generate a 32-byte base64url token with browser crypto, persist it before the POST, and send it in Authorization on create/join. The server accepts this optional credential and hashes it; retrying with it returns the already-created room/seat. If omitted, the server generates and returns a cryptographically random token. Save that credential before navigating to the board. Never reuse one token for multiple rooms.

Keep the same command ID and body across retries. An exact retry returns its original ACK alongside the **current** authorized snapshot, so the browser must use snapshot.revision for new commands and must not roll back to ACK.revision. A changed payload or another seat reusing the ID gets `commandConflict`. Stale revisions get `staleRevision` and require GET before a new choice. All receipts and state changes commit in one immediate SQLite transaction. `commandId` is 16–80 URL-safe characters (a UUID is suitable).

## Security and delivery

DOUBLES draws six public pairs at room creation and after both rematch votes. The server samples each index with unbiased `crypto.randomInt` and persists the actual initial and live pairs for both seats. Reconnecting and replaying an accepted command keep that draw.

Online WILDCARD decks are independently shuffled with cryptographic, unbiased `crypto.randomInt` draws. The core’s deterministic 32-bit PRNG remains for reproducible simulations; no small secret seed determines an online deck. Only token hashes enter SQLite. Origin checks apply to every POST, request bodies are bounded to 16 KiB, command depth/size is bounded before canonical comparison, and rate limits bound create/join/poll abuse. Room metadata identifies its game/version; opening another game's database fails closed. A graceful stop keeps every store open until accepted HTTP requests and their receipts drain. Inactive rooms expire without manufacturing a winner. No endpoint accepts client state, editor positions, a seed, or a claimed player side.

The game registry lists each database environment variable, including `ECHO_DATABASE_PATH` and `TWO_FACED_DATABASE_PATH`. Defaults are isolated suffixes of the existing database path; the deployment supplies explicit `/data/{game}.sqlite` paths. Transport health uses `{game}-v1`; game-internal save tags remain the core's existing version strings (for example `signal@1`).

Validation: `npx vitest run --project server variantOnlineHttp.test.ts` exercises two independent HTTP credentials against the registered variant cores, privacy, rejected actions, atomic races and retries, setup recovery, SQLite restart, expiry, cross-game identity and graceful shutdown. This is HTTP/core evidence; it does not replace browser UI or human playtesting.

## Browser regression

Build the combined client and server, then run `npx playwright test --config apps/server/playwright.variants.config.ts`. Its launcher uses a fresh temporary database directory, the real built server on 127.0.0.1:5291 and the composed `dist` tree; shutdown removes those test databases. `VARIANT_E2E_BASE_URL` can instead target an already running isolated preview. The test creates independent desktop and 390px browser contexts for each game, opens the invitation through the UI, makes three moves, reloads, disconnects/reconnects, negotiates a draw from the nonacting seat and starts a new online room. This suite deliberately disables WebGL to test the 2D/network path without competing with each game's separate 3D acceptance. No screenshots, video or trace are published.
