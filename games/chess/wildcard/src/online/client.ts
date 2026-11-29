import type { Command } from "../core";
import type { RoomCredentials, RoomSnapshot } from "./protocol";
export function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}
async function request(
  path: string,
  token: string,
  body?: unknown,
): Promise<RoomSnapshot> {
  const response = await fetch("/api/wildcard/rooms" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok)
    throw new Error(
      response.status === 409
        ? "conflict"
        : response.status === 404
          ? "missing"
          : response.status === 401
            ? "session"
            : "network",
    );
  return response.json();
}
export const createRoom = (token: string, name = "") =>
  request("", token, { name });
export const joinRoom = (id: string, token: string, name = "") =>
  request("/" + encodeURIComponent(id) + "/join", token, { name });
export const readRoom = (credentials: RoomCredentials) =>
  request("/" + encodeURIComponent(credentials.roomId), credentials.token);
export const sendCommand = (
  credentials: RoomCredentials,
  revision: number,
  command: Command,
  commandId: string = crypto.randomUUID(),
) =>
  request(
    "/" + encodeURIComponent(credentials.roomId) + "/commands",
    credentials.token,
    { expectedRevision: revision, commandId, command },
  );
