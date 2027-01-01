import { useEffect, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  BARISTA_MENU_CATALOG,
  BARISTA_MENU_MAX_PINS,
  defaultMenuPinsForDesk,
  loadMenuPins,
  moveMenuPin,
  saveMenuPins,
  subscribeMenuPins,
  toggleMenuPin,
} from "@/lib/dashboardBarista";
import type { DeskTabId } from "@/lib/bizArchitecture";

/**
 * Shared Dashboard Barista customizer for the top Menu Bar.
 * Lets any signed-in user pin, reorder, or reset up to 5 shortcuts from either
 * the top utility bar ("Customize Bar") or inside Dashboard Barista ("Menu Bar Pins").
 */
export default function MenuBarCustomizerPopover({
  scopeId,
  activeDesk,
  compact = false,
}: {
  scopeId: string;
  activeDesk: DeskTabId;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pins, setPins] = useState<string[]>(() => loadMenuPins(scopeId, activeDesk));

  useEffect(() => {
    setPins(loadMenuPins(scopeId, activeDesk));
    return subscribeMenuPins(() => setPins(loadMenuPins(scopeId, activeDesk)));
  }, [scopeId, activeDesk]);

  const commit = (next: string[]) => {
    setPins(next);
    saveMenuPins(scopeId, next);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={
            compact
              ? "inline-flex cursor-pointer items-center gap-1 border border-[var(--hairline)] bg-[var(--parchment)] px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-ink hover:border-ink hover:text-oxblood"
              : "inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border border-[var(--hairline)] bg-burlap-card px-3.5 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-ink hover:border-ink"
          }
        >
          <SlidersHorizontal size={compact ? 11 : 13} aria-hidden="true" />
          <span>{compact ? `Customize Bar (${pins.length}/${BARISTA_MENU_MAX_PINS})` : `Menu Bar (${pins.length}/${BARISTA_MENU_MAX_PINS})`}</span>
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-80 border-[var(--ink)]/30 bg-fabric-parchment p-4 text-ink shadow-[0_14px_40px_rgb(23_35_29/0.18)] sm:w-96"
      >
        <div className="flex items-start justify-between gap-2 border-b border-[var(--hairline)] pb-2.5">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
              DASHBOARD BARISTA · MENU BAR
            </p>
            <p className="mt-0.5 text-xs text-slate">
              Pin up to {BARISTA_MENU_MAX_PINS} shortcuts to your top bar.
            </p>
          </div>
          <button
            type="button"
            onClick={() => commit(defaultMenuPinsForDesk(activeDesk))}
            className="cursor-pointer border border-[var(--hairline)] bg-burlap-card px-2 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-slate hover:border-ink hover:text-ink"
          >
            Reset
          </button>
        </div>

        <ul className="mt-3 max-h-72 space-y-1.5 overflow-y-auto pr-1">
          {BARISTA_MENU_CATALOG.map((item) => {
            const pinned = pins.includes(item.id);
            const idx = pins.indexOf(item.id);
            const atLimit = !pinned && pins.length >= BARISTA_MENU_MAX_PINS;
            return (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 border border-[var(--hairline)] bg-burlap-card px-2.5 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink">
                    {item.label}
                  </p>
                  <p className="truncate text-[11px] text-slate">{item.summary}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {pinned && (
                    <>
                      <button
                        type="button"
                        disabled={idx <= 0}
                        onClick={() => commit(moveMenuPin(pins, item.id, -1))}
                        aria-label={`Move ${item.label} left`}
                        className="h-7 w-6 cursor-pointer border border-[var(--hairline)] bg-fabric-parchment font-mono text-[10px] text-ink disabled:opacity-30"
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        disabled={idx >= pins.length - 1}
                        onClick={() => commit(moveMenuPin(pins, item.id, 1))}
                        aria-label={`Move ${item.label} right`}
                        className="h-7 w-6 cursor-pointer border border-[var(--hairline)] bg-fabric-parchment font-mono text-[10px] text-ink disabled:opacity-30"
                      >
                        →
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={atLimit}
                    onClick={() => commit(toggleMenuPin(pins, item.id))}
                    className={`min-h-[28px] cursor-pointer border px-2 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] disabled:cursor-not-allowed disabled:opacity-40 ${
                      pinned
                        ? "border-[var(--ink)] bg-[var(--ink)] text-parchment"
                        : "border-[var(--hairline)] bg-fabric-parchment text-ink hover:border-ink"
                    }`}
                  >
                    {pinned ? "Pinned" : "Pin"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
