import { StrategyRuntime } from '@iva-games/session-kit/strategy-runtime';
import * as rules from './engine';

export function revelRuntime(path: string, auto = true) {
  return new StrategyRuntime(path, 'revel', 'Revel', rules, auto);
}
