/**
 * Commercial Review Overview for the AUCTUM Warehouse Partner Desk.
 * Renders the Annex-class Dual KPI Stack (Physical/Quality, Warehouse Operations,
 * Commercial Interface), Lot-State Machine, 5 Joint Revenue Streams, and
 * Inventory Integrity Non-Negotiables when operating in Commercial Review mode.
 */

const LOT_STATE_FLOW = [
  { code: "IN_TRANSIT", label: "Vessel / Port Drayage", count: 3 },
  { code: "RECEIVED_PENDING_QC", label: "Devanning & Moisture", count: 2 },
  { code: "AVAILABLE", label: "QC Verified · FIFO", count: 14 },
  { code: "RELEASE_PENDING", label: "DO Received · Gate Check", count: 4 },
  { code: "RELEASED", label: "Gate Cleared", count: 6 },
  { code: "CONSOLIDATION_STAGED", label: "Multi-Importer Wave", count: 2 },
  { code: "OUTBOUND_STAGED", label: "Dock-High Door Staged", count: 3 },
  { code: "SHIPPED", label: "BOL Signed & Closed", count: 19 },
] as const;

const EXCEPTION_STATES = [
  { code: "CLAIM_HOLD", count: 1, detail: "Count or liner variance — dual sign-off required" },
  { code: "REVERIFY", count: 1, detail: "Moisture >= 13.0% or ERH >= 75% quality ceiling" },
  { code: "DOWNGRADE_PENDING", count: 0, detail: "Commercial review for off-spec disposition" },
  { code: "TAIL_LOT_MARKETPLACE", count: 2, detail: "Partial pallet routed to Stream 1 splits" },
] as const;

const DUAL_KPI_GROUPS = [
  {
    group: "PHYSICAL & QUALITY KPIS",
    metrics: [
      { label: "Moisture 10–12% Band", value: "94.2%", note: "Trigger hold at >=13.0% wet basis" },
      { label: "ERH < 75% Ceiling", value: "97.8%", note: "Quality ceiling (mold risk rises at >=80% RH)" },
      { label: "50–75°F / 50–70% RH", value: "98.6%", note: "Rack-stratified multi-sensor coverage" },
      { label: "Retained-Sample Audit", value: "100%", note: "Dual-verified reseal photo SHA-256" },
    ],
  },
  {
    group: "WAREHOUSE OPERATIONS KPIS",
    metrics: [
      { label: "48h Buffer Attainment", value: "91.5%", note: "DO receipt to dock-ready outbound" },
      { label: "Dock-to-Stock (Median)", value: "11.4 h", note: ">20 dock-high doors · Annex-class velocity" },
      { label: "Cycle-Count Accuracy", value: "99.7%", note: "Zero silent fix-ups; variance triggers root-cause" },
      { label: "Tail-Lot Disposition", value: "14 d", note: "Median days from remainder flag to split/wave" },
    ],
  },
  {
    group: "COMMERCIAL-INTERFACE KPIS",
    metrics: [
      { label: "QC Attestation Coverage", value: "96.0%", note: "AVAILABLE lots with current cryptographic QC" },
      { label: "Consolidation Fill Rate", value: "88.0%", note: "Consent-gated multi-importer pallet build" },
      { label: "Portal–Floor Mismatch", value: "1 open", note: "Target: zero unresolved exceptions at shift close" },
      { label: "Stream 1 Split Conversion", value: "64.0%", note: "Tail lots cleared via 22 / 25 / 50 lb pools" },
    ],
  },
] as const;

const REVENUE_STREAMS = [
  {
    id: "01",
    title: "Spot & Tail-Lot Split Marketplace",
    detail: "Warehouse-state-driven release of AVAILABLE, QC-verified remainders into 22, 25, and 50 lb pools without breaking master-lot integrity.",
  },
  {
    id: "02",
    title: "Multi-Importer Pallet Consolidation",
    detail: "Destination-matched waves with explicit per-importer sharing consent, pallet-level reconciliation, and 48-hour cutoff feasibility checks.",
  },
  {
    id: "03",
    title: "Digital Release Portal & Door 06 Bridge",
    detail: "Digital twin of the physical release gate paired with Door 06 Steward; any portal-vs-floor mismatch freezes release immediately.",
  },
  {
    id: "04",
    title: "Sample-to-Purchase & Cryptographic QC",
    detail: "Integer-gram trier draws linked to resealed liner digests and lab cupping scores so every QC attestation is physically auditable.",
  },
  {
    id: "05",
    title: "Compliance Vault (EUDR / ISO 6346)",
    detail: "Origin deforestation-risk metadata, container check digits, and seal records synchronized at the release gate before loading.",
  },
] as const;

