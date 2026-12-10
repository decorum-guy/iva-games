import { describe, it, expect } from "vitest";
import { createInitialState } from "../../src/core";
import { adoptSnapshot } from "../../src/online/snapshots";
import type { Session, Snapshot } from "../../src/online/protocol";
const session: Session = {
  roomId: "room1",
  token: "credential",
  side: "white",
};
const snapshot = (revision: number): Snapshot => ({
  roomId: "room1",
  side: "white",
  revision,
  state: createInitialState(),
  players: { white: { name: "a" }, black: { name: "b" } },
  status: "playing",
});
describe("CHORUS response ordering", () => {
  it("ignores a delayed GET after the next command has committed", async () => {
    let current: Snapshot | null = snapshot(3);
    let release!: (s: Snapshot) => void;
    const pending = new Promise<Snapshot>((resolve) => {
      release = resolve;
    }).then((next) => {
      current = adoptSnapshot(current, next, session, session);
    });
    current = adoptSnapshot(current, snapshot(4), session, session);
    release(snapshot(3));
    await pending;
    expect(current?.revision).toBe(4);
  });
  it("ignores replies belonging to a previous room or credential", () => {
    const current = snapshot(10);
    expect(
      adoptSnapshot(current, snapshot(11), session, {
        ...session,
        roomId: "room2",
      }),
    ).toBe(current);
    expect(
      adoptSnapshot(current, snapshot(11), session, {
        ...session,
        token: "new-seat",
      }),
    ).toBe(current);
    expect(adoptSnapshot(current, snapshot(11), session, null)).toBe(current);
    expect(
      adoptSnapshot(
        current,
        { ...snapshot(11), side: "black" },
        session,
        session,
      ),
    ).toBe(current);
  });
  it("ignores duplicate and invalid snapshots", () => {
    const current = snapshot(3);
    expect(adoptSnapshot(current, snapshot(3), session, session)).toBe(current);
    expect(
      adoptSnapshot(
        current,
        {
          ...snapshot(4),
          state: {
            ...createInitialState(),
            history: [null],
          } as unknown as Snapshot["state"],
        },
        session,
        session,
      ),
    ).toBe(current);
    expect(
      adoptSnapshot(
        current,
        { ...snapshot(4), revision: NaN },
        session,
        session,
      ),
    ).toBe(current);
  });
});
