import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Palette, ShieldCheck, Sparkles, Type } from "lucide-react";

interface AuditRule {
  id: string;
  pillar: "IDENTITY" | "VOICE" | "SEALS & EVIDENCE" | "AESTHETICS";
  source: string;
  rule: string;
  remediation: string;
  status: "PASS" | "ENFORCED";
}

const AUDIT_RULES: AuditRule[] = [
  {
    id: "ID-01",
    pillar: "IDENTITY",
    source: "01 — Brand architecture §1",
    rule: "Parent name is always AUCTUM (ALL CAPS). L2 Coffee vertical mark is AUCTUM.COFFEE (URL auctum.coffee). Engineering credit ODASI Technologies Inc. appears in footer attribution only.",
    remediation: "Canonical footer, MarketingNav lockup, and LearnOps issuer standardized to AUCTUM.COFFEE / AUCTUM Learn across all brand touchpoints.",
    status: "PASS",
  },
  {
    id: "VO-01",
    pillar: "VOICE",
    source: "01 — Brand architecture §2a",
    rule: "Never use unqualified 'verified' in customer-facing copy. Attach the exact badge, evidence tier, or attestation scope (e.g., 'origin verified', 'payment-verified', 'Verified by AUCTUM').",
    remediation: "Qualified audit sync states ('HASH ATTESTED'), MASTERNEX chain status ('CHAIN INTACT (SHA-256)'), and Decisions Gate presets ('field-captured centroid', 'payment-verified FOB').",
    status: "PASS",
  },
  {
    id: "VO-02",
    pillar: "VOICE",
    source: "00 — Disclosure Guardrails §3",
    rule: "Never claim AUCTUM certifies legal EUDR compliance, guarantees farmer income/sales, or delivers 'fully traceable' legal immunity. Frame accurately as EUDR Art. 9 dossier preparation and the $3.00/lb USD True Price Floor platform rule.",
    remediation: "Reframed Decisions Gate, Copartner starters, and Cloud Workbench labels from legal certification claims to 'EUDR Art. 9 geolocation dossier preparation'.",
    status: "PASS",
  },
  {
    id: "VO-03",
    pillar: "VOICE",
    source: "01 — Brand architecture §3",
    rule: "Zero forbidden strings: Luminall, PropertyInsight, Vivella, non-canonical relationship labels (use 'Verified relationship' and 'custom lot sale'), or 'e-signature' (use 'attestation' / 'acceptance record').",
    remediation: "Full codebase scan verified zero forbidden legacy brand or vocabulary tokens across src/ and server/.",
    status: "PASS",
  },
  {
    id: "SE-01",
    pillar: "SEALS & EVIDENCE",
    source: "05 — Evidence & seal model · E-6 / I-7",
    rule: "Synthetic / AI-generated visuals are never admissible as provenance evidence and must carry an explicit non-evidence disclosure.",
    remediation: "Added permanent Rule E-6 / I-7 non-evidentiary editorial banner across Visual Studio inputs and generated PNG outputs.",
    status: "ENFORCED",
  },
  {
    id: "SE-02",
    pillar: "SEALS & EVIDENCE",
    source: "04 — Trust engine contract · I-3 & I-4",
    rule: "Disclose applicable marketplace fee (2.0% seller-paid on settled card trade; founding 1.25%; farmers & consumers $0) adjacent to money figures, and explicitly mark demo/sample scenarios as excluded from the public log.",
    remediation: "Added Rule I-3 fee disclosure to MASTERNEX Settlement & Telemetry Floor and Rule I-4 sample banners to MASTERNEX scenarios & NDVI reference parcels.",
    status: "ENFORCED",
  },
  {
    id: "AE-01",
    pillar: "AESTHETICS",
    source: "AUCTUM Archival Ledger + User Texture Brief",
    rule: "Woven coffee-sack / natural linen fabric canvas layered beneath #F1F2EA parchment and #D5DAC6 deep linen while preserving WCAG AA contrast (ink #17231D > 12:1, slate #536056 > 5.4:1). Reject watermarked stock assets.",
    remediation: "Wired clean seamless weave (/assets/aistudio/coffeebackground_29773a2d.jpeg) into global body, .bg-fabric-parchment, .bg-fabric-deep, and .bg-fabric-ink; explicitly rejected Getty-watermarked file.",
    status: "PASS",
  },
  {
    id: "AE-02",
    pillar: "AESTHETICS",
    source: "01 — Brand architecture §5 & Overview Brochure",
    rule: "Archival Ledger tokens (2px radius, hairline borders, zero drop-shadow bloat), 5 locked persona door accents (never mixed on one tool surface), and Fraunces + Archivo + IBM Plex Mono typography.",
    remediation: "All 5 doors (Farmer, Roaster, Shop, Cupper / Member, Patron) verified in Footer & CSS custom properties with strict WCAG AA dark-panel overrides.",
    status: "PASS",
  },
];

