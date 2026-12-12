/**
 * Kitchen Display (KDS) — FloCafe-inspired pattern with aesthetic polish.
 * Clean status cards, shop accent, simple for non-technical baristas.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Cap, Btn } from "@/components/oss/kit";

const SHOP = "var(--c-shop)";
const WAITING = "var(--status-review)";
const READY = "var(--status-verified)";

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
        kds_status: (t as { kds_status?: SimpleTicket["kds_status"] }).kds_status || "waiting",
      })) ?? []
    );
  };

  useEffect(() => {
    void load();
    const i = setInterval(() => void load(), 15000);
    return () => clearInterval(i);
  }, []);

  const setStatus = async (id: string, status: "waiting" | "preparing" | "ready") => {
    setTickets((ts) => ts.map((t) => (t.id === id ? { ...t, kds_status: status } : t)));
    setMsg(`Ticket moved to ${status.toUpperCase()}`);
  };

  const columns = [
    { key: "waiting" as const, label: "WAITING", color: WAITING },
    { key: "preparing" as const, label: "PREPARING", color: SHOP },
    { key: "ready" as const, label: "READY", color: READY },
  ];

  return (
    <div>
      <Cap>KITCHEN DISPLAY — CLEAN BOARD</Cap>
      <p className="mt-1 text-sm text-slate">Tap to advance. Designed for the pass — big type, clear status, no extra steps.</p>
      {msg && <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em]" style={{ color: SHOP }}>{msg}</p>}

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
        {columns.map((col) => (
          <section key={col.key} className="rounded-sm border border-[var(--hairline)] bg-fabric-parchment p-3 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em]" style={{ color: col.color }}>
                {col.label}
              </p>
              <span className="rounded-full border px-2 py-0.5 font-mono text-[9px]" style={{ borderColor: col.color, color: col.color }}>
                {tickets.filter((t) => t.kds_status === col.key).length}
              </span>
            </div>
            <ul className="mt-3 space-y-2">
              {tickets
                .filter((t) => t.kds_status === col.key)
                .map((t) => (
                  <li key={t.id} className="rounded-sm border border-[var(--hairline)] bg-burlap-card p-2.5">
                    <p className="font-mono text-sm font-semibold text-ink">R{t.receipt_no}</p>
                    <ul className="mt-1 space-y-0.5 font-mono text-[11px] text-slate">
                      {t.lines.map((l, i) => (
                        <li key={i}>{l.qty}× {l.name}</li>
                      ))}
                    </ul>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {col.key !== "preparing" && (
                        <Btn accent={SHOP} onClick={() => void setStatus(t.id, "preparing")}>
                          PREP
                        </Btn>
                      )}
                      {col.key !== "ready" && (
                        <Btn accent={READY} onClick={() => void setStatus(t.id, "ready")}>
                          READY
                        </Btn>
                      )}
                    </div>
                  </li>
                ))}
              {tickets.filter((t) => t.kds_status === col.key).length === 0 && (
                <li className="py-4 text-center font-mono text-[9px] uppercase tracking-[0.12em] text-slate">Empty</li>
              )}
            </ul>
          </section>
        ))}
      </div>
      <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        FLOCAFE KDS PATTERN · CLEAN CARDS · SHOP ACCENT · WORKS WITH EXISTING TICKETS
      </p>
    </div>
  );
}
