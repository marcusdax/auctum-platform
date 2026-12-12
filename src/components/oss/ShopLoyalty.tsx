import { NO_BUSINESS, useBusinessId } from "@/lib/owner";
/**
 * SHOP · loyalty extensions
 *
 *  PunchCards (TallyUp / munch-stamp café pattern): phone number is the
 *    identity — no app install. Staff mint a one-time stamp token (QR with a
 *    nonce, 120 s TTL); redeeming it writes stamp_events (nonce UNIQUE) so a
 *    screenshot can never be stamped twice. stamps ≥ threshold → reward,
 *    stamps −= threshold.
 *  Referrals (amicalhq/refref): per-customer codes + share links, attribution
 *    events, reward on first purchase, fraud guards (self-referral, one
 *    reward per referee, unknown codes).
 */
import ToolEmpty from "@/components/app/ToolEmpty";
import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { Link } from "react-router-dom";
import { useTable, newId } from "@/lib/store";
import {
  SEED_LOYALTY_CARDS,
  SEED_REFERRAL_CODES,
  SEED_REFERRAL_EVENTS,
  SEED_STAMP_EVENTS,
  SHOP_ID,
  type LoyaltyCard,
  type ReferralCode,
  type ReferralEvent,
  type StampEvent,
} from "@/lib/oss-seeds";
import { Btn, Cap, Err, In, Lbl, ModeNote, Receipt, Table, fmtDate } from "@/components/oss/kit";

const SHOP = "var(--c-shop)";
const TOKEN_TTL_S = 120;

/** Normalise to digits with leading + so "+1 (718) 555-0133" == "+17185550133". */
/** Compare phones on the national number (last 9 digits): "+84 91 222 3333" === "0912 223 333". Same rule as phone_digits() in SQL. */
export const normPhone = (p: string) => p.replace(/\D/g, "").slice(-9);

interface Token {
  cardId: string;
  nonce: string;
  issuedAt: number;
  svg: string;
}

