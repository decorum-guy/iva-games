import { expect, it } from "vitest";
import { createGame } from "../src/core";
import { adoptSnapshot } from "../src/online/snapshot";
import type { RoomSnapshot } from "../src/online/protocol";
function snapshot(roomId: string, revision: number): RoomSnapshot {
  return {
    roomId,
    revision,
    state: createGame(),
    side: "white",
    status: "playing",
    players: { white: { name: "A" }, black: { name: "B" } },
  };
}
it("drops a delayed GET after a newer command, retaining the newer board and result", async () => {
  let current: RoomSnapshot | null = snapshot("active", 2);
  let release!: (value: RoomSnapshot) => void;
  const delayed = new Promise<RoomSnapshot>((resolve) => {
    release = resolve;
  });
  const request = delayed.then((value) => {
    current = adoptSnapshot(current, value, "active");
  });
  const command = snapshot("active", 3);
  command.state.result = { winner: "white", reason: "checkmate" };
  current = adoptSnapshot(current, command, "active");
  release(snapshot("active", 2));
  await request;
  expect(current).toBe(command);
  expect(current!.state.result?.winner).toBe("white");
});
it("ignores late command and poll responses from a departed room", () => {
  const next = snapshot("new-room", 0);
  expect(adoptSnapshot(next, snapshot("old-room", 90), "new-room")).toBe(next);
  expect(adoptSnapshot(null, snapshot("old-room", 90), null)).toBe(null);
  expect(adoptSnapshot(next, snapshot("new-room", 0), "new-room")).toBe(next);
});
