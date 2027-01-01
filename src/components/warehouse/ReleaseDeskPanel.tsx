import { useMemo, useState } from "react";
import {
  evaluateReleaseGate,
  measureReleaseClock,
  type ReleaseGateInput,
  type ReleaseStage,
} from "../../../packages/domain/src/index.ts";
import { enqueueOutboxMutation } from "@/lib/syncOutbox";
import WarehouseFixModal from "./WarehouseFixModal";

export interface DemoReleaseOrder {
  wrNumber: string;
  doNumber: string;
  bayCode: string;
  importerLabel: string;
  destination: string;
  gateInput: ReleaseGateInput;
  stageTimes: Partial<Record<ReleaseStage, string>>;
}

const REFERENCE_NOW = "2027-01-05T17:30:00-08:00";

const INITIAL_ORDERS: DemoReleaseOrder[] = [
  {
    wrNumber: "WR-5521",
    doNumber: "DO-9041",
    bayCode: "BAY-04 · R2",
    importerLabel: "Importer A (Oakland)",
    destination: "Portland, OR",
    gateInput: {
      lotId: "LOT-ETH-5521",
      ownerAccountId: "imp-a",
      releaseSignedByAccountId: "imp-a",
      bagsOnFloor: 40,
      bagsInRecord: 40,
      bagsRequested: 10,
      bagsCommittedElsewhere: 4,
      moisturePct: 11.2,
      waterActivity: 0.56,
      onClaimHold: false,
      paymentCleared: true,
    },
    stageTimes: {
      requested: "2027-01-04T09:00:00-08:00",
      signed: "2027-01-04T11:30:00-08:00",
      picked: "2027-01-05T08:15:00-08:00",
      staged: "2027-01-05T11:00:00-08:00",
    },
  },
  {
    wrNumber: "WR-5524",
    doNumber: "DO-9044",
    bayCode: "BAY-02 · R1",
    importerLabel: "Importer B (San Leandro)",
    destination: "Denver, CO",
    gateInput: {
      lotId: "LOT-COL-5524",
      ownerAccountId: "imp-b",
      releaseSignedByAccountId: "imp-b",
      bagsOnFloor: 17,
      bagsInRecord: 18,
      bagsRequested: 6,
      bagsCommittedElsewhere: 0,
      moisturePct: 11.8,
      waterActivity: 0.61,
      onClaimHold: false,
      paymentCleared: true,
    },
    stageTimes: {
      requested: "2027-01-03T22:00:00-08:00",
      signed: "2027-01-05T09:10:00-08:00",
    },
  },
  {
    wrNumber: "WR-5529",
    doNumber: "DO-9049",
    bayCode: "BAY-07 · R3",
    importerLabel: "Importer C (Oakland)",
    destination: "Seattle, WA",
    gateInput: {
      lotId: "LOT-GUA-5529",
      ownerAccountId: "imp-c",
      releaseSignedByAccountId: null,
      bagsOnFloor: 24,
      bagsInRecord: 24,
      bagsRequested: 8,
      bagsCommittedElsewhere: 0,
      moisturePct: 13.1,
      waterActivity: 0.72,
      onClaimHold: true,
      paymentCleared: false,
    },
    stageTimes: {
      requested: "2027-01-03T10:00:00-08:00",
    },
  },
  {
    wrNumber: "WR-5533",
    doNumber: "DO-9052",
    bayCode: "BAY-01 · DOCK-06",
    importerLabel: "Importer A (Oakland)",
    destination: "San Francisco, CA",
    gateInput: {
      lotId: "LOT-KEN-5533",
      ownerAccountId: "imp-a",
      releaseSignedByAccountId: "imp-a",
      bagsOnFloor: 15,
      bagsInRecord: 15,
      bagsRequested: 5,
      bagsCommittedElsewhere: 0,
      moisturePct: null,
      waterActivity: null,
      onClaimHold: false,
      paymentCleared: true,
    },
    stageTimes: {
      requested: "2027-01-05T07:30:00-08:00",
      signed: "2027-01-05T08:45:00-08:00",
    },
  },
];

function fmtHours(minutes: number): string {
  const sign = minutes < 0 ? "-" : "";
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `${sign}${h}h ${String(m).padStart(2, "0")}m`;
}

