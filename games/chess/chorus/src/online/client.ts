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
  if (!response.ok)
    throw new Error(
      response.status === 404
        ? "room-missing"
        : response.status === 409
          ? "room-conflict"
          : "connection",
    );
  return response.json() as Promise<T>;
}
export const createRoom = (auth: string, name = "") =>
  request<Joined>("", auth, { name });
export const joinRoom = (roomId: string, auth: string, name = "") =>
  request<Joined>("/" + encodeURIComponent(roomId) + "/join", auth, { name });
export const readRoom = (s: Session) =>
  request<Snapshot>("/" + encodeURIComponent(s.roomId), s.token);
export const sendCommand = (
  s: Session,
  revision: number,
  command: Action,
  commandId = crypto.randomUUID(),
) =>
  request<Snapshot>("/" + encodeURIComponent(s.roomId) + "/commands", s.token, {
    commandId,
    expectedRevision: revision,
    command,
  });
