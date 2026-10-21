/** design.md §4 — reveal easing, print-like. */
export const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/** Share-of-net-proceeds tier from a cup score (design.md §8 ladder). */
export function sharePctForScore(score: number | null | undefined): number {
  if (score == null) return 0;
  if (score >= 86) return 50;
  if (score >= 80) return 35;
  if (score >= 75) return 20;
  if (score >= 70) return 10;
  return 0;
}

/** Deterministic pseudo-random from a string (stable per lot, per day). */
export function seededInt(seed: string, min: number, max: number): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return min + (h % (max - min + 1));
}
