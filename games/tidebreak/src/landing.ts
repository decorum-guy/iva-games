// Visual contact only. Never feed the spring back into a pilot or a snapshot.
export function waterContact() {
  let time = -10,
    end = -10,
    height = 0,
    descent = 0,
    impulse = 0;
  return (now: number, y: number, vy: number, racing: boolean) => {
    const contiguous = racing && now >= time && now - time < 0.32;
    if (!contiguous) impulse = 0;
    const landed = contiguous && height > 0.01 && y <= 0.01 && descent > 5;
    if (landed) {
      end = now;
      impulse = Math.min(1, descent / 18);
    }
    time = racing ? now : -10;
    height = y;
    descent = -vy;
    const age = Math.max(0, now - end);
    return {
      landed,
      age,
      impulse,
      heave: impulse * Math.exp(-5.4 * age) * Math.sin(17 * age),
    };
  };
}
