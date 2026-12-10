import { validateState } from "../core";
import type { GameState } from "../core";
import type { Language } from "./text";
import type { RoomCredentials } from "../online/protocol";
export interface Save {
  version: 1;
  state: GameState;
  mode: "bot" | "hotseat";
  level: number;
  history: GameState[];
}
export interface Preferences {
  lang: Language;
  view: "3d" | "2d";
  volume: number;
  level: number;
}
const key = "iva.wildcard.save.v1",
  prefsKey = "iva.wildcard.preferences.v1",
  roomKey = "iva.wildcard.room.v1";
export function readSave(): Save | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    return value?.version === 1 &&
      validateState(value.state) &&
      ["bot", "hotseat"].includes(value.mode) &&
      Number.isInteger(value.level) &&
      value.level >= 1 &&
      value.level <= 10
      ? {
          ...value,
          history: Array.isArray(value.history)
            ? value.history.filter(validateState).slice(-8)
            : [],
        }
      : null;
  } catch {
    return null;
  }
}
export function writeSave(save: Save): boolean {
  try {
    localStorage.setItem(
      key,
      JSON.stringify({ ...save, history: save.history.slice(-8) }),
    );
    return true;
  } catch {
    // Preserve the complete current game before sacrificing optional undo history.
    try {
      localStorage.setItem(key, JSON.stringify({ ...save, history: [] }));
      return true;
    } catch {
      return false;
    }
  }
}
export function readPreferences(): Preferences {
  try {
    const p = JSON.parse(localStorage.getItem(prefsKey) || "{}");
    return {
      lang: p.lang === "en" ? "en" : "ru",
      view: p.view === "2d" ? "2d" : "3d",
      volume:
        typeof p.volume === "number"
          ? Math.max(0, Math.min(0.8, p.volume))
          : 0.45,
      level:
        Number.isInteger(p.level) && p.level >= 1 && p.level <= 10
          ? p.level
          : 4,
    };
  } catch {
    return { lang: "ru", view: "3d", volume: 0.45, level: 4 };
  }
}
export function writePreferences(p: Preferences) {
  try {
    localStorage.setItem(prefsKey, JSON.stringify(p));
  } catch {
    /* Optional preferences. */
  }
}
export function readCredentials(): RoomCredentials | null {
  try {
    const v = JSON.parse(localStorage.getItem(roomKey) || "null");
    return typeof v?.roomId === "string" &&
      typeof v?.token === "string" &&
      ["white", "black"].includes(v.side)
      ? v
      : null;
  } catch {
    return null;
  }
}
export function writeCredentials(c: RoomCredentials | null) {
  try {
    if (c) localStorage.setItem(roomKey, JSON.stringify(c));
    else localStorage.removeItem(roomKey);
  } catch {
    /* Session remains in memory. */
  }
}
export function lastSessionIsOnline(): boolean {
  try {
    return (
      !!readCredentials() &&
      localStorage.getItem("iva.wildcard.last-session") !== "local"
    );
  } catch {
    return false;
  }
}
export function rememberSession(kind: "local" | "online") {
  try {
    localStorage.setItem("iva.wildcard.last-session", kind);
  } catch {
    /* Optional navigation memory. */
  }
}
