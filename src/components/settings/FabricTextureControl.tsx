import { useState, useSyncExternalStore } from "react";
import { Check, Eye, Layers, Palette, RotateCcw, Sparkles } from "lucide-react";
import {
  BURLAP_SWATCHES,
  COLOR_PALETTES,
  DEFAULT_FABRIC_INTENSITY,
  DEFAULT_PALETTE_ID,
  FABRIC_PRESETS,
  MAX_FABRIC_INTENSITY,
  MIN_FABRIC_INTENSITY,
  findPalette,
  findSwatch,
  getFabricSavedAt,
  getFabricSavedAtServerSnapshot,
  getThemeServerSnapshot,
  getThemeSnapshot,
  resetFabricThemeDefaults,
  setColorPalette,
  setFabricIntensity,
  setWeaveSwatch,
  subscribeTheme,
  toggleFabricTexture,
  type WeaveSlot,
} from "@/lib/fabricTheme";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface FabricTextureControlProps {
  accent?: string;
  compact?: boolean;
}

const SLOT_LABELS: { id: WeaveSlot; label: string; note: string }[] = [
  { id: "primary", label: "MAIN CANVAS", note: "Page background, inputs & cards" },
  { id: "deep", label: "BANDS & CARDS", note: "Inset panels, sidebars & tables" },
  { id: "dark", label: "DARK SEAL & FOOTER", note: "Footer, ink bars & trust panels" },
];

function buildLiveFabricStyle(intensity: number, veilScale: number, swatchUrl: string): React.CSSProperties {
  const effectiveReduction = intensity * veilScale;
  const veilAlpha = Math.max(0.32, Math.min(1, 1 - effectiveReduction)).toFixed(3);
  return {
    backgroundColor: "var(--parchment)",
    backgroundImage:
      intensity <= 0
        ? "none"
        : `linear-gradient(rgb(var(--parchment-rgb) / ${veilAlpha}), rgb(var(--parchment-rgb) / ${veilAlpha})), url('${swatchUrl}')`,
    backgroundSize: "auto, 260px 260px",
    backgroundRepeat: "repeat",
  };
}

