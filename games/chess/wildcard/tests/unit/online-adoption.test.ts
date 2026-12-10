import { expect, it } from "vitest";
import { createInitialState, projectState } from "../../src/core";
import { adoptRoomSnapshot } from "../../src/online/client";
import type { RoomCredentials, RoomSnapshot } from "../../src/online/protocol";
const credentials: RoomCredentials = {
  roomId: "table-one",
  token: "seat-secret",
  side: "white",
};
const snapshot = (revision: number): RoomSnapshot => ({
  roomId: credentials.roomId,
  side: "white",
  revision,
  state: projectState(createInitialState(revision), "white"),
  players: { white: { name: "A" }, black: { name: "B" } },
  status: "playing",
});
it("a delayed GET cannot roll back an acknowledged move or reveal the previous hand", async () => {
  let current: RoomSnapshot | null = snapshot(1);
  let finishGet!: (value: RoomSnapshot) => void;
  const delayedGet = new Promise<RoomSnapshot>(
    (resolve) => (finishGet = resolve),
  ).then((next) => {
    current = adoptRoomSnapshot(current, next, credentials, credentials);
  });
  const accepted = snapshot(2);
  accepted.state.outcome = { winner: "white", reason: "checkmate" };
  accepted.status = "finished";
  current = adoptRoomSnapshot(current, accepted, credentials, credentials);
  finishGet(snapshot(1));
  await delayedGet;
  expect(current).toBe(accepted);
  expect(current?.state.outcome?.reason).toBe("checkmate");
});
it("ignores previous-room and previous-seat responses even with a greater revision", () => {
  const current = snapshot(8),
    other = { ...credentials, roomId: "table-two" };
  expect(
    adoptRoomSnapshot(
      current,
      { ...snapshot(9), roomId: "table-two" },
      credentials,
      other,
    ),
  ).toBe(current);
  expect(
    adoptRoomSnapshot(current, snapshot(20), credentials, {
      ...credentials,
      token: "old-seat",
    }),
  ).toBe(current);
  expect(
    adoptRoomSnapshot(
      current,
      { ...snapshot(20), side: "black" },
      credentials,
      credentials,
    ),
  ).toBe(current);
});
