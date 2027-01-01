import { useMemo, useState } from "react";
import {
  evaluateDemurrageAndDetention,
  evaluateShelfLifeAndOta,
  validateIso6346,
} from "../../../packages/domain/src/index.ts";
import {
  buildValueReceipt,
  evaluateTrustStack,
  sha256Hex,
} from "../../../packages/evidence/src/index.ts";
import { enqueueOutboxMutation } from "@/lib/syncOutbox";
import PaperReaderDrawer from "@/components/warehouse/PaperReaderDrawer";

type Phase = 1 | 2 | 3 | 4;

const PAPER_CANDIDATES = [
  { key: "iso6346_container_id", label: "ISO 6346 Container ID", value: "MSKU9070323", confidence: 0.97 },
  { key: "ico_mark", label: "ICO / ICO Mark", value: "014/0974/0231", confidence: 0.91 },
  { key: "bag_count", label: "Bag Count (BOL)", value: "275", confidence: 0.94 },
  { key: "net_weight_kg", label: "Net Weight (kg)", value: "18975", confidence: 0.89 },
  { key: "port_of_loading", label: "Port of Loading", value: "VNSGN", confidence: 0.96 },
] as const;

/**
 * Fieldwright-inspired 4-phase mobile devanning wizard producing a sealed Container Evidence Receipt
 * and @auctum/evidence Value Receipt ($250/container, 20% / $50 warehouse share; waived pre-April 1 2027).
 */
