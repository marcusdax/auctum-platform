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
  "ISA*00*          *00*          *ZZ*ANNEX-OAKLAND  *ZZ*AUCTUM         *270105*0900*U*00401*000000108*0*T*>~" +
  "GS*RE*ANNEX-OAKLAND*AUCTUM*20270105*0900*108*X*004010~" +
  "ST*944*0001~W17*F*20270105*WR-5521*PO-88~W07*275*BG**VN*LOT-ETH-5521~W14*275~SE*5*0001~GE*1*108~IEA*1*000000108~";

const INITIAL_SAMPLES: SampleDrawRecord[] = [
  {
    sampleId: "SMP-OAK-101",
    lotCode: "LOT-ETH-5521",
    purpose: "arrival_qc",
    gramsDrawn: 350,
    bagsSampled: 5,
    drawnByRole: "warehouse_qc_clerk",
    recipientRole: "importer_cupping_lab",
    drawnAtIso: "2027-01-04T15:20:00Z",
    resealPhotoSha256: sha256Hex("reseal-smp-oak-101"),
    sealIntact: true,
    cupScoreRef: "CUP-2027-0441 (86.25)",
  },
  {
    sampleId: "SMP-OAK-102",
    lotCode: "LOT-ETH-5521",
    purpose: "roaster_evaluation",
    gramsDrawn: 300,
    bagsSampled: 3,
    drawnByRole: "warehouse_qc_clerk",
    recipientRole: "roaster_buyer",
    drawnAtIso: "2027-01-05T10:15:00Z",
    resealPhotoSha256: sha256Hex("reseal-smp-oak-102"),
    sealIntact: true,
    cupScoreRef: null,
  },
];

export default function WarehouseAuditPanel({ floorMode }: { floorMode: boolean }) {
  const [x12Input, setX12Input] = useState(SAMPLE_X12_944);
  const [samples, setSamples] = useState<SampleDrawRecord[]>(INITIAL_SAMPLES);

  const sampleAudit = useMemo(() => reconcileSampleCustody("LOT-ETH-5521", 69_000, samples), [samples]);

  const bridgeEval = useMemo(() => {
    const parsed = parseX12("annex-oakland", x12Input);
    if (!parsed.ok) return { parsed, inboxOutcome: null, stock: null, epcis: null };
    const inbox = new BridgeInbox();
    const first = inbox.accept(parsed.event);
    const stock = unitsOnHand([parsed.event], parsed.event.items[0]?.productId ?? "");
    const epcis = toEpcisEvent(parsed.event, {
      eventTime: "2027-01-05T17:00:00.000Z",
      offset: "-08:00",
      locationUri: "urn:auctum:warehouse:annex-oakland",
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
          <h3 className="mt-1 font-display text-2xl text-ink">Strangler-fig WMS intake &amp; EPCIS 2.0 preview</h3>
          <p className="mt-1 text-xs text-slate">
            Reads X12 944 receipt advice and 945 shipping advice beside your existing WMS. Holds line-vs-total
            miscounts, rejects conflicting replays, and writes nothing back to your stock system during the 90-day
            pilot. Export shape is designed to follow GS1 EPCIS 2.0 (not externally certified).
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

      {/* Embedded Opt-In & 4-Rail Economics */}
      <WarehousePartnerShowcase />
    </div>
  );
}
