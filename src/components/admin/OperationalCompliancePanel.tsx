/**
 * Admin — Operational Compliance, Insurance Coverage & Release Gate Panel.
 * Tracks active insurance policies (Tech E&O/Cyber, CGL, D&O, Crime) with 30-day
 * expiry alerts, US/EU/Origin legal signoffs, and exports an Underwriter / Auditor JSON packet.
 */
import { useEffect, useMemo, useState } from "react";
import type { FC } from "react";
import { supabase } from "@/lib/supabase";
import {
  POLICY_LABELS,
  REQUIRED_ATTESTATION_SLUGS,
  SUBPROCESSORS,
  classifyPolicyStatus,
  daysUntilDate,
  evaluateReleaseGate,
  type ComplianceAttestationRow,
  type CompliancePolicyRow,
  type PolicyCategory,
} from "@/lib/operationalCompliance";

const BLANK_POLICY = {
  policy_type: "tech_eo_cyber" as PolicyCategory,
  carrier: "",
  policy_number: "",
  territory: "GLOBAL",
  coverage_limit_usd: "1000000",
  effective_date: "",
  expires_on: "",
  coi_ref: "",
  notes: "",
};

export const OperationalCompliancePanel: FC = () => {
  const [policies, setPolicies] = useState<CompliancePolicyRow[]>([]);
  const [attestations, setAttestations] = useState<ComplianceAttestationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(BLANK_POLICY);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setErr(null);
    const [{ data: pols, error: pe }, { data: atts, error: ae }] = await Promise.all([
      supabase.from("compliance_policies").select("*").order("expires_on", { ascending: true }),
      supabase.from("compliance_attestations").select("*").order("jurisdiction", { ascending: true }),
    ]);
    if (pe || ae) {
      setErr("Operational compliance tables not migrated yet — run supabase db push to persist live records.");
      setAttestations(
        REQUIRED_ATTESTATION_SLUGS.map((r) => ({
          id: r.slug,
          slug: r.slug,
          jurisdiction: r.jurisdiction,
          title: r.title,
          status: "pending",
          reviewer_name: null,
          valid_until: null,
          evidence_note: null,
        })),
      );
    } else {
      setPolicies((pols as CompliancePolicyRow[]) ?? []);
      setAttestations((atts as ComplianceAttestationRow[]) ?? []);
    }
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const gate = useMemo(() => evaluateReleaseGate(policies, attestations), [policies, attestations]);

  const handleAddPolicy = async () => {
    if (!form.carrier.trim() || !form.policy_number.trim() || !form.expires_on) return;
    setBusy(true);
    setErr(null);
    const { error } = await supabase.from("compliance_policies").insert({
      policy_type: form.policy_type,
      carrier: form.carrier.trim(),
      policy_number: form.policy_number.trim(),
      territory: form.territory.trim() || "GLOBAL",
      coverage_limit_usd: Math.max(0, parseInt(form.coverage_limit_usd, 10) || 0),
      effective_date: form.effective_date || null,
      expires_on: form.expires_on,
      coi_ref: form.coi_ref.trim() || null,
      notes: form.notes.trim() || null,
    });
    if (error) setErr(error.message);
    else {
      setForm(BLANK_POLICY);
      setAdding(false);
      await load();
    }
    setBusy(false);
  };

  const handleToggleAttestation = async (row: ComplianceAttestationRow) => {
    const nextStatus = row.status === "signed" ? "pending" : "signed";
    setBusy(true);
    setErr(null);
    const { error } = await supabase
      .from("compliance_attestations")
      .update({
        status: nextStatus,
        reviewer_name: nextStatus === "signed" ? "Platform Admin" : null,
        updated_at: new Date().toISOString(),
      })
      .eq("slug", row.slug);
    if (error) setErr(error.message);
    else await load();
    setBusy(false);
  };

  const handleExportPacket = () => {
    const packet = {
      schema: "auctum.operational-compliance.packet.v1",
      generated_at: new Date().toISOString(),
      release_gate: gate,
      insurance_policies: policies,
      legal_attestations: attestations,
      subprocessors: SUBPROCESSORS,
    };
    const blob = new Blob([JSON.stringify(packet, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `auctum-compliance-underwriter-packet-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="mt-6 space-y-5 border border-[var(--hairline)] p-5 font-mono text-xs text-ink">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3">
        <div>
          <p className="kicker">OPERATIONAL COMPLIANCE, INSURANCE &amp; RELEASE GATE</p>
          <p className="mt-1 text-[10px] text-slate">
            US &amp; International policy register, jurisdiction signoffs, and underwriter export packet.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setAdding((v) => !v)}
            className="border border-[var(--hairline)] px-3 py-1 text-[10px] uppercase tracking-[0.12em] text-ink hover:border-ink"
          >
            + ADD INSURANCE POLICY
          </button>
          <button
            type="button"
            onClick={handleExportPacket}
            className="border border-[var(--ink)] px-3 py-1 text-[10px] uppercase tracking-[0.12em] text-ink"
          >
            EXPORT AUDITOR PACKET ↓
          </button>
        </div>
      </div>

      {/* Release Gate Status Strip */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="border border-[var(--hairline)] p-3">
          <div className="text-[9px] uppercase tracking-[0.14em] text-slate">RELEASE GATE</div>
          <div
            className="mt-1 text-sm font-semibold"
            style={{ color: gate.ready ? "var(--status-verified)" : "var(--status-review)" }}
          >
            {gate.ready ? "READY ✓" : "ACTION NEEDED"}
          </div>
        </div>
        <div className="border border-[var(--hairline)] p-3">
          <div className="text-[9px] uppercase tracking-[0.14em] text-slate">ACTIVE POLICIES</div>
          <div className="mt-1 text-sm font-semibold">{gate.activePolicies}</div>
          {gate.expiringPolicies > 0 && (
            <div className="text-[9px] text-[var(--status-review)]">{gate.expiringPolicies} expiring ≤30d</div>
          )}
        </div>
        <div className="border border-[var(--hairline)] p-3">
          <div className="text-[9px] uppercase tracking-[0.14em] text-slate">TECH E&amp;O + CYBER</div>
          <div
            className="mt-1 text-sm font-semibold"
            style={{ color: gate.hasActiveTechEoCyber ? "var(--status-verified)" : "var(--oxblood)" }}
          >
            {gate.hasActiveTechEoCyber ? "ACTIVE ✓" : "REQUIRED"}
          </div>
        </div>
        <div className="border border-[var(--hairline)] p-3">
          <div className="text-[9px] uppercase tracking-[0.14em] text-slate">LEGAL SIGNOFFS</div>
          <div className="mt-1 text-sm font-semibold">
            {gate.signedAttestations} / {REQUIRED_ATTESTATION_SLUGS.length}
          </div>
        </div>
      </div>

      {gate.blockers.length > 0 && (
        <div className="border border-[var(--status-review)] p-3 text-[10px]">
          <div className="font-semibold uppercase tracking-[0.14em]" style={{ color: "var(--status-review)" }}>
            PRODUCTION RELEASE BLOCKERS
          </div>
          <ul className="mt-1 list-disc pl-4 text-slate">
            {gate.blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>
      )}

      {err && <p className="border border-[var(--hairline)] p-2 text-[10px] text-oxblood">{err}</p>}

      {adding && (
        <div className="space-y-2 border border-[var(--hairline)] p-3">
          <div className="text-[10px] font-semibold uppercase tracking-[0.14em]">NEW INSURANCE POLICY</div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <select
              value={form.policy_type}
              onChange={(e) => setForm((f) => ({ ...f, policy_type: e.target.value as PolicyCategory }))}
              className="border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs"
            >
              {(Object.entries(POLICY_LABELS) as Array<[PolicyCategory, string]>).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Carrier (e.g. Vouch, Coalition, Hiscox)"
              value={form.carrier}
              onChange={(e) => setForm((f) => ({ ...f, carrier: e.target.value }))}
              className="border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs"
            />
            <input
              type="text"
              placeholder="Policy number"
              value={form.policy_number}
              onChange={(e) => setForm((f) => ({ ...f, policy_number: e.target.value }))}
              className="border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs"
            />
            <input
              type="text"
              placeholder="Territory (US / EU / GLOBAL)"
              value={form.territory}
              onChange={(e) => setForm((f) => ({ ...f, territory: e.target.value }))}
              className="border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs"
            />
            <input
              type="number"
              placeholder="Coverage limit USD"
              value={form.coverage_limit_usd}
              onChange={(e) => setForm((f) => ({ ...f, coverage_limit_usd: e.target.value }))}
              className="border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs"
            />
            <input
              type="date"
              aria-label="Policy expiration date"
              value={form.expires_on}
              onChange={(e) => setForm((f) => ({ ...f, expires_on: e.target.value }))}
              className="border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleAddPolicy()}
              className="border border-[var(--ink)] px-3 py-1 text-[10px] uppercase tracking-[0.12em] disabled:opacity-40"
            >
              {busy ? "SAVING…" : "SAVE POLICY →"}
            </button>
            <button
              type="button"
              onClick={() => setAdding(false)}
              className="text-[10px] uppercase text-slate underline"
            >
              CANCEL
            </button>
          </div>
        </div>
      )}

      {/* Policies List */}
      <div className="space-y-2">
        <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate">
          INSURANCE POLICIES ({policies.length})
        </div>
        {loading ? (
          <div className="text-[10px] text-slate">LOADING…</div>
        ) : policies.length === 0 ? (
          <div className="border border-[var(--hairline)] p-3 text-[10px] text-slate">
            NO INSURANCE POLICIES RECORDED YET — ADD YOUR TECH E&amp;O / CYBER AND CGL COIS ABOVE.
          </div>
        ) : (
          policies.map((p) => {
            const st = classifyPolicyStatus(p.expires_on);
            const days = daysUntilDate(p.expires_on);
            const color =
              st === "active"
                ? "var(--status-verified)"
                : st === "expiring"
                  ? "var(--status-review)"
                  : "var(--oxblood)";
            return (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 border border-[var(--hairline)] p-3"
              >
                <div>
                  <div className="font-medium">
                    {POLICY_LABELS[p.policy_type]} · {p.carrier}
                  </div>
                  <div className="text-[10px] text-slate">
                    Policy #{p.policy_number} · {p.territory} · ${Number(p.coverage_limit_usd).toLocaleString("en-US")} · Expires {p.expires_on}
                    {days !== null ? ` (${days >= 0 ? `${days}d left` : "EXPIRED"})` : ""}
                  </div>
                </div>
                <span
                  className="border px-2 py-0.5 text-[9px] uppercase tracking-[0.12em]"
                  style={{ borderColor: color, color }}
                >
                  {st.toUpperCase()}
                </span>
              </div>
            );
          })
        )}
      </div>

      {/* Jurisdiction Legal Attestations */}
      <div className="space-y-2">
        <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate">
          JURISDICTION LEGAL &amp; PIPELINE SIGNOFFS
        </div>
        <div className="space-y-1.5">
          {attestations.map((a) => (
            <div
              key={a.slug}
              className="flex flex-wrap items-center justify-between gap-2 border border-[var(--hairline)] p-2.5"
            >
              <div>
                <div className="font-medium">
                  <span className="mr-2 text-[9px] text-slate">[{a.jurisdiction}]</span>
                  {a.title}
                </div>
                {a.reviewer_name && (
                  <div className="text-[9px] text-slate">Signed by {a.reviewer_name}</div>
                )}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleToggleAttestation(a)}
                className="border px-2.5 py-0.5 text-[9px] uppercase tracking-[0.12em]"
                style={{
                  borderColor: a.status === "signed" ? "var(--status-verified)" : "var(--status-review)",
                  color: a.status === "signed" ? "var(--status-verified)" : "var(--status-review)",
                }}
              >
                {a.status === "signed" ? "SIGNED ✓" : "MARK SIGNED"}
              </button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
