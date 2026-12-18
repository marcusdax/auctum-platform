/**
 * AUCTUM Tactile Burlap Weave & Color Palette Controller.
 * Synchronizes CSS custom properties on <html> with localStorage and browser tabs:
 *   --fabric-intensity, --fabric-veil-scale, --fabric-weave, --fabric-deep-weave, --fabric-dark-weave
 *   --parchment, --parchment-rgb, --parchment-deep, --parchment-deep-rgb, --ink, --ink-rgb,
 *   --navy, --oxblood, --sage, --slate, --gold, and persona accent tokens.
 */

export const FABRIC_STORAGE_KEY = "auctum_fabric_intensity_v1";
export const FABRIC_LAST_NONZERO_KEY = "auctum_fabric_last_nonzero_v1";
export const PALETTE_STORAGE_KEY = "auctum_color_palette_v1";
export const WEAVE_PRIMARY_STORAGE_KEY = "auctum_weave_primary_v1";
export const WEAVE_DEEP_STORAGE_KEY = "auctum_weave_deep_v1";
export const WEAVE_DARK_STORAGE_KEY = "auctum_weave_dark_v1";

export const DEFAULT_FABRIC_INTENSITY = 0.42;
export const MIN_FABRIC_INTENSITY = 0;
export const MAX_FABRIC_INTENSITY = 0.85;

export interface FabricPreset {
  id: "off" | "subtle" | "balanced" | "rich" | "heavy";
  label: string;
  value: number;
  note: string;
}

export const FABRIC_PRESETS: FabricPreset[] = [
  { id: "off", label: "FLAT (0%)", value: 0, note: "Zero grain — flat high-contrast archival paper" },
  { id: "subtle", label: "SUBTLE (18%)", value: 0.18, note: "Light woven flax paper texture" },
  { id: "balanced", label: "BALANCED (42%)", value: 0.42, note: "Default AUCTUM tactile coffee-sack weave" },
  { id: "rich", label: "RICH SACK (60%)", value: 0.6, note: "Prominent woven hessian & burlap fiber" },
  { id: "heavy", label: "RAW HEAVY (78%)", value: 0.78, note: "Deep artisanal coffee-bag burlap texture" },
];

export type BurlapCategory = "natural" | "earth" | "botanical" | "maritime";
export type BurlapTone = "light" | "mid" | "dark";

export interface BurlapSwatch {
  id: string;
  name: string;
  category: BurlapCategory;
  tone: BurlapTone;
  url: string;
  previewColor: string;
  /** Scales canvas veil reduction so dark/saturated weaves still preserve >= 4.5:1 ink contrast */
  veilScale: number;
  note: string;
}