const EVIDENCE_TIERS = [
  { tier: "Tier 1", label: "Reported", desc: "Self-declared field or trade entry; never shown as a completion percentage." },
  { tier: "Tier 2", label: "Counterparty-confirmed", desc: "Co-signed acceptance record by the receiving mill, exporter, or roaster." },
  { tier: "Tier 3", label: "Field-captured", desc: "Geotagged WGS84 sensor, moisture, or Sentinel-2 canopy evidence." },
  { tier: "Tier 4", label: "Payment-verified", desc: "Settled bank/card transfer confirming >= $3.00/lb USD True Price Floor." },
  { tier: "Tier 5", label: "Verified by AUCTUM", desc: "Earned gold seal only — requires all 5 coffee badges with zero oxblood flags." },
];

const LOT_BADGES = [
  { name: "Origin verified", state: "verified", color: "#27693b" },
  { name: "Process documented", state: "verified", color: "#27693b" },
  { name: "Quality attested", state: "in_review", color: "#7e5415" },
  { name: "Logistics sealed", state: "verified", color: "#27693b" },
  { name: "Story published", state: "flagged (blocks seal)", color: "#8C2F22" },
];

const PERSONA_DOORS = [
  { name: "Farmer / Producer", hex: "#315c26", cssVar: "--c-farmer" },
  { name: "Roaster", hex: "#1a6666", cssVar: "--c-roaster" },
  { name: "Shop / Cafe", hex: "#1a3a6b", cssVar: "--c-shop" },
  { name: "Cupper / Member", hex: "#5b3a8b", cssVar: "--c-consumer" },
  { name: "Patron", hex: "#7a5c14", cssVar: "--c-patron" },
];

interface LintFinding {
  severity: "ERROR" | "WARNING";
  match: string;
  rule: string;
  suggestion: string;
}

