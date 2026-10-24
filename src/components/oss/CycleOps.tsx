/**
 * COOPERATIVE PURCHASE · member side of order cycles
 *
 *  CycleCommitBox (openfoodfoundation/openfoodnetwork): a signed-in member
 *    commits kg to a listing inside an open cycle's window (cycle_commit);
 *    a second commit replaces the first; withdraw until the window closes.
 *  MyCycleAccount (foodcoops/foodsoft): the member's own ledger across every
 *    cycle — committed vs allocated kg (pro-rata when over-subscribed),
 *    charges, fees, payments, and the draft orders finalize wrote for them.
 *  ProducerShopfront (OFN enterprise page): a seller's listings and the open
 *    cycles carrying them, on their public profile.
 */
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { isRowId, supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { Btn, Cap, Err, In, Receipt, Table, fmtDate, fmtUsd } from "@/components/oss/kit";
import PayButton from "@/components/payments/PayButton";

const errText = (e: { message?: string } | null) => e?.message?.replace(/^.*?:\s*/, "") ?? "unreachable";

export function CycleCommitBox({ cycleId, listings, accent, onDone }: { cycleId: string; listings: { id: string; title: string; min_commit_kg?: number | null }[]; accent: string; onDone?: () => void }) {
  const { user } = useAuth();
  const [kg, setKg] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (!user) {
    return (
      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
        <Link to="/account" className="underline" style={{ color: accent }}>SIGN IN</Link> TO COMMIT AS A MEMBER — COMMITMENTS ARE CHARGED ON FINALIZE.
      </p>
    );
  }
  const commit = async (listing: string) => {
    setErr(null);
    const { data, error } = await supabase.rpc("cycle_commit", { p_cycle: cycleId, p_listing: listing, p_kg: Number(kg[listing]) });
    if (error) return setErr(errText(error));
    const d = data as { kg: number; committedKg: number; availableKg: number | null };
    setMsg(`COMMITTED ${d.kg} KG · CYCLE TOTAL ${d.committedKg}${d.availableKg != null ? ` OF ${d.availableKg}` : ""} KG${d.availableKg != null && d.committedKg > d.availableKg ? " — OVER-SUBSCRIBED, ALLOCATED PRO-RATA ON FINALIZE" : ""}`);
    onDone?.();
  };
  const withdraw = async (listing: string) => {
    setErr(null);
    const { error } = await supabase.rpc("cycle_withdraw", { p_cycle: cycleId, p_listing: listing });
    if (error) return setErr(errText(error));
    setMsg("COMMITMENT WITHDRAWN");
    onDone?.();
  };
  return (
    <div className="mt-3 border-t border-[var(--hairline)] pt-3">
      <Cap>COMMIT AS A MEMBER</Cap>
      {listings.map((l) => (
        <div key={l.id} className="mt-2 grid grid-cols-[1fr_90px_auto_auto] items-center gap-2">
          <span className="text-sm text-ink">{l.title}</span>
          <In type="number" min={l.min_commit_kg ?? 0} placeholder={`≥ ${l.min_commit_kg ?? 1} kg`} value={kg[l.id] ?? ""} onChange={(e) => setKg({ ...kg, [l.id]: e.target.value })} aria-label={`Kilograms of ${l.title}`} />
          <Btn accent={accent} disabled={!(Number(kg[l.id]) > 0)} onClick={() => void commit(l.id)}>COMMIT</Btn>
          <button type="button" onClick={() => void withdraw(l.id)} className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate underline">WITHDRAW</button>
        </div>
      ))}
      <Receipt msg={msg} accent={accent} />
      <Err msg={err} />
    </div>
  );
}

interface CycleAccount {
  balanceUsd: number;
  cycles: {
    cycleId: string;
    name: string;
    status: string;
    closesAt: string;
    balanceUsd: number;
    commits: { listingId: string; title: string | null; committedKg: number; allocatedKg: number | null; orderId: string | null }[];
    lines: { kind: string; amountUsd: number; memo: string; at: string }[];
  }[];
}

export function MyCycleAccount({ accent }: { accent: string }) {
  const { user } = useAuth();
  const [acct, setAcct] = useState<CycleAccount | null>(null);
  const [orders, setOrders] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("my_cycle_account");
    if (error) return setErr(errText(error));
    const a = data as CycleAccount;
    setAcct(a);
    const ids = a.cycles.flatMap((c) => c.commits.map((x) => x.orderId)).filter((x): x is string => !!x);
    if (ids.length) {
      const { data: os } = await supabase.from("orders").select("id,status").in("id", ids);
      setOrders(Object.fromEntries(((os as { id: string; status: string }[]) ?? []).map((o) => [o.id, o.status])));
    }
  }, []);
  useEffect(() => {
    if (user) void load();
  }, [user, load]);
  if (!user) return <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">SIGN IN TO SEE YOUR MEMBER ACCOUNT ACROSS CYCLES.</p>;

  const decide = async (order: string, accept: boolean) => {
    setErr(null);
    const { error } = await supabase.rpc("confirm_draft_order", { p_order: order, p_accept: accept });
    if (error) return setErr(errText(error));
    void load();
  };

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <Cap>MY MEMBER ACCOUNT — EVERY CYCLE</Cap>
        <span className="font-mono text-sm font-semibold" style={{ color: (acct?.balanceUsd ?? 0) > 0 ? "var(--oxblood)" : "var(--status-verified)" }}>
          {(acct?.balanceUsd ?? 0) > 0 ? `OWES ${fmtUsd(Number(acct!.balanceUsd))}` : "SETTLED"}
        </span>
      </div>
      {acct && acct.cycles.length === 0 && <p className="mt-2 text-sm text-slate">No commitments yet — commit inside an open cycle under ORDER CYCLES.</p>}
      {acct?.cycles.map((c) => (
        <div key={c.cycleId} className="mt-4 border border-[var(--hairline)] p-3">
          <p className="font-display text-base text-ink">{c.name}</p>
          <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">{c.status} · CLOSES {fmtDate(c.closesAt)} · BALANCE {fmtUsd(Number(c.balanceUsd))}</p>
          {Number(c.balanceUsd) > 0 && (
            <div className="mt-2">
              <PayButton kind="cycle" refId={c.cycleId} accent={accent} onPaid={() => void load()} />
            </div>
          )}
          <Table
            head={["LISTING", "COMMITTED", "ALLOCATED", "DRAFT ORDER"]}
            rows={c.commits.map((x) => {
              const st = x.orderId ? orders[x.orderId] : null;
              return [
                x.title ?? x.listingId.slice(0, 8),
                `${x.committedKg} KG`,
                x.allocatedKg == null ? "ON FINALIZE" : `${x.allocatedKg} KG${Number(x.allocatedKg) < Number(x.committedKg) ? " · PRO-RATA" : ""}`,
                !x.orderId ? "—" : st === "draft" ? (
                  <span key="o" className="flex gap-2">
                    <button type="button" className="font-mono text-[10px] uppercase underline" style={{ color: accent }} onClick={() => void decide(x.orderId!, true)}>CONFIRM</button>
                    <button type="button" className="font-mono text-[10px] uppercase text-slate underline" onClick={() => void decide(x.orderId!, false)}>DECLINE</button>
                  </span>
                ) : (st ?? "…").toUpperCase(),
              ];
            })}
          />
          {c.lines.length > 0 && <Table head={["DATE", "KIND", "AMOUNT", "MEMO"]} rows={c.lines.map((l) => [fmtDate(l.at), l.kind.toUpperCase(), fmtUsd(Number(l.amountUsd)), l.memo])} />}
        </div>
      ))}
      <Err msg={err} />
    </div>
  );
}

