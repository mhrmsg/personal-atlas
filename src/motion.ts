const clamp = (n: number) => Math.max(0, Math.min(1, n));
// A queued animation frame can carry a timestamp from before setup/resume.
// Simulation time must never run backwards on that first callback.
export const frameSeconds = (now: number, previous: number) =>
  Math.max(0, (now - previous) / 1000);

export const smooth = (start: number, end: number, value: number) => {
  const t = clamp((value - start) / (end - start));
  return t * t * (3 - 2 * t);
};

// A brief wash of paper hides the fast part of the camera flight, then ink returns.
export function journeyWash(progress: number) {
  return smooth(0, 0.19, progress) * (1 - smooth(0.3, 0.94, progress));
}
export function cameraEase(progress: number) {
  const t = clamp(progress);
  return t * t * t * (t * (6 * t - 15) + 10);
}
