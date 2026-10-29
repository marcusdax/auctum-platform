/**
 * Partner Portal — credit balance, referral links, recent activity.
 * Pattern from OpenPartner / RefRef. Mounts under funnel or free section.
 * Uses existing ?via=CODE and partner_credits concepts.
 */
import { useEffect, useState } from "react";
import { Cap, Btn, In, Lbl } from "@/components/oss/kit";

export function PartnerPortal() {
  const [code, setCode] = useState("");
  const [credits, setCredits] = useState(0);
  const [referrals, setReferrals] = useState<{ code: string; status: string; at: string }[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem("partner-code");
    if (stored) setCode(stored);
    const raw = localStorage.getItem("partner-referrals");
    if (raw) setReferrals(JSON.parse(raw));
    const c = localStorage.getItem("partner-credits");
    if (c) setCredits(Number(c));
  }, []);

  const saveCode = () => {
    localStorage.setItem("partner-code", code.trim());
    setMsg(`Partner link ready · ?via=${code.trim()}`);
  };

  const addDemo = () => {
    const entry = { code: code || "DEMO", status: "pending", at: new Date().toISOString() };
    const next = [entry, ...referrals].slice(0, 10);
    setReferrals(next);
    localStorage.setItem("partner-referrals", JSON.stringify(next));
    setMsg("Demo referral added");
  };

  return (
    <div>
      <Cap>PARTNER PORTAL</Cap>
      <p className="mt-1 text-sm text-slate">
        Your referral link, credit balance, and recent activity. Credits qualify on the referred account’s 2nd paid invoice.
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="border border-[var(--hairline)] p-3">
          <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">Credits</p>
          <p className="mt-1 font-mono text-2xl font-semibold" style={{ color: "var(--c-shop)" }}>{credits}</p>
          <p className="mt-1 text-xs text-slate">Capped at $399 / referral · 12 / year</p>
        </div>
        <div className="border border-[var(--hairline)] p-3">
          <Lbl label="PARTNER CODE">
            <In value={code} onChange={(e) => setCode(e.target.value)} placeholder="your-code" />
          </Lbl>
          <div className="mt-2 flex gap-2">
            <Btn accent="var(--c-shop)" onClick={saveCode} disabled={!code.trim()}>SAVE CODE</Btn>
            <Btn accent="var(--c-shop)" onClick={addDemo}>ADD DEMO</Btn>
          </div>
        </div>
      </div>

      {code && (
        <div className="mt-4 border border-[var(--hairline)] bg-[var(--parchment)] p-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">YOUR LINK</p>
          <p className="mt-1 break-all font-mono text-sm">https://auctum.coffee/?via={code}</p>
          <p className="mt-1 text-xs text-slate">Referred accounts get 15% off first month.</p>
        </div>
      )}

      <div className="mt-4">
        <Cap>RECENT REFERRALS</Cap>
        {referrals.length === 0 ? (
          <p className="mt-2 font-mono text-[10px] uppercase text-slate">NONE YET</p>
        ) : (
          <ul className="mt-2 space-y-1 font-mono text-[11px]">
            {referrals.map((r, i) => (
              <li key={i}>{r.code} · {r.status} · {new Date(r.at).toLocaleDateString()}</li>
            ))}
          </ul>
        )}
      </div>

      {msg && <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{msg}</p>}

      <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        PARTNER PORTAL · ?VIA=CODE · CREDITS ON 2ND INVOICE · 15% FIRST MONTH
      </p>
    </div>
  );
}
