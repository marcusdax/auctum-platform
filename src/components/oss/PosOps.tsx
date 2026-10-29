/**
 * SHOP · POS Integration — the live register (opensourcepos / Odoo POS patterns),
 * backed by supabase/migrations/20261028000000_pos.sql.
 *
 *   Register  tap or scan (camera BarcodeDetector, or a USB scanner / keyed SKU),
 *             cash / card / other tender with change due, optional customer phone
 *             (loyalty visit + referral conversion), charges queue offline and sync
 *             idempotently.
 *   Tickets   printable receipt, email receipt, void (same shift), line refunds.
 *   Shift     opening float, counted cash at close, Z-report with variance.
 * Signed out (or without Shop Pro) the demo register from misctools is shown instead.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { outboxFlush, outboxRead, outboxWrite, useOnline } from "@/lib/offline";
import { Btn, Cap, Err, In, Lbl, Receipt, Sel, Table, fmtDate } from "@/components/oss/kit";

const SHOP = "var(--c-shop)";
const TAX_RATE = 0.0875;
const OUTBOX = "pos-charges";
const money = (n: number | string | null | undefined) => `$${Number(n ?? 0).toFixed(2)}`;

interface MenuItem { id: string; sku: string; name: string; category: string; price: number; barcode?: string | null }
interface TicketLine { menu_item_id: string; sku: string; name: string; category: string; qty: number; price: number }
interface Ticket {
  id: string; receipt_no: number; lines: TicketLine[]; subtotal: number; tax: number; total: number; tender: string;
  cash_tendered: number | null; change_due: number | null; customer_phone: string | null; status: string; refunded: TicketLine[];
  hash: string; created_at: string;
}
interface Queued { key: string; lines: { menu_item_id: string; qty: number; price: number; name: string; sku: string; category: string }[]; tender: string; cash: number | null; phone: string | null; ref: string | null; at: string }

const rpcMsg = (e: { message?: string } | null) => (e?.message ?? "UNREACHABLE").toUpperCase();

/** Printable receipt in a new window (print CSS; 80 mm thermal friendly). */
function printReceipt(t: Ticket, shopName: string) {
  const w = window.open("", "_blank", "width=380,height=640");
  if (!w) return;
  const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
  const rows = t.lines.map((l) => `<tr><td>${l.qty} × ${esc(l.name)}</td><td>${money(l.qty * l.price)}</td></tr>`).join("");
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Receipt R${t.receipt_no}</title>
<style>@page{size:80mm auto;margin:4mm}body{font:12px/1.4 monospace;width:72mm;margin:0 auto;color:#000}h1{font-size:14px;text-align:center;margin:0 0 4px}
table{width:100%;border-collapse:collapse}td:last-child{text-align:right}hr{border:0;border-top:1px dashed #000}.c{text-align:center}</style></head>
<body><h1>${esc(shopName)}</h1><p class="c">RECEIPT R${t.receipt_no}<br>${new Date(t.created_at).toLocaleString()}</p><hr><table>${rows}</table><hr>
<table><tr><td>SUBTOTAL</td><td>${money(t.subtotal)}</td></tr><tr><td>TAX</td><td>${money(t.tax)}</td></tr><tr><td><b>TOTAL</b></td><td><b>${money(t.total)}</b></td></tr>
<tr><td>PAID — ${esc(t.tender.toUpperCase())}</td><td>${t.cash_tendered != null ? money(t.cash_tendered) : ""}</td></tr>${t.change_due != null ? `<tr><td>CHANGE</td><td>${money(t.change_due)}</td></tr>` : ""}</table>
${t.status !== "paid" ? `<p class="c"><b>${esc(t.status.toUpperCase())}</b></p>` : ""}<hr><p class="c" style="word-break:break-all;font-size:9px">SHA-256 ${t.hash}</p>
<script>window.onload=()=>{window.print()}</script></body></html>`);
  w.document.close();
}

/** Camera barcode scan via the BarcodeDetector API (Chrome/Android; USB scanners type into the SKU field instead). */
function CameraScan({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let stream: MediaStream | null = null;
    let stop = false;
    const Detector = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
    if (!Detector) {
      setErr("THIS BROWSER HAS NO BARCODE DETECTOR — USE A USB SCANNER OR TYPE THE SKU.");
      return;
    }
    const det = new Detector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "qr_code"] });
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (!video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        const tick = async () => {
          if (stop || !video.current) return;
          const found = await det.detect(video.current).catch(() => []);
          if (found[0]?.rawValue) return onCode(found[0].rawValue);
          requestAnimationFrame(() => void tick());
        };
        void tick();
      } catch {
        setErr("CAMERA NOT AVAILABLE OR NOT ALLOWED.");
      }
    })();
    return () => {
      stop = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onCode]);
  return (
    <div className="mt-2 border border-[var(--hairline)] p-2">
      {err ? <Err msg={err} /> : <video ref={video} className="w-full max-w-sm" muted playsInline />}
      <Btn accent="var(--oxblood)" onClick={onClose}>
        CLOSE CAMERA
      </Btn>
    </div>
  );
}

export function PosRegister({ demo }: { demo: ReactNode }) {
  const { user, can, entitlements } = useAuth();
  const live = !!user && entitlements.mode === "member" && can("tool:pos-integration");
  const online = useOnline();
  const [items, setItems] = useState<MenuItem[]>([]);
  const [ticket, setTicket] = useState<Record<string, number>>({});
  const [tender, setTender] = useState<"cash" | "card" | "other">("card");
  const [cash, setCash] = useState("");
  const [phone, setPhone] = useState("");
  const [ref, setRef] = useState("");
  const [code, setCode] = useState("");
  const [camera, setCamera] = useState(false);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [queued, setQueued] = useState(() => outboxRead<Queued>(OUTBOX).length);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<Ticket | null>(null);
  const [refundQty, setRefundQty] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const [emailTo, setEmailTo] = useState("");
  const [shopName, setShopName] = useState("Your shop");
  useEffect(() => {
    if (!user) return;
    void supabase.from("accounts").select("business_name,display_name").eq("user_id", user.id).maybeSingle().then(({ data }) => {
      const a = data as { business_name: string | null; display_name: string } | null;
      if (a) setShopName(a.business_name || a.display_name || "Your shop");
    });
  }, [user]);

  const loadTickets = useCallback(async () => {
    const { data } = await supabase.from("pos_tickets").select("*").order("created_at", { ascending: false }).limit(50);
    setTickets((data as Ticket[]) ?? []);
  }, []);

  useEffect(() => {
    if (!live) return;
    void supabase.from("menu_items").select("id,sku,name,category,price,barcode").eq("active", true).then(({ data }) => setItems((data as MenuItem[]) ?? []));
    void loadTickets();
  }, [live, loadTickets]);

  // offline charges sync when the connection returns (idempotent on their key)
  useEffect(() => {
    if (!live || !online || outboxRead<Queued>(OUTBOX).length === 0) return;
    void outboxFlush<Queued>(OUTBOX, async (q) => {
      const { error } = await supabase.rpc("pos_charge", { p_key: q.key, p_lines: q.lines, p_tender: q.tender, p_cash: q.cash, p_phone: q.phone, p_tax_rate: TAX_RATE });
      return !error;
    }).then((r) => {
      setQueued(r.left);
      if (r.sent) {
        setMsg(`${r.sent} OFFLINE CHARGE${r.sent === 1 ? "" : "S"} SYNCED`);
        void loadTickets();
      }
    });
  }, [live, online, loadTickets]);

  const lines = useMemo(
    () =>
      Object.entries(ticket)
        .map(([id, qty]) => ({ item: items.find((i) => i.id === id)!, qty }))
        .filter((l) => l.item && l.qty > 0),
    [ticket, items]
  );
  const subtotal = lines.reduce((a, l) => a + l.qty * Number(l.item.price), 0);
  const total = Math.round(subtotal * 100) / 100 + Math.round(subtotal * TAX_RATE * 100) / 100;
  const change = tender === "cash" && cash !== "" ? Number(cash) - total : null;

  const bump = (id: string, d: number) =>
    setTicket((t) => {
      const n = { ...t, [id]: (t[id] ?? 0) + d };
      if (n[id] <= 0) delete n[id];
      return n;
    });

  const addByCode = useCallback(
    (raw: string) => {
      const c = raw.trim().toUpperCase();
      if (!c) return;
      const hit = items.find((i) => i.sku.toUpperCase() === c || (i.barcode ?? "").toUpperCase() === c);
      if (!hit) return setErr(`NO MENU ITEM WITH SKU OR BARCODE ${c}`);
      setErr(null);
      bump(hit.id, 1);
      setCode("");
      setCamera(false);
    },
    [items]
  );

  if (!live) return <>{demo}</>;

  const charge = async () => {
    setErr(null);
    setMsg(null);
    if (!lines.length) return setErr("TICKET IS EMPTY.");
    if (tender === "cash" && !(Number(cash) >= total)) return setErr(`CASH TENDERED MUST COVER ${money(total)}.`);
    const q: Queued = {
      key: crypto.randomUUID(),
      lines: lines.map((l) => ({ menu_item_id: l.item.id, qty: l.qty, price: Number(l.item.price), name: l.item.name, sku: l.item.sku, category: l.item.category })),
      tender,
      cash: tender === "cash" ? Number(cash) : null,
      phone: phone.trim() || null,
      ref: tender !== "cash" ? (ref.trim() || null) : null,
      at: new Date().toISOString(),
    };
    setBusy(true);
    const { data, error } = online ? await supabase.rpc("pos_charge", { p_key: q.key, p_lines: q.lines, p_tender: q.tender, p_cash: q.cash, p_phone: q.phone, p_tax_rate: TAX_RATE }) : { data: null, error: { message: "offline" } };
    setBusy(false);
    if (error && (!online || /fetch|network|offline/i.test(error.message))) {
      outboxWrite(OUTBOX, [...outboxRead<Queued>(OUTBOX), q]);
      setQueued(outboxRead<Queued>(OUTBOX).length);
      setTicket({});
      setCash("");
      return setMsg(`OFFLINE — CHARGE ${money(total)} QUEUED ON THIS TILL · SYNCS WHEN ONLINE${change != null ? ` · CHANGE ${money(change)}` : ""}`);
    }
    if (error) return setErr(rpcMsg(error));
    const t = data as Ticket;
    setTicket({});
    setCash("");
    setPhone("");
    setRef("");
    await loadTickets();
    setMsg(`R${t.receipt_no} · ${money(t.total)} ${t.tender.toUpperCase()}${t.change_due != null ? ` · CHANGE ${money(t.change_due)}` : ""}${t.customer_phone ? " · VISIT RECORDED" : ""}`);
  };

  const act = async (fn: string, args: Record<string, unknown>, done: (d: Record<string, unknown>) => string) => {
    setErr(null);
    setMsg(null);
    const { data, error } = await supabase.rpc(fn, args);
    if (error) return setErr(rpcMsg(error));
    await loadTickets();
    setMsg(done(data as Record<string, unknown>));
  };

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <Cap>REGISTER — LIVE · TAX {(TAX_RATE * 100).toFixed(2)}% · {online ? "ONLINE" : "OFFLINE — CHARGES QUEUE ON THIS TILL"}</Cap>
        {queued > 0 && <span className="font-mono text-[10px] uppercase tracking-[0.12em]" style={{ color: "var(--status-review)" }}>{queued} CHARGE(S) WAITING TO SYNC</span>}
      </div>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addByCode(code);
            }}
            className="mb-2 flex gap-2"
          >
            <In value={code} onChange={(e) => setCode(e.target.value)} placeholder="SCAN OR TYPE SKU / BARCODE + ENTER" aria-label="SKU or barcode" />
            <Btn accent={SHOP} onClick={() => setCamera((v) => !v)}>
              CAMERA
            </Btn>
          </form>
          {camera && <CameraScan onCode={addByCode} onClose={() => setCamera(false)} />}
          <div className="grid grid-cols-2 gap-2">
            {items.map((i) => (
              <button key={i.id} type="button" onClick={() => bump(i.id, 1)} className="border border-[var(--hairline)] p-3 text-left hover:bg-[var(--parchment-deep)]">
                <span className="block font-mono text-[11px] font-semibold text-ink">{i.name}</span>
                <span className="mt-1 flex justify-between font-mono text-[10px] text-slate">
                  <span>{i.sku}</span>
                  <span style={{ color: SHOP }}>{money(i.price)}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="border border-[var(--hairline)] p-4">
          <ul className="divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
            {lines.map((l) => (
              <li key={l.item.id} className="flex items-center justify-between py-2 font-mono text-[11px]">
                <span>{l.item.name}</span>
                <span className="flex items-center gap-2">
                  <button type="button" onClick={() => bump(l.item.id, -1)} className="h-6 w-6 border border-[var(--hairline)]">−</button>
                  {l.qty}
                  <button type="button" onClick={() => bump(l.item.id, 1)} className="h-6 w-6 border border-[var(--hairline)]">+</button>
                  <span className="w-16 text-right">{money(l.qty * Number(l.item.price))}</span>
                </span>
              </li>
            ))}
            {!lines.length && <li className="py-3 font-mono text-[10px] uppercase text-slate">TAP OR SCAN AN ITEM.</li>}
          </ul>
          <p className="mt-2 text-right font-mono text-sm font-semibold">TOTAL {money(total)}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Lbl label="TENDER">
              <Sel value={tender} onChange={(e) => setTender(e.target.value as "cash")}>
                <option value="card">CARD</option>
                <option value="cash">CASH</option>
                <option value="momo">MOMO</option>
                <option value="zalopay">ZALOPAY</option>
                <option value="bank">BANK TRANSFER</option>
                <option value="other">OTHER</option>
              </Sel>
            </Lbl>
            {tender === "cash" && (
              <Lbl label={change != null && change >= 0 ? `CASH — CHANGE ${money(change)}` : "CASH TENDERED"}>
                <In type="number" step="0.01" value={cash} onChange={(e) => setCash(e.target.value)} />
              </Lbl>
            )}
            {tender !== "cash" && (
              <div className="col-span-2">
                <Lbl label="REFERENCE # (CARD / MOMO / ZALOPAY / BANK)">
                  <In value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Transaction or approval code" />
                </Lbl>
              </div>
            )}
            <div className="col-span-2">
              <Lbl label="CUSTOMER PHONE (OPTIONAL — VISIT, LOYALTY, REFERRAL)">
                <In value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
              </Lbl>
            </div>
          </div>
          <div className="mt-3">
            <Btn accent={SHOP} solid disabled={busy || !lines.length} onClick={() => void charge()}>
              {busy ? "CHARGING…" : `CHARGE ${money(total)}`}
            </Btn>
          </div>
        </div>
      </div>
      <Receipt msg={msg} accent={SHOP} />
      <Err msg={err} />

      <div className="mt-5">
        <Cap>TICKETS</Cap>
        <Table
          head={["R#", "TIME", "ITEMS", "TOTAL", "TENDER", "STATUS", ""]}
          rows={tickets.map((t) => [
            `R${t.receipt_no}`,
            fmtDate(t.created_at),
            t.lines.map((l) => `${l.qty}× ${l.name}`).join(" · "),
            money(t.total),
            t.tender.toUpperCase(),
            <span key="s" style={{ color: t.status === "paid" ? "var(--status-verified)" : "var(--oxblood)" }}>{t.status.toUpperCase()}</span>,
            <span key="a" className="flex flex-wrap gap-1">
              <Btn accent={SHOP} onClick={() => printReceipt(t, shopName)}>RECEIPT</Btn>
              <Btn accent={SHOP} onClick={() => { setOpen(t); setRefundQty({}); setReason(""); }}>MANAGE</Btn>
            </span>,
          ])}
          empty="NO TICKETS YET THIS SHIFT."
        />
      </div>

      {open && (
        <div className="mt-3 border border-[var(--hairline)] p-4">
          <Cap>R{open.receipt_no} — {open.status.toUpperCase()}</Cap>
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <Lbl label="EMAIL THE RECEIPT TO">
              <In type="email" value={emailTo} onChange={(e) => setEmailTo(e.target.value)} />
            </Lbl>
            <Btn
              accent={SHOP}
              disabled={!emailTo.trim()}
              onClick={() =>
                void act("pos_email_receipt", { p_ticket: open.id, p_email: emailTo }, () => {
                  void supabase.functions.invoke("email-worker", { body: {} });
                  return `RECEIPT R${open.receipt_no} SENT TO ${emailTo.toUpperCase()}`;
                })
              }
            >
              EMAIL RECEIPT
            </Btn>
          </div>
          <div className="mt-3">
            <Lbl label="REASON (VOID OR REFUND)">
              <In value={reason} onChange={(e) => setReason(e.target.value)} />
            </Lbl>
          </div>
          <Table
            head={["ITEM", "SOLD", "REFUND QTY"]}
            rows={open.lines.map((l) => [
              l.name,
              l.qty,
              <In key="q" type="number" min={0} max={l.qty} value={refundQty[l.menu_item_id] ?? ""} onChange={(e) => setRefundQty({ ...refundQty, [l.menu_item_id]: e.target.value })} className="w-20" />,
            ])}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <Btn
              accent="var(--oxblood)"
              disabled={open.status !== "paid" || reason.trim().length < 3}
              onClick={() => void act("pos_void", { p_ticket: open.id, p_reason: reason }, (d) => `VOIDED R${d.receiptNo} — STOCK RETURNED`).then(() => setOpen(null))}
            >
              VOID TICKET (THIS SHIFT)
            </Btn>
            <Btn
              accent="var(--oxblood)"
              disabled={reason.trim().length < 3 || !Object.values(refundQty).some((v) => Number(v) > 0)}
              onClick={() =>
                void act(
                  "pos_refund",
                  { p_ticket: open.id, p_lines: Object.entries(refundQty).filter(([, v]) => Number(v) > 0).map(([id, v]) => ({ menu_item_id: id, qty: Number(v) })), p_reason: reason },
                  (d) => `REFUND ${money(d.refundAmount as number)} ON R${d.receiptNo} — ${String(d.status).toUpperCase()}`
                ).then(() => setOpen(null))
              }
            >
              REFUND SELECTED
            </Btn>
          </div>
        </div>
      )}
      <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        TENDERS · RECEIPTS · VOIDS · REFUNDS · Z-REPORT
      </p>
    </div>
  );
}

interface Shift { id: string; opened_at: string; opening_float: number; closed_at: string | null; counted_cash: number | null; expected_cash: number | null; variance: number | null; z_report: Record<string, unknown> | null }

export function PosShift() {
  const { user, can, entitlements } = useAuth();
  const live = !!user && entitlements.mode === "member" && can("tool:pos-integration");
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [float, setFloat] = useState("100");
  const [counted, setCounted] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    const { data } = await supabase.from("pos_shifts").select("*").order("opened_at", { ascending: false }).limit(20);
    setShifts((data as Shift[]) ?? []);
  }, []);
  useEffect(() => {
    if (live) void load();
  }, [live, load]);
  if (!live) return <Cap>SIGN IN ON SHOP PRO — SHIFTS AND Z-REPORTS ARE KEPT ON THE SERVER.</Cap>;
  const current = shifts.find((s) => !s.closed_at);
  const run = async (fn: string, args: Record<string, unknown>, ok: string) => {
    setErr(null);
    setMsg(null);
    const { error } = await supabase.rpc(fn, args);
    if (error) return setErr(rpcMsg(error));
    await load();
    setMsg(ok);
  };
  return (
    <div>
      <Cap>SHIFT — OPENING FLOAT, COUNTED CASH, Z-REPORT</Cap>
      {current ? (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <p className="font-mono text-[11px] text-ink">OPEN SINCE {fmtDate(current.opened_at)} · FLOAT {money(current.opening_float)}</p>
          <Lbl label="COUNTED CASH IN DRAWER">
            <In type="number" step="0.01" value={counted} onChange={(e) => setCounted(e.target.value)} className="w-32" />
          </Lbl>
          <Btn accent="var(--oxblood)" disabled={counted === ""} onClick={() => void run("pos_close_shift", { p_counted: Number(counted) }, "SHIFT CLOSED — Z-REPORT STORED")}>
            CLOSE SHIFT
          </Btn>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Lbl label="OPENING FLOAT">
            <In type="number" step="0.01" value={float} onChange={(e) => setFloat(e.target.value)} className="w-32" />
          </Lbl>
          <Btn accent={SHOP} onClick={() => void run("pos_open_shift", { p_float: Number(float) }, "SHIFT OPEN")}>
            OPEN SHIFT
          </Btn>
        </div>
      )}
      <Receipt msg={msg} accent={SHOP} />
      <Err msg={err} />
      <div className="mt-4">
        <Table
          head={["OPENED", "CLOSED", "TICKETS", "GROSS", "EXPECTED CASH", "COUNTED", "VARIANCE"]}
          rows={shifts.filter((s) => s.closed_at).map((s) => [
            fmtDate(s.opened_at),
            fmtDate(s.closed_at),
            String(s.z_report?.tickets ?? "—"),
            money(s.z_report?.grossSales as number),
            money(s.expected_cash),
            money(s.counted_cash),
            <span key="v" style={{ color: Number(s.variance) === 0 ? "var(--status-verified)" : "var(--oxblood)" }}>{money(s.variance)}</span>,
          ])}
          empty="NO CLOSED SHIFTS YET."
        />
      </div>
    </div>
  );
}

