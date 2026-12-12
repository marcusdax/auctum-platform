export const AUCTUM_TOKENS = {
  parchment: "#F1F2EA",
  parchmentDeep: "#D5DAC6",
  ink: "#17231D",
  navy: "#1F2E33",
  oxblood: "#8C2F22",
  sage: "#526055",
  deepGreen: "#27693B",
  slate: "#536056",
  gold: "#6D592D",
  roasterBrown: "#4A3728",
  lightMutedOnDark: "#D5DAC6",
  lightAccentOnDark: "#E8A095",
} as const;

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) throw new Error(`Invalid hex color: ${hex}`);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export function relativeLuminance(hex: string): number {
  const channels = parseHexRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function contrastRatio(foregroundHex: string, backgroundHex: string): number {
  const l1 = relativeLuminance(foregroundHex);
  const l2 = relativeLuminance(backgroundHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export const WCAG_AA_CHECKLIST: Array<{
  pair: string;
  fg: string;
  bg: string;
  minRatio: number;
}> = [
  { pair: "ink-on-parchment", fg: AUCTUM_TOKENS.ink, bg: AUCTUM_TOKENS.parchment, minRatio: 4.5 },
  { pair: "ink-on-parchment-deep", fg: AUCTUM_TOKENS.ink, bg: AUCTUM_TOKENS.parchmentDeep, minRatio: 4.5 },
  { pair: "oxblood-on-parchment", fg: AUCTUM_TOKENS.oxblood, bg: AUCTUM_TOKENS.parchment, minRatio: 4.5 },
  { pair: "deepGreen-on-parchment", fg: AUCTUM_TOKENS.deepGreen, bg: AUCTUM_TOKENS.parchment, minRatio: 4.5 },
  { pair: "slate-on-parchment", fg: AUCTUM_TOKENS.slate, bg: AUCTUM_TOKENS.parchment, minRatio: 4.5 },
  { pair: "gold-on-parchment", fg: AUCTUM_TOKENS.gold, bg: AUCTUM_TOKENS.parchment, minRatio: 4.5 },
  { pair: "roasterBrown-on-parchment", fg: AUCTUM_TOKENS.roasterBrown, bg: AUCTUM_TOKENS.parchment, minRatio: 4.5 },
  { pair: "parchment-on-ink", fg: AUCTUM_TOKENS.parchment, bg: AUCTUM_TOKENS.ink, minRatio: 4.5 },
  { pair: "parchment-on-navy", fg: AUCTUM_TOKENS.parchment, bg: AUCTUM_TOKENS.navy, minRatio: 4.5 },
  { pair: "parchment-on-roasterBrown", fg: AUCTUM_TOKENS.parchment, bg: AUCTUM_TOKENS.roasterBrown, minRatio: 4.5 },
];
