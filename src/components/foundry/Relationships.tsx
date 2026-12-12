/**
 * Flavor Foundry Phase 6 — verified farmer-roaster relationships. Market › PARTNERS: invite or accept, both sides confirm, an AUCTUM
 * admin verifies against a prior verified lot or invoice, either party can end it. A verified pair gets a DIRECT lot request and a public
 * "Verified relationship" badge. It never changes a price: the upfront quote (Farmer OSP, $900 Design & Protocol Fee, Cupper Fee,
 * 1.5% Ledger & Escrow Fee) and the $3/lb floor are the same on every lot.
 * Farmers are always free; the roaster side needs Roaster Business ($199) or higher.
 */
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Paywall from "@/components/billing/Paywall";
import { Field, FormError, SelectInput, TextInput } from "@/components/primitives/biztools";
import { useProtocolData } from "@/components/foundry/protocolData";
import { useAuth } from "@/lib/auth";
import { FLOOR_PER_KG_USD, lotRequestQuote, lotTier, MOQ_KG, ospRefusal, requestRefusal } from "@/lib/lotRequests";
import { weekLabel } from "@/lib/labSlots";
import {
  acceptRefusal, DIRECTORY_MIN_QUERY, directRequestRefusal, evidenceRefusal, FEATURE_DE_NOVO, FEATURE_RELATIONSHIPS, groupRelationships, inviteRefusal, MESSAGE_MAX, nextStep,
  PLAN_MESSAGE, STATUS_LABEL, type RelationshipItem,
} from "@/lib/relationships";
import {
  inviteRelationship, requestLotDirect, respondRelationship, revokeRelationship, searchDirectory, useDirectPartners, useRelationships, verifyRelationship, withdrawRelationship,
  type AdminQueueRow, type BadgePartner, type DirectoryHit, type DirectPartner, useProfileBadges,
} from "@/lib/relationshipsData";

const mono = "font-mono text-[10px] uppercase tracking-[0.14em]";
const btn = `border px-3 py-2 ${mono} font-medium disabled:opacity-40 w-full sm:w-auto`;