/** 12 verified clean burlap & woven cloth assets (strictly watermark-free). */
export const BURLAP_SWATCHES: BurlapSwatch[] = [
  {
    id: "natural-flax",
    name: "Natural Flax Linen",
    category: "natural",
    tone: "light",
    url: "/assets/aistudio/images__15__5589ab36.jpeg",
    previewColor: "#D6C5A3",
    veilScale: 0.72,
    note: "Crisp unbleached flax coffee-sack weave",
  },
  {
    id: "raw-hessian",
    name: "Raw Hessian Sacking",
    category: "natural",
    tone: "light",
    url: "/assets/aistudio/images__18__1dc9df24.jpeg",
    previewColor: "#CBB692",
    veilScale: 0.68,
    note: "Warm natural export-bag hessian fiber",
  },
  {
    id: "golden-wheat",
    name: "Golden Wheat Burlap",
    category: "earth",
    tone: "mid",
    url: "/assets/aistudio/images__19__58a5eecc.jpeg",
    previewColor: "#B79663",
    veilScale: 0.56,
    note: "Sun-cured golden jute for deep ledgers",
  },
  {
    id: "roasted-walnut",
    name: "Roasted Walnut Jute",
    category: "earth",
    tone: "dark",
    url: "/assets/aistudio/images__12__3aa112d0.jpeg",
    previewColor: "#6B5038",
    veilScale: 0.38,
    note: "Medium-dark roasted burlap weave",
  },
  {
    id: "espresso-umber",
    name: "Espresso Umber Burlap",
    category: "earth",
    tone: "dark",
    url: "/assets/aistudio/images__11__8c40191f.jpeg",
    previewColor: "#3B2418",
    veilScale: 0.28,
    note: "Deep espresso sackcloth for dark surfaces",
  },
  {
    id: "forest-olive",
    name: "Forest Olive Jute",
    category: "botanical",
    tone: "mid",
    url: "/assets/aistudio/images__10__3f9db08c.jpeg",
    previewColor: "#46633B",
    veilScale: 0.36,
    note: "Highland olive botanical jute",
  },
  {
    id: "draped-sage",
    name: "Draped Sage Cloth",
    category: "botanical",
    tone: "mid",
    url: "/assets/aistudio/images__9__8abc08fd.jpeg",
    previewColor: "#6F7B58",
    veilScale: 0.44,
    note: "Organic draped sage sackcloth weave",
  },
  {
    id: "emerald-pine",
    name: "Emerald Open-Weave",
    category: "botanical",
    tone: "mid",
    url: "/assets/aistudio/download__4__b7ba0e0c.jpeg",
    previewColor: "#2F6649",
    veilScale: 0.34,
    note: "Coarse emerald pine jute grain",
  },
  {
    id: "deep-herringbone",
    name: "Forest Herringbone",
    category: "botanical",
    tone: "dark",
    url: "/assets/aistudio/download__3__df01e21c.jpeg",
    previewColor: "#243F34",
    veilScale: 0.28,
    note: "Dense herringbone textile weave",
  },
  {
    id: "spruce-crossweave",
    name: "Deep Spruce Crossweave",
    category: "botanical",
    tone: "dark",
    url: "/assets/aistudio/download__2__8cfe3aee.jpeg",
    previewColor: "#284B3E",
    veilScale: 0.3,
    note: "Fine spruce cross-stitched canvas",
  },
  {
    id: "maritime-navy",
    name: "Maritime Navy Canvas",
    category: "maritime",
    tone: "dark",
    url: "/assets/aistudio/shopping__1__51f592bc.webp",
    previewColor: "#24364E",
    veilScale: 0.28,
    note: "Heavy coastal harbor sailcloth weave",
  },
  {
    id: "charcoal-slate",
    name: "Charcoal Coarse Jute",
    category: "maritime",
    tone: "dark",
    url: "/assets/aistudio/shopping_a2c8f4ad.webp",
    previewColor: "#2B2F30",
    veilScale: 0.28,
    note: "Slate charcoal heavy industrial jute",
  },
];

export interface ColorPalette {
  id: string;
  name: string;
  subtitle: string;
  parchment: string;
  parchmentRgb: string;
  parchmentDeep: string;
  parchmentDeepRgb: string;
  ink: string;
  inkRgb: string;
  navy: string;
  oxblood: string;
  sage: string;
  slate: string;
  gold: string;
  cFarmer: string;
  cRoaster: string;
  cShop: string;
  cConsumer: string;
  cPatron: string;
  cTrust: string;
  cSteward: string;
  defaultPrimaryWeave: string;
  defaultDeepWeave: string;
  defaultDarkWeave: string;
}

