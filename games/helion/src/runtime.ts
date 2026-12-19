import { StrategyRuntime } from '@iva-games/session-kit/strategy-runtime';
import * as rules from './engine';

export function helionRuntime(path: string, auto = true) {
  return new StrategyRuntime(path, 'helion', 'Helion', rules, auto);
}
