import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { quoteSplitPool } from "../../../packages/domain/src/index.ts";
import { enqueueOutboxMutation } from "@/lib/syncOutbox";

interface DemoSplitPoolRow {
  poolId: string;
  lotCode: string;
  importerAccount: string;
  bayCode: string;
  packLabel: "25 lb" | "22 lb" | "50 lb";
  packGrams: number;
  packsPossible: number;
  packsReserved: number;
  feePerPackUsd: string;
  status: "proposed" | "open";
  floorCheckNote: string | null;
}

const INITIAL_POOLS: DemoSplitPoolRow[] = [
  {
    poolId: "POOL-OAK-01",
    lotCode: "LOT-ETH-5521",
    importerAccount: "Importer A (withheld from buyers)",
    bayCode: "BAY-04 · R2",
    packLabel: "25 lb",
    packGrams: 11_340,
    packsPossible: 6,
    packsReserved: 0,
    feePerPackUsd: "15.0000",
    status: "proposed",
    floorCheckNote: null,
  },
  {
    poolId: "POOL-OAK-02",
    lotCode: "LOT-KEN-5533",
    importerAccount: "Importer C (withheld from buyers)",
    bayCode: "BAY-01 · R1",
    packLabel: "25 lb",
    packGrams: 11_340,
    packsPossible: 6,
    packsReserved: 4,
    feePerPackUsd: "15.0000",
    status: "open",
    floorCheckNote: "Bag weight verified 69.0 kg, GrainPro intact",
  },
];