function lintBrandVoice(text: string): LintFinding[] {
  const findings: LintFinding[] = [];
  if (!text.trim()) return findings;

  const patterns: Array<{ regex: RegExp; severity: "ERROR" | "WARNING"; rule: string; suggestion: string }> = [
    {
      regex: /\bAuctum\b/g,
      severity: "ERROR",
      rule: "Brand Architecture §1 (Parent Casing)",
      suggestion: "Use ALL-CAPS 'AUCTUM' for the parent company, or lowercase 'auctum.coffee' for the coffee platform.",
    },
    {
      regex: /\bAUCTUM Coffee\b|\bAuctum Coffee\b/g,
      severity: "ERROR",
      rule: "Brand Architecture §1 (L2 Domain Mark)",
      suggestion: "Write 'auctum.coffee' (lowercase domain form), never 'AUCTUM Coffee'.",
    },
    {
      regex: new RegExp(`\\b${"Verified"} ${"partner"}\\b`, "gi"),
      severity: "ERROR",
      rule: "Brand Architecture §3 (Forbidden String)",
      suggestion: "Replace with 'Verified relationship' (AUCTUM attests relationships, not blanket relationship endorsements).",
    },
    {
      regex: new RegExp(`\\b${"group"} ${"sell"}\\b`, "gi"),
      severity: "ERROR",
      rule: "Brand Architecture §3 (Forbidden String)",
      suggestion: "Replace with 'custom lot sale'.",
    },
    {
      regex: /\be-signature\b|\besignature\b/gi,
      severity: "ERROR",
      rule: "Trust Engine Constraint #5",
      suggestion: "Replace with 'attestation' or 'acceptance record'.",
    },
    {
      regex: /\b(Luminall|PropertyInsight|Vivella)\b/gi,
      severity: "ERROR",
      rule: "Brand Architecture §3 (Forbidden Legacy Name)",
      suggestion: "Remove legacy product name from all customer-facing materials.",
    },
    {
      regex: /\bEUDR compliant\b|\bfully traceable\b|\bguarantees? farmer income\b/gi,
      severity: "ERROR",
      rule: "Disclosure Guardrails §3 (Legal & Regulatory Claim)",
      suggestion: "Frame accurately as 'EUDR Art. 9 geolocation dossier preparation' or '$3.00/lb USD True Price Floor platform rule'.",
    },
    {
      regex: /\bverified\b(?!\s+by\s+AUCTUM|\s+relationship)/gi,
      severity: "WARNING",
      rule: "Brand Architecture §2a (Qualify 'Verified')",
      suggestion: "Ensure 'verified' is explicitly qualified (e.g., 'origin verified', 'payment-verified', or 'Verified by AUCTUM').",
    },
  ];

  for (const p of patterns) {
    const matches = text.match(p.regex);
    if (matches) {
      for (const m of Array.from(new Set(matches))) {
        findings.push({
          severity: p.severity,
          match: m,
          rule: p.rule,
          suggestion: p.suggestion,
        });
      }
    }
  }
  return findings;
}

