import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { menuItemProblem, skuFor } from "@/lib/menuItem";

/** Minimal "add a menu item" form (Phase 3) — the shop's own row in menu_items. */
export default function AddMenuItem({ onAdded }: { onAdded?: (row: Record<string, unknown>) => void }) {
  const { profileId } = useAuth();
  const [f, setF] = useState({ name: "", category: "espresso", price: "" });
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const price = Number(f.price);
    const problem = menuItemProblem({ name: f.name, price });
    if (problem) return setMsg(problem);
    if (!profileId) return setMsg("Finish Settings → Profile first.");
    setBusy(true);
    const { data, error } = await supabase
      .from("menu_items")
      .insert({ shop_id: profileId, name: f.name.trim(), category: f.category, price, sku: skuFor(f.name) })
      .select("*")
      .single();
    setBusy(false);
    if (error || !data) return setMsg("Couldn't save — try again.");
    setMsg(`Added ${f.name.trim()}.`);
    setF({ name: "", category: f.category, price: "" });
    onAdded?.(data as Record<string, unknown>);
  };
  const inp = "border border-[var(--hairline)] bg-transparent px-2 py-1.5 text-sm";
  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="mb-6 flex flex-wrap items-end gap-2" aria-label="Add a menu item">
      <input aria-label="Item name" placeholder="Item name, e.g. Flat white" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inp} />
      <select aria-label="Category" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} className={inp}>
        {["espresso", "filter", "tea", "food", "retail", "other"].map((c) => <option key={c}>{c}</option>)}
      </select>
      <input aria-label="Price" inputMode="decimal" placeholder="Price" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} className={`${inp} w-24`} />
      <button type="submit" disabled={busy} className="border border-[var(--oxblood)] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-oxblood">ADD ITEM</button>
      {msg && <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{msg}</span>}
    </form>
  );
}
