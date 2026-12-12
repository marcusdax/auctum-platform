import { useState, useSyncExternalStore } from "react";
import { Check, Layers, RotateCcw, Eye } from "lucide-react";
import {
  DEFAULT_FABRIC_INTENSITY,
  FABRIC_PRESETS,
  MAX_FABRIC_INTENSITY,
  MIN_FABRIC_INTENSITY,
  getFabricIntensity,
  getFabricSavedAt,
  getFabricSavedAtServerSnapshot,
  getFabricServerSnapshot,
  setFabricIntensity,
  subscribeFabricIntensity,
  toggleFabricTexture,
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

function buildLiveFabricStyle(intensity: number): React.CSSProperties {
  const veilAlpha = Math.max(0.45, Math.min(1, 1 - intensity)).toFixed(3);
  return {
    backgroundColor: "var(--parchment)",
    backgroundImage:
      intensity <= 0
        ? "none"
        : `linear-gradient(rgb(241 242 234 / ${veilAlpha}), rgb(241 242 234 / ${veilAlpha})), var(--fabric-weave)`,
    backgroundSize: "auto, 420px 420px",
    backgroundRepeat: "repeat",
  };
}

export function FabricTextureControl({
  accent = "var(--ink)",
  compact = false,
}: FabricTextureControlProps) {
  const intensity = useSyncExternalStore(
    subscribeFabricIntensity,
    getFabricIntensity,
    getFabricServerSnapshot,
  );
  const savedAt = useSyncExternalStore(
    subscribeFabricIntensity,
    getFabricSavedAt,
    getFabricSavedAtServerSnapshot,
  );
  const [previewOpen, setPreviewOpen] = useState(false);

  const enabled = intensity > 0;
  const pct = Math.round(intensity * 100);
  const activePreset = FABRIC_PRESETS.find((p) => Math.abs(p.value - intensity) < 0.005);
  const savedClock =
    savedAt !== null
      ? new Date(savedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
      : null;

  const handleSliderInput = (e: React.FormEvent<HTMLInputElement>) => {
    setFabricIntensity(Number(e.currentTarget.value) / 100);
  };

  return (
    <div className="space-y-4">
      {/* Primary toggle strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border border-[var(--hairline)] bg-[var(--parchment-deep)]/65 p-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Layers className="h-3.5 w-3.5 text-ink" aria-hidden="true" />
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">
              WOVEN FABRIC LAYER
            </span>
            <span
              className="border border-[var(--hairline)] bg-[var(--parchment)] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-ink"
              title="Active CSS custom property value"
            >
              --fabric-intensity: {intensity.toFixed(2)} ({pct}%)
            </span>
          </div>
          <p className="mt-1.5 text-sm text-slate">
            Controls the woven coffee-sack linen grain across the main canvas, modal overlays,
            drawers, and dialog containers. Turn off for flat high-contrast archival parchment.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            {enabled ? "ENABLED" : "OFF"}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="Toggle woven background fabric texture"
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

      {/* Presets */}
      <div>
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-slate">
          INTENSITY PRESETS
        </p>
        <div className="mt-2 grid gap-2 sm:grid-cols-4">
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
                      opacity: isSelected ? 0.9 : 1,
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

      {/* Continuous fine-grain opacity slider + inline live visual preview swatch */}
      <div className="border border-[var(--hairline)] p-4">
        <div className="grid items-center gap-4 sm:grid-cols-[1fr_220px]">
          {/* Left: slider & auto-save indicator */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="fabric-intensity-slider"
                className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink"
              >
                FINE-GRAIN FABRIC OPACITY
              </label>
              <div className="flex items-center gap-2.5">
                <span
                  data-testid="fabric-autosave-status"
                  className="inline-flex items-center gap-1 border border-[var(--hairline)] bg-[var(--parchment)] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-[var(--status-verified)] tabular-nums"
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
                    RESET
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
              <span>22% · DEFAULT</span>
              <span>45% · DEEP WEAVE</span>
            </div>
          </div>

          {/* Right: Live visual preview swatch beside slider */}
          <div
            data-testid="fabric-live-preview"
            aria-live="polite"
            aria-label={`Live fabric texture preview at ${pct} percent intensity`}
            style={buildLiveFabricStyle(intensity)}
            className="border border-[var(--ink)]/25 p-3 transition-[background-image] duration-75"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--hairline)] pb-1.5">
              <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-slate">
                LIVE WEAVE
              </span>
              <span
                className="font-mono text-[10px] font-semibold tabular-nums"
                style={{ color: accent }}
              >
                {pct}%
              </span>
            </div>
            <p className="mt-2 font-display text-sm leading-tight text-ink">
              Lot #24-017 · Archival Ink
            </p>
            <div className="mt-1.5 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.1em] text-slate tabular-nums">
              <span>FLOOR $3.00/LB</span>
              <span style={{ color: enabled ? "var(--status-verified)" : "var(--slate)" }}>
                {enabled ? "TEXTILE ON" : "FLAT INK"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Live readability swatches + modal preview */}
      {!compact && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="bg-fabric-parchment border border-[var(--hairline)] p-4">
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
              PRIMARY CANVAS &amp; MODAL SURFACE (.bg-fabric-parchment)
            </p>
            <p className="statement mt-1.5 text-lg text-ink">
              Traceable Lot #DL-0418 · Washed Typica
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate">
              Archival ink (#17231D) and muted slate (#536056) remain crisp against the woven
              linen ground.
            </p>
          </div>

          <div className="bg-fabric-deep border border-[var(--hairline)] p-4">
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
              INSET LEDGER CARD (.bg-fabric-deep)
            </p>
            <dl className="mt-1.5 grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums">
              <div>
                <dt className="text-[9px] uppercase text-slate">MOISTURE</dt>
                <dd className="font-semibold text-ink">10.8%</dd>
              </div>
              <div>
                <dt className="text-[9px] uppercase text-slate">WATER ACTIVITY</dt>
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
                PREVIEW MODAL SURFACE
              </button>
            </div>
          </div>
        </div>
      )}

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-serif text-xl text-ink">
              Tactile Archival Dialog Preview
            </DialogTitle>
            <DialogDescription className="text-sm text-slate">
              Both this modal backdrop overlay and container use{" "}
              <code className="font-mono text-xs text-ink">bg-fabric-parchment</code> driven by{" "}
              <code className="font-mono text-xs text-ink">
                --fabric-intensity: {intensity.toFixed(2)}
              </code>
              .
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
              aria-label="Live modal fabric intensity"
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
