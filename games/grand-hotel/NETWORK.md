# Grand Hotel — network and recovery contract

The game uses the existing platform accounts, room membership and `iva-live@1` gateway. It does not create a parallel account service or a second WebSocket route. `grand-hotel-wire@1` carries the game's personalized views through `/api/platform/v1/rooms/<roomId>/live` with ordinary same-origin HTTP-only account cookies.

## Authority and concurrency

The server runs a fixed 50 ms simulation step. Incoming controls contain a phase ID, movement, aim and two held buttons; neither position, score, health, participant identity nor client time is accepted. Inputs are sequenced within an ephemeral connection epoch. A replacement tab gets a fresh epoch and resets sequence/input. Old-tab disconnects cannot clear its successor. Inputs are neutralized after 350 ms in the engine and no later than 400 ms at the runtime boundary. The browser also clears held controls on blur/hidden state and sends at most 25 input frames per second.

Discrete commands include a unique action ID, expected revision and exact phase ID. An older revision **within the current phase** is legal: several guests may respond to the same snapshot. A future revision is rejected; a stale phase is rejected. The current game still validates ownership, cooldowns, remaining resources and phase-specific applicability. State and the immutable command receipt commit in one SQLite transaction. Retrying the identical ID/payload/revision returns the original receipt, including after restart and over either HTTP or WebSocket. Changing a previously committed command under its ID fails. The client retains IDs across reconnects and never applies a late receipt over a newer phase.

## Storage and lifecycle

`grand-hotel.sqlite` lives beside the configured platform runtime database in the existing persistent volume. Its tables are prefixed `hotel_`; existing platform/District databases are untouched. The current backup and restore scripts enumerate all `.sqlite` files in that volume. Checkpoints are written every second and at phase changes, commands, disconnect and graceful close. A process crash can lose at most the since-checkpoint continuous simulation; an acknowledged discrete command is already durable. No wall time is fast-forwarded after restart. A room with no live human connection pauses; individual disconnected players stay in their original seats and their controls stop. Reconnecting uses the same frozen participant identity.

There is no hidden takeover by a bot. Bots are explicit room participants, have no login/friend identity and receive only their own game information. Easy/normal/hard use identical rules and resources, with bounded reaction delays and different aiming errors. At most one delayed discrete bot action is pending per seat; phase changes discard it. Continuous bot controls refresh frequently enough to remain subject to the same stale-input stop.

## Private information

The engine never returns its random seed, delayed bot decisions or full secret store. Briefings expose no puzzle answers or future cues. Second Take hides other players' answer lists; Prompter exposes only the viewer's private cue until relayed; Ballet hides unexecuted opponents' plans; Silent Cinema exposes the author's own prompt and only their assigned film during guessing. Shared screenings reveal the completed films after guessing closes.

## Verification scope

- `src/runtime.test.ts`: real SQLite creation, conflicting starts, immutable receipts, same-phase concurrency, stale/future revision rejection, ownership, epoch replacement, malformed/expired controls, paused reconnect and cold reopen.
- `src/client/connection.test.ts`: explicit browser-transport double for throttling, reconnect ID retention, late receipts and tab takeover. These are unit tests, not browser gameplay.
- `apps/platform/tests/grand-hotel.test.ts`: real HTTP listener, platform accounts/rooms, WebSocket peers and SQLite. Independent personalized snapshots, concurrent actions, cross-transport retry, outsider denial, replacement tab and consistent final results. The complete result test advances a deterministic simulation clock; it is not a real-time human playtest.
- `src/engine.test.ts`: variable round counts, normalized/tied scores, cooperative separation, readiness, input/phase boundaries, RNG privacy, distinct bot settings and complete 32-round programmes with two and six seats under a simulated clock.

Browser acceptance, visual/audio inspection and production delivery remain separate checks owned by the main executor.
