import { afterEach, describe, expect, it, vi } from "vitest";
import { RoomRequestError, sendCommand } from "../../src/online/client";
const session = {
  roomId: "room1",
  token: "credential",
  side: "white" as const,
};
afterEach(() => vi.unstubAllGlobals());
describe("CHORUS command transport", () => {
  it("replays a lost acknowledgement once with the same command id", async () => {
    const fetch = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("lost acknowledgement"))
      .mockResolvedValueOnce(new Response(JSON.stringify({ revision: 4 })));
    vi.stubGlobal("fetch", fetch);
    const result = await sendCommand(session, 3, { kind: "resign" }, "same-id");
    expect(result.revision).toBe(4);
    expect(fetch).toHaveBeenCalledTimes(2);
    const first = JSON.parse(fetch.mock.calls[0][1].body);
    const retry = JSON.parse(fetch.mock.calls[1][1].body);
    expect(retry).toEqual(first);
    expect(retry.commandId).toBe("same-id");
  });
  it("does not retry a definitive stale revision rejection", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ error: "staleRevision" }), {
          status: 409,
        }),
      );
    vi.stubGlobal("fetch", fetch);
    await expect(
      sendCommand(session, 3, { kind: "resign" }, "stale"),
    ).rejects.toMatchObject({ status: 409, code: "staleRevision" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("bounds an unavailable transport to two attempts", async () => {
    const fetch = vi.fn().mockRejectedValue(new TypeError("offline"));
    vi.stubGlobal("fetch", fetch);
    await expect(
      sendCommand(session, 3, { kind: "resign" }, "offline"),
    ).rejects.not.toBeInstanceOf(RoomRequestError);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