interface Shopfront {
  seller: { id: string; name: string } | null;
  listings: { id: string; title: string; type: string; pricePerKg: number | null; quantityKg: number | null; minCommitKg: number | null; status: string | null; committedKg: number }[];
  openCycles: { id: string; name: string; opensAt: string; closesAt: string; coordinator: string; listingIds: string[]; feePct: number; feeFlatUsd: number }[];
}

export function ProducerShopfront({ sellerId, accent = "var(--c-roaster)" }: { sellerId: string | null | undefined; accent?: string }) {
  const [s, setS] = useState<Shopfront | null>(null);
  useEffect(() => {
    if (!isRowId(sellerId)) return;
    void supabase.rpc("producer_shopfront", { p_seller: sellerId }).then(({ data }) => setS((data as Shopfront) ?? null));
  }, [sellerId]);
  if (!s || (!s.listings.length && !s.openCycles.length)) return null;
  return (
    <section className="border-b border-[var(--hairline)]" aria-label="Shopfront">
      <div className="mx-auto max-w-[1296px] px-4 py-16 md:px-8">
        <p className="kicker" style={{ color: accent }}>SHOPFRONT — WHAT {s.seller?.name?.toUpperCase() ?? "THIS PRODUCER"} SELLS</p>
        <div className="mt-4">
          <Table
            head={["LISTING", "TYPE", "$/KG", "AVAILABLE", "COMMITTED"]}
            rows={s.listings.map((l) => [l.title, (l.type ?? "").replace("_", " ").toUpperCase(), l.pricePerKg != null ? fmtUsd(Number(l.pricePerKg)) : "—", l.quantityKg != null ? `${l.quantityKg} KG` : "—", `${l.committedKg} KG`])}
          />
        </div>
        {s.openCycles.length > 0 && (
          <div className="mt-6">
            <Cap>OPEN BUYING CYCLES CARRYING THESE LOTS</Cap>
            <ul className="mt-2 space-y-2">
              {s.openCycles.map((c) => (
                <li key={c.id} className="border border-[var(--hairline)] p-3">
                  <span className="font-display text-base text-ink">{c.name}</span>
                  <span className="ml-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                    {fmtDate(c.opensAt)} → {fmtDate(c.closesAt)} · {c.coordinator}
                    {Number(c.feePct) || Number(c.feeFlatUsd) ? ` · FEE ${c.feePct}% + ${fmtUsd(Number(c.feeFlatUsd))}` : ""}
                  </span>
                  <Link to="/app/market?tab=group" className="ml-3 font-mono text-[10px] uppercase tracking-[0.12em] underline" style={{ color: accent }}>
                    JOIN THE CYCLE →
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">ORDER DIRECT, OR JOIN AN OPEN ORDER CYCLE FOR A SHARE OF A LARGER LOT</p>
      </div>
    </section>
  );
}