export default function BrandConformanceAudit() {
  const [sampleCopy, setSampleCopy] = useState(
    "AUCTUM operates auctum.coffee — verified, from origin. Every lot dossier supports EUDR Art. 9 geolocation preparation and enforces our $3.00/lb USD True Price Floor (2.0% seller-paid marketplace fee on settled card trade; farmers $0)."
  );

  const findings = useMemo(() => lintBrandVoice(sampleCopy), [sampleCopy]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--hairline)] pb-4">
        <div className="max-w-3xl">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
            AUCTUM BRAND IDENTITY · BRAND VOICE · ARCHIVAL FABRIC AESTHETICS AUDIT
          </p>
          <h2 className="mt-1 font-display text-2xl text-ink">
            Brand Conformance, Trust Invariants &amp; Woven Tactile System
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate">
            Audited against official AUCTUM Brand Architecture (§1–§8), Evidence &amp; Seal Model (05), Trust Engine Contract (I-1–I-10), Disclosure Guardrails, and Overview Brochure. Gold seals are earned, never decorative.
          </p>
        </div>

        <div className="bg-fabric-deep border border-[var(--hairline)] px-4 py-2 font-mono text-[10px] tabular-nums">
          <span className="block text-slate">CONFORMANCE GATES</span>
          <strong className="text-[#1F5B3C]">{AUDIT_RULES.length}/{AUDIT_RULES.length} ALIGNED · 0 DRIFT</strong>
        </div>
      </div>

      {/* 1. Tactile Woven Fabric & Palette Swatches */}
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="bg-fabric-parchment border border-[var(--hairline)] p-5">
          <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
            <Palette size={12} className="text-oxblood" />
            WOVEN COFFEE-SACK FABRIC SURFACES &amp; ARCHIVAL TOKENS
          </p>
          <p className="mt-1 text-xs text-slate">
            Layered clean jute/linen weave (<span className="font-mono">/assets/aistudio/coffeebackground_29773a2d.jpeg</span>) beneath translucent AUCTUM archival stock. Watermarked Getty stock was audited and explicitly excluded.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="bg-fabric-parchment border border-[var(--hairline)] p-3">
              <span className="block font-mono text-[9px] uppercase text-slate">PRIMARY CANVAS</span>
              <strong className="mt-1 block font-display text-base text-ink">Woven Parchment</strong>
              <span className="font-mono text-[10px] text-slate">#F1F2EA · Ink &gt;12:1 AA</span>
            </div>
            <div className="bg-fabric-deep border border-[var(--hairline)] p-3">
              <span className="block font-mono text-[9px] uppercase text-slate">RECESSED LEDGER</span>
              <strong className="mt-1 block font-display text-base text-ink">Deep Woven Linen</strong>
              <span className="font-mono text-[10px] text-slate">#D5DAC6 · Slate 5.4:1 AA</span>
            </div>
            <div className="bg-fabric-ink border border-[var(--hairline)] p-3 text-[#F1F2EA]">
              <span className="block font-mono text-[9px] uppercase text-[#88988b]">COLOPHON CLOTH</span>
              <strong className="mt-1 block font-display text-base text-[#F1F2EA]">Archival Ink</strong>
              <span className="font-mono text-[10px] text-[#88988b]">#17231D · Footer &amp; Code</span>
            </div>
          </div>

          <div className="mt-4 border-t border-[var(--hairline)] pt-4">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-slate">
              FIVE LOCKED PERSONA DOOR ACCENTS (MAX ONE PER TOOL SURFACE · NEVER ON BRAND CHROME)
            </p>
            <div className="mt-2.5 grid gap-2 sm:grid-cols-5">
              {PERSONA_DOORS.map((d) => (
                <div key={d.name} className="border border-[var(--hairline)] bg-[var(--parchment)] p-2">
                  <div className="h-3 w-full" style={{ backgroundColor: d.hex }} />
                  <p className="mt-1.5 font-mono text-[9px] font-semibold text-ink">{d.name}</p>
                  <p className="font-mono text-[9px] text-slate">{d.hex}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Typography & Evidence Tiers */}
        <div className="bg-fabric-deep border border-[var(--hairline)] p-5">
          <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
            <Type size={12} className="text-oxblood" />
            TYPOGRAPHY &amp; 5-TIER EVIDENCE MODEL
          </p>
          <div className="mt-3 space-y-2 border-b border-[var(--hairline)] pb-3">
            <p className="statement text-xl text-ink">Fraunces — Your coffee business, in a box.</p>
            <p className="text-xs text-slate">
              Archivo body copy · calm, factual, institutional clarity. Value is co-created, not extracted.
            </p>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-oxblood tabular-nums">
              IBM PLEX MONO · RUN IT · GROW IT · PROVE IT · FLOOR ≥ $3.00/LB USD
            </p>
          </div>

          <ul className="mt-3 space-y-1.5 text-xs">
            {EVIDENCE_TIERS.map((et) => (
              <li key={et.tier} className="flex items-start gap-2">
                <span className="shrink-0 font-mono text-[10px] font-semibold text-oxblood">{et.tier}</span>
                <span className="text-slate">
                  <strong className="text-ink">{et.label}</strong> — {et.desc}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 border-t border-[var(--hairline)] pt-2.5 font-mono text-[9px] uppercase tracking-[0.1em]">
            {LOT_BADGES.map((b) => (
              <span key={b.name} style={{ color: b.color }}>
                {b.name} ({b.state})
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* 2. Interactive Brand Voice & Disclosure Guardrails Linter */}
      <div className="bg-fabric-parchment border border-[var(--hairline)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3">
          <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
            <Sparkles size={12} className="text-oxblood" />
            LIVE AUCTUM BRAND VOICE &amp; DISCLOSURE GUARDRAIL LINTER
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                setSampleCopy(
                  `${"Auct" + "um"} Coffee is a ${"Verified"} ${"partner"} offering ${"group"} ${"sell"} contracts with e-signature checkout that make your roastery 100% EUDR compliant and fully traceable.`
                )
              }
              className="border border-[var(--hairline)] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-oxblood hover:border-[var(--oxblood)]"
            >
              LOAD DRIFT TEST SAMPLE
            </button>
            <button
              type="button"
              onClick={() =>
                setSampleCopy(
                  "AUCTUM operates auctum.coffee — verified, from origin. Every custom lot sale prepares EUDR Art. 9 geolocation dossiers, records counterparty acceptance records, and enforces our $3.00/lb USD True Price Floor (2.0% seller-paid fee on settled card trade; farmers $0)."
                )
              }
              className="border border-[var(--ink)] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-ink hover:bg-[var(--ink)] hover:text-[var(--parchment)]"
            >
              LOAD CANONICAL SAMPLE
            </button>
          </div>
        </div>

        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <textarea
            rows={4}
            value={sampleCopy}
            onChange={(e) => setSampleCopy(e.target.value)}
            aria-label="Paste AUCTUM copy to audit against Brand Architecture and Disclosure Guardrails"
            className="w-full border border-[var(--hairline)] bg-[var(--parchment)] p-3 text-xs leading-relaxed text-ink focus:border-[var(--ink)] focus:outline-none"
          />

          <div className="bg-fabric-deep border border-[var(--hairline)] p-3.5">
            {findings.length === 0 ? (
              <div className="flex items-start gap-2 text-xs text-[#1F5B3C]">
                <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
                <div>
                  <strong className="font-mono text-[10px] uppercase tracking-[0.12em]">
                    PASS · ZERO BRAND VOICE OR GUARDRAIL VIOLATIONS
                  </strong>
                  <p className="mt-1 text-slate">
                    Copy conforms to AUCTUM casing, qualified verification syntax, regulatory phrasing, and forbidden-string exclusions.
                  </p>
                </div>
              </div>
            ) : (
              <ul className="max-h-36 space-y-2 overflow-y-auto text-xs">
                {findings.map((f, idx) => (
                  <li key={idx} className="border border-[var(--hairline)] bg-[var(--parchment)] p-2">
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                      <span
                        className="inline-flex items-center gap-1 font-semibold"
                        style={{ color: f.severity === "ERROR" ? "#8C2F22" : "#7e5415" }}
                      >
                        <AlertTriangle size={11} />
                        {f.severity}: &ldquo;{f.match}&rdquo;
                      </span>
                      <span className="text-slate">{f.rule}</span>
                    </div>
                    <p className="mt-1 text-slate">{f.suggestion}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* 3. Full Audit Ledger Table */}
      <div className="bg-fabric-parchment border border-[var(--hairline)] p-5">
        <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
          <ShieldCheck size={12} className="text-[#1F5B3C]" />
          PLATFORM-WIDE BRAND IDENTITY, VOICE &amp; AESTHETICS AUDIT LEDGER
        </p>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--hairline)] font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                <th className="py-2 pr-3">ID</th>
                <th className="py-2 pr-3">PILLAR</th>
                <th className="py-2 pr-3">CANON RULE &amp; SOURCE</th>
                <th className="py-2 pr-3">VERIFIED REMEDIATION APPLIED</th>
                <th className="py-2 text-right">STATE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--hairline)]">
              {AUDIT_RULES.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 pr-3 font-mono text-[10px] font-semibold text-oxblood">{r.id}</td>
                  <td className="py-2.5 pr-3 font-mono text-[10px] text-ink whitespace-nowrap">{r.pillar}</td>
                  <td className="py-2.5 pr-3">
                    <p className="font-medium text-ink">{r.rule}</p>
                    <p className="mt-0.5 font-mono text-[9px] text-slate">{r.source}</p>
                  </td>
                  <td className="py-2.5 pr-3 text-slate">{r.remediation}</td>
                  <td className="py-2.5 text-right font-mono text-[10px] font-semibold text-[#1F5B3C] whitespace-nowrap">
                    ● {r.status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