export const COLOR_PALETTES: ColorPalette[] = [
  {
    id: "harvest-wheat",
    name: "Harvest Wheat & Walnut",
    subtitle: "Warm golden jute ground with roasted terracotta accents",
    parchment: "#F5EFE0",
    parchmentRgb: "245 239 224",
    parchmentDeep: "#E1D3B6",
    parchmentDeepRgb: "225 211 182",
    ink: "#261910",
    inkRgb: "38 25 16",
    navy: "#33261E",
    oxblood: "#9A371E",
    sage: "#665947",
    slate: "#5E5140",
    gold: "#7A581B",
    cFarmer: "#396123",
    cRoaster: "#1D685E",
    cShop: "#224472",
    cConsumer: "#643B7E",
    cPatron: "#865A12",
    cTrust: "#1B2E47",
    cSteward: "#57371D",
    defaultPrimaryWeave: "raw-hessian",
    defaultDeepWeave: "golden-wheat",
    defaultDarkWeave: "roasted-walnut",
  },
  {
    id: "archival-flax",
    name: "Archival Flax & Oxblood",
    subtitle: "Signature AUCTUM parchment, forest ink & warm oxblood seal",
    parchment: "#F1F2EA",
    parchmentRgb: "241 242 234",
    parchmentDeep: "#D5DAC6",
    parchmentDeepRgb: "213 218 198",
    ink: "#17231D",
    inkRgb: "23 35 29",
    navy: "#1F2E33",
    oxblood: "#8C2F22",
    sage: "#526055",
    slate: "#536056",
    gold: "#6D592D",
    cFarmer: "#315C26",
    cRoaster: "#1A6666",
    cShop: "#1A3A6B",
    cConsumer: "#5B3A8B",
    cPatron: "#7A5C14",
    cTrust: "#0F2244",
    cSteward: "#4A3728",
    defaultPrimaryWeave: "natural-flax",
    defaultDeepWeave: "golden-wheat",
    defaultDarkWeave: "espresso-umber",
  },
  {
    id: "highland-olive",
    name: "Highland Olive & Moss",
    subtitle: "Botanical central-highlands sage ground & deep moss ink",
    parchment: "#EDF2E7",
    parchmentRgb: "237 242 231",
    parchmentDeep: "#CDD8C1",
    parchmentDeepRgb: "205 216 193",
    ink: "#152418",
    inkRgb: "21 36 24",
    navy: "#1F3329",
    oxblood: "#7D3725",
    sage: "#4C614E",
    slate: "#4B5E4E",
    gold: "#6C5B27",
    cFarmer: "#255B24",
    cRoaster: "#176359",
    cShop: "#1D4269",
    cConsumer: "#583E80",
    cPatron: "#745A16",
    cTrust: "#122C3B",
    cSteward: "#473B26",
    defaultPrimaryWeave: "draped-sage",
    defaultDeepWeave: "forest-olive",
    defaultDarkWeave: "deep-herringbone",
  },
  {
    id: "spruce-seafoam",
    name: "Deep Spruce & Verdigris",
    subtitle: "Cool eucalyptus weave with teal & deep pine highlights",
    parchment: "#EAF2F0",
    parchmentRgb: "234 242 240",
    parchmentDeep: "#C5D9D4",
    parchmentDeepRgb: "197 217 212",
    ink: "#122423",
    inkRgb: "18 36 35",
    navy: "#163033",
    oxblood: "#8A332A",
    sage: "#465F5D",
    slate: "#455E5C",
    gold: "#695A2C",
    cFarmer: "#276134",
    cRoaster: "#0F6668",
    cShop: "#1A4273",
    cConsumer: "#54408A",
    cPatron: "#73581B",
    cTrust: "#0D2B42",
    cSteward: "#3F382B",
    defaultPrimaryWeave: "natural-flax",
    defaultDeepWeave: "emerald-pine",
    defaultDarkWeave: "spruce-crossweave",
  },
  {
    id: "maritime-indigo",
    name: "Maritime Indigo & Brass",
    subtitle: "Export bill-of-lading indigo linen & antique brass",
    parchment: "#EDF1F6",
    parchmentRgb: "237 241 246",
    parchmentDeep: "#CBD5E2",
    parchmentDeepRgb: "203 213 226",
    ink: "#111D30",
    inkRgb: "17 29 48",
    navy: "#172742",
    oxblood: "#8B312B",
    sage: "#4B586B",
    slate: "#485568",
    gold: "#73581E",
    cFarmer: "#2D5F33",
    cRoaster: "#15636E",
    cShop: "#153D7A",
    cConsumer: "#55388C",
    cPatron: "#7A5915",
    cTrust: "#0C1E3E",
    cSteward: "#46352B",
    defaultPrimaryWeave: "natural-flax",
    defaultDeepWeave: "maritime-navy",
    defaultDarkWeave: "maritime-navy",
  },
  {
    id: "espresso-copper",
    name: "Espresso Sack & Copper",
    subtitle: "Dark-roast jute backdrop with burnished copper-amber accents",
    parchment: "#F1ECE6",
    parchmentRgb: "241 236 230",
    parchmentDeep: "#D8CEC3",
    parchmentDeepRgb: "216 206 195",
    ink: "#221610",
    inkRgb: "34 22 16",
    navy: "#2F221C",
    oxblood: "#9D421B",
    sage: "#5E534D",
    slate: "#5B504A",
    gold: "#785322",
    cFarmer: "#365D29",
    cRoaster: "#1D615B",
    cShop: "#223E66",
    cConsumer: "#5F397E",
    cPatron: "#835418",
    cTrust: "#1A2538",
    cSteward: "#54321D",
    defaultPrimaryWeave: "raw-hessian",
    defaultDeepWeave: "roasted-walnut",
    defaultDarkWeave: "espresso-umber",
  },
  {
    id: "terracotta-berry",
    name: "Coffee Cherry & Umber",
    subtitle: "Ripe cherry parchment wash paired with dark umber weave",
    parchment: "#F5ECEA",
    parchmentRgb: "245 236 234",
    parchmentDeep: "#E1CBC6",
    parchmentDeepRgb: "225 203 198",
    ink: "#251412",
    inkRgb: "37 20 18",
    navy: "#361F1E",
    oxblood: "#942824",
    sage: "#634E4C",
    slate: "#604B49",
    gold: "#775420",
    cFarmer: "#2F5E29",
    cRoaster: "#196361",
    cShop: "#1F3C6E",
    cConsumer: "#623585",
    cPatron: "#7D5717",
    cTrust: "#19223E",
    cSteward: "#552F21",
    defaultPrimaryWeave: "raw-hessian",
    defaultDeepWeave: "golden-wheat",
    defaultDarkWeave: "espresso-umber",
  },
  {
    id: "botanical-plum",
    name: "Cupping Plum & Dusk",
    subtitle: "Sensory table dusk lavender-parchment & charcoal slate",
    parchment: "#F1EEF5",
    parchmentRgb: "241 238 245",
    parchmentDeep: "#D6CEE1",
    parchmentDeepRgb: "214 206 225",
    ink: "#1E1729",
    inkRgb: "30 23 41",
    navy: "#292238",
    oxblood: "#8A2E3B",
    sage: "#595066",
    slate: "#564D63",
    gold: "#725525",
    cFarmer: "#2F5E2B",
    cRoaster: "#176369",
    cShop: "#1D3B73",
    cConsumer: "#5E328E",
    cPatron: "#7A5818",
    cTrust: "#151F42",
    cSteward: "#4C342B",
    defaultPrimaryWeave: "natural-flax",
    defaultDeepWeave: "charcoal-slate",
    defaultDarkWeave: "charcoal-slate",
  },
];

