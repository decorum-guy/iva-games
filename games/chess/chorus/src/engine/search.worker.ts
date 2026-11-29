import { createSearchHandler } from "@chess-2/engine-sdk";
import { RULES_VERSION, validateState } from "../core";
import { ENGINE_VERSION, PRESETS, PRESET_VERSION, search } from "./search";
const handle = createSearchHandler({
  rulesVersion: RULES_VERSION,
  engineVersion: ENGINE_VERSION,
  presetVersion: PRESET_VERSION,
  getPreset: (id: number) => PRESETS.find((p) => p.id === id),
  decodeState: (value: unknown) => {
    if (!validateState(value)) throw new Error("Invalid state");
    return value;
  },
  search,
});
self.addEventListener("message", (event: MessageEvent<unknown>) => {
  const response = handle(event.data);
  if (response) self.postMessage(response);
});
