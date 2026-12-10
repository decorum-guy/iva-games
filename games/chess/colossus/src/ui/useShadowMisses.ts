import { useEffect, useState } from 'react';
import type { BattleFeedback } from './battleFeedback';

export function useShadowMisses(feedback: BattleFeedback | null, reduced: boolean) {
  const [wave, setWave] = useState<BattleFeedback | null>(null);
  useEffect(() => {
    if (feedback?.shadowMisses.length) setWave(feedback);
  }, [feedback]);
  useEffect(() => {
    if (!wave) return;
    const timer = window.setTimeout(() => setWave(null), reduced ? 260 : 940);
    return () => window.clearTimeout(timer);
  }, [wave, reduced]);
  return wave;
}