export default function SplitPackQueuePanel({
  floorMode,
  onActionNotice,
}: {
  floorMode: boolean;
  onActionNotice: (msg: string) => void;
}) {
  const [pools, setPools] = useState<DemoSplitPoolRow[]>(INITIAL_POOLS);
  const [checkNote, setCheckNote] = useState("Verified physical bag on floor, liner intact");
  const [labelQrUrl, setLabelQrUrl] = useState<string | null>(null);
  const [selectedLabelCode, setSelectedLabelCode] = useState("AUCTUM-SPLIT:LOT-KEN-5533-S01");

  useEffect(() => {
    let alive = true;
    void QRCode.toDataURL(selectedLabelCode, { width: 148, margin: 1 })
      .then((url) => {
        if (alive) setLabelQrUrl(url);
      })
      .catch(() => {
        if (alive) setLabelQrUrl(null);
      });
    return () => {
      alive = false;
    };
  }, [selectedLabelCode]);

  const boxComparison = useMemo(() => {
    const base = {
      parentNetGrams: 69_000,
      lossGrams: 200,
      feePerPackUsd: "15.0000",
      setupMinutes: 12,
      minutesPerPack: 6,
      laborPerHourUsd: "32.0000",
      packagingPerPackUsd: "3.5000",
    };
    return [
      { label: "6 × 25 lb boxes", q: quoteSplitPool({ ...base, packGrams: 11_340, packsReserved: 6 }) },
      { label: "6 × 22 lb boxes", q: quoteSplitPool({ ...base, packGrams: 9_979, packsReserved: 6 }) },
      { label: "3 × 50 lb boxes", q: quoteSplitPool({ ...base, packGrams: 22_680, packsReserved: 3 }) },
    ];
  }, []);

  const handleOpenPool = (poolId: string, lotCode: string) => {
    const note = checkNote.trim() || "Physical bag verified on floor";
    setPools((prev) =>
      prev.map((p) => (p.poolId === poolId ? { ...p, status: "open", floorCheckNote: note } : p)),
    );
    enqueueOutboxMutation({
      entityType: "split_pick_ticket",
      lotCode,
      summary: `Warehouse floor-check approved open_split_pool (${poolId}): ${note}`,
      payload: { poolId, lotCode, floorCheckNote: note, rpc: "open_split_pool" },
    });
    onActionNotice(`Approved ${poolId} after floor check and published anonymized packs to buyer board.`);
  };

  const btnMinH = floorMode ? "min-h-[54px]" : "min-h-[40px]";

  return (
    <div className="space-y-5">
      {/* Importer-Proposed -> Warehouse Floor-Check Queue */}
      <section className="border border-[var(--hairline)] bg-burlap-card p-5 space-y-4">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
            WAREHOUSE FLOOR APPROVAL QUEUE (IMPORTER PROPOSES → WAREHOUSE OPENS)
          </p>
          <h3 className="mt-1 font-display text-2xl text-ink">Verify physical bag before opening any split pool</h3>
          <p className="mt-1 text-xs text-slate">
            Importer-initiated split governance: an importer proposes a fractional bag split, warehouse floor staff
            physically verify the lot and record a signed floor-check note before opening the pool, and buyers view
            only available box counts and facility on the anonymized board.
          </p>
        </div>

        <label className="block text-xs">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
            Floor Check Note (Logged on open_split_pool)
          </span>
          <input
            type="text"
            value={checkNote}
            onChange={(e) => setCheckNote(e.target.value)}
            className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-fabric-parchment px-3 font-mono text-xs text-ink"
          />
        </label>

        <div className="space-y-3">
          {pools.map((p) => (
            <div key={p.poolId} className="border border-[var(--hairline)] bg-fabric-parchment p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-oxblood">
                    {p.status.toUpperCase()} · {p.poolId} · {p.bayCode}
                  </span>
                  <p className="mt-1 font-display text-xl text-ink">
                    {p.lotCode} · {p.packsPossible} × {p.packLabel} boxes (${Number(p.feePerPackUsd).toFixed(2)}/box)
                  </p>
                  <p className="mt-0.5 text-slate">
                    Owner: {p.importerAccount} · Reserved: {p.packsReserved} / {p.packsPossible}
                    {p.floorCheckNote ? ` · Check: ${p.floorCheckNote}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {p.status === "proposed" ? (
                    <button
                      type="button"
                      onClick={() => handleOpenPool(p.poolId, p.lotCode)}
                      className={`${btnMinH} cursor-pointer bg-[var(--ink)] px-4 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-parchment hover:bg-[var(--oxblood)]`}
                    >
                      Verify Bag &amp; Open Pool
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSelectedLabelCode(`AUCTUM-SPLIT:${p.lotCode}-S01`)}
                      className={`${btnMinH} cursor-pointer border border-[var(--ink)] px-4 font-mono text-[11px] uppercase tracking-[0.12em] text-ink`}
                    >
                      Preview Box Label
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Anonymized Buyer Board + Real Box Economics + Printable Label */}
      <div className="grid gap-5 lg:grid-cols-3">
        <section className="border border-[var(--hairline)] bg-burlap-card p-5">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
            ANONYMIZED BUYER BOARD (`warehouse_pool_board`)
          </p>
          <p className="mt-1 text-xs text-slate">
            What buyers actually see: facility, box weight, packs left, and handling fee. Importer identity and lot
            codes stay withheld.
          </p>
          <div className="mt-3 space-y-2">
            {pools
              .filter((p) => p.status === "open")
              .map((p) => (
                <div key={p.poolId} className="border border-[var(--hairline)] bg-fabric-parchment p-3 font-mono text-xs">
                  <p className="font-semibold text-ink">Oakland CA · {p.packLabel} ({p.packGrams.toLocaleString()} g)</p>
                  <p className="mt-0.5 text-slate">
                    Packs left: {p.packsPossible - p.packsReserved} of {p.packsPossible} · Fee: $
                    {Number(p.feePerPackUsd).toFixed(2)}
                  </p>
                </div>
              ))}
          </div>
        </section>

        <section className="border border-[var(--hairline)] bg-burlap-card p-5">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
            REAL BOX BREAK-EVEN ($15/BOX · $32/HR LABOR)
          </p>
          <div className="mt-3 space-y-2 text-xs">
            {boxComparison.map(({ label, q }) => (
              <div key={label} className="border border-[var(--hairline)] bg-fabric-parchment p-3">
                <div className="flex justify-between font-mono font-semibold text-ink">
                  <span>{label}</span>
                  <span>Net ${Number(q.marginUsd).toFixed(2)}</span>
                </div>
                <p className="mt-1 font-mono text-[11px] text-slate">
                  Break-even: ${q.breakEvenFeeUsd ? Number(q.breakEvenFeeUsd).toFixed(2) : "0.00"}/box · Tail:{" "}
                  {q.tailGrams.toLocaleString()} g
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="border border-[var(--hairline)] bg-burlap-card p-5">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
            4x6 SPLIT-BOX LABEL PREVIEW (QR + GS1)
          </p>
          <div className="mt-3 flex flex-col items-center border border-[var(--ink)] bg-white p-4 text-center text-ink">
            {labelQrUrl ? (
              <img src={labelQrUrl} alt={`QR code for ${selectedLabelCode}`} className="h-32 w-32" />
            ) : (
              <div className="flex h-32 w-32 items-center justify-center border border-dashed text-xs">QR</div>
            )}
            <p className="mt-2 font-mono text-[11px] font-semibold">{selectedLabelCode}</p>
            <p className="mt-0.5 font-mono text-[10px] text-slate">
              25 lb (11,340 g) · Signed Lot-Split Record · AUCTUM.COFFEE
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