export const DEFAULT_PALETTE_ID = "harvest-wheat";
export const DEFAULT_WEAVE_PRIMARY_ID = "raw-hessian";
export const DEFAULT_WEAVE_DEEP_ID = "golden-wheat";
export const DEFAULT_WEAVE_DARK_ID = "roasted-walnut";

type Listener = () => void;
const listeners = new Set<Listener>();

function clampIntensity(val: number): number {
  if (!Number.isFinite(val)) return DEFAULT_FABRIC_INTENSITY;
  return Math.round(Math.min(MAX_FABRIC_INTENSITY, Math.max(MIN_FABRIC_INTENSITY, val)) * 100) / 100;
}

function readStorage(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, val: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, val);
  } catch {
    // ignore storage quota / private mode restrictions
  }
}

function readStoredIntensity(): number {
  const raw = readStorage(FABRIC_STORAGE_KEY);
  if (raw === null || raw.trim() === "") return DEFAULT_FABRIC_INTENSITY;
  return clampIntensity(Number(raw));
}

function readLastNonZero(): number {
  const raw = readStorage(FABRIC_LAST_NONZERO_KEY);
  if (raw === null || raw.trim() === "") return DEFAULT_FABRIC_INTENSITY;
  const parsed = clampIntensity(Number(raw));
  return parsed > 0 ? parsed : DEFAULT_FABRIC_INTENSITY;
}

