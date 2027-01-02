import { useMemo, useState } from "react";
import {
  reconcileSampleCustody,
  type SampleDrawRecord,
} from "../../../packages/domain/src/index.ts";
import {
  BridgeInbox,
  parseX12,
  sha256Hex,
  toEpcisEvent,
  unitsOnHand,
} from "../../../packages/evidence/src/index.ts";
import WarehousePartnerShowcase from "./WarehousePartnerShowcase";

const SAMPLE_X12_944 =
  "ISA*00*          *00*          *ZZ*WAREHOUSE-A    *ZZ*AUCTUM         *270105*0900*U*00401*000000108*0*T*>~" +
  "GS*RE*WAREHOUSE-A*AUCTUM*20270105*0900*108*X*004010~" +
  "ST*944*0001~W17*F*20270105*WR-5521*PO-88~W07*275*BG**VN*LOT-ETH-5521~W14*275~SE*5*0001~GE*1*108~IEA*1*000000108~";

/** First line of every download, so a brief can't be passed around as a real report. */
const SAMPLE_BRIEF_NOTICE = "> SAMPLE DATA. Every figure and lot in this brief is invented. It does not describe a real warehouse.\n\n";

const INITIAL_SAMPLES: SampleDrawRecord[] = [
  {
    sampleId: "SMP-101",
    lotCode: "LOT-ETH-5521",
    purpose: "arrival_qc",
    gramsDrawn: 350,
    bagsSampled: 5,
    drawnByRole: "warehouse_qc_clerk",
    recipientRole: "importer_cupping_lab",
    drawnAtIso: "2027-01-04T15:20:00Z",
    resealPhotoSha256: sha256Hex("reseal-smp-101"),
    sealIntact: true,
    cupScoreRef: "CUP-2027-0441 (86.25)",
  },
  {
    sampleId: "SMP-102",
    lotCode: "LOT-ETH-5521",
    purpose: "roaster_evaluation",
    gramsDrawn: 300,
    bagsSampled: 3,
    drawnByRole: "warehouse_qc_clerk",
    recipientRole: "roaster_buyer",
    drawnAtIso: "2027-01-05T10:15:00Z",
    resealPhotoSha256: sha256Hex("reseal-smp-102"),
    sealIntact: true,
    cupScoreRef: null,
  },
];