export default function ReleaseDeskPanel({
  floorMode,
  scannedCode,
  onActionNotice,
}: {
  floorMode: boolean;
  scannedCode: string | null;
  onActionNotice: (msg: string) => void;
}) {
  const [orders, setOrders] = useState<DemoReleaseOrder[]>(INITIAL_ORDERS);
  const [filter, setFilter] = useState<"ALL" | "HOLD" | "RELEASE" | "AT_RISK" | "LATE">("ALL");
  const [activeFixWr, setActiveFixWr] = useState<string | null>(null);

  const evaluated = useMemo(() => {
    return orders.map((order) => {
      const gate = evaluateReleaseGate(order.gateInput);
      const clock = measureReleaseClock(order.stageTimes, REFERENCE_NOW, 48);
      return { order, gate, clock };
    });
  }, [orders]);

  const filtered = useMemo(() => {
    return evaluated.filter(({ order, gate, clock }) => {
      if (scannedCode) {
        const needle = scannedCode.toUpperCase();
        const matchesScan =
          order.wrNumber.includes(needle) ||
          order.doNumber.includes(needle) ||
          order.gateInput.lotId.includes(needle) ||
          order.bayCode.toUpperCase().includes(needle);
        if (matchesScan) return true;
      }
      if (filter === "HOLD") return gate.decision === "HOLD";
      if (filter === "RELEASE") return gate.decision === "RELEASE";
      if (filter === "AT_RISK") return clock.status === "AT_RISK";
      if (filter === "LATE") return clock.status === "LATE";
      return true;
    });
  }, [evaluated, filter, scannedCode]);

  const activeFixItem = evaluated.find((x) => x.order.wrNumber === activeFixWr) ?? null;

  const counts = useMemo(() => {
    return {
      total: evaluated.length,
      ready: evaluated.filter((x) => x.gate.decision === "RELEASE").length,
      held: evaluated.filter((x) => x.gate.decision === "HOLD").length,
      atRiskOrLate: evaluated.filter((x) => x.clock.status === "AT_RISK" || x.clock.status === "LATE").length,
    };
  }, [evaluated]);

  const handleDualSignCountFix = (lotId: string, witnessRole: string, note: string) => {
    setOrders((prev) =>
      prev.map((o) =>
        o.gateInput.lotId === lotId
          ? { ...o, gateInput: { ...o.gateInput, bagsInRecord: o.gateInput.bagsOnFloor } }
          : o,
      ),
    );
    enqueueOutboxMutation({
      entityType: "release_scan",
      lotCode: lotId,
      summary: `Dual-signed recount reconciliation (${witnessRole}): ${note}`,
      payload: { lotId, witnessRole, note, mode: "append_only_recount" },
    });
    onActionNotice(`Logged dual-signed recount for ${lotId} into offline sync outbox.`);
  };

  const handleQuickLogCondition = (wrNumber: string, lotId: string) => {
    setOrders((prev) =>
      prev.map((o) =>
        o.wrNumber === wrNumber
          ? { ...o, gateInput: { ...o.gateInput, moisturePct: 11.4, waterActivity: 0.57 } }
          : o,
      ),
    );
    enqueueOutboxMutation({
      entityType: "moisture_aw_log",
      lotCode: lotId,
      summary: `Recorded dock moisture 11.4% and aw 0.57 for ${wrNumber}`,
      payload: { wrNumber, lotId, moisturePct: 11.4, waterActivity: 0.57 },
    });
    onActionNotice(`Recorded moisture 11.4% and water activity 0.57 for ${wrNumber}.`);
  };

  const handleMarkLoaded = (wrNumber: string, lotId: string) => {
    setOrders((prev) =>
      prev.map((o) =>
        o.wrNumber === wrNumber
          ? {
              ...o,
              stageTimes: {
                ...o.stageTimes,
                loaded: REFERENCE_NOW,
              },
            }
          : o,
      ),
    );
    enqueueOutboxMutation({
      entityType: "release_scan",
      lotCode: lotId,
      summary: `Confirmed outbound dock load for ${wrNumber} (${lotId})`,
      payload: { wrNumber, lotId, stage: "loaded", recordedAt: REFERENCE_NOW },
    });
    onActionNotice(`Confirmed outbound load for ${wrNumber} and queued receipt event.`);
  };

  const btnMinH = floorMode ? "min-h-[56px]" : "min-h-[40px]";

  return (
    <div className="space-y-4">
      {/* Top KPI Strip & 10 AM PST Cutoff Callout */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="border border-[var(--hairline)] bg-burlap-card p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">ACTIVE RELEASES</p>
          <p className="mt-1 font-display text-3xl tabular-nums text-ink">{counts.total}</p>
          <p className="mt-0.5 font-mono text-[10px] text-slate">Annex 10:00 AM PST DO cutoff</p>
        </div>
        <div className="border border-[var(--hairline)] bg-burlap-card p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">CLEAR TO RELEASE</p>
          <p className="mt-1 font-display text-3xl tabular-nums text-ink">{counts.ready}</p>
          <p className="mt-0.5 font-mono text-[10px] text-slate">Signed + matched + measured</p>
        </div>
        <div className="border border-[var(--oxblood)] bg-burlap-card p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-oxblood">HELD AT GATE</p>
          <p className="mt-1 font-display text-3xl tabular-nums text-oxblood">{counts.held}</p>
          <p className="mt-0.5 font-mono text-[10px] text-slate">Fail-closed: missing values hold</p>
        </div>
        <div className="border border-[var(--hairline)] bg-burlap-card p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">48-HOUR CLOCK RISK</p>
          <p className="mt-1 font-display text-3xl tabular-nums text-ink">{counts.atRiskOrLate}</p>
          <p className="mt-0.5 font-mono text-[10px] text-slate">AT_RISK (&le;12h) or LATE</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter release queue">
        {(["ALL", "HOLD", "RELEASE", "AT_RISK", "LATE"] as const).map((f) => {
          const active = filter === f;
          return (
            <button
              key={f}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(f)}
              className={`${btnMinH} cursor-pointer border px-4 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors ${
                active
                  ? "border-[var(--ink)] bg-[var(--ink)] text-parchment"
                  : "border-[var(--hairline)] bg-burlap-card text-ink hover:border-ink"
              }`}
            >
              {f.replace("_", " ")}
            </button>
          );
        })}
      </div>

      {/* Release Queue Cards */}
      <div className="space-y-3">
        {filtered.map(({ order, gate, clock }) => {
          const held = gate.decision === "HOLD";
          const needsCondition = gate.blocks.some((b) => b.code === "CONDITION_NOT_MEASURED");

          return (
            <article
              key={order.wrNumber}
              className={`border p-4 md:p-5 ${
                held ? "border-[var(--oxblood)] bg-fabric-parchment" : "border-[var(--hairline)] bg-burlap-card"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.12em]">
                    <span
                      className={`border px-2 py-0.5 font-semibold ${
                        held
                          ? "border-[var(--oxblood)] bg-[var(--oxblood)] text-parchment"
                          : "border-[var(--ink)] bg-[var(--ink)] text-parchment"
                      }`}
                    >
                      {gate.decision}
                    </span>
                    <span
                      className={`border px-2 py-0.5 ${
                        clock.status === "LATE"
                          ? "border-[var(--oxblood)] text-oxblood"
                          : clock.status === "AT_RISK"
                            ? "border-[var(--ink)] text-ink"
                            : "border-[var(--hairline)] text-slate"
                      }`}
                    >
                      {clock.status.replace("_", " ")} · {clock.done ? "LOADED" : `${fmtHours(clock.minutesLeft)} left`}
                    </span>
                    <span className="text-slate">{order.bayCode}</span>
                  </div>

                  <h3 className="mt-2 font-display text-2xl text-ink">
                    {order.wrNumber} · {order.gateInput.lotId}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate">
                    {order.doNumber} · {order.importerLabel} · {order.gateInput.bagsRequested} of{" "}
                    {order.gateInput.bagsOnFloor} bags on floor · Destination: {order.destination}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {held && (
                    <button
                      type="button"
                      onClick={() => setActiveFixWr(order.wrNumber)}
                      className={`${btnMinH} cursor-pointer bg-[var(--oxblood)] px-4 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-parchment hover:opacity-90`}
                    >
                      Inspect {gate.blocks.length} Hold{gate.blocks.length === 1 ? "" : "s"} →
                    </button>
                  )}
                  {needsCondition && (
                    <button
                      type="button"
                      onClick={() => handleQuickLogCondition(order.wrNumber, order.gateInput.lotId)}
                      className={`${btnMinH} cursor-pointer border border-[var(--ink)] bg-burlap-card px-4 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink hover:bg-[var(--ink)] hover:text-parchment`}
                    >
                      Log Meter (11.4% / 0.57 aw)
                    </button>
                  )}
                  {!held && !clock.done && (
                    <button
                      type="button"
                      onClick={() => handleMarkLoaded(order.wrNumber, order.gateInput.lotId)}
                      className={`${btnMinH} cursor-pointer bg-[var(--ink)] px-4 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-parchment hover:bg-[var(--oxblood)]`}
                    >
                      Confirm Dock Load
                    </button>
                  )}
                </div>
              </div>

              {/* 48-Hour Stage Breakdown */}
              <div className="mt-4 grid gap-2 border-t border-[var(--hairline)] pt-3 sm:grid-cols-4">
                {clock.stages.map((s) => {
                  const isSlowest = clock.slowestStage === s.stage;
                  return (
                    <div
                      key={s.stage}
                      className={`border px-3 py-2 font-mono text-[11px] ${
                        isSlowest
                          ? "border-[var(--ink)] bg-fabric-parchment text-ink"
                          : "border-[var(--hairline)] bg-burlap-card text-slate"
                      }`}
                    >
                      <div className="flex items-center justify-between uppercase tracking-[0.1em]">
                        <span>{s.stage}</span>
                        <span>{s.open ? "OPEN" : "DONE"}</span>
                      </div>
                      <p className="mt-1 text-sm font-semibold tabular-nums text-ink">
                        {fmtHours(s.minutes)}
                        {isSlowest ? " · Slowest" : ""}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Inline Block Preview */}
              {held && (
                <ul className="mt-3 space-y-1 border-t border-[var(--hairline)] pt-3 text-xs">
                  {gate.blocks.map((b) => (
                    <li key={b.code} className="flex flex-wrap items-baseline gap-2">
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-oxblood">
                        [{b.code}]
                      </span>
                      <span className="text-ink">{b.reason}</span>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          );
        })}
      </div>

      <WarehouseFixModal
        open={Boolean(activeFixItem)}
        lotId={activeFixItem?.order.gateInput.lotId ?? ""}
        blocks={activeFixItem?.gate.blocks ?? []}
        onClose={() => setActiveFixWr(null)}
        onDualSignCountFix={handleDualSignCountFix}
      />
    </div>
  );
}