export function findPalette(id: string | null | undefined): ColorPalette {
  return (
    COLOR_PALETTES.find((p) => p.id === id) ??
    COLOR_PALETTES.find((p) => p.id === DEFAULT_PALETTE_ID) ??
    COLOR_PALETTES[0]
  );
}

export function findSwatch(id: string | null | undefined, fallbackId = DEFAULT_WEAVE_PRIMARY_ID): BurlapSwatch {
  return (
    BURLAP_SWATCHES.find((s) => s.id === id) ??
    BURLAP_SWATCHES.find((s) => s.id === fallbackId) ??
    BURLAP_SWATCHES[0]
  );
}

let currentIntensity = readStoredIntensity();
let currentPaletteId = findPalette(readStorage(PALETTE_STORAGE_KEY)).id;
let currentPrimaryWeaveId = findSwatch(readStorage(WEAVE_PRIMARY_STORAGE_KEY), DEFAULT_WEAVE_PRIMARY_ID).id;
let currentDeepWeaveId = findSwatch(readStorage(WEAVE_DEEP_STORAGE_KEY), DEFAULT_WEAVE_DEEP_ID).id;
let currentDarkWeaveId = findSwatch(readStorage(WEAVE_DARK_STORAGE_KEY), DEFAULT_WEAVE_DARK_ID).id;
let lastSavedAt: number | null = null;
let storageBound = false;

export interface ThemeSnapshot {
  intensity: number;
  paletteId: string;
  primaryWeaveId: string;
  deepWeaveId: string;
  darkWeaveId: string;
}

let cachedSnapshot: ThemeSnapshot = {
  intensity: currentIntensity,
  paletteId: currentPaletteId,
  primaryWeaveId: currentPrimaryWeaveId,
  deepWeaveId: currentDeepWeaveId,
  darkWeaveId: currentDarkWeaveId,
};

function updateCachedSnapshot() {
  cachedSnapshot = {
    intensity: currentIntensity,
    paletteId: currentPaletteId,
    primaryWeaveId: currentPrimaryWeaveId,
    deepWeaveId: currentDeepWeaveId,
    darkWeaveId: currentDarkWeaveId,
  };
}