export default function WarehouseAuditPanel({ floorMode }: { floorMode: boolean }) {
  const [x12Input, setX12Input] = useState(SAMPLE_X12_944);
  const [samples, setSamples] = useState<SampleDrawRecord[]>(INITIAL_SAMPLES);

  const sampleAudit = useMemo(() => reconcileSampleCustody("LOT-ETH-5521", 69_000, samples), [samples]);

  const bridgeEval = useMemo(() => {
    const parsed = parseX12("sample-warehouse", x12Input);
    if (!parsed.ok) return { parsed, inboxOutcome: null, stock: null, epcis: null };
    const inbox = new BridgeInbox();
    const first = inbox.accept(parsed.event);
    const stock = unitsOnHand([parsed.event], parsed.event.items[0]?.productId ?? "");
    const epcis = toEpcisEvent(parsed.event, {
      eventTime: "2027-01-05T17:00:00.000Z",
      offset: "-08:00",
      locationUri: "urn:auctum:warehouse:sample-warehouse",
      productUri: (id) => `urn:auctum:lot:${id}`,
    });
    return { parsed, inboxOutcome: first, stock, epcis };
  }, [x12Input]);

  const toggleSimulateBrokenSeal = () => {
    setSamples((prev) =>
      prev.map((s, idx) => (idx === 1 ? { ...s, sealIntact: !s.sealIntact } : s)),
    );
  };

  const btnMinH = floorMode ? "min-h-[52px]" : "min-h-[40px]";

  return (
    <div className="space-y-6">
      {/* Sample Custody Ledger */}
      <section className="border border-[var(--hairline)] bg-burlap-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
              SAMPLE CUSTODY &amp; BAG WEIGHT RECONCILIATION
            </p>
            <h3 className="mt-1 font-display text-2xl text-ink">
              {sampleAudit.lotCode} · {sampleAudit.custodyStatus} ({sampleAudit.reconciledNetGrams.toLocaleString()} g net)
            </h3>
            <p className="mt-1 text-xs text-slate">
              Every 300 to 350 g trier draw reconciles against the bag&apos;s integer-gram balance and requires a
              resealed liner photo SHA-256 digest.
            </p>
          </div>
          <button
            type="button"
            onClick={toggleSimulateBrokenSeal}
            className={`${btnMinH} cursor-pointer border border-[var(--ink)] bg-fabric-parchment px-4 font-mono text-[11px] uppercase tracking-[0.12em] text-ink`}
          >
            {samples[1]?.sealIntact ? "Simulate Broken Sample Seal" : "Restore Intact Seal"}
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {samples.map((s) => (
            <div key={s.sampleId} className="border border-[var(--hairline)] bg-fabric-parchment p-3 text-xs">
              <div className="flex justify-between font-mono text-[11px] font-semibold text-ink">
                <span>
                  {s.sampleId} · {s.purpose}
                </span>
                <span>{s.gramsDrawn} g ({s.bagsSampled} bags)</span>
              </div>
              <p className="mt-1 text-slate">
                Drawn by: {s.drawnByRole} → Recipient: {s.recipientRole} · Seal:{" "}
                <strong className={s.sealIntact ? "text-ink" : "text-oxblood"}>
                  {s.sealIntact ? "INTACT" : "BROKEN"}
                </strong>
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-slate">
                Cup link: {s.cupScoreRef ?? "Awaiting lab score"}
              </p>
            </div>
          ))}
        </div>

        {sampleAudit.blocks.length > 0 && (
          <div className="space-y-2">
            {sampleAudit.blocks.map((b) => (
              <div key={b.code} className="border border-[var(--oxblood)] bg-fabric-parchment p-3 text-xs">
                <span className="font-mono text-[10px] font-semibold uppercase text-oxblood">{b.code}</span>
                <p className="mt-1 text-ink">{b.reason}</p>
                <p className="mt-0.5 text-slate">
                  <strong>Remedy:</strong> {b.remedy}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Read-Only Partner Bridge (ASC X12 944 / 945 + EPCIS 2.0) */}
      <section className="border border-[var(--hairline)] bg-burlap-card p-5 space-y-4">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
            PARTNER BRIDGE · READ-ONLY ASC X12 944 / 945 &amp; OPEN EXPORTS
          </p>
          <h3 className="mt-1 font-display text-2xl text-ink">Non-disruptive shadow WMS intake &amp; EPCIS 2.0 preview</h3>
          <p className="mt-1 text-xs text-slate">
            Reads X12 944 receipt advice and 945 shipping advice beside your existing WMS without disrupting floor
            operations. Holds line-vs-total miscounts, rejects conflicting replays, and writes nothing back to your
            stock system during the 90-day pilot. Export shape follows GS1 EPCIS 2.0 conventions (not externally
            certified).
          </p>
        </div>

        <label className="block text-xs">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
            Paste ASC X12 944 or 945 Interchange
          </span>
          <textarea
            rows={3}
            value={x12Input}
            onChange={(e) => setX12Input(e.target.value)}
            className="mt-1 w-full border border-[var(--hairline)] bg-fabric-parchment p-3 font-mono text-[11px] text-ink"
          />
        </label>

        {bridgeEval.parsed.ok ? (
          <div className="grid gap-3 md:grid-cols-2">
            <div className="border border-[var(--ink)] bg-fabric-parchment p-4 text-xs space-y-1">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink">
                PARSED EVENT · {bridgeEval.inboxOutcome?.outcome}
              </p>
              <p>
                Kind: <strong>{bridgeEval.parsed.event.kind}</strong> · Ref:{" "}
                <strong>{bridgeEval.parsed.event.reference}</strong>
              </p>
              <p>
                Control #: <span className="font-mono">{bridgeEval.parsed.event.controlNumber}</span> · Units:{" "}
                <strong>{bridgeEval.parsed.event.totalUnits}</strong>
              </p>
              <p className="break-all font-mono text-[10px] text-slate">
                Leaf hash: {bridgeEval.inboxOutcome && "leafHash" in bridgeEval.inboxOutcome ? bridgeEval.inboxOutcome.leafHash : ""}
              </p>
            </div>
            <pre className="max-h-48 overflow-auto border border-[var(--hairline)] bg-fabric-parchment p-3 font-mono text-[10px] text-slate">
              {JSON.stringify(bridgeEval.epcis, null, 2)}
            </pre>
          </div>
        ) : (
          <div className="border border-[var(--oxblood)] bg-fabric-parchment p-3 text-xs">
            <p className="font-mono text-[10px] font-semibold uppercase text-oxblood">
              {bridgeEval.parsed.block.code}
            </p>
            <p className="mt-1 text-ink">{bridgeEval.parsed.block.reason}</p>
            <p className="mt-0.5 text-slate">
              <strong>Remedy:</strong> {bridgeEval.parsed.block.remedy}
            </p>
          </div>
        )}
      </section>

      {/* Commercial-Operational Escalation Matrix */}
      <section className="border border-[var(--hairline)] bg-burlap-card p-5 space-y-4">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
            SOP &amp; AUDIT MATRIX · COMMERCIAL–OPERATIONAL ESCALATION
          </p>
          <h3 className="mt-1 font-display text-2xl text-ink">Every floor exception maps to a named owner and action</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--ink)] font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                <th className="py-2 pr-3">Operational Signal</th>
                <th className="py-2 pr-3">Commercial Implication</th>
                <th className="py-2">Required Response</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--hairline)]">
              {[
                [
                  "Lot arrives above 12.5% moisture or ERH >= 75%",
                  "Quality claim exposure, buyer rejection risk, downgrade loss",
                  "Tier-1 Quality Hold; quarantine from AVAILABLE; commercial owner notified prior to release eligibility",
                ],
                [
                  "Dock-to-stock cycle exceeds 48-hour stage budget",
                  "Release SLA breach, roaster freight penalty, trade credit drag",
                  "Re-sequence dock/labor lane; escalate stage-level breakdown to warehouse ops lead and importer",
                ],
                [
                  "Tail-lot remainder accumulates above drag threshold",
                  "Working-capital drag and idle pallet-position occupancy",
                  "Route verified remainder to Stream 1 split marketplace or importer disposition memo",
                ],
                [
                  "Consolidation wave infeasible before 10:00 AM local time cutoff",
                  "Missed shared freight savings; community composition breaks",
                  "Split wave or move non-consented principal to solo pallet; alert affected importers before cutoff",
                ],
              ].map(([signal, impact, response]) => (
                <tr key={signal}>
                  <td className="py-2.5 pr-3 font-medium text-ink">{signal}</td>
                  <td className="py-2.5 pr-3 text-slate">{impact}</td>
                  <td className="py-2.5 text-ink">{response}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Six Exportable Operational-Grade Artifacts */}
      <section className="border border-[var(--hairline)] bg-burlap-card p-5 space-y-4">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
            OPERATIONAL DELIVERABLES · LOT-SCOPED &amp; STATE-TAGGED EXPORTS
          </p>
          <h3 className="mt-1 font-display text-2xl text-ink">Download SOP &amp; audit briefs</h3>
          <p className="mt-1 text-xs text-slate">
            Generate structured Markdown briefs ready for importers, cupping labs, and shift handoffs without copying
            data out of your WMS.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(
            [
              {
                id: "daily-dashboard",
                title: "Daily Quality & Release Dashboard",
                detail: "Moisture/ERH holds, 48h buffer attainment, portal-to-floor exceptions, and tail-lot aging.",
                content: `# Daily Warehouse Quality & Release Dashboard\n- Release Buffer Attainment: not measured yet\n- Moisture 10-12% Band and ERH < 75% Ceiling: not measured yet\n- Sample Custody Status (${sampleAudit.lotCode}): ${sampleAudit.custodyStatus} (${sampleAudit.reconciledNetGrams} g net)\n- Active Portal-Floor Exceptions: 1 (WR-5524 dual-sign recount queued)\n`,
              },
              {
                id: "disposition-memo",
                title: "Lot-Level Disposition Memo",
                detail: "Physical condition, custody chain, commercial exposure, and recommended disposition path.",
                content: `# Lot-Level Disposition Memo\n- Lot: LOT-COL-5524 (WR-5524)\n- State: CLAIM_HOLD -> REVERIFY\n- Physical Condition: 17 physical bags vs 18 system bags; liner intact\n- Recommended Disposition: Complete dual-signed floor recount before opening release gate\n- Named Owner: Warehouse Floor Lead + Consignee Importer\n`,
              },
              {
                id: "buffer-rca",
                title: "48-Hour Buffer Root-Cause Analysis",
                detail: "Stage-by-stage cycle-time decomposition across discharge, QC, authorization, and dock loading.",
                content: `# 48-Hour Release Buffer Root-Cause Analysis\n- Pipeline: Discharge -> Piece Tally -> Moisture/a_w Screen -> System Lot -> Importer DO -> Dock Appointment -> Load\n- Bottleneck Stage: Importer DO Authorization + Moisture Recheck\n- Corrective Action: Enforce 10:00 AM local time next-day cutoff and pre-stage QC samples on devanning day\n`,
              },
              {
                id: "wave-plan",
                title: "Consolidation Wave Plan",
                detail: "Pallet-level composition across consenting principals, dock door assignment, and cutoff check.",
                content: `# Multi-Importer Consolidation Wave Plan\n- Corridor: Warehouse -> Regional roasters\n- Consent Rule: Importer A and Importer B explicit sharingAllowed = true; non-consented lots kept solo\n- Dock Doors: Doors 14-16 staged before 10:00 AM local time carrier appointment\n`,
              },
              {
                id: "sample-integrity",
                title: "Retained-Sample Integrity Report",
                detail: "Live sample draw ledger, reseal SHA-256 verification, and audit-readiness status.",
                content: `# Retained-Sample Integrity Report\n- Lot: ${sampleAudit.lotCode}\n- Custody Status: ${sampleAudit.custodyStatus}\n- Starting Bag Mass: 69,000 g | Reconciled Net Mass: ${sampleAudit.reconciledNetGrams} g\n- Active Blocks: ${sampleAudit.blocks.length === 0 ? "None" : sampleAudit.blocks.map((b) => `${b.code}: ${b.reason}`).join("; ")}\n`,
              },
              {
                id: "capacity-velocity",
                title: "Capacity & Velocity Model",
                detail: "Occupancy by lot state, dock-door utilization forecast, and tail-lot accumulation trajectory.",
                content: `# Warehouse Capacity & Velocity Model\n- Lot States: 14 AVAILABLE, 4 RELEASE_PENDING, 2 TAIL_LOT_MARKETPLACE, 1 CLAIM_HOLD\n- Tail-Lot Action: Convert verified 69 kg remainders into 6 x 25 lb boxes ($7.77/box break-even, $43.40/bag net margin before overhead)\n`,
              },
            ] as const
          ).map((artifact) => (
            <div
              key={artifact.id}
              className="flex flex-col justify-between border border-[var(--hairline)] bg-fabric-parchment p-3.5 text-xs"
            >
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink">
                  {artifact.title}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate">{artifact.detail}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([SAMPLE_BRIEF_NOTICE + artifact.content], { type: "text/markdown;charset=utf-8" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `auctum-warehouse-${artifact.id}.md`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="mt-3 min-h-[36px] cursor-pointer border border-[var(--ink)] bg-burlap-card px-3 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink hover:bg-[var(--ink)] hover:text-parchment"
              >
                Download Sample Brief (.md) ↓
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Embedded Opt-In & 4-Rail Economics */}
      <WarehousePartnerShowcase />
    </div>
  );
}
