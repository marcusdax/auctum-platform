import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import QRCode from "qrcode";
import TermExplain from "@/components/shared/TermExplain";
import { supabase } from "@/lib/supabase";

interface Warehouse { id: string; facility_name: string }
interface Issued { url: string; subject: string; expiresAt: string; qr: string }

/** "CODE: plain words" from the database becomes the plain words. */
const plain = (message: string) => message.replace(/^[A-Z_]+:\s*/, "");

/**
 * Issues a time-limited proof link for a printed label. The database makes the code and keeps only
 * its SHA-256, so nothing in this page can sign or forge a link.
 */
export default function ProofLinkPanel({ floorMode, onActionNotice }: { floorMode: boolean; onActionNotice: (msg: string) => void }) {
  const [warehouses, setWarehouses] = useState<Warehouse[] | null>(null);
  const [profile, setProfile] = useState("");
  const [subject, setSubject] = useState("");
  const [hours, setHours] = useState(72);
  const [issued, setIssued] = useState<Issued | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let on = true;
    void (async () => {
      const { data: auth } = await supabase.auth.getSession();
      const uid = auth.session?.user.id;
      const { data } = uid
        ? await supabase.from("warehouse_partner_profiles").select("id,facility_name").eq("tenant_id", uid).eq("opt_in_status", "active")
        : { data: [] };
      if (!on) return;
      const rows = (data ?? []) as Warehouse[];
      setWarehouses(rows);
      setProfile(rows[0]?.id ?? "");
    })().catch(() => on && setWarehouses([]));
    return () => { on = false; };
  }, []);

  const ready = Boolean(profile);
  const control = `mt-1 w-full border border-[var(--hairline)] bg-fabric-parchment px-3 text-sm text-ink ${floorMode ? "min-h-[56px]" : "min-h-[44px]"}`;

  const issue = async () => {
    setBusy(true); setError(null); setIssued(null);
    try {
      const { data, error: failure } = await supabase.rpc("issue_warehouse_proof_link", { p_profile: profile, p_subject: subject.trim(), p_hours: hours });
      const row = (data as { token: string; expires_at: string }[] | null)?.[0];
      if (failure || !row) { setError(plain(failure?.message ?? "The link could not be made. Try again.")); return; }
      const url = `${window.location.origin}/label/${row.token}`;
      setIssued({ url, subject: subject.trim(), expiresAt: row.expires_at, qr: await QRCode.toDataURL(url, { margin: 1, width: 220 }) });
      onActionNotice(`Proof link made for ${subject.trim()}.`);
    } catch { setError("The link could not be made. Check your connection and try again."); }
    finally { setBusy(false); }
  };

  return (
    <section aria-labelledby="proof-link-title" className="space-y-3 border border-[var(--hairline)] bg-burlap-card p-4">
      <div>
        <h3 id="proof-link-title" className="font-display text-xl text-ink">
          <TermExplain id="expiring_proof_link">Proof link for a printed label</TermExplain>
        </h3>
        <p className="mt-1 text-sm text-slate">
          Anyone who scans the label sees which warehouse issued it and when it expires. Importer, price and buyer are never shown.
        </p>
      </div>

      {warehouses !== null && !ready && (
        <p className="border border-[var(--hairline)] bg-fabric-parchment p-3 text-sm text-ink">
          Only an approved warehouse can issue a real link. <Link to="/account" className="underline">Sign in</Link> with your warehouse account to use this.
        </p>
      )}

      {ready && (
        <div className="grid gap-3 sm:grid-cols-[1fr_150px_auto] sm:items-end">
          {warehouses!.length > 1 && (
            <label className="block text-sm text-ink sm:col-span-3">
              Warehouse
              <select value={profile} onChange={(e) => setProfile(e.target.value)} className={control}>
                {warehouses!.map((w) => <option key={w.id} value={w.id}>{w.facility_name}</option>)}
              </select>
            </label>
          )}
          <label className="block text-sm text-ink">
            Receipt, release or lot code
            <input type="text" value={subject} maxLength={80} placeholder="WR-5521" onChange={(e) => setSubject(e.target.value)} className={`${control} font-mono`} />
          </label>
          <label className="block text-sm text-ink">
            Works for
            <select value={hours} onChange={(e) => setHours(Number(e.target.value))} className={control}>
              <option value={24}>24 hours</option>
              <option value={72}>3 days</option>
              <option value={168}>7 days</option>
            </select>
          </label>
          <button
            type="button" disabled={!subject.trim() || busy} onClick={() => void issue()}
            className={`cursor-pointer bg-[var(--ink)] px-5 text-sm font-semibold text-parchment disabled:opacity-40 ${floorMode ? "min-h-[56px]" : "min-h-[44px]"}`}
          >
            {busy ? "Making link" : "Make link"}
          </button>
        </div>
      )}

      {error && <p role="alert" className="text-sm text-oxblood">{error}</p>}

      {issued && (
        <div className="flex flex-wrap items-center gap-4 border border-[var(--hairline)] bg-fabric-parchment p-3">
          <img src={issued.qr} alt={`QR code for ${issued.subject}`} width={130} height={130} />
          <div className="min-w-0 flex-1 text-sm text-ink">
            <p className="font-mono font-semibold">{issued.subject}</p>
            <p className="mt-1 text-slate">Stops working {new Date(issued.expiresAt).toLocaleString()}.</p>
            <a href={issued.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block underline">Open the page a scanner sees</a>
            <p className="mt-2 text-slate">Print it now. This code is shown once and can't be looked up later.</p>
          </div>
        </div>
      )}
    </section>
  );
}