function applyAllToDom() {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const pal = findPalette(currentPaletteId);
  const wPrimary = findSwatch(currentPrimaryWeaveId, pal.defaultPrimaryWeave);
  const wDeep = findSwatch(currentDeepWeaveId, pal.defaultDeepWeave);
  const wDark = findSwatch(currentDarkWeaveId, pal.defaultDarkWeave);

  root.style.setProperty("--fabric-intensity", String(currentIntensity));
  root.style.setProperty("--fabric-veil-scale", String(wPrimary.veilScale));
  root.style.setProperty("--fabric-deep-veil-scale", String(Math.max(0.32, wDeep.veilScale * 0.9)));
  root.style.setProperty("--fabric-weave", `url('${wPrimary.url}')`);
  root.style.setProperty("--fabric-deep-weave", `url('${wDeep.url}')`);
  root.style.setProperty("--fabric-dark-weave", `url('${wDark.url}')`);

  root.style.setProperty("--parchment", pal.parchment);
  root.style.setProperty("--parchment-rgb", pal.parchmentRgb);
  root.style.setProperty("--parchment-deep", pal.parchmentDeep);
  root.style.setProperty("--parchment-deep-rgb", pal.parchmentDeepRgb);
  root.style.setProperty("--ink", pal.ink);
  root.style.setProperty("--ink-rgb", pal.inkRgb);
  root.style.setProperty("--navy", pal.navy);
  root.style.setProperty("--oxblood", pal.oxblood);
  root.style.setProperty("--sage", pal.sage);
  root.style.setProperty("--slate", pal.slate);
  root.style.setProperty("--gold", pal.gold);
  root.style.setProperty("--hairline", `rgb(${pal.inkRgb} / 0.14)`);
  root.style.setProperty("--hairline-dark", `rgb(${pal.parchmentRgb} / 0.16)`);

  root.style.setProperty("--c-farmer", pal.cFarmer);
  root.style.setProperty("--c-roaster", pal.cRoaster);
  root.style.setProperty("--c-shop", pal.cShop);
  root.style.setProperty("--c-consumer", pal.cConsumer);
  root.style.setProperty("--c-patron", pal.cPatron);
  root.style.setProperty("--c-trust", pal.cTrust);
  root.style.setProperty("--c-steward", pal.cSteward);
}

function notifyListeners() {
  updateCachedSnapshot();
  listeners.forEach((l) => l());
}

export function initFabricTheme(): void {
  currentIntensity = readStoredIntensity();
  currentPaletteId = findPalette(readStorage(PALETTE_STORAGE_KEY)).id;
  const pal = findPalette(currentPaletteId);
  currentPrimaryWeaveId = findSwatch(readStorage(WEAVE_PRIMARY_STORAGE_KEY), pal.defaultPrimaryWeave).id;
  currentDeepWeaveId = findSwatch(readStorage(WEAVE_DEEP_STORAGE_KEY), pal.defaultDeepWeave).id;
  currentDarkWeaveId = findSwatch(readStorage(WEAVE_DARK_STORAGE_KEY), pal.defaultDarkWeave).id;
  updateCachedSnapshot();
  applyAllToDom();

  if (typeof window !== "undefined" && !storageBound) {
    storageBound = true;
    window.addEventListener("storage", (event) => {
      if (
        event.key === FABRIC_STORAGE_KEY ||
        event.key === PALETTE_STORAGE_KEY ||
        event.key === WEAVE_PRIMARY_STORAGE_KEY ||
        event.key === WEAVE_DEEP_STORAGE_KEY ||
        event.key === WEAVE_DARK_STORAGE_KEY
      ) {
        initFabricTheme();
        lastSavedAt = Date.now();
        notifyListeners();
      }
    });
  }
}

export const initFabricIntensity = initFabricTheme;

export function getFabricIntensity(): number {
  return currentIntensity;
}

export function getFabricServerSnapshot(): number {
  return DEFAULT_FABRIC_INTENSITY;
}

export function getFabricSavedAt(): number | null {
  return lastSavedAt;
}

export function getFabricSavedAtServerSnapshot(): number | null {
  return null;
}

export function getThemeSnapshot(): ThemeSnapshot {
  return cachedSnapshot;
}

const SERVER_THEME_SNAPSHOT: ThemeSnapshot = {
  intensity: DEFAULT_FABRIC_INTENSITY,
  paletteId: DEFAULT_PALETTE_ID,
  primaryWeaveId: DEFAULT_WEAVE_PRIMARY_ID,
  deepWeaveId: DEFAULT_WEAVE_DEEP_ID,
  darkWeaveId: DEFAULT_WEAVE_DARK_ID,
};

export function getThemeServerSnapshot(): ThemeSnapshot {
  return SERVER_THEME_SNAPSHOT;
}

