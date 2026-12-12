/**
 * AUCTUM Woven Fabric Texture Intensity controller.
 * Synchronizes the CSS custom property `--fabric-intensity` on <html>
 * with localStorage (and across browser tabs via `storage` events) so users
 * can balance readability against the tactile woven coffee-sack linen aesthetic
 * across pages, modals, drawers, and dialogs.
 */

export const FABRIC_STORAGE_KEY = "auctum_fabric_intensity_v1";
export const FABRIC_LAST_NONZERO_KEY = "auctum_fabric_last_nonzero_v1";
export const DEFAULT_FABRIC_INTENSITY = 0.22;
export const MIN_FABRIC_INTENSITY = 0;
export const MAX_FABRIC_INTENSITY = 0.45;

export interface FabricPreset {
  id: "off" | "subtle" | "balanced" | "rich";
  label: string;
  value: number;
  note: string;
}

export const FABRIC_PRESETS: FabricPreset[] = [
  { id: "off", label: "OFF (0%)", value: 0, note: "Flat archival parchment for maximum text contrast" },
  { id: "subtle", label: "SUBTLE (12%)", value: 0.12, note: "Light woven paper grain" },
  { id: "balanced", label: "BALANCED (22%)", value: 0.22, note: "Default AUCTUM archival cloth" },
  { id: "rich", label: "RICH (36%)", value: 0.36, note: "Prominent coffee-sack burlap weave" },
];

type Listener = () => void;
const listeners = new Set<Listener>();

function clampIntensity(val: number): number {
  if (!Number.isFinite(val)) return DEFAULT_FABRIC_INTENSITY;
  return Math.round(Math.min(MAX_FABRIC_INTENSITY, Math.max(MIN_FABRIC_INTENSITY, val)) * 100) / 100;
}

function readStoredIntensity(): number {
  if (typeof window === "undefined") return DEFAULT_FABRIC_INTENSITY;
  try {
    const raw = window.localStorage.getItem(FABRIC_STORAGE_KEY);
    if (raw === null || raw.trim() === "") return DEFAULT_FABRIC_INTENSITY;
    return clampIntensity(Number(raw));
  } catch {
    return DEFAULT_FABRIC_INTENSITY;
  }
}

function readLastNonZero(): number {
  if (typeof window === "undefined") return DEFAULT_FABRIC_INTENSITY;
  try {
    const raw = window.localStorage.getItem(FABRIC_LAST_NONZERO_KEY);
    if (raw === null || raw.trim() === "") return DEFAULT_FABRIC_INTENSITY;
    const parsed = clampIntensity(Number(raw));
    return parsed > 0 ? parsed : DEFAULT_FABRIC_INTENSITY;
  } catch {
    return DEFAULT_FABRIC_INTENSITY;
  }
}

let currentIntensity = readStoredIntensity();
let lastSavedAt: number | null = null;
let storageBound = false;

function applyToDom(val: number) {
  if (typeof document === "undefined") return;
  document.documentElement.style.setProperty("--fabric-intensity", String(val));
}

function notifyListeners() {
  listeners.forEach((l) => l());
}

export function initFabricIntensity(): void {
  currentIntensity = readStoredIntensity();
  applyToDom(currentIntensity);

  if (typeof window !== "undefined" && !storageBound) {
    storageBound = true;
    window.addEventListener("storage", (event) => {
      if (event.key !== FABRIC_STORAGE_KEY) return;
      const next = readStoredIntensity();
      if (next !== currentIntensity) {
        currentIntensity = next;
        lastSavedAt = Date.now();
        applyToDom(next);
        notifyListeners();
      }
    });
  }
}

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

export function setFabricIntensity(next: number): number {
  const clamped = clampIntensity(next);
  currentIntensity = clamped;
  applyToDom(clamped);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(FABRIC_STORAGE_KEY, String(clamped));
      if (clamped > 0) {
        window.localStorage.setItem(FABRIC_LAST_NONZERO_KEY, String(clamped));
      }
      lastSavedAt = Date.now();
    } catch {
      // ignore storage quota / private mode restrictions
    }
  }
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

export function subscribeFabricIntensity(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
