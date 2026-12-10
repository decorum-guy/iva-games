import type { Action } from "../core";
import type { RoomSession, RoomSnapshot } from "./protocol";
const root = "/api/chimera/rooms";
export function makeToken() {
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
  const result = await fetch(root + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Authorization: "Bearer " + token,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!result.ok) { const data=await result.json().catch(()=>({})); throw new Error(typeof data.error==="string"?data.error:String(result.status)); }
  return result.json() as Promise<RoomSnapshot>;
}
export const createRoom = (name: string, token: string) =>
  request("", token, { name });
export const joinRoom = (id: string, name: string, token: string) =>
  request("/" + encodeURIComponent(id) + "/join", token, { name });
export const readRoom = (session: RoomSession) =>
  request("/" + encodeURIComponent(session.roomId), session.token);
export const sendCommand = (
  session: RoomSession,
  revision: number,
  command: Action,
  commandId = crypto.randomUUID(),
) =>
  request(
    "/" + encodeURIComponent(session.roomId) + "/commands",
    session.token,
    { commandId, expectedRevision: revision, command },
  );
