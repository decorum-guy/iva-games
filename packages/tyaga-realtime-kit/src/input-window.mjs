/** Keep a 30 Hz control stream responsive without queuing seconds of stale
 * movement during a TCP stall. A periodic sample can restart progress when
 * the previous input expired before the worker consumed it. */
export function inputWindowAvailable(sentSequence, consumedSequence, elapsedSinceSendMs) {
  return sentSequence - consumedSequence < 18 || elapsedSinceSendMs >= 300;
}
