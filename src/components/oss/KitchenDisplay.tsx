/**
 * Kitchen Display (KDS) — FloCafe-inspired pattern.
 * Simple ticket board for non-technical baristas: Waiting → Preparing → Ready.
 * Uses existing pos_tickets. Offline-friendly (reads live when online).
 */
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Cap, Btn } from "@/components/oss/kit";

const SHOP = "var(--c-shop)";

interface SimpleTicket {
  id: string;
  receipt_no: number;
  lines: { name: string; qty: number }[];
  status: string;
  created_at: string;
  kds_status?: "waiting" | "preparing" | "ready";
}

export function KitchenDisplay() {
  const [tickets, setTickets] = useState<SimpleTicket[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const { data } = await supabase
      .from("pos_tickets")
      .select("id,receipt_no,lines,status,created_at")
      .eq("status", "paid")
      .order("created_at", { ascending: false })
      .limit(20);
    setTickets(
      (data as SimpleTicket[])?.map((t) => ({
        ...t,
        kds_status: (t as any).kds_status || "waiting",
      })) ?? []
    );
  };

  useEffect(() => {
    void load();
    const i = setInterval(() => void load(), 15000);
    return () => clearInterval(i);
  }, []);

  const setStatus = async (id: string, status: "waiting" | "preparing" | "ready") => {
    // Pattern: local optimistic update; real persistence can be added via a kds_status column later
    setTickets((ts) => ts.map((t) => (t.id === id ? { ...t, kds_status: status } : t)));
    setMsg(`Ticket moved to ${status.toUpperCase()}`);
  };

  const columns = [
    { key: "waiting" as const, label: "WAITING", color: "var(--status-review)" },
    { key: "preparing" as const, label: "PREPARING", color: SHOP },
    { key: "ready" as const, label: "READY", color: "var(--status-verified)" },
  ];

  return (
    <div>
      <Cap>KITCHEN DISPLAY — SIMPLE BOARD (FLOCAFE PATTERN)</Cap>
      <p className="mt-1 text-sm text-slate">Drag-free. Tap to move tickets. Baristas see what to make next. Refreshes every 15s.</p>
      {msg && <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{msg}</p>}

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        {columns.map((col) => (
          <section key={col.key} className="border border-[var(--hairline)] p-3">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: col.color }}>
              {col.label} · {tickets.filter((t) => t.kds_status === col.key).length}
            </p>
            <ul className="mt-2 space-y-2">
              {tickets
                .filter((t) => t.kds_status === col.key)
                .map((t) => (
                  <li key={t.id} className="border border-[var(--hairline)] p-2">
                    <p className="font-mono text-[11px] font-semibold">R{t.receipt_no}</p>
                    <ul className="mt-1 font-mono text-[10px] text-slate">
                      {t.lines.map((l, i) => (
                        <li key={i}>{l.qty}× {l.name}</li>
                      ))}
                    </ul>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {col.key !== "preparing" && (
                        <Btn accent={SHOP} onClick={() => void setStatus(t.id, "preparing")}>
                          PREP
                        </Btn>
                      )}
                      {col.key !== "ready" && (
                        <Btn accent="var(--status-verified)" onClick={() => void setStatus(t.id, "ready")}>
                          READY
                        </Btn>
                      )}
                    </div>
                  </li>
                ))}
              {tickets.filter((t) => t.kds_status === col.key).length === 0 && (
                <li className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">—</li>
              )}
            </ul>
          </section>
        ))}
      </div>
      <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        PATTERN FROM FLOCAFE KDS · NO NEW TABLES REQUIRED · WORKS WITH EXISTING POS TICKETS
      </p>
    </div>
  );
}
