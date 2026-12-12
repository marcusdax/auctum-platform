/** The Patron application. Not a sign-up: a signed-in consumer applies, an admin approves. */
import { useState } from "react";
import { Link } from "react-router-dom";
import { Field, FormError, SelectInput, TextInput } from "@/components/primitives/biztools";
import { useAuth } from "@/lib/auth";
import { signupHref } from "@/lib/gate";
import { INTENT_MAX, PATRON_SCALES, SCALE_LABEL, applicationRefusal } from "@/lib/patron";
import { applyForPatron, useMyApplication, withdrawApplication } from "@/lib/patronData";

const mono = "font-mono text-[10px] uppercase tracking-[0.14em]";
const btn = `border px-4 py-2 ${mono} font-medium disabled:opacity-40`;
const area = "w-full border border-[var(--hairline)] bg-transparent px-2.5 py-1.5 font-mono text-xs text-ink placeholder:text-slate focus:outline-none";

export default function PatronApply({ accent }: { accent: string }) {
  const { user, entitlements } = useAuth();
  const persona = entitlements.persona;
  const { app, reload } = useMyApplication();
  const [org, setOrg] = useState("");
  const [role, setRole] = useState("");
  const [site, setSite] = useState("");
  const [scale, setScale] = useState("");
  const [intent, setIntent] = useState("");
  const [ref, setRef] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!user) {
    return (
      <div className="border border-[var(--hairline)] p-5" data-testid="patron-signed-out">
        <p className="font-display text-2xl text-ink">Apply for Patron access</p>
        <p className="mt-2 max-w-xl text-sm text-slate">
          Patron access is by application and is held on its own account. Create or sign in to a free account first, then return here to apply.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link to={signupHref("/patron")} className={btn} style={{ borderColor: accent, color: accent }}>CREATE A FREE ACCOUNT →</Link>
          <Link to={signupHref("/patron", "signin")} className={`${btn} border-[var(--hairline)] text-slate`}>SIGN IN</Link>
        </div>
      </div>
    );
  }
  if (persona === "patron") {
    return (
      <div className="border border-[var(--hairline)] p-5" data-testid="patron-already">
        <p className="font-display text-2xl text-ink">This account holds Patron access</p>
        <Link to="/app/market?tab=commissions" className={`${btn} mt-4 inline-block`} style={{ borderColor: accent, color: accent }}>OPEN YOUR COMMISSIONS →</Link>
      </div>
    );
  }
  if (persona && persona !== "consumer") {
    return (
      <div className="border border-[var(--hairline)] p-5" data-testid="patron-needs-own-account">
        <p className="font-display text-2xl text-ink">Patron access has its own account</p>
        <p className="mt-2 max-w-xl text-sm text-slate">This is a {persona} account, and a Patron account is separate. Sign out and sign in with another address to apply.</p>
      </div>
    );
  }
  if (app && app.status === "pending") {
    return (
      <div className="border border-[var(--hairline)] p-5" data-testid="patron-pending">
        <p className="font-display text-2xl text-ink">Your application is with us</p>
        <p className="mt-2 max-w-xl text-sm text-slate">{app.organization} · {SCALE_LABEL[app.scale]}. We reply by notice in the app once it has been reviewed.</p>
        <button className={`${btn} mt-4 border-[var(--hairline)] text-slate`} disabled={busy} onClick={async () => { setBusy(true); try { await withdrawApplication(); reload(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } }}>WITHDRAW APPLICATION</button>
        <FormError msg={err} />
      </div>
    );
  }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const refusal = applicationRefusal({ organization: org, scale, intent });
    if (refusal) return setErr(refusal);
    setBusy(true);
    try {
      await applyForPatron({ organization: org.trim(), role: role.trim(), website: site.trim(), scale, intent: intent.trim(), referral: ref.trim() });
      reload();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-3 border border-[var(--hairline)] p-5" aria-label="Apply for Patron access" data-testid="patron-form">
      <p className="font-display text-2xl text-ink">Apply for Patron access</p>
      {app?.status === "declined" && (
        <p className="border border-dashed border-[var(--hairline)] p-3 text-sm text-slate" data-testid="patron-declined">
          Your last application was not approved{app.admin_note ? `: ${app.admin_note}` : "."} You may apply again.
        </p>
      )}
      {app?.status === "approved" && <p className="text-sm text-slate">Your application was approved. Sign out and back in if the Patron workspace has not appeared.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Who is commissioning"><TextInput value={org} onChange={(e) => setOrg(e.target.value)} maxLength={160} placeholder="Name, house or organization" aria-label="Who is commissioning" /></Field>
        <Field label="Your role (optional)"><TextInput value={role} onChange={(e) => setRole(e.target.value)} maxLength={120} aria-label="Your role" /></Field>
        <Field label="Website (optional)"><TextInput value={site} onChange={(e) => setSite(e.target.value)} maxLength={200} inputMode="url" aria-label="Website" /></Field>
        <Field label="What you have in mind">
          <SelectInput value={scale} onChange={(e) => setScale(e.target.value)} aria-label="Scale">
            <option value="">Choose…</option>
            {PATRON_SCALES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </SelectInput>
        </Field>
      </div>
      <Field label="The commission, in a few sentences">
        <textarea className={area} rows={5} value={intent} onChange={(e) => setIntent(e.target.value)} maxLength={INTENT_MAX} aria-label="The commission" placeholder="The coffee you want made, for whom, and why a Foundry lot." />
      </Field>
      <Field label="Who introduced you (optional)"><TextInput value={ref} onChange={(e) => setRef(e.target.value)} maxLength={300} aria-label="Who introduced you" /></Field>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className={btn} style={{ borderColor: accent, color: accent }}>{busy ? "SENDING…" : "SEND APPLICATION →"}</button>
        <FormError msg={err} />
      </div>
      <p className="text-xs text-slate">An AUCTUM administrator reads each application. Approval opens the Patron workspace on this account.</p>
    </form>
  );
}