export default function ContainerReceivingPanel({
  floorMode,
  onActionNotice,
}: {
  floorMode: boolean;
  onActionNotice: (msg: string) => void;
}) {
  const [phase, setPhase] = useState<Phase>(1);
  const [containerId, setContainerId] = useState("MSKU9070323");
  const [sealNumber, setSealNumber] = useState("SEAL-OAK-88412");
  const [expectedBags, setExpectedBags] = useState(275);
  const [actualBags, setActualBags] = useState(275);
  const [noHooksConfirmed, setNoHooksConfirmed] = useState(true);
  const [packaging, setPackaging] = useState<"hermetic" | "jute">("hermetic");
  const [moisturePct, setMoisturePct] = useState(11.3);
  const [waterActivity, setWaterActivity] = useState(0.56);
  const [daysInTerminal, setDaysInTerminal] = useState(3);
  const [photoCount, setPhotoCount] = useState(4);
  const [sealedHash, setSealedHash] = useState<string | null>(null);
  const [paperOpen, setPaperOpen] = useState(false);

  const isoCheck = useMemo(() => validateIso6346(containerId), [containerId]);
  const demurrage = useMemo(
    () =>
      evaluateDemurrageAndDetention({
        iso6346: containerId,
        portUnlocode: "USOAK",
        carrierName: "Maersk Oakland Terminal",
        demurrageFreeDays: 4,
        detentionFreeDays: 5,
        daysInsideTerminal: daysInTerminal,
        daysOutGatedWithEquipment: 0,
        customsCleared: true,
        portCongestionIndex: 52,
      }),
    [containerId, daysInTerminal],
  );

  const shelfCheck = useMemo(
    () =>
      evaluateShelfLifeAndOta({
        lotId: `CONT-${containerId}`,
        moisturePct,
        waterActivity,
        storageTempC: 17,
        originTempC: 27,
        destinationTempC: 14,
        packaging,
        process: "washed",
        initialCupScore: 85.5,
      }),
    [containerId, moisturePct, waterActivity, packaging],
  );

  const countVariance = actualBags - expectedBags;

  const valueReceipt = useMemo(() => {
    return buildValueReceipt({
      receiptId: `VR-CONT-${containerId.toUpperCase()}`,
      tenantId: "oakland-annex-pilot",
      partnerId: "wh-annex-oak",
      action: "Container devanning evidence sealed (pilot fee waived until April 1, 2027)",
      lotId: null,
      containerId: containerId.toUpperCase(),
      occurredAt: "2027-01-05T16:15:00.000Z",
      payerTotalUsd: "0.0000",
      lines: [
        {
          code: "container_evidence_auctum",
          label: "AUCTUM container evidence receipt (80% share, waived in pilot)",
          kind: "WAIVED_FEE",
          amountUsd: "200.0000",
          payeeRole: "AUCTUM",
          feeRuleVersion: "container-evidence-2027.1",
        },
        {
          code: "container_evidence_warehouse",
          label: "Warehouse devanning capture share (20%, $50 post-April 2027)",
          kind: "WAIVED_FEE",
          amountUsd: "50.0000",
          payeeRole: "Warehouse",
          feeRuleVersion: "container-evidence-2027.1",
        },
      ],
      evidence: [
        {
          id: "seal-photo",
          label: `Bolt seal ${sealNumber} and ${photoCount} dock photos`,
          sourceClass: "measured",
          sha256: sha256Hex(`${containerId}|${sealNumber}|${actualBags}|${photoCount}`),
        },
        {
          id: "moisture-reading",
          label: `Arrival moisture ${moisturePct}% and aw ${waterActivity}`,
          sourceClass: "measured",
          sha256: sha256Hex(`${containerId}|${moisturePct}|${waterActivity}|${packaging}`),
        },
      ],
      benefits: [
        {
          label: "Devanning exception closure time",
          unit: "hours",
          baseline: null,
          observed: null,
          method: null,
        },
      ],
      referral: null,
    });
  }, [containerId, sealNumber, actualBags, photoCount, moisturePct, waterActivity, packaging]);

  const trustStack = useMemo(
    () =>
      evaluateTrustStack(
        [
          {
            layer: "identity",
            claim: "Site operator role verified by facility admin",
            subjectPartyId: "wh-annex-oak",
            acceptedByPartyId: "facility-admin-oak",
            evidenceSha256: sha256Hex("id-oak"),
            expiresAt: null,
          },
          {
            layer: "evidence",
            claim: "Seal, count, and arrival meter photos hashed",
            subjectPartyId: "wh-annex-oak",
            acceptedByPartyId: "importer-a",
            evidenceSha256: valueReceipt.leafHash,
            expiresAt: null,
          },
          {
            layer: "custody",
            claim: "Devanning tally accepted by consignee importer",
            subjectPartyId: "wh-annex-oak",
            acceptedByPartyId: countVariance === 0 ? "importer-a" : null,
            evidenceSha256: valueReceipt.leafHash,
            expiresAt: null,
          },
        ],
        "2027-01-05T16:15:00.000Z",
      ),
    [valueReceipt.leafHash, countVariance],
  );

  const isoValid = isoCheck.validFormat && isoCheck.checkDigitMatches;
  const canSeal = isoValid && noHooksConfirmed && shelfCheck.gatePass && valueReceipt.status === "READY";
  const btnMinH = floorMode ? "min-h-[56px]" : "min-h-[42px]";

  const handleSeal = () => {
    if (!canSeal || !valueReceipt.leafHash) return;
    setSealedHash(valueReceipt.leafHash);
    enqueueOutboxMutation({
      entityType: "warehouse_receiving",
      lotCode: containerId.toUpperCase(),
      summary: `Sealed Container Evidence Receipt ${containerId.toUpperCase()} (${actualBags} bags, ${moisturePct}% MC)`,
      payload: {
        containerId: containerId.toUpperCase(),
        sealNumber,
        expectedBags,
        actualBags,
        packaging,
        moisturePct,
        waterActivity,
        leafHash: valueReceipt.leafHash,
      },
    });
    onActionNotice(`Sealed Container Evidence Receipt ${containerId.toUpperCase()} (${valueReceipt.leafHash.slice(0, 12)}...).`);
  };

  return (
    <div className="space-y-4">
      {/* 4-Phase Stepper */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(
          [
            [1, "1. Container & Seal"],
            [2, "2. Tally & Liner"],
            [3, "3. Moisture & D&D"],
            [4, "4. Seal Receipt"],
          ] as const
        ).map(([step, label]) => (
          <button
            key={step}
            type="button"
            onClick={() => setPhase(step)}
            className={`${btnMinH} cursor-pointer border px-3 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] ${
              phase === step
                ? "border-[var(--ink)] bg-[var(--ink)] text-parchment"
                : "border-[var(--hairline)] bg-burlap-card text-ink hover:border-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Phase 1: Container & Seal */}
      {phase === 1 && (
        <div className="border border-[var(--hairline)] bg-burlap-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
              PHASE 1 · ISO 6346 CONTAINER &amp; BOLT SEAL CHECK
            </p>
            <button
              type="button"
              onClick={() => setPaperOpen(true)}
              className={`${btnMinH} cursor-pointer border border-[var(--hairline)] bg-fabric-parchment px-3 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-ink hover:border-ink`}
            >
              Read Paper BOL / WR
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">ISO 6346 Container ID</span>
              <input
                type="text"
                value={containerId}
                onChange={(e) => setContainerId(e.target.value.toUpperCase())}
                className="mt-1 min-h-[48px] w-full border border-[var(--hairline)] bg-fabric-parchment px-3 font-mono text-sm text-ink"
              />
              <span className={`mt-1 block font-mono text-[10px] ${isoValid ? "text-ink" : "text-oxblood"}`}>
                {isoValid ? `Valid ISO 6346 check digit (${isoCheck.normalized})` : isoCheck.reason}
              </span>
            </label>
            <label className="block text-xs">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">Bolt Seal Number</span>
              <input
                type="text"
                value={sealNumber}
                onChange={(e) => setSealNumber(e.target.value)}
                className="mt-1 min-h-[48px] w-full border border-[var(--hairline)] bg-fabric-parchment px-3 font-mono text-sm text-ink"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={() => setPaperOpen(true)}
            className={`${btnMinH} cursor-pointer border border-[var(--ink)] px-4 font-mono text-[11px] uppercase tracking-[0.12em] text-ink`}
          >
            Read Shipping Paper (OCR)
          </button>
          <button
            type="button"
            onClick={() => setPhase(2)}
            className={`${btnMinH} cursor-pointer bg-[var(--ink)] px-5 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-parchment`}
          >
            Continue to Tally &amp; Liner Check →
          </button>
        </div>
      )}

      {/* Phase 2: Bag Count, Liner Integrity & Photos */}
      {phase === 2 && (
        <div className="border border-[var(--hairline)] bg-burlap-card p-5 space-y-4">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
            PHASE 2 · PIECE TALLY, LINER INTEGRITY &amp; PHOTO EVIDENCE
          </p>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-xs">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">Expected Bags (BOL)</span>
              <input
                type="number"
                value={expectedBags}
                onChange={(e) => setExpectedBags(Math.max(1, Number(e.target.value)))}
                className="mt-1 min-h-[48px] w-full border border-[var(--hairline)] bg-fabric-parchment px-3 font-mono text-sm text-ink"
              />
            </label>
            <label className="block text-xs">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">Actual Floor Count</span>
              <input
                type="number"
                value={actualBags}
                onChange={(e) => setActualBags(Math.max(0, Number(e.target.value)))}
                className="mt-1 min-h-[48px] w-full border border-[var(--hairline)] bg-fabric-parchment px-3 font-mono text-sm text-ink"
              />
            </label>
            <label className="block text-xs">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">Packaging Barrier</span>
              <select
                value={packaging}
                onChange={(e) => setPackaging(e.target.value as "hermetic" | "jute")}
                className="mt-1 min-h-[48px] w-full border border-[var(--hairline)] bg-fabric-parchment px-3 font-mono text-sm text-ink"
              >
                <option value="hermetic">Hermetic Liner (GrainPro / Ecotact)</option>
                <option value="jute">Open Jute Only (No Liner)</option>
              </select>
            </label>
          </div>

          <label className="flex min-h-[52px] cursor-pointer items-center gap-3 border border-[var(--hairline)] bg-fabric-parchment px-4 py-2 text-xs text-ink">
            <input
              type="checkbox"
              checked={noHooksConfirmed}
              onChange={(e) => setNoHooksConfirmed(e.target.checked)}
              className="h-5 w-5 accent-[var(--ink)]"
            />
            <span>
              <strong>No hooks used on lined jute bags:</strong> verified dock crew unloaded without steel hooks so
              interior protective liners remain intact.
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 border border-[var(--hairline)] bg-fabric-parchment p-3 text-xs">
            <span>
              Captured evidence photos (seal + doors + ceiling condensation + pallet tally):{" "}
              <strong className="font-mono">{photoCount} hashed</strong>
            </span>
            <button
              type="button"
              onClick={() => setPhotoCount((c) => c + 1)}
              className={`${btnMinH} cursor-pointer border border-[var(--ink)] px-3 font-mono text-[11px] uppercase tracking-[0.12em] text-ink`}
            >
              + Snap Dock Photo
            </button>
          </div>

          {countVariance !== 0 && (
            <div className="border border-[var(--oxblood)] bg-fabric-parchment p-3 text-xs text-oxblood">
              <strong>COUNT_MISMATCH:</strong> Variance of {countVariance > 0 ? `+${countVariance}` : countVariance}{" "}
              bag(s) against BOL. Quarantine discrepancy pallets and open an outturn exception before release.
            </div>
          )}

          <button
            type="button"
            onClick={() => setPhase(3)}
            className={`${btnMinH} cursor-pointer bg-[var(--ink)] px-5 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-parchment`}
          >
            Continue to Moisture &amp; Demurrage Gate →
          </button>
        </div>
      )}

      {/* Phase 3: Arrival Moisture / Water Activity & Port Demurrage */}
      {phase === 3 && (
        <div className="border border-[var(--hairline)] bg-burlap-card p-5 space-y-4">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
            PHASE 3 · ARRIVAL QUALITY GATE &amp; PORT OF OAKLAND DEMURRAGE GUARD
          </p>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-xs">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">Arrival Moisture (%)</span>
              <input
                type="number"
                step="0.1"
                value={moisturePct}
                onChange={(e) => setMoisturePct(Number(e.target.value))}
                className="mt-1 min-h-[48px] w-full border border-[var(--hairline)] bg-fabric-parchment px-3 font-mono text-sm text-ink"
              />
            </label>
            <label className="block text-xs">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">Water Activity (aw)</span>
              <input
                type="number"
                step="0.01"
                value={waterActivity}
                onChange={(e) => setWaterActivity(Number(e.target.value))}
                className="mt-1 min-h-[48px] w-full border border-[var(--hairline)] bg-fabric-parchment px-3 font-mono text-sm text-ink"
              />
            </label>
            <label className="block text-xs">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">Days Inside Terminal</span>
              <input
                type="number"
                value={daysInTerminal}
                onChange={(e) => setDaysInTerminal(Math.max(0, Number(e.target.value)))}
                className="mt-1 min-h-[48px] w-full border border-[var(--hairline)] bg-fabric-parchment px-3 font-mono text-sm text-ink"
              />
            </label>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div
              className={`border p-4 text-xs ${
                shelfCheck.gatePass ? "border-[var(--hairline)] bg-fabric-parchment" : "border-[var(--oxblood)] bg-fabric-parchment"
              }`}
            >
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink">
                SHELF-LIFE &amp; SWEAT GATE · {shelfCheck.otaRiskTier} ({shelfCheck.containerSweatRisk} SWEAT)
              </p>
              <p className="mt-1.5 text-ink">{shelfCheck.reason}</p>
              <p className="mt-1 text-slate">
                <strong>Remedy:</strong> {shelfCheck.remedy}
              </p>
            </div>
            <div
              className={`border p-4 text-xs ${
                demurrage.riskTier === "ON_TRACK"
                  ? "border-[var(--hairline)] bg-fabric-parchment"
                  : "border-[var(--oxblood)] bg-fabric-parchment"
              }`}
            >
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink">
                DEMURRAGE GUARD (USOAK) · {demurrage.riskTier}
              </p>
              <p className="mt-1.5 text-ink">{demurrage.reason}</p>
              <p className="mt-1 text-slate">
                <strong>7-day exposure:</strong> ${Number(demurrage.projected7dUsd).toFixed(2)} ·{" "}
                <strong>Remedy:</strong> {demurrage.remedy}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPhase(4)}
            className={`${btnMinH} cursor-pointer bg-[var(--ink)] px-5 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-parchment`}
          >
            Continue to Seal Container Evidence Receipt →
          </button>
        </div>
      )}

      {/* Phase 4: Seal Container Evidence Receipt + Value Receipt */}
      {phase === 4 && (
        <div className="border border-[var(--hairline)] bg-burlap-card p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
                PHASE 4 · CONTAINER EVIDENCE RECEIPT &amp; VALUE RECEIPT (@AUCTUM/EVIDENCE)
              </p>
              <h3 className="mt-1 font-display text-2xl text-ink">
                {containerId.toUpperCase()} · {actualBags} bags · {valueReceipt.status}
              </h3>
            </div>
            <span className="border border-[var(--hairline)] bg-fabric-parchment px-3 py-1 font-mono text-[11px] text-ink">
              Trust Stack: {trustStack.accepted} / {trustStack.of} independently accepted
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-3 text-xs">
            <div className="border border-[var(--hairline)] bg-fabric-parchment p-3">
              <p className="font-mono text-[10px] uppercase text-slate">PAYER TOTAL (PILOT)</p>
              <p className="mt-1 font-display text-2xl text-ink">${Number(valueReceipt.totals.payerTotalUsd).toFixed(2)}</p>
              <p className="font-mono text-[10px] text-slate">Billing off until April 1, 2027</p>
            </div>
            <div className="border border-[var(--hairline)] bg-fabric-parchment p-3">
              <p className="font-mono text-[10px] uppercase text-slate">WAIVED VALUE SHOWN</p>
              <p className="mt-1 font-display text-2xl text-ink">${Number(valueReceipt.totals.waivedUsd).toFixed(2)}</p>
              <p className="font-mono text-[10px] text-slate">$200 AUCTUM · $50 (20%) warehouse</p>
            </div>
            <div className="border border-[var(--hairline)] bg-fabric-parchment p-3">
              <p className="font-mono text-[10px] uppercase text-slate">RFC 6962 LEAF HASH</p>
              <p className="mt-1 break-all font-mono text-[11px] text-ink">
                {valueReceipt.leafHash ? `${valueReceipt.leafHash.slice(0, 24)}...` : "Blocked"}
              </p>
              <p className="font-mono text-[10px] text-slate">Rule: {valueReceipt.working.formulaVersion}</p>
            </div>
          </div>

          {!canSeal && (
            <div className="border border-[var(--oxblood)] bg-fabric-parchment p-3 text-xs text-oxblood">
              <strong>SEAL BLOCKED:</strong> Confirm valid ISO 6346 container ID, confirm no hooks on lined jute bags,
              and pass arrival moisture/aw quality limits before sealing.
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!canSeal}
              onClick={handleSeal}
              className={`${btnMinH} cursor-pointer bg-[var(--ink)] px-5 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-parchment disabled:cursor-not-allowed disabled:opacity-40`}
            >
              Seal Container Evidence Receipt
            </button>
            {sealedHash && (
              <span className="font-mono text-xs text-ink">
                Sealed and queued offline ({sealedHash.slice(0, 14)}...)
              </span>
            )}
          </div>
        </div>
      )}

      <PaperReaderDrawer
        open={paperOpen}
        floorMode={floorMode}
        candidateFields={[...PAPER_CANDIDATES]}
        onClose={() => setPaperOpen(false)}
        onConfirm={(confirmed) => {
          if (confirmed.iso6346_container_id) {
            setContainerId(confirmed.iso6346_container_id.toUpperCase());
          }
          const parsedBags = Number.parseInt(confirmed.bag_count ?? "", 10);
          if (Number.isFinite(parsedBags) && parsedBags > 0) {
            setExpectedBags(parsedBags);
            setActualBags(parsedBags);
          }
          setPaperOpen(false);
          onActionNotice(
            `Paper BOL fields confirmed (${confirmed.iso6346_container_id ?? containerId}, ${confirmed.bag_count ?? expectedBags} bags).`,
          );
        }}
      />
    </div>
  );
}