export function FabricTextureControl({
  accent = "var(--ink)",
  compact = false,
}: FabricTextureControlProps) {
  const theme = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getThemeServerSnapshot,
  );
  const savedAt = useSyncExternalStore(
    subscribeTheme,
    getFabricSavedAt,
    getFabricSavedAtServerSnapshot,
  );
  const [activeSlot, setActiveSlot] = useState<WeaveSlot>("primary");
  const [previewOpen, setPreviewOpen] = useState(false);

  const intensity = theme.intensity;
  const enabled = intensity > 0;
  const pct = Math.round(intensity * 100);
  const activePalette = findPalette(theme.paletteId);
  const activePrimary = findSwatch(theme.primaryWeaveId);
  const activeDeep = findSwatch(theme.deepWeaveId);
  const activeDark = findSwatch(theme.darkWeaveId);
  const currentSlotWeaveId =
    activeSlot === "primary"
      ? theme.primaryWeaveId
      : activeSlot === "deep"
        ? theme.deepWeaveId
        : theme.darkWeaveId;
  const activePreset = FABRIC_PRESETS.find((p) => Math.abs(p.value - intensity) < 0.005);
  const savedClock =
    savedAt !== null
      ? new Date(savedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
      : null;

  const isDefaultTheme =
    Math.abs(intensity - DEFAULT_FABRIC_INTENSITY) < 0.005 &&
    theme.paletteId === DEFAULT_PALETTE_ID;

  const handleSliderInput = (e: React.FormEvent<HTMLInputElement>) => {
    setFabricIntensity(Number(e.currentTarget.value) / 100);
  };

  return (
    <div className="space-y-5">
      {/* 1. Primary burlap layer switch + summary */}
      <div className="bg-fabric-deep flex flex-wrap items-center justify-between gap-4 border border-[var(--hairline)] p-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Layers className="h-3.5 w-3.5 text-ink" aria-hidden="true" />
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">
              BURLAP WEAVE &amp; COLOR SYSTEM
            </span>
            <span
              className="bg-burlap-card border border-[var(--hairline)] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-ink"
              title="Active CSS custom property value"
            >
              {activePalette.name} · {pct}%
            </span>
          </div>
          <p className="mt-1.5 text-sm text-slate">
            Switch color palettes and choose among 12 woven coffee-sack burlap textures across
            canvases, cards, forms, and dark ink panels. Changes auto-save locally.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {!isDefaultTheme && (
            <button
              type="button"
              onClick={resetFabricThemeDefaults}
              className="inline-flex cursor-pointer items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] underline text-slate hover:text-ink"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              RESET ALL
            </button>
          )}
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            {enabled ? "WEAVE ON" : "FLAT"}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="Toggle woven burlap background texture"
            onClick={() => toggleFabricTexture(!enabled)}
            className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            style={{
              borderColor: enabled ? accent : "var(--ink)",
              backgroundColor: enabled ? accent : "var(--parchment-deep)",
            }}
          >
            <span
              className={`pointer-events-none block h-4 w-4 border border-[var(--ink)]/20 bg-[var(--parchment)] transition-transform ${
                enabled ? "translate-x-5" : "translate-x-0.5"
              }`}
            />
          </button>
        </div>
      </div>

      {/* 2. Color Theme Palette Options */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Palette className="h-3.5 w-3.5 text-ink" aria-hidden="true" />
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
              COLOR PALETTES (8 ARCHIVAL SCHEMES)
            </p>
          </div>
          <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
            AA CONTRAST CALIBRATED
          </span>
        </div>

        <div className={`mt-2.5 grid gap-2 ${compact ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-4"}`}>
          {COLOR_PALETTES.map((pal) => {
            const selected = pal.id === theme.paletteId;
            return (
              <button
                key={pal.id}
                type="button"
                onClick={() => setColorPalette(pal.id, true)}
                aria-pressed={selected}
                className="bg-burlap-card flex cursor-pointer flex-col justify-between border p-3 text-left transition-colors"
                style={{
                  borderColor: selected ? pal.oxblood : "var(--hairline)",
                  boxShadow: selected ? `inset 0 2px 0 ${pal.oxblood}` : undefined,
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink">
                    {pal.name}
                  </span>
                  {selected && (
                    <Check className="h-3.5 w-3.5 shrink-0" style={{ color: pal.oxblood }} aria-hidden="true" />
                  )}
                </div>
                {!compact && (
                  <span className="mt-1 text-[11px] leading-snug text-slate">
                    {pal.subtitle}
                  </span>
                )}
                <div className="mt-2.5 flex items-center gap-1" aria-hidden="true">
                  {[
                    pal.parchment,
                    pal.parchmentDeep,
                    pal.ink,
                    pal.oxblood,
                    pal.cFarmer,
                    pal.cRoaster,
                    pal.cShop,
                    pal.cSteward,
                  ].map((hex, i) => (
                    <span
                      key={`${pal.id}-${i}`}
                      className="h-3.5 flex-1 border border-black/20"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Burlap Texture Swatch Selector (12 Verified Weaves) */}
      <div className="bg-burlap-card border border-[var(--hairline)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 text-ink" aria-hidden="true" />
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
                BURLAP TEXTURE SWATCHES (12 WOVEN CLOTH GRAINS)
              </p>
            </div>
            <p className="mt-1 text-xs text-slate">
              Assign any weave independently to main canvases, inset card bands, or dark ink seal panels.
            </p>
          </div>
          <div className="flex flex-wrap gap-1" role="tablist" aria-label="Target burlap surface slot">
            {SLOT_LABELS.map((slot) => {
              const active = activeSlot === slot.id;
              return (
                <button
                  key={slot.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveSlot(slot.id)}
                  className="cursor-pointer border px-2.5 py-1 font-mono text-[9px] font-semibold uppercase tracking-[0.12em] transition-colors"
                  style={{
                    borderColor: active ? accent : "var(--hairline)",
                    backgroundColor: active ? accent : "transparent",
                    color: active ? "var(--parchment)" : "var(--ink)",
                  }}
                >
                  {slot.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
          ACTIVE ASSIGNMENT: CANVAS = {activePrimary.name.toUpperCase()} · BANDS = {activeDeep.name.toUpperCase()} · INK = {activeDark.name.toUpperCase()}
        </div>

        <div className={`mt-3 grid gap-2 ${compact ? "grid-cols-3 sm:grid-cols-4" : "grid-cols-2 sm:grid-cols-4 lg:grid-cols-6"}`}>
          {BURLAP_SWATCHES.map((sw) => {
            const isAssigned = sw.id === currentSlotWeaveId;
            return (
              <button
                key={sw.id}
                type="button"
                onClick={() => setWeaveSwatch(activeSlot, sw.id)}
                aria-pressed={isAssigned}
                className="group cursor-pointer overflow-hidden border text-left transition-all"
                style={{
                  borderColor: isAssigned ? accent : "var(--hairline)",
                  boxShadow: isAssigned ? `0 0 0 1px ${accent}` : undefined,
                }}
              >
                <div
                  className="relative h-14 w-full border-b border-[var(--hairline)]"
                  style={{
                    backgroundColor: sw.previewColor,
                    backgroundImage: `url('${sw.url}')`,
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                  }}
                >
                  {isAssigned && (
                    <span
                      className="absolute top-1 right-1 inline-flex h-4 w-4 items-center justify-center border border-[var(--parchment)]"
                      style={{ backgroundColor: accent, color: "var(--parchment)" }}
                    >
                      <Check className="h-2.5 w-2.5" aria-hidden="true" />
                    </span>
                  )}
                </div>
                <div className="bg-fabric-parchment p-2">
                  <p className="truncate font-mono text-[9px] font-semibold uppercase tracking-[0.08em] text-ink">
                    {sw.name}
                  </p>
                  <p className="truncate font-mono text-[8px] uppercase text-slate">
                    {sw.tone} · {sw.category}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Presets */}
      <div>
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-slate">
          WEAVE GRAIN INTENSITY PRESETS
        </p>
        <div className="mt-2 grid gap-2 sm:grid-cols-5">
          {FABRIC_PRESETS.map((preset) => {
            const isSelected = activePreset?.id === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => setFabricIntensity(preset.value)}
                aria-pressed={isSelected}
                className="cursor-pointer border px-3 py-2 text-left transition-colors"
                style={{
                  borderColor: isSelected ? accent : "var(--hairline)",
                  backgroundColor: isSelected ? accent : "transparent",
                  color: isSelected ? "var(--parchment)" : "var(--ink)",
                }}
              >
                <span className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] tabular-nums">
                  {preset.label}
                </span>
                {!compact && (
                  <span
                    className="mt-0.5 block text-[11px] leading-snug"
                    style={{
                      color: isSelected ? "var(--parchment)" : "var(--slate)",
                      opacity: isSelected ? 0.92 : 1,
                    }}
                  >
                    {preset.note}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Continuous fine-grain opacity slider + inline live visual preview swatch */}
      <div className="bg-burlap-card border border-[var(--hairline)] p-4">
        <div className="grid items-center gap-4 sm:grid-cols-[1fr_240px]">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="fabric-intensity-slider"
                className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink"
              >
                FINE-GRAIN BURLAP OPACITY
              </label>
              <div className="flex items-center gap-2.5">
                <span
                  data-testid="fabric-autosave-status"
                  className="bg-fabric-parchment inline-flex items-center gap-1 border border-[var(--hairline)] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-[var(--status-verified)] tabular-nums"
                >
                  <Check className="h-2.5 w-2.5" aria-hidden="true" />
                  {savedClock ? `SAVED ${savedClock}` : "AUTO-SAVED"}
                </span>
                <span className="font-mono text-[11px] font-semibold tabular-nums text-ink">
                  {pct}%
                </span>
                {Math.abs(intensity - DEFAULT_FABRIC_INTENSITY) >= 0.005 && (
                  <button
                    type="button"
                    onClick={() => setFabricIntensity(DEFAULT_FABRIC_INTENSITY)}
                    className="inline-flex cursor-pointer items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] underline text-slate hover:text-ink"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    RESET 42%
                  </button>
                )}
              </div>
            </div>

            <input
              id="fabric-intensity-slider"
              type="range"
              min={Math.round(MIN_FABRIC_INTENSITY * 100)}
              max={Math.round(MAX_FABRIC_INTENSITY * 100)}
              step={1}
              value={pct}
              onInput={handleSliderInput}
              onChange={(e) => setFabricIntensity(Number(e.target.value) / 100)}
              className="fabric-range mt-3 w-full cursor-pointer"
              style={{ ["--fabric-accent" as string]: accent, accentColor: accent }}
            />

            <div className="mt-1.5 flex justify-between font-mono text-[9px] uppercase tracking-[0.12em] text-slate tabular-nums">
              <span>0% · FLAT</span>
              <span>42% · BALANCED</span>
              <span>85% · HEAVY SACK</span>
            </div>
          </div>

          <div
            data-testid="fabric-live-preview"
            aria-live="polite"
            aria-label={`Live burlap texture preview at ${pct} percent intensity`}
            style={buildLiveFabricStyle(intensity, activePrimary.veilScale, activePrimary.url)}
            className="border border-[var(--ink)]/25 p-3 transition-[background-image] duration-75"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--hairline)] pb-1.5">
              <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-slate">
                LIVE BURLAP
              </span>
              <span
                className="font-mono text-[10px] font-semibold tabular-nums"
                style={{ color: accent }}
              >
                {pct}%
              </span>
            </div>
            <p className="mt-2 font-display text-sm leading-tight text-ink">
              Lot #24-017 · {activePrimary.name}
            </p>
            <div className="mt-1.5 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.1em] text-slate tabular-nums">
              <span>FLOOR $3.00/LB</span>
              <span style={{ color: enabled ? "var(--status-verified)" : "var(--slate)" }}>
                {enabled ? "WOVEN ON" : "FLAT"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 6. Live readability swatches + modal preview */}
      {!compact && (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="bg-fabric-parchment border border-[var(--hairline)] p-4">
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
              PRIMARY CANVAS (.bg-fabric-parchment)
            </p>
            <p className="statement mt-1.5 text-lg text-ink">
              Lot #DL-0418 · Typica
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate">
              Palette ink and slate stay crisp across the primary {activePrimary.name} weave.
            </p>
          </div>

          <div className="bg-fabric-deep border border-[var(--hairline)] p-4">
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
              INSET BAND (.bg-fabric-deep)
            </p>
            <dl className="mt-1.5 grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums">
              <div>
                <dt className="text-[9px] uppercase text-slate">MOISTURE</dt>
                <dd className="font-semibold text-ink">10.8%</dd>
              </div>
              <div>
                <dt className="text-[9px] uppercase text-slate">WATER ACT.</dt>
                <dd className="font-semibold text-ink">0.56 aw</dd>
              </div>
            </dl>
            <div className="mt-3">
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em]"
                style={{ borderColor: accent, color: accent }}
              >
                <Eye className="h-3 w-3" aria-hidden="true" />
                MODAL PREVIEW
              </button>
            </div>
          </div>

          <div className="bg-fabric-ink border border-[var(--hairline-dark)] p-4 text-parchment">
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-[var(--sage)]">
              INK SEAL (.bg-fabric-ink)
            </p>
            <p className="statement mt-1.5 text-lg text-parchment">
              {activeDark.name}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--sage)]">
              Dark headers, trust bands, and the footer carry dark jute depth without harsh glare.
            </p>
          </div>
        </div>
      )}

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-serif text-xl text-ink">
              Tactile Burlap Dialog Preview
            </DialogTitle>
            <DialogDescription className="text-sm text-slate">
              Both overlay and modal card render <code className="font-mono text-xs text-ink">{activePalette.name}</code> with{" "}
              <code className="font-mono text-xs text-ink">{activePrimary.name}</code> weave at {pct}%.
            </DialogDescription>
          </DialogHeader>
          <div className="border-t border-[var(--hairline)] pt-3">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                ADJUST LIVE INSIDE MODAL
              </span>
              <span className="font-mono text-[11px] font-semibold tabular-nums text-ink">
                {pct}% · SAVED
              </span>
            </div>
            <input
              type="range"
              aria-label="Live modal burlap intensity"
              min={Math.round(MIN_FABRIC_INTENSITY * 100)}
              max={Math.round(MAX_FABRIC_INTENSITY * 100)}
              step={1}
              value={pct}
              onInput={handleSliderInput}
              onChange={(e) => setFabricIntensity(Number(e.target.value) / 100)}
              className="fabric-range mt-2 w-full cursor-pointer"
              style={{ ["--fabric-accent" as string]: accent, accentColor: accent }}
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default FabricTextureControl;
