/**
 * Recipe-to-stock deduction note — Kitchen-POS pattern.
 * Simple visual reminder inside Recipe Costing.
 */
import { Cap } from "@/components/oss/kit";

export function RecipeStockNote() {
  return (
    <div className="mt-4 border border-[var(--hairline)] bg-[var(--parchment)] p-3">
      <Cap>STOCK DEDUCTION NOTE</Cap>
      <p className="mt-1 text-sm text-slate">
        When this recipe is sold on the POS, the register already posts a sale move for retail bags. For drinks, use the Inventory tab to record waste or adjust ingredients after service. Full automatic recipe-to-ingredient deduction can be added later without changing the POS flow.
      </p>
      <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        KITCHEN-POS PATTERN · KEEPS EXISTING POS + INVENTORY SIMPLE
      </p>
    </div>
  );
}
