import type { Action } from "../core";
import type { Joined, Session, Snapshot } from "./protocol";
const base = "/api/chorus/rooms";
export function token() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}
export class RoomRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
    this.name = "RoomRequestError";
  }
}
async function request<T>(
  path: string,
  auth: string,
  body?: unknown,
): Promise<T> {
  const response = await fetch(base + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Authorization: "Bearer " + auth,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const detail: unknown = await response.json().catch(() => null);
    const code =
      detail &&
      typeof detail === "object" &&
      "error" in detail &&
      typeof detail.error === "string"
        ? detail.error
        : "connection";
    throw new RoomRequestError(response.status, code);
  }
  return response.json() as Promise<T>;
}
export const createRoom = (auth: string, name = "") =>
  request<Joined>("", auth, { name });
export const joinRoom = (roomId: string, auth: string, name = "") =>
  request<Joined>("/" + encodeURIComponent(roomId) + "/join", auth, { name });
export const readRoom = (s: Session) =>
  request<Snapshot>("/" + encodeURIComponent(s.roomId), s.token);
export const sendCommand = async (
  s: Session,
  revision: number,
  command: Action,
  commandId: string = crypto.randomUUID(),
) => {
  const submit = () =>
    request<Snapshot>(
      "/" + encodeURIComponent(s.roomId) + "/commands",
      s.token,
      { commandId, expectedRevision: revision, command },
    );
  try {
    return await submit();
  } catch (error) {
    // A transport failure may have lost the acknowledgement after commit.
    // Retry once using the identical id. Definitive HTTP rejection is final.
    if (error instanceof RoomRequestError) throw error;
    return submit();
  }
};