export function PunchCards() {
  const bizId = useBusinessId(SHOP_ID);
  const cards = useTable<LoyaltyCard>("loyalty_cards", SEED_LOYALTY_CARDS, { column: "created_at" });
  const events = useTable<StampEvent>("stamp_events", SEED_STAMP_EVENTS, { column: "created_at" });
  const [phone, setPhone] = useState("");
  const [holder, setHolder] = useState("");
  const [cardId, setCardId] = useState<string | null>(null);
  const [token, setToken] = useState<Token | null>(null);
  const [scanInput, setScanInput] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [token]);

  const mine = cards.rows.filter((c) => c.shop_id === bizId);
  const card = mine.find((c) => c.id === cardId) ?? null;

  const lookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    const p = normPhone(phone);
    if (p.replace(/\D/g, "").length < 7) return setErr("ENTER A PHONE NUMBER — IT IS THE CARD.");
    const found = mine.find((c) => normPhone(c.phone) === p);
    if (found) {
      setCardId(found.id);
      setMsg(`CARD FOUND — ${found.holder.toUpperCase()}`);
      return;
    }
    if (!holder.trim()) return setErr("NEW NUMBER — ADD THE HOLDER'S NAME TO OPEN A CARD.");
    if (!bizId) return setErr(NO_BUSINESS);
    const row = await cards.insert({ shop_id: bizId, phone: phone.trim(), holder: holder.trim(), stamps: 0, reward_threshold: 9, rewards_issued: 0, created_at: new Date().toISOString() });
    setCardId(row.id);
    setHolder("");
    setMsg(`CARD OPENED — ${row.holder.toUpperCase()} · 0 / 9`);
  };

  const mint = async () => {
    if (!card) return;
    setErr(null);
    setMsg(null);
    const nonce = newId().replace(/-/g, "").slice(0, 16);
    const payload = `AUCTUM-STAMP:${card.id}:${nonce}`;
    const svg = await QRCode.toString(payload, { type: "svg", errorCorrectionLevel: "M", margin: 1 });
    setToken({ cardId: card.id, nonce, issuedAt: Date.now(), svg });
    setScanInput(payload);
    setNow(Date.now());
  };

  const redeem = async () => {
    setErr(null);
    setMsg(null);
    const m = /^AUCTUM-STAMP:([\w-]+):([a-f0-9]{16})$/.exec(scanInput.trim());
    if (!m) return setErr("NOT A STAMP TOKEN.");
    const [, id, nonce] = m;
    const target = mine.find((c) => c.id === id);
    if (!target) return setErr("TOKEN IS FOR A CARD THIS SHOP DOES NOT HOLD.");
    if (events.rows.some((e) => e.nonce === nonce)) return setErr("TOKEN ALREADY USED — ONE STAMP PER TOKEN.");
    if (!token || token.nonce !== nonce) return setErr("TOKEN WAS NOT MINTED AT THIS TILL.");
    if ((Date.now() - token.issuedAt) / 1000 > TOKEN_TTL_S) return setErr("TOKEN EXPIRED — MINT A NEW ONE.");
    await events.insert({ card_id: target.id, delta: 1, staff: "bar-1", nonce, created_at: new Date().toISOString() });
    let stamps = target.stamps + 1;
    let rewards = target.rewards_issued;
    let note = `STAMP ${stamps} / ${target.reward_threshold}`;
    if (stamps >= target.reward_threshold) {
      stamps -= target.reward_threshold;
      rewards += 1;
      note = `REWARD EARNED — FREE DRINK #${rewards} · CARD RESET TO ${stamps}`;
    }
    await cards.update(target.id, { stamps, rewards_issued: rewards });
    setToken(null);
    setScanInput("");
    setMsg(note);
  };

  const left = token ? Math.max(0, TOKEN_TTL_S - Math.floor((now - token.issuedAt) / 1000)) : 0;

  return (
    <div>
      {(!cards.loaded || cards.rows.length === 0) && <ToolEmpty loading={!cards.loaded} what="Digital stamp cards for your regulars: a phone number, a stamp per visit, a reward at the threshold." action="Add your first loyalty card" />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Cap>PUNCH CARDS — PHONE IS THE CARD · NO APP · ONE-TIME STAMP TOKENS</Cap>
        <ModeNote mode={cards.mode} table="loyalty_cards" />
      </div>
      <form onSubmit={lookup} className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <Lbl label="PHONE">
          <In value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 718 555 0133" />
        </Lbl>
        <Lbl label="HOLDER NAME (NEW CARDS ONLY)">
          <In value={holder} onChange={(e) => setHolder(e.target.value)} />
        </Lbl>
        <div className="self-end">
          <Btn type="submit" accent={SHOP}>
            FIND / OPEN CARD
          </Btn>
        </div>
      </form>
      <Err msg={err} />
      <Receipt msg={msg} accent={SHOP} />

      {card && (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="border border-[var(--hairline)] p-4">
            <p className="font-display text-xl text-ink">{card.holder}</p>
            <p className="font-mono text-[10px] text-slate">
              {card.phone} · {card.rewards_issued} REWARDS ISSUED
            </p>
            <div className="mt-3 grid grid-cols-9 gap-1" role="img" aria-label={`${card.stamps} of ${card.reward_threshold} stamps`}>
              {Array.from({ length: card.reward_threshold }, (_, i) => (
                <span key={i} className="flex aspect-square items-center justify-center border font-mono text-[10px]" style={{ borderColor: SHOP, background: i < card.stamps ? SHOP : "transparent", color: i < card.stamps ? "var(--parchment)" : SHOP }}>
                  {i < card.stamps ? "◆" : i + 1}
                </span>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <Btn accent={SHOP} solid onClick={() => void mint()}>
                MINT STAMP TOKEN
              </Btn>
            </div>
            <Table
              head={["WHEN", "STAFF", "NONCE"]}
              rows={events.rows
                .filter((e) => e.card_id === card.id)
                .slice(-5)
                .reverse()
                .map((e) => [fmtDate(e.created_at), e.staff, e.nonce.slice(0, 8)])}
              empty="NO STAMPS YET."
            />
          </div>
          <div className="border border-[var(--hairline)] p-4">
            {token ? (
              <>
                <Cap>CUSTOMER SCANS · EXPIRES IN {left}s</Cap>
                <div className="mx-auto mt-2 w-40" dangerouslySetInnerHTML={{ __html: token.svg }} />
                <Lbl label="REDEEM — SCANNED PAYLOAD">
                  <In value={scanInput} onChange={(e) => setScanInput(e.target.value)} />
                </Lbl>
                <div className="mt-2">
                  <Btn accent={SHOP} solid onClick={() => void redeem()} disabled={left === 0}>
                    REDEEM TOKEN
                  </Btn>
                </div>
              </>
            ) : (
              <Cap>MINT A TOKEN — IT IS GOOD FOR ONE STAMP WITHIN {TOKEN_TTL_S}s, THEN IT IS SPENT.</Cap>
            )}
          </div>
        </div>
      )}

      <div className="mt-5">
        <Cap>ALL CARDS</Cap>
        <Table
          head={["HOLDER", "PHONE", "STAMPS", "REWARDS"]}
          rows={mine.map((c) => [
            <button key="h" type="button" className="underline-offset-2 hover:underline" onClick={() => setCardId(c.id)}>
              {c.holder}
            </button>,
            c.phone,
            `${c.stamps} / ${c.reward_threshold}`,
            c.rewards_issued,
          ])}
        />
      </div>
      <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        PUNCH CARD — PHONE NUMBER IDENTITY + ONE-TIME QR STAMPS
      </p>
    </div>
  );
}

/* ================================================================== */
/* REFERRALS                                                            */
/* ================================================================== */

/** Share links land on a live lot story — a page that always resolves. */
const SHARE_PATH = "/scan/26-007";

export function Referrals() {
  const bizId = useBusinessId(SHOP_ID);
  const codes = useTable<ReferralCode>("referral_codes", SEED_REFERRAL_CODES, { column: "created_at" });
  const evs = useTable<ReferralEvent>("referral_events", SEED_REFERRAL_EVENTS, { column: "created_at" });
  const cards = useTable<LoyaltyCard>("loyalty_cards", SEED_LOYALTY_CARDS);
  const [cf, setCf] = useState({ name: "", phone: "" });
  const [rf, setRf] = useState({ code: "", name: "", phone: "" });
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  const mine = codes.rows.filter((c) => c.shop_id === bizId);
  const stats = useMemo(
    () =>
      Object.fromEntries(
        mine.map((c) => {
          const e = evs.rows.filter((x) => x.code_id === c.id);
          return [c.id, { signups: e.length, converted: e.filter((x) => x.converted_at).length }];
        })
      ),
    [mine, evs.rows]
  );

  const makeCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    if (!cf.name.trim() || normPhone(cf.phone).replace(/\D/g, "").length < 7) return setErr("REFERRER NAME AND PHONE ARE REQUIRED.");
    const existing = mine.find((c) => normPhone(c.referrer_phone) === normPhone(cf.phone));
    if (existing) return setErr(`THIS CUSTOMER ALREADY HAS CODE ${existing.code}.`);
    const base = cf.name.trim().split(/\s+/)[0].toUpperCase().normalize("NFD").replace(/[^A-Z]/g, "").slice(0, 8) || "FRIEND";
    let code = `LEDGER-${base}`;
    if (mine.some((c) => c.code === code)) code = `${code}-${newId().slice(0, 4).toUpperCase()}`;
    if (!bizId) return setErr(NO_BUSINESS);
    await codes.insert({ shop_id: bizId, referrer_name: cf.name.trim(), referrer_phone: cf.phone.trim(), code, created_at: new Date().toISOString() });
    setCf({ name: "", phone: "" });
    setMsg(`CODE ${code} ISSUED`);
  };

  const attribute = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    const code = mine.find((c) => c.code === rf.code.trim().toUpperCase());
    if (!code) return setErr("UNKNOWN CODE.");
    const p = normPhone(rf.phone);
    if (p.replace(/\D/g, "").length < 7 || !rf.name.trim()) return setErr("REFEREE NAME AND PHONE ARE REQUIRED.");
    if (normPhone(code.referrer_phone) === p) return setErr("SELF-REFERRAL BLOCKED — THE REFERRER CANNOT REFER THEMSELVES.");
    if (evs.rows.some((x) => normPhone(x.referee_phone) === p)) return setErr("THIS PHONE WAS ALREADY REFERRED — ONE REWARD PER NEW CUSTOMER.");
    if (mine.some((c) => normPhone(c.referrer_phone) === p) || cards.rows.some((c) => normPhone(c.phone) === p)) return setErr("EXISTING CUSTOMER — REFERRALS ONLY COUNT FOR NEW PEOPLE.");
    await evs.insert({ code_id: code.id, referee_name: rf.name.trim(), referee_phone: rf.phone.trim(), converted_at: null, reward_issued: false, created_at: new Date().toISOString() });
    setRf({ code: "", name: "", phone: "" });
    setMsg(`REFERRAL ATTRIBUTED TO ${code.referrer_name.toUpperCase()} — REWARD ON FIRST PURCHASE`);
  };

  const convert = async (ev: ReferralEvent) => {
    setErr(null);
    setMsg(null);
    if (ev.reward_issued) return setErr("REWARD ALREADY ISSUED.");
    const code = mine.find((c) => c.id === ev.code_id);
    await evs.update(ev.id, { converted_at: new Date().toISOString(), reward_issued: true });
    // reward = one stamp on the referrer's punch card, if they hold one
    const card = code ? cards.rows.find((c) => normPhone(c.phone) === normPhone(code.referrer_phone)) : undefined;
    if (card) {
      const stamps = card.stamps + 1;
      if (stamps >= card.reward_threshold) await cards.update(card.id, { stamps: stamps - card.reward_threshold, rewards_issued: card.rewards_issued + 1 });
      else await cards.update(card.id, { stamps });
    }
    setMsg(`CONVERTED — ${code?.referrer_name.toUpperCase() ?? "REFERRER"} REWARDED${card ? " WITH A STAMP" : " (NO PUNCH CARD ON FILE — HONOUR AT THE TILL)"}`);
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setMsg("LINK COPIED");
    } catch {
      setErr("CLIPBOARD BLOCKED — SELECT AND COPY THE LINK.");
    }
  };

  return (
    <div>
      {(!codes.loaded || codes.rows.length === 0) && <ToolEmpty loading={!codes.loaded} what="Referral codes your regulars hand to friends; each redemption is recorded." action="Create your first referral code" />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Cap>REFERRALS — CODES · ATTRIBUTION · REWARD ON CONVERSION · FRAUD GUARDS</Cap>
        <ModeNote mode={codes.mode} table="referral_codes" />
      </div>
      <Err msg={err} />
      <Receipt msg={msg} accent={SHOP} />
      <div className="mt-3">
        <Table
          head={["REFERRER", "CODE", "SHARE LINK", "SIGNUPS", "CONVERTED"]}
          rows={mine.map((c) => {
            const link = `${origin}${SHARE_PATH}?ref=${encodeURIComponent(c.code)}`;
            return [
              c.referrer_name,
              <span key="c" className="font-semibold">{c.code}</span>,
              <span key="l" className="flex flex-wrap items-center gap-2">
                <Link to={`${SHARE_PATH}?ref=${encodeURIComponent(c.code)}`} className="text-[10px] underline underline-offset-2" style={{ color: SHOP }}>
                  {SHARE_PATH}?ref={c.code}
                </Link>
                <button type="button" onClick={() => void copy(link)} className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                  COPY
                </button>
              </span>,
              stats[c.id]?.signups ?? 0,
              stats[c.id]?.converted ?? 0,
            ];
          })}
        />
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <form onSubmit={makeCode} className="grid gap-2 border border-[var(--hairline)] p-4">
          <Cap>ISSUE A CODE</Cap>
          <Lbl label="REFERRER NAME">
            <In value={cf.name} onChange={(e) => setCf({ ...cf, name: e.target.value })} />
          </Lbl>
          <Lbl label="REFERRER PHONE">
            <In value={cf.phone} onChange={(e) => setCf({ ...cf, phone: e.target.value })} />
          </Lbl>
          <div>
            <Btn type="submit" accent={SHOP}>
              ISSUE CODE
            </Btn>
          </div>
        </form>
        <form onSubmit={attribute} className="grid gap-2 border border-[var(--hairline)] p-4">
          <Cap>NEW CUSTOMER ARRIVED WITH A CODE</Cap>
          <Lbl label="CODE">
            <In value={rf.code} onChange={(e) => setRf({ ...rf, code: e.target.value })} placeholder="LEDGER-AMARA" />
          </Lbl>
          <div className="grid grid-cols-2 gap-2">
            <Lbl label="NAME">
              <In value={rf.name} onChange={(e) => setRf({ ...rf, name: e.target.value })} />
            </Lbl>
            <Lbl label="PHONE">
              <In value={rf.phone} onChange={(e) => setRf({ ...rf, phone: e.target.value })} />
            </Lbl>
          </div>
          <div>
            <Btn type="submit" accent={SHOP}>
              ATTRIBUTE
            </Btn>
          </div>
        </form>
      </div>
      <div className="mt-4">
        <Cap>ATTRIBUTION LOG — LINK CLAIMS ARRIVE ON THEIR OWN; THE CUSTOMER'S FIRST STAMP CONVERTS THEM AUTOMATICALLY</Cap>
        <Table
          head={["REFEREE", "CODE", "VIA", "ARRIVED", "STATUS"]}
          rows={evs.rows.map((e) => [
            e.referee_name,
            mine.find((c) => c.id === e.code_id)?.code ?? "—",
            e.source === "link" ? `SHARE LINK${e.landing_path ? ` · ${e.landing_path}` : ""}` : "STAFF",
            fmtDate(e.created_at),
            e.reward_issued ? (
              <span key="s" style={{ color: "var(--status-verified)" }}>CONVERTED · REWARDED {fmtDate(e.converted_at)}</span>
            ) : (
              <Btn key="b" accent={SHOP} onClick={() => void convert(e)}>
                RECORD FIRST PURCHASE
              </Btn>
            ),
          ])}
        />
      </div>
      <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        REFERRAL ATTRIBUTION WITH FRAUD GUARDS
      </p>
    </div>
  );
}
