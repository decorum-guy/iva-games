import { chooseAction } from "./search";
import type { PlayerView } from "../core";
self.onmessage = (
  event: MessageEvent<{
    id: number;
    view: PlayerView;
    level: number;
    seed: number;
  }>,
) => {
  const { id, view, level, seed } = event.data;
  try {
    self.postMessage({ id, ...chooseAction(view, level, seed) });
  } catch {
    self.postMessage({ id, action: view.legalActions[0] ?? null, error: true });
  }
};
