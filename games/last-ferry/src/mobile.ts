// Pick a conservative first frame. Safari can spend several seconds in
// the garage before timing from a moving car is available. The HUD has
// its own drawing buffer and never changes size with the scene.
export function phoneGraphics() {
  return (
    matchMedia('(pointer: coarse)').matches ||
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function phoneResolution() {
  const limits = [420000, 610000, 880000];
  let step = limits.length - 1;
  let elapsed = 0,
    frames = 0,
    smooth = 0;
  return (width: number, height: number, dpr: number, dt: number) => {
    // A long shader compile or task switch is not a GPU sample. Use
    // hysteresis so 30 Hz Low Power Mode doesn't thrash the backing store.
    if (dt > 0 && dt < 0.35) {
      elapsed += dt;
      frames++;
      if (elapsed >= 0.55) {
        const fps = frames / elapsed;
        if (fps < 42 && step > 0) step--;
        smooth = fps > 55 ? smooth + elapsed : 0;
        if (smooth >= 6 && step < limits.length - 1) {
          step++;
          smooth = 0;
        }
        elapsed = frames = 0;
      }
    }
    return Math.min(dpr, 1.8, Math.sqrt(limits[step] / (width * height)));
  };
}
