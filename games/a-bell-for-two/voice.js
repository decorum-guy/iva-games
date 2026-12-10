import { asset } from "./asset.js";
import { lineKey } from "./voice-src/key.mjs";
import { available } from "./voice-src/available.js";

export function voiceURL(page, lang) {
  if ((lang !== "en" && lang !== "ru") || typeof page?.[lang] !== "string") return null;
  const key = lang + "/" + lineKey(page[lang]);
  return available.has(key) ? asset("voice/" + key + ".ogg") : null;
}
