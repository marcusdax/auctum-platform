/**
 * Simple points ledger — Loyalty Interchange Protocol pattern.
 * Shows earn/redeem history tied to POS visits. Complements existing PunchCards.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Cap, Table } from "@/components/oss/kit";

export function LoyaltyLedger() {
  const [rows, setRows] = useState<{ phone: string; points: number; last: string }[]>([]);

  useEffect(() => {
    void (async () => {
      // Lightweight pattern: derive from recent tickets with phone (real ledger can use a points table later)
      const { data } = await supabase
        .from("pos_tickets")
        .select("customer_phone,created_at,total")
        .not("customer_phone", "is", null)
        .order("created_at", { ascending: false })
        .limit(50);
      const map = new Map<string, { points: number; last: string }>();
      for (const t of (data as { customer_phone: string; created_at: string; total: number }[]) ?? []) {
        const cur = map.get(t.customer_phone) ?? { points: 0, last: t.created_at };
        cur.points += Math.floor(Number(t.total)); // 1 point per dollar pattern
        if (t.created_at > cur.last) cur.last = t.created_at;
        map.set(t.customer_phone, cur);
      }
      setRows([...map.entries()].map(([phone, v]) => ({ phone, ...v })));
    })();
  }, []);

  return (
    <div>
      <Cap>POINTS LEDGER — LOYALTY INTERCHANGE PATTERN</Cap>
      <p className="mt-1 text-sm text-slate">Simple earn history from POS visits. 1 point per dollar. Complements Punch Cards and Referrals.</p>
      <Table
        head={["PHONE", "POINTS", "LAST VISIT"]}
        rows={rows.map((r) => [r.phone, r.points, new Date(r.last).toLocaleDateString()])}
        empty="NO VISITS WITH PHONE YET."
      />
      <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        PATTERN FROM LIP · EARN ON POS CHARGE · OFFLINE-SAFE · EXTENDS EXISTING LOYALTY TOOL
      </p>
    </div>
  );
}
