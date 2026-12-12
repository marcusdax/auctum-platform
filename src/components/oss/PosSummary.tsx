/**
 * POS Summary — FloCafe-inspired live metrics for the shop desk.
 * Clean cards: tickets today, tender mix, open charges, low-stock reminder.
 * Mounted as a tab under pos-integration.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Cap } from "@/components/oss/kit";
import { outboxRead } from "@/lib/offline";

const SHOP = "var(--c-shop)";
const VERIFIED = "var(--status-verified)";
const REVIEW = "var(--status-review)";

interface Summary {
  tickets: number;
  total: number;
  cash: number;
  card: number;
  other: number;
  queued: number;
}

export function PosSummary() {
  const [s, setS] = useState<Summary>({ tickets: 0, total: 0, cash: 0, card: 0, other: 0, queued: 0 });

  useEffect(() => {
    void (async () => {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const { data } = await supabase
        .from("pos_tickets")
        .select("total,tender,status")
        .gte("created_at", start.toISOString())
        .eq("status", "paid");
      const rows = (data as { total: number; tender: string }[]) ?? [];
      const summary: Summary = {
        tickets: rows.length,
        total: rows.reduce((a, r) => a + Number(r.total), 0),
        cash: rows.filter((r) => r.tender === "cash").reduce((a, r) => a + Number(r.total), 0),
        card: rows.filter((r) => r.tender === "card").reduce((a, r) => a + Number(r.total), 0),
        other: rows.filter((r) => r.tender === "other").reduce((a, r) => a + Number(r.total), 0),
        queued: outboxRead(OUTBOX).length,
      };
      setS(summary);
    })();
  }, []);

  const money = (n: number) => `$${n.toFixed(2)}`;

  return (
    <div>
      <Cap>POS SUMMARY — TODAY</Cap>
      <p className="mt-1 text-sm text-slate">Live view of the register. FloCafe-style metrics, shop colors, no extra screens.</p>

      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-sm border border-[var(--hairline)] bg-[var(--parchment)] p-3">
          <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">Tickets</p>
          <p className="mt-1 font-mono text-2xl font-semibold" style={{ color: SHOP }}>{s.tickets}</p>
        </div>
        <div className="rounded-sm border border-[var(--hairline)] bg-[var(--parchment)] p-3">
          <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">Total</p>
          <p className="mt-1 font-mono text-2xl font-semibold" style={{ color: SHOP }}>{money(s.total)}</p>
        </div>
        <div className="rounded-sm border border-[var(--hairline)] bg-[var(--parchment)] p-3">
          <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">Cash</p>
          <p className="mt-1 font-mono text-xl font-semibold" style={{ color: VERIFIED }}>{money(s.cash)}</p>
        </div>
        <div className="rounded-sm border border-[var(--hairline)] bg-[var(--parchment)] p-3">
          <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">Card / Other</p>
          <p className="mt-1 font-mono text-xl font-semibold" style={{ color: SHOP }}>{money(s.card + s.other)}</p>
        </div>
      </div>

      {s.queued > 0 && (
        <div className="mt-3 border border-[var(--status-review)] bg-[var(--parchment)] p-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em]" style={{ color: REVIEW }}>
            {s.queued} OFFLINE CHARGE{s.queued === 1 ? "" : "S"} WAITING TO SYNC
          </p>
        </div>
      )}

      <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        FLOCAFE REPORT PATTERN · LIVE FROM POS TICKETS · PAIRS WITH REGISTER AND KITCHEN DISPLAY
      </p>
    </div>
  );
}

const OUTBOX = "pos-charges";