const NON_NEGOTIABLES = [
  "FIFO by default; aged-lot exceptions require documented commercial approval and lot-specific disposition.",
  "No hooks on jute bags with interior protective liners (GrainPro / hermetic); no stacking above lot load limits.",
  "Every physical movement creates an append-only transaction; manual silent count fix-ups are prohibited.",
  "No release without aligned physical condition, system state, and verified importer authority.",
] as const;

export default function WarehouseCommercialOverview() {
  return (
    <section
      aria-label="Annex-class commercial review and dual KPI stack"
      className="space-y-4 border border-[var(--hairline)] bg-burlap-card p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--hairline)] pb-3">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-oxblood">
            COMMERCIAL REVIEW · ANNEX-CLASS FACILITY TELEMETRY (~140,000 SQ FT · 4 BAYS · &gt;20 DOCK-HIGH DOORS)
          </p>
          <h2 className="mt-1 font-display text-2xl text-ink">
            Physical condition and commercial releasability in one state machine
          </h2>
        </div>
        <span className="border border-[var(--hairline)] bg-fabric-parchment px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
          RULE: VERIFY CUSTODY + STATE BEFORE ACTION
        </span>
      </div>

      {/* Lot-State Machine Pipeline */}
      <div>
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-slate">
          LOT-STATE MACHINE (ILLUSTRATIVE FACILITY SNAPSHOT)
        </p>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
          {LOT_STATE_FLOW.map((stage) => (
            <div key={stage.code} className="border border-[var(--hairline)] bg-fabric-parchment p-2.5">
              <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.08em] text-ink">
                {stage.code.replace(/_/g, " ")}
              </p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-ink">{stage.count}</p>
              <p className="mt-0.5 text-[10px] leading-snug text-slate">{stage.label}</p>
            </div>
          ))}
        </div>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {EXCEPTION_STATES.map((ex) => (
            <div
              key={ex.code}
              className={`border px-3 py-2 text-xs ${
                ex.count > 0
                  ? "border-[var(--oxblood)] bg-fabric-parchment"
                  : "border-[var(--hairline)] bg-fabric-deep"
              }`}
            >
              <div className="flex items-center justify-between font-mono text-[10px] font-semibold uppercase">
                <span className={ex.count > 0 ? "text-oxblood" : "text-slate"}>{ex.code.replace(/_/g, " ")}</span>
                <span className="tabular-nums text-ink">{ex.count}</span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate">{ex.detail}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Dual KPI Stack */}
      <div className="grid gap-3 lg:grid-cols-3">
        {DUAL_KPI_GROUPS.map((g) => (
          <div key={g.group} className="border border-[var(--hairline)] bg-fabric-parchment p-3.5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">{g.group}</p>
            <dl className="mt-2.5 divide-y divide-[var(--hairline)] text-xs">
              {g.metrics.map((m) => (
                <div key={m.label} className="py-2 first:pt-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <dt className="font-medium text-ink">{m.label}</dt>
                    <dd className="font-mono font-semibold tabular-nums text-ink">{m.value}</dd>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate">{m.note}</p>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>

      {/* Five Joint Revenue Streams */}
      <div className="border-t border-[var(--hairline)] pt-4">
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-slate">
          FIVE JOINT REVENUE STREAMS (AUCTUM.COFFEE × PORT-ADJACENT WAREHOUSE)
        </p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {REVENUE_STREAMS.map((stream) => (
            <div key={stream.id} className="border border-[var(--hairline)] bg-fabric-parchment p-3">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-oxblood">
                STREAM {stream.id}
              </p>
              <p className="mt-1 font-display text-base leading-snug text-ink">{stream.title}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate">{stream.detail}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Inventory Integrity Non-Negotiables */}
      <div className="border border-[var(--hairline)] bg-fabric-deep p-3.5">
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
          INVENTORY INTEGRITY NON-NEGOTIABLES
        </p>
        <ul className="mt-2 grid gap-1.5 text-xs text-slate sm:grid-cols-2">
          {NON_NEGOTIABLES.map((rule) => (
            <li key={rule} className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 bg-[var(--oxblood)]" aria-hidden="true" />
              <span>{rule}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
