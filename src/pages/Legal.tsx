/**
 * Public Legal, Privacy & Subprocessor Register pages:
 *   /legal/terms
 *   /legal/privacy
 *   /legal/subprocessors
 *
 * Clear, attorney-reviewable operational disclosures for US, EU/UK, and origin countries.
 */
import { Link, useParams } from "react-router-dom";
import { SUBPROCESSORS } from "@/lib/operationalCompliance";

type LegalTab = "terms" | "privacy" | "subprocessors";

const TABS: Array<{ id: LegalTab; label: string }> = [
  { id: "terms", label: "TERMS OF SERVICE" },
  { id: "privacy", label: "PRIVACY POLICY" },
  { id: "subprocessors", label: "SUBPROCESSORS & DPAS" },
];

export default function Legal() {
  const { doc } = useParams();
  const active: LegalTab =
    doc === "privacy" || doc === "subprocessors" ? doc : "terms";

  return (
    <main className="mx-auto max-w-[960px] px-4 py-12 md:px-8 md:py-16">
      <p className="kicker">AUCTUM.COFFEE — LEGAL &amp; COMPLIANCE REGISTRY</p>
      <h1 className="mt-3 font-serif text-3xl text-ink md:text-4xl">
        {active === "terms"
          ? "Terms of Service"
          : active === "privacy"
            ? "Privacy Policy"
            : "Subprocessor & DPA Register"}
      </h1>
      <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        US PRIMARY OPERATING ENTITY · EU / UK GDPR, EUDR &amp; AI ACT ADDENDA · ORIGIN PRIVACY NOTICE
      </p>

      <nav aria-label="Legal documents" className="mt-6 flex flex-wrap gap-2 border-b border-[var(--hairline)] pb-4">
        {TABS.map((t) => (
          <Link
            key={t.id}
            to={`/legal/${t.id}`}
            className="border px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em]"
            style={{
              borderColor: active === t.id ? "var(--ink)" : "var(--hairline)",
              color: active === t.id ? "var(--ink)" : "var(--slate)",
            }}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {active === "terms" && (
        <article className="mt-8 space-y-6 text-sm leading-relaxed text-ink">
          <section className="space-y-2 border border-[var(--hairline)] p-4">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em]">
              1. PLATFORM ROLE &amp; LIABILITY BOUNDARY
            </h2>
            <p>
              AUCTUM.COFFEE provides software tools for coffee traceability, lot verification, due-diligence record keeping, and marketplace coordination. AUCTUM never takes physical title to coffee, never acts as a customs broker, freight forwarder, or marine cargo insurer, and never acts as the legal Operator for European Union Deforestation Regulation (EU 2023/1115) filings. Each importer, roaster, exporter, and seller remains solely responsible for customs declarations, phytosanitary filings, marine cargo insurance, and regulatory submissions.
            </p>
          </section>

          <section className="space-y-2 border border-[var(--hairline)] p-4">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em]">
              2. AI ADVISORY &amp; HUMAN OVERSIGHT (EU AI ACT ART. 12 / 14 / 50)
            </h2>
            <p>
              AI features on AUCTUM (including the Copartner, Procurement Advisor, Market Intelligence, AI Menu Copy, Customer Insights, and anomaly checks) produce advisory outputs only and never replace licensed legal, customs, financial, or agronomic counsel. High-impact compliance decisions require human review by a credentialed Risk Reviewer and are recorded in an append-only audit log with explicit human override tracking.
            </p>
          </section>

          <section className="space-y-2 border border-[var(--hairline)] p-4">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em]">
              3. PAYMENTS &amp; MERCHANT OF RECORD
            </h2>
            <p>
              Card payments between buyers and roasters or shops are processed via Stripe Connect direct charges. Each connected seller is the merchant of record and is subject to Stripe identity verification, OFAC/sanctions screening, and applicable tax reporting (including US 1099-K / W-9 / W-8BEN-E and EU/UK VAT rules).
            </p>
          </section>

          <section className="space-y-2 border border-[var(--hairline)] p-4">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em]">
              4. LIMITATION OF LIABILITY &amp; GOVERNING LAW
            </h2>
            <p>
              To the maximum extent permitted by applicable law, AUCTUM provides the service on an as-is basis and limits aggregate liability to fees paid by the commercial customer in the twelve months preceding a claim. Disputes are governed by applicable United States federal and state law, subject to mandatory consumer or data-protection rights in the European Union, United Kingdom, and origin jurisdictions.
            </p>
          </section>

          <section className="space-y-2 border border-[var(--hairline)] p-4">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em]">
              5. CALIFORNIA 2027 TAXES (SB 122) &amp; AUTOMATIC RENEWAL (AB 2863)
            </h2>
            <p>
              Commercial SaaS prices are stated exclusive of applicable sales, use, and district taxes unless expressly labeled tax-inclusive. Where AUCTUM has an active California collection obligation under SB 122 and CDTFA Emergency Regulations 1502.2 and 1600–1600.3, tax is sourced billing-address-first and calculated only on taxable prewritten software line items; separately stated human support, custom software, digital infrastructure, trade-facilitation fees, and exempt food samples are invoiced separately where applicable. Multi-state customers may submit Blanket Multiple Points of Use (MPU) certificates (Reg. 1600.2), Out-of-State Use Safe Harbor certificates, or Use Tax Direct Payment Exemption Certificates (Reg. 1600.1 for single-purchaser annual taxable purchases above $5,000,000).
            </p>
            <p>
              Paid recurring subscriptions renew automatically at the disclosed billing cadence until canceled. Before enrollment, AUCTUM discloses renewal terms and cancellation instructions, records affirmative renewal consent for at least three years (or one year after termination, whichever is later), sends 7–30 days advance notice before fee or tax-driven price changes and 15–45 days notice before annual renewals, and provides unobstructed online cancellation at any time via Account → Manage Billing.
            </p>
          </section>
        </article>
      )}

      {active === "privacy" && (
        <article className="mt-8 space-y-6 text-sm leading-relaxed text-ink">
          <section className="space-y-2 border border-[var(--hairline)] p-4">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em]">
              1. DATA WE COLLECT &amp; LAWFUL BASIS
            </h2>
            <p>
              AUCTUM collects only the account details, farm plot coordinates, lot records, cupping scores, and compliance attestations you submit to operate the ledger. We do not sell personal data and do not run third-party advertising trackers. Processing relies on contract performance, legal compliance record keeping, and explicit consent where required.
            </p>
          </section>

          <section className="space-y-2 border border-[var(--hairline)] p-4">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em]">
              2. US (CCPA / CPRA) &amp; EU / UK (GDPR) RIGHTS
            </h2>
            <p>
              Members in the United States, European Union, and United Kingdom may request access, export, correction, or deletion of personal data at any time through Settings or by contacting the registry. Cross-border transfers from the EEA/UK to the United States are protected by Standard Contractual Clauses (SCCs) with each listed subprocessor.
            </p>
          </section>

          <section className="space-y-2 border border-[var(--hairline)] p-4">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em]">
              3. ORIGIN-COUNTRY PLAIN-LANGUAGE NOTICE (VIETNAM PDPD &amp; SMALLHOLDERS)
            </h2>
            <p>
              Before saving farm plot coordinates or harvest records, AUCTUM explains in plain language what is shared on public lot proof pages (/scan/:lot) and what stays private to the account. Public scan pages show lot journey steps and region-level origin details without exposing private contact or payout records.
            </p>
          </section>

          <section className="space-y-2 border border-[var(--hairline)] p-4">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em]">
              4. SECURITY &amp; 72-HOUR BREACH NOTIFICATION
            </h2>
            <p>
              Integration keys are stored encrypted in Supabase Vault, database access is enforced with Row-Level Security, and payment card numbers are isolated within PCI-DSS Level 1 Stripe infrastructure. In the event of a confirmed personal-data breach, AUCTUM notifies relevant supervisory authorities within 72 hours as required under GDPR and notifies affected members promptly.
            </p>
          </section>

          <section className="space-y-2 border border-[var(--hairline)] p-4">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em]">
              5. CALIFORNIA CPPA 2027 RISK ASSESSMENTS, ADMT BOUNDARY &amp; AI PROVENANCE (SB 942 / AB 853)
            </h2>
            <p>
              AUCTUM acts as a CCPA/CPRA Service Provider for commercial roaster, shop, and importer accounts and cooperates with covered customers on 2027 CPPA privacy risk assessments and cybersecurity audit documentation. Automated compliance verdicts rely on deterministic, inspectable rule engines rather than opaque AI models; AI tools remain strictly advisory and never make sole significant decisions affecting employment, lending, housing, healthcare, or legal status. AI-assisted imagery generated in Marketing Studio, Table Kit, or Patron Atelier is labeled as AI-assisted and preserves available content-provenance metadata in alignment with California SB 942 and AB 853.
            </p>
          </section>
        </article>
      )}

      {active === "subprocessors" && (
        <section className="mt-8 space-y-4">
          <p className="text-sm text-slate">
            AUCTUM uses the infrastructure and API subprocessors listed below to host AUCTUM.COFFEE, process payments, and deliver optional AI and geospatial verification features.
          </p>
          <div className="overflow-x-auto border border-[var(--hairline)]">
            <table className="w-full text-left font-mono text-xs">
              <thead className="border-b border-[var(--hairline)] text-[10px] uppercase tracking-[0.12em] text-slate">
                <tr>
                  <th className="p-3">SUBPROCESSOR</th>
                  <th className="p-3">PURPOSE</th>
                  <th className="p-3">DATA PROCESSED</th>
                  <th className="p-3">REGION / TRANSFER</th>
                  <th className="p-3">DPA STATUS</th>
                </tr>
              </thead>
              <tbody>
                {SUBPROCESSORS.map((sp) => (
                  <tr key={sp.name} className="border-t border-[var(--hairline)] align-top">
                    <td className="p-3 font-medium text-ink">{sp.name}</td>
                    <td className="p-3 text-ink">{sp.purpose}</td>
                    <td className="p-3 text-slate">{sp.dataProcessed}</td>
                    <td className="p-3 text-slate">{sp.region}</td>
                    <td className="p-3 text-[var(--status-verified)]">{sp.dpaStatus}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}
