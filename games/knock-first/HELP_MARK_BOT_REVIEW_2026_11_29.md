# Bots follow permitted calls for help — 29 November 2026

Root's native Pump defeat exposed a policy gap: a downed teammate could issue
legal help marks, yet bots only acquired rescue targets through direct visibility.
They already consumed handle marks, but ignored help marks. This patch changes
only target acquisition inside `advanceBots`; command rules and UI are untouched.

When no downed teammate is visible, the bot takes the newest unexpired help mark
whose public teammate status remains downed. It copies the **reported mark point**,
never an unseen current actor position, and bounds that memory by mark expiry.
Directly visible downed teammates retain priority. Existing danger avoidance,
held-action handling, carried-battery delivery and ordinary navigation retain
their order. Expiry, rescue and return invalidate the target. No distances,
revive duration, mark TTL, collision rules or visibility permissions change.

Executed regression evidence:

- Red before patch: an unseen downed human behind the H–T corner issues a real
  `applyCommand` help mark; the bot still has `botRescue=null`.
- Green after patch: the bot acquires that mark, moves over actual level floors
  through normal steering, then completes the real sustained two-second rescue.
  One rescue is recorded and the target clears afterward.
- Without the mark the hidden target is unknown. Two successive legal marks select
  the newest; later hidden crawling does not replace its reported point.
- Expired marks and returning teammates clear the target. A visible downed
  observation supersedes the old mark; an immediate permitted threat still causes
  avoidance rather than an unsafe hold.

Validation: 185 tests in 24 game test files PASS (one worker), platform TypeScript,
scoped ESLint and diff whitespace PASS.

These are deterministic core regressions, not a new browser match or balance
claim. No live SQLite, hidden state of root's match, browser, host or GPU was used.
Root owns the independent HUD/map and stale-notice fixes and will repeat native
acceptance after integration. Raw execution logs remain ignored in `.qa/art/`.
