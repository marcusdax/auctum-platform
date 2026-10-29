/**
 * Low-stock alerts + movement summary — FloCafe / OmniPOS pattern.
 * Visual banner and clearer status for the existing Inventory tab.
 */
import { useMemo } from "react";
import { Cap } from "@/components/oss/kit";
import type { InventoryMove } from "@/lib/oss-seeds";

const SHOP = "var(--c-shop)";
const OXBLOOD = "var(--oxblood)";

const REORDER_POINT: Record<string, number> = { ea: 12, kg: 3, l: 10, g: 2000, ml: 5000 };

export function InventoryAlerts({ moves }: { moves: InventoryMove[] }) {
  const onHand = useMemo(() => {
    const map = new Map<string, { sku: string; label: string; unit: string; qty: number }>();
    for (const m of moves) {
      const cur = map.get(m.sku) ?? { sku: m.sku, label: m.label, unit: m.unit, qty: 0 };
      cur.qty += Number(m.qty);
      map.set(m.sku, cur);
    }
    return [...map.values()];
  }, [moves]);

  const low = onHand.filter((o) => o.qty <= (REORDER_POINT[o.unit] ?? 0));

  if (low.length === 0) {
    return (
      <div className="mt-3 border border-[var(--status-verified)] bg-[var(--parchment)] p-3">
        <p className="font-mono text-[10px] uppercase tracking-[0.14em]" style={{ color: "var(--status-verified)" }}>
          ALL STOCK OK — NO REORDER NEEDED
        </p>
      </div>
    );
  }

  return (
    <div className="mt-3 border border-[var(--oxblood)] bg-[var(--parchment)] p-3">
      <Cap style={{ color: OXBLOOD }}>LOW STOCK ALERTS — {low.length} ITEM{low.length === 1 ? "" : "S"}</Cap>
      <ul className="mt-2 space-y-1">
        {low.map((o) => (
          <li key={o.sku} className="flex justify-between font-mono text-[11px]">
            <span>{o.sku} · {o.label}</span>
            <span style={{ color: OXBLOOD }}>
              {Math.round(o.qty * 100) / 100} {o.unit} left
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
        FLOCAFE / OMNIPOS PATTERN · TAP INVENTORY TAB TO RECEIVE OR ADJUST
      </p>
    </div>
  );
}