export function setFabricIntensity(next: number): number {
  const clamped = clampIntensity(next);
  currentIntensity = clamped;
  applyAllToDom();
  writeStorage(FABRIC_STORAGE_KEY, String(clamped));
  if (clamped > 0) writeStorage(FABRIC_LAST_NONZERO_KEY, String(clamped));
  lastSavedAt = Date.now();
  notifyListeners();
  return clamped;
}

export function toggleFabricTexture(enabled: boolean): void {
  if (!enabled) {
    setFabricIntensity(0);
  } else {
    setFabricIntensity(readLastNonZero());
  }
}

export function setColorPalette(paletteId: string, syncRecommendedWeaves = true): ColorPalette {
  const pal = findPalette(paletteId);
  currentPaletteId = pal.id;
  writeStorage(PALETTE_STORAGE_KEY, pal.id);
  if (syncRecommendedWeaves) {
    currentPrimaryWeaveId = pal.defaultPrimaryWeave;
    currentDeepWeaveId = pal.defaultDeepWeave;
    currentDarkWeaveId = pal.defaultDarkWeave;
    writeStorage(WEAVE_PRIMARY_STORAGE_KEY, currentPrimaryWeaveId);
    writeStorage(WEAVE_DEEP_STORAGE_KEY, currentDeepWeaveId);
    writeStorage(WEAVE_DARK_STORAGE_KEY, currentDarkWeaveId);
  }
  applyAllToDom();
  lastSavedAt = Date.now();
  notifyListeners();
  return pal;
}

export type WeaveSlot = "primary" | "deep" | "dark";

export function setWeaveSwatch(slot: WeaveSlot, swatchId: string): BurlapSwatch {
  const swatch = findSwatch(swatchId);
  if (slot === "primary") {
    currentPrimaryWeaveId = swatch.id;
    writeStorage(WEAVE_PRIMARY_STORAGE_KEY, swatch.id);
  } else if (slot === "deep") {
    currentDeepWeaveId = swatch.id;
    writeStorage(WEAVE_DEEP_STORAGE_KEY, swatch.id);
  } else {
    currentDarkWeaveId = swatch.id;
    writeStorage(WEAVE_DARK_STORAGE_KEY, swatch.id);
  }
  applyAllToDom();
  lastSavedAt = Date.now();
  notifyListeners();
  return swatch;
}

export function resetFabricThemeDefaults(): void {
  currentIntensity = DEFAULT_FABRIC_INTENSITY;
  currentPaletteId = DEFAULT_PALETTE_ID;
  currentPrimaryWeaveId = DEFAULT_WEAVE_PRIMARY_ID;
  currentDeepWeaveId = DEFAULT_WEAVE_DEEP_ID;
  currentDarkWeaveId = DEFAULT_WEAVE_DARK_ID;
  writeStorage(FABRIC_STORAGE_KEY, String(DEFAULT_FABRIC_INTENSITY));
  writeStorage(FABRIC_LAST_NONZERO_KEY, String(DEFAULT_FABRIC_INTENSITY));
  writeStorage(PALETTE_STORAGE_KEY, DEFAULT_PALETTE_ID);
  writeStorage(WEAVE_PRIMARY_STORAGE_KEY, DEFAULT_WEAVE_PRIMARY_ID);
  writeStorage(WEAVE_DEEP_STORAGE_KEY, DEFAULT_WEAVE_DEEP_ID);
  writeStorage(WEAVE_DARK_STORAGE_KEY, DEFAULT_WEAVE_DARK_ID);
  applyAllToDom();
  lastSavedAt = Date.now();
  notifyListeners();
}

export function subscribeFabricIntensity(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const subscribeTheme = subscribeFabricIntensity;

export const OPEN_THEME_STUDIO_EVENT = "auctum:open-theme-studio";

export function openThemeStudio(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(OPEN_THEME_STUDIO_EVENT));
}

