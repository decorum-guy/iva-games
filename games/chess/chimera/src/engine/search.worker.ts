import { chooseAction } from "./search";
import type { State } from "../core";
self.onmessage = (
  event: MessageEvent<{ id: string; state: State; level: number }>,
) => {
  const { id, state, level } = event.data;
  try {
    self.postMessage({ id, result: chooseAction(state, level) });
  } catch {
    self.postMessage({ id, error: true });
  }
};