/** The "Verified relationship" mark. Names are never in it: the surrounding card says who. */
export function VerifiedBadge({ accent = "var(--sage, #4a6b4f)", label = "VERIFIED RELATIONSHIP", title }: { accent?: string; label?: string; title?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 border px-2 py-0.5 ${mono} font-semibold`} style={{ borderColor: accent, color: accent }} title={title ?? "An AUCTUM admin saw proof these two have worked together before."} data-testid="verified-badge">
      <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="6" cy="6" r="5" />
        <path d="M3.6 6.2l1.7 1.7 3.1-3.4" />
      </svg>
      {label}
    </span>
  );
}

/** Profile page: the verified partners of this profile, names only. Renders nothing when there are none. */
export function ProfileVerifiedPartners({ profileId, persona }: { profileId: string; persona: string | null | undefined }) {
  const partners: BadgePartner[] = useProfileBadges(profileId);
  if (partners.length === 0) return null;
  return (
    <div className="mt-4" data-testid="profile-verified-partners">
      <VerifiedBadge />
      <p className="mt-2 max-w-xl text-sm text-slate">
        {persona === "farmer" ? "Has worked with" : persona === "roaster" ? "Has worked with" : "Verified with"}{" "}
        {partners.map((p, i) => (
          <span key={`${p.name}-${i}`}>
            {i > 0 && (i === partners.length - 1 ? " and " : ", ")}
            <strong className="text-ink">{p.name}</strong>
          </span>
        ))}
        . An AUCTUM admin checked the proof, and both sides confirmed it.
      </p>
    </div>
  );
}

function Row({ item, accent, children }: { item: RelationshipItem; accent: string; children?: React.ReactNode }) {
  return (
    <li className="border border-[var(--hairline)] p-3" data-testid="relationship-row">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="font-display text-lg text-ink">{item.counterpart}</h4>
        {item.status === "verified" ? <VerifiedBadge accent={accent} /> : <span className={`${mono} text-slate`}>{STATUS_LABEL[item.status]}</span>}
      </div>
      <p className="mt-1 text-sm text-slate">{nextStep(item)}</p>
      {item.message && item.status === "invited" && <p className="mt-1 text-sm italic text-ink">“{item.message}”</p>}
      {item.evidence && <p className={`mt-1 ${mono} text-slate`}>PROOF ON FILE · {item.evidence}</p>}
      {item.endedReason && <p className={`mt-1 ${mono} text-slate`}>REASON · {item.endedReason}</p>}
      {children && <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">{children}</div>}
    </li>
  );
}

function InviteForm({ accent, persona, can, pending, onDone }: { accent: string; persona: string; can: (f: string) => boolean; pending: number; onDone: () => void }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<DirectoryHit[]>([]);
  const [picked, setPicked] = useState<DirectoryHit | null>(null);
  const [message, setMessage] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const other = persona === "farmer" ? "roaster" : "farmer";

  useEffect(() => {
    let alive = true;
    if (picked || q.trim().length < DIRECTORY_MIN_QUERY) {
      setHits([]);
      return;
    }
    const t = setTimeout(() => {
      searchDirectory(q.trim())
        .then((h) => alive && setHits(h ?? []))
        .catch(() => alive && setHits([]));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q, picked]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setOk(null);
    const refusal = inviteRefusal({ persona, can, counterpart: picked?.id ?? null, message, pending });
    if (refusal) return setErr(refusal);
    setBusy(true);
    try {
      await inviteRelationship(picked!.id, message.trim());
      setOk(`Invitation sent to ${picked!.name}. They confirm their side, then AUCTUM verifies.`);
      setPicked(null);
      setQ("");
      setMessage("");
      onDone();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-4 space-y-3 border border-[var(--hairline)] p-4" aria-label="Invite someone you have worked with">
      <p className={`${mono} text-slate`}>INVITE A {other.toUpperCase()} YOU HAVE ALREADY WORKED WITH</p>
      <Field label={`Find a ${other} by name (at least ${DIRECTORY_MIN_QUERY} letters)`}>
        {picked ? (
          <div className="flex items-center justify-between gap-2 border border-[var(--hairline)] px-2.5 py-1.5">
            <span className="text-sm text-ink">{picked.name}</span>
            <button type="button" className={`${mono} underline`} onClick={() => setPicked(null)}>CHANGE</button>
          </div>
        ) : (
          <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Start typing a name" aria-label={`Find a ${other}`} autoComplete="off" />
        )}
      </Field>
      {!picked && hits.length > 0 && (
        <ul className="divide-y divide-[var(--hairline)] border border-[var(--hairline)]" aria-label="Matches">
          {hits.map((h) => (
            <li key={h.id}>
              <button type="button" className="w-full px-3 py-3 text-left text-sm text-ink hover:bg-[var(--hairline)]" onClick={() => setPicked(h)}>{h.name}</button>
            </li>
          ))}
        </ul>
      )}
      {!picked && q.trim().length >= DIRECTORY_MIN_QUERY && hits.length === 0 && <p className={`${mono} text-slate`}>NO {other.toUpperCase()} MATCHES YET. CHECK THE SPELLING OF THEIR PROFILE NAME.</p>}
      <Field label="A short note (optional)">
        <TextInput value={message} onChange={(e) => setMessage(e.target.value)} maxLength={MESSAGE_MAX} placeholder="We shipped two lots together in 2025" aria-label="Note" />
      </Field>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <button type="submit" disabled={busy || !picked} className={btn} style={{ borderColor: accent, color: accent }}>{busy ? "SENDING…" : "SEND INVITATION →"}</button>
        <FormError msg={err} />
        {ok && <p className={`${mono} text-slate`} role="status">{ok}</p>}
      </div>
    </form>
  );
}

function AdminQueue({ rows, accent, onChange }: { rows: AdminQueueRow[]; accent: string; onChange: () => void }) {
  const [proof, setProof] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const waiting = rows.filter((r) => r.status === "confirmed");
  const run = async (id: string, fn: () => Promise<unknown>) => {
    setErr(null);
    setBusy(id);
    try {
      await fn();
      onChange();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(null);
    }
  };
  return (
    <section className="mt-8" aria-label="Admin verification queue">
      <h3 className="font-display text-2xl text-ink">Admin · verify relationships</h3>
      <p className="mt-1 max-w-2xl text-sm text-slate">Both sides have confirmed. Verify only when you have seen a prior verified lot or invoice between the two, and write what you saw.</p>
      {waiting.length === 0 ? (
        <p className={`mt-3 border border-dashed border-[var(--hairline)] p-4 ${mono} text-slate`}>NOTHING WAITING FOR VERIFICATION</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {waiting.map((r) => (
            <li key={r.id} className="border border-[var(--hairline)] p-3" data-testid="admin-queue-row">
              <p className="text-sm text-ink"><strong>{r.farmer}</strong> (farmer) and <strong>{r.roaster}</strong> (roaster)</p>
              <div className="mt-2">
                <Field label="What you saw (lot id, invoice number, date)">
                  <TextInput value={proof[r.id] ?? ""} onChange={(e) => setProof((p) => ({ ...p, [r.id]: e.target.value }))} maxLength={500} aria-label="Proof" />
                </Field>
              </div>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  disabled={busy === r.id}
                  className={btn}
                  style={{ borderColor: accent, color: accent }}
                  onClick={() => {
                    const refusal = evidenceRefusal(proof[r.id] ?? "");
                    if (refusal) return setErr(refusal);
                    void run(r.id, () => verifyRelationship(r.id, (proof[r.id] ?? "").trim()));
                  }}
                >
                  VERIFY →
                </button>
                <button type="button" disabled={busy === r.id} className={btn} onClick={() => void run(r.id, () => revokeRelationship(r.id, "Could not verify"))}>
                  CANNOT VERIFY
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2"><FormError msg={err} /></div>
    </section>
  );
}

/** Market › PARTNERS. */
export default function RelationshipsBoard({ accent }: { accent: string }) {
  const { entitlements, can, isAdmin } = useAuth();
  const { items, canUse, queue, error, reload } = useRelationships();
  const persona = entitlements.persona;
  const gated = persona === "roaster" && !can(FEATURE_RELATIONSHIPS);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reason, setReason] = useState<Record<string, string>>({});
  const groups = useMemo(() => groupRelationships(items ?? []), [items]);
  const pending = (items ?? []).filter((i) => i.status === "invited" && i.initiatedByMe).length;

  const run = async (id: string, fn: () => Promise<unknown>) => {
    setErr(null);
    setBusy(id);
    try {
      await fn();
      reload();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const accept = (i: RelationshipItem) => {
    const refusal = acceptRefusal(persona, can);
    if (refusal) return setErr(refusal);
    void run(i.id, () => respondRelationship(i.id, true));
  };

  return (
    <section aria-label="Verified relationships">
      <h2 className="font-display text-3xl text-ink">Verified relationships</h2>
      <p className="mt-2 max-w-2xl text-sm text-slate">
        A farmer and a roaster who have already worked together can prove it here. Each side confirms, then an AUCTUM admin checks a prior verified lot or invoice. A verified pair may send direct lot
        requests, and both profiles carry a <strong>Verified relationship</strong> badge. It changes no price: the upfront quote (Farmer OSP, $900 Design & Protocol Fee, Cupper Fee, 1.5% Ledger & Escrow Fee) and the $3/lb floor are the same on every lot.
        Farmers are always free; roasters need Roaster Business ($199/mo) or higher.
      </p>
      <FormError msg={error} />
      {gated && (
        <div className="mt-4" data-testid="relationships-upgrade">
          <Paywall feature={FEATURE_RELATIONSHIPS} tier="roaster" title="Verified relationships" accent={accent} />
        </div>
      )}
      {(persona === "farmer" || (persona === "roaster" && !gated)) && <InviteForm accent={accent} persona={persona} can={can} pending={pending} onDone={reload} />}
      {!persona && <p className={`mt-4 border border-dashed border-[var(--hairline)] p-4 ${mono} text-slate`}>VERIFIED RELATIONSHIPS ARE FOR FARMER AND ROASTER ACCOUNTS.</p>}
      <div className="mt-2" role="alert"><FormError msg={err} /></div>

      {items == null ? (
        <p className={`mt-6 ${mono} text-slate`}>READING YOUR VERIFIED RELATIONSHIPS…</p>
      ) : items.length === 0 ? (
        <p className={`mt-6 border border-dashed border-[var(--hairline)] p-4 ${mono} text-slate`} data-testid="relationships-empty">
          NO VERIFIED RELATIONSHIPS YET. {persona === "farmer" ? "INVITE A ROASTER YOU HAVE SHIPPED TO" : persona === "roaster" ? (gated ? "UPGRADE TO INVITE A FARMER YOU HAVE BOUGHT FROM" : "INVITE A FARMER YOU HAVE BOUGHT FROM") : "SIGN IN AS A FARMER OR ROASTER"}.
        </p>
      ) : (
        <div className="mt-6 space-y-8">
          {groups.needsYou.length > 0 && (
            <div>
              <h3 className="font-display text-2xl text-ink">Needs your answer</h3>
              <ul className="mt-3 space-y-3">
                {groups.needsYou.map((i) => (
                  <Row key={i.id} item={i} accent={accent}>
                    <button type="button" disabled={busy === i.id} className={btn} style={{ borderColor: accent, color: accent }} onClick={() => accept(i)}>{gated ? "UPGRADE TO ACCEPT" : "ACCEPT →"}</button>
                    <button type="button" disabled={busy === i.id} className={btn} onClick={() => void run(i.id, () => respondRelationship(i.id, false))}>DECLINE</button>
                  </Row>
                ))}
              </ul>
            </div>
          )}
          {groups.waiting.length > 0 && (
            <div>
              <h3 className="font-display text-2xl text-ink">Waiting</h3>
              <ul className="mt-3 space-y-3">
                {groups.waiting.map((i) => (
                  <Row key={i.id} item={i} accent={accent}>
                    {i.status === "invited" && i.initiatedByMe && <button type="button" disabled={busy === i.id} className={btn} onClick={() => void run(i.id, () => withdrawRelationship(i.id))}>WITHDRAW</button>}
                    {i.status === "confirmed" && <button type="button" disabled={busy === i.id} className={btn} onClick={() => void run(i.id, () => revokeRelationship(i.id, ""))}>END THIS</button>}
                  </Row>
                ))}
              </ul>
            </div>
          )}
          {groups.verified.length > 0 && (
            <div>
              <h3 className="font-display text-2xl text-ink">Verified</h3>
              <ul className="mt-3 space-y-3">
                {groups.verified.map((i) => (
                  <Row key={i.id} item={i} accent={accent}>
                    {i.role === "roaster" && !gated && (
                      <Link to="/app/market?tab=requests" className={`${btn} text-center`} style={{ borderColor: accent, color: accent }}>SEND A DIRECT REQUEST →</Link>
                    )}
                    {i.role === "roaster" && gated && <span className={`${mono} text-slate`}>DIRECT REQUESTS NEED ROASTER BUSINESS</span>}
                    <input
                      value={reason[i.id] ?? ""}
                      onChange={(e) => setReason((r) => ({ ...r, [i.id]: e.target.value }))}
                      maxLength={300}
                      placeholder="Reason, if you end it (optional)"
                      aria-label="Reason for ending"
                      className="w-full border border-[var(--hairline)] bg-transparent px-2.5 py-1.5 font-mono text-xs text-ink placeholder:text-slate sm:w-64"
                    />
                    <button type="button" disabled={busy === i.id} className={btn} onClick={() => void run(i.id, () => revokeRelationship(i.id, reason[i.id] ?? ""))}>END RELATIONSHIP</button>
                  </Row>
                ))}
              </ul>
            </div>
          )}
          {groups.ended.length > 0 && (
            <details>
              <summary className={`${mono} cursor-pointer text-slate`}>ENDED ({groups.ended.length})</summary>
              <ul className="mt-3 space-y-3">
                {groups.ended.map((i) => (
                  <Row key={i.id} item={i} accent={accent} />
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
      {isAdmin && <AdminQueue rows={queue} accent={accent} onChange={reload} />}
      {!canUse && persona === "roaster" && !gated && <p className={`mt-4 ${mono} text-slate`}>YOUR ACCOUNT IS STILL LOADING ITS PLAN. REFRESH IN A MOMENT.</p>}
    </section>
  );
}

/** LOT REQUESTS › direct request to a verified partner. No open capacity needed; goes first on the farmer's board. */
export function DirectRequestForm({ accent, onDone }: { accent: string; onDone: () => void }) {
  const { entitlements, can } = useAuth();
  const { partners } = useDirectPartners();
  const { protocols, pversions } = useProtocolData();
  const [rel, setRel] = useState("");
  const [pv, setPv] = useState("");
  const [slot, setSlot] = useState("");
  const [kg, setKg] = useState("");
  const [osp, setOsp] = useState("");
  const [target, setTarget] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const persona = entitlements.persona;
  const gated = persona === "roaster" && !can(FEATURE_RELATIONSHIPS);

  const options = useMemo(() => pversions.filter((v) => !v.localOnly).map((v) => ({ v, name: protocols.find((p) => p.id === v.protocol_id)?.name ?? "Protocol" })), [pversions, protocols]);
  const chosen = options.find((o) => o.v.id === pv);
  const tier = lotTier(chosen?.v.tier);
  const partner: DirectPartner | undefined = partners.find((p) => p.relationshipId === rel);
  const deNovoLocked = tier === "DE NOVO" && !can(FEATURE_DE_NOVO);

  if (persona !== "roaster") return null;
  if (gated) {
    return (
      <div className="mt-4 border border-dashed border-[var(--hairline)] p-4" data-testid="direct-upgrade">
        <p className={`${mono} text-slate`}>DIRECT REQUESTS NEED A VERIFIED RELATIONSHIP</p>
        <p className="mt-1 text-sm text-slate">{PLAN_MESSAGE.relationships}</p>
        <Link to="/app/market?tab=partners" className={`mt-2 inline-block ${mono} underline`} style={{ color: accent }}>SEE PLANS →</Link>
      </div>
    );
  }
  if (partners.length === 0) {
    return (
      <p className={`mt-4 border border-dashed border-[var(--hairline)] p-4 ${mono} text-slate`} data-testid="direct-empty">
        NO VERIFIED RELATIONSHIP YET. <Link to="/app/market?tab=partners" className="underline" style={{ color: accent }}>INVITE A FARMER YOU HAVE WORKED WITH</Link> TO SEND DIRECT REQUESTS.
      </p>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setOk(null);
    const gate = directRequestRefusal({ status: rel ? "verified" : null, persona, can, tier });
    if (gate) return setErr(gate);
    const refusal = requestRefusal({ kg: Number(kg), tier, roastTarget: target, farmerId: partner?.farmerId ?? null, protocolVersionId: pv || null });
    if (refusal) return setErr(refusal);
    const ospIssue = ospRefusal(Number(osp));
    if (ospIssue) return setErr(ospIssue);
    setBusy(true);
    try {
      await requestLotDirect({ relationship: rel, protocolVersion: pv, kg: Number(kg), roastTarget: target.trim(), ospPerKg: Number(osp), slot: slot || null });
      setOk("Direct request sent. It sits at the top of the farmer's board.");
      setRel("");
      setPv("");
      setSlot("");
      setKg("");
      setOsp("");
      setTarget("");
      onDone();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-4 space-y-3 border p-4" style={{ borderColor: accent }} aria-label="Send a direct request" data-testid="direct-form">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={`${mono} text-slate`}>DIRECT REQUEST · TO A VERIFIED RELATIONSHIP</p>
        <VerifiedBadge accent={accent} />
      </div>
      {options.length === 0 ? (
        <p className="text-sm text-slate">Save a protocol version first, on the Flavor Foundry Process tab.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Verified farmer">
            <SelectInput value={rel} onChange={(e) => { setRel(e.target.value); setSlot(""); }} aria-label="Verified farmer">
              <option value="">Choose…</option>
              {partners.map((p) => <option key={p.relationshipId} value={p.relationshipId}>{p.name}</option>)}
            </SelectInput>
          </Field>
          <Field label="Protocol version">
            <SelectInput value={pv} onChange={(e) => setPv(e.target.value)} aria-label="Protocol version">
              <option value="">Choose…</option>
              {options.map(({ v, name }) => <option key={v.id} value={v.id}>{`${name} · v${v.version} · ${lotTier(v.tier)}`}</option>)}
            </SelectInput>
          </Field>
          <Field label="Preferred window (optional)">
            <SelectInput value={slot} onChange={(e) => setSlot(e.target.value)} disabled={!partner || partner.slots.length === 0} aria-label="Preferred window">
              <option value="">{partner && partner.slots.length === 0 ? "The farmer has none listed" : "No preference"}</option>
              {partner?.slots.map((s) => <option key={s.id} value={s.id}>{`${weekLabel(s.starts_on)} · ${s.free_kg} kg free`}</option>)}
            </SelectInput>
          </Field>
          <Field label={`Kilograms (minimum ${MOQ_KG[tier]} for ${tier})`}>
            <TextInput inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} placeholder={String(MOQ_KG[tier])} aria-label="Kilograms" />
          </Field>
          <Field label={`Farmer OSP, $/kg (floor $${FLOOR_PER_KG_USD.toFixed(2)})`}>
            <TextInput inputMode="decimal" value={osp} onChange={(e) => setOsp(e.target.value)} placeholder="8.00" aria-label="Farmer OSP per kg" />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Roast target">
              <TextInput value={target} onChange={(e) => setTarget(e.target.value)} maxLength={500} placeholder="Light, floral, tea-like, for filter" aria-label="Roast target" />
            </Field>
          </div>
        </div>
      )}
      <p className="text-sm text-slate">
        Same terms as any lot: Farmer OSP, a $900 Design & Protocol Fee (50% credited to a later lot), the Independent Cupper Fee, and a 1.5% Ledger &
        Escrow Fee on the OSP. A verified relationship skips the open-capacity step, nothing else.
        {Number(kg) > 0 && Number(osp) > 0 && !ospRefusal(Number(osp)) && (() => {
          const q = lotRequestQuote(tier, Number(kg), Number(osp));
          return ` Total upfront quote: $${q.totalUpfrontQuote.toFixed(2)} (AUCTUM collects $${q.auctumCollectsUpfront.toFixed(2)}; the farmer receives $${q.farmerReceives.toFixed(2)}).`;
        })()}
      </p>
      {deNovoLocked && <Paywall feature={FEATURE_DE_NOVO} tier="roaster" title="De Novo lots" accent={accent} />}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <button type="submit" disabled={busy || options.length === 0 || deNovoLocked} className={btn} style={{ borderColor: accent, color: accent }}>{busy ? "SENDING…" : "SEND DIRECT REQUEST →"}</button>
        <FormError msg={err} />
        {ok && <p className={`${mono} text-slate`} role="status">{ok}</p>}
      </div>
    </form>
  );
}
