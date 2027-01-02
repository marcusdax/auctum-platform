/**
 * Marketing Studio Pro: per-desk marketing toolkit wrapping the existing poster studio
 * with segment-specific growth playbooks, channel recommendations, connected-packaging
 * specs, regulatory compliance alerts, and unit-economics dashboards.
 *
 * Every desk in the supply chain sees its own tailored marketing module. No PII leaves
 * the browser (AGENTS.md House Rule 7). Money as decimal strings (House Rule 1).
 */
import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { Cap, Btn, ToolTabs, In, Lbl, Sel, Table, ModeNote } from "@/components/oss/kit";
import { MarketingStudio } from "@/components/oss/MarketingStudio";
import JourneyPosterTab from "@/components/oss/JourneyPosterTab";
import InfluencersSpacesTab from "@/components/oss/InfluencersSpacesTab";
import TermExplain from "@/components/shared/TermExplain";
import { FALLBACK_LOTS } from "@/lib/fallback-data";
import { useTable, newId } from "@/lib/store";
import type { DeskTabId } from "@/lib/bizArchitecture";
import {
  DESK_PLAYBOOKS,
  DESK_UNIT_ECONOMICS,
  MATURITY_LEVELS,
  STUDIO_TABS,
  CAMPAIGN_CHANNELS,
  FALLBACK_CAMPAIGNS,
  formatCentsToUsd,
  nextCampaignStatus,
  parseUsdToCents,
  readPromotedLotCode,
  subscribePromotedLotCode,
  summarizeCampaignBudgets,
  type Campaign,
  type CampaignStatus,
  type CampaignChannel,
  type MaturityLevel,
} from "@/lib/marketingEngine";

const DESK_ACCENT: Record<DeskTabId, string> = {
  farmer: "var(--c-farmer, #2d6a4f)",
  collector: "var(--c-collector, #40916c)",
  roaster: "var(--c-roaster, #6b4226)",
  shop: "var(--c-shop, #c4a35a)",
  consumer: "var(--c-consumer, #457b9d)",
  patron: "var(--c-patron, #7b2d8b)",
  steward: "var(--c-steward, #264653)",
  warehouse: "var(--c-warehouse, #495057)",
};

function GrowthPlaybookTab({ desk }: { desk: DeskTabId }) {
  const pb = DESK_PLAYBOOKS[desk];
  const [maturity, setMaturity] = useState<MaturityLevel>(1);
  const ml = MATURITY_LEVELS[maturity];

  return (
    <div className="space-y-5">
      <div>
        <Cap>{pb.segment} GROWTH PLAYBOOK</Cap>
        <p className="mt-1 text-sm text-slate">{pb.headline}</p>
      </div>

      <div className="border border-[var(--hairline)] p-3">
        <Cap>AI MATURITY ASSESSMENT</Cap>
        <div className="mt-3 flex flex-wrap gap-2">
          {([1, 2, 3] as MaturityLevel[]).map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setMaturity(lvl)}
              className="border px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors"
              style={
                lvl === maturity
                  ? { borderColor: DESK_ACCENT[desk], color: DESK_ACCENT[desk], background: "var(--bg)" }
                  : { borderColor: "var(--hairline)", color: "var(--slate)" }
              }
            >
              L{lvl}: {MATURITY_LEVELS[lvl].label}
            </button>
          ))}
        </div>
        <div className="mt-3 border-l-2 pl-3" style={{ borderColor: DESK_ACCENT[desk] }}>
          <p className="text-sm">{ml.description}</p>
          <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
            NEXT STEP: {ml.nextStep}
          </p>
        </div>
      </div>

      <div className="border border-[var(--hairline)] p-3">
        <Cap>KEY PERFORMANCE INDICATORS</Cap>
        <div className="mt-3 space-y-2">
          {pb.kpis.map((kpi) => (
            <div key={kpi} className="flex items-start gap-2">
              <span className="mt-1 block h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: DESK_ACCENT[desk] }} />
              <span className="text-sm">{kpi}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="border border-[var(--hairline)] p-3">
        <Cap>30-DAY ACTION PLAN</Cap>
        <div className="mt-3 space-y-2">
          {pb.thirtyDayActions.map((action, i) => (
            <div key={action} className="flex items-start gap-2">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border font-mono text-[9px]" style={{ borderColor: DESK_ACCENT[desk], color: DESK_ACCENT[desk] }}>
                {i + 1}
              </span>
              <span className="text-sm">{action}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ChannelEngineTab({ desk }: { desk: DeskTabId }) {
  const pb = DESK_PLAYBOOKS[desk];

  return (
    <div className="space-y-5">
      <div>
        <Cap>{pb.segment} CHANNEL MIX</Cap>
        <p className="mt-1 text-sm text-slate">
          Platform recommendations ranked by fit for your supply-chain segment. Start with one, automate it properly, then expand.
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse font-mono text-xs">
          <thead>
            <tr className="border-b border-[var(--hairline)]">
              <th className="py-2 pr-3 text-left font-mono text-[9px] uppercase tracking-[0.14em] text-slate">PLATFORM</th>
              <th className="py-2 pr-3 text-left font-mono text-[9px] uppercase tracking-[0.14em] text-slate">FIT</th>
              <th className="py-2 pr-3 text-left font-mono text-[9px] uppercase tracking-[0.14em] text-slate">PRICE</th>
              <th className="py-2 text-left font-mono text-[9px] uppercase tracking-[0.14em] text-slate">USE CASE</th>
            </tr>
          </thead>
          <tbody>
            {pb.channels.map((ch) => (
              <tr key={ch.platform} className="border-b border-[var(--hairline)]">
                <td className="py-2 pr-3 font-semibold">{ch.platform}</td>
                <td className="py-2 pr-3">
                  <span
                    className="inline-block border px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.12em]"
                    style={{
                      borderColor: ch.fit === "Primary" ? DESK_ACCENT[desk] : "var(--hairline)",
                      color: ch.fit === "Primary" ? DESK_ACCENT[desk] : "var(--slate)",
                    }}
                  >
                    {ch.fit}
                  </span>
                </td>
                <td className="py-2 pr-3 text-slate">{ch.priceRange}</td>
                <td className="py-2 text-slate">{ch.useCase}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        AUCTUM does not endorse or guarantee results from any external platform. Pricing is approximate and may change.
      </p>
    </div>
  );
}

function ConnectedPackagingTab({ desk }: { desk: DeskTabId }) {
  const pb = DESK_PLAYBOOKS[desk];

  return (
    <div className="space-y-5">
      <div>
        <Cap>CONNECTED PACKAGING &amp; QR</Cap>
        <p className="mt-1 text-sm text-slate">
          Every physical touchpoint (bag, sign, tent card, gate poster, container receipt) carries a QR code linking to verified provenance data.
        </p>
      </div>

      <div className="border border-[var(--hairline)] p-4">
        <div className="flex items-start gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center border-2" style={{ borderColor: DESK_ACCENT[desk] }}>
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ color: DESK_ACCENT[desk] }}>
              <rect x="3" y="3" width="7" height="7" />
              <rect x="14" y="3" width="7" height="7" />
              <rect x="3" y="14" width="7" height="7" />
              <rect x="14" y="14" width="3" height="3" />
              <path d="M21 14v3h-3M21 21h-3v-3" />
            </svg>
          </div>
          <div>
            <Cap>{pb.segment} QR SPEC</Cap>
            <p className="mt-2 text-sm">{pb.connectedPackaging}</p>
          </div>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {[
          { label: "SCAN-TO-STORY", detail: "QR links to the full lot journey page with verified chain-of-custody badges." },
          { label: "ANTI-COUNTERFEIT", detail: "Ed25519 signed lot tokens verify the QR was issued by the registered producer." },
          { label: "EUDR PROOF", detail: "One tap shows the EUDR attestation chain, DDS status, and deforestation proof." },
        ].map((item) => (
          <div key={item.label} className="border border-[var(--hairline)] p-3">
            <Cap>{item.label}</Cap>
            <p className="mt-2 text-xs text-slate">{item.detail}</p>
          </div>
        ))}
      </div>

      {/* Live Zero-PII QR Pack Card Generator */}
      <ConnectedQrGenerator desk={desk} />

      <p className="text-xs leading-relaxed text-slate">
        QR packaging cards carry zero personal data and pair with{" "}
        <TermExplain id="expiring_proof_link">expiring HMAC proof links</TermExplain> and{" "}
        <TermExplain id="rfc_6962_merkle_receipt">RFC 6962 Merkle receipts</TermExplain> for verifiable origin stories.
      </p>
    </div>
  );
}

function ConnectedQrGenerator({ desk }: { desk: DeskTabId }) {
  const accent = DESK_ACCENT[desk];
  const [lotCode, setLotCode] = useState(() => readPromotedLotCode() || FALLBACK_LOTS[0]?.lot_code || "25-096B");
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    return subscribePromotedLotCode((code) => {
      if (code) setLotCode(code);
    });
  }, []);

  const targetUrl = `https://auctum.coffee/market?lot=${encodeURIComponent(lotCode.trim() || "25-096B")}`;

  useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(targetUrl, {
      width: 220,
      margin: 2,
      color: { dark: "#17231D", light: "#F5F0E6" },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [targetUrl]);

  return (
    <div className="border border-[var(--hairline)] bg-fabric-parchment p-4">
      <Cap>LIVE ZERO-PII PACKAGING QR GENERATOR</Cap>
      <div className="mt-3 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-center">
        <div className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <Lbl label="Pick Verified Lot">
              <Sel
                value={FALLBACK_LOTS.some((l) => l.lot_code === lotCode) ? lotCode : ""}
                onChange={(e) => e.target.value && setLotCode(e.target.value)}
              >
                <option value="">Custom lot code...</option>
                {FALLBACK_LOTS.map((l) => (
                  <option key={l.lot_code} value={l.lot_code}>
                    {l.lot_code} ({l.producer})
                  </option>
                ))}
              </Sel>
            </Lbl>
            <Lbl label="Lot Code">
              <In value={lotCode} onChange={(e) => setLotCode(e.target.value)} placeholder="25-096B" />
            </Lbl>
          </div>
          <p className="break-all font-mono text-[11px] text-slate">
            Target URL: <span className="text-ink">{targetUrl}</span>
          </p>
          {qrDataUrl && (
            <a
              href={qrDataUrl}
              download={`auctum-qr-${lotCode.replace(/[^a-zA-Z0-9_-]/g, "") || "lot"}.png`}
              className="inline-flex min-h-[38px] items-center border px-3.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] hover:opacity-85"
              style={{ borderColor: accent, color: accent }}
            >
              Download QR PNG
            </a>
          )}
        </div>

        <div className="flex flex-col items-center border border-[var(--hairline)] bg-burlap-card p-3">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`Zero-PII provenance QR code for lot ${lotCode}`}
              width={148}
              height={148}
              className="h-[148px] w-[148px]"
            />
          ) : (
            <div className="flex h-[148px] w-[148px] items-center justify-center font-mono text-[10px] text-slate">
              Rendering QR...
            </div>
          )}
          <span className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
            LOT {lotCode || "25-096B"}
          </span>
        </div>
      </div>
    </div>
  );
}

function ComplianceTab({ desk }: { desk: DeskTabId }) {
  const pb = DESK_PLAYBOOKS[desk];

  return (
    <div className="space-y-5">
      <div>
        <Cap>REGULATORY &amp; COMPLIANCE ALERTS</Cap>
        <p className="mt-1 text-sm text-slate">
          Marketing claims must be substantiated. Public stories stay inside{" "}
          <TermExplain id="eudr_four_rings">Four-Ring Data Isolation</TermExplain> and verified{" "}
          <TermExplain id="traces_nt_dds">EUDR TRACES-NT DDS</TermExplain> boundaries.
        </p>
      </div>

      <div className="space-y-3">
        {pb.complianceNotes.map((note) => (
          <div key={note} className="flex items-start gap-3 border-l-2 border-amber-500 bg-amber-50/50 p-3 dark:bg-amber-900/10">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mt-0.5 shrink-0 text-amber-600">
              <path d="M12 9v4M12 17h.01" />
              <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            </svg>
            <span className="text-sm">{note}</span>
          </div>
        ))}
      </div>

      <div className="border border-[var(--hairline)] p-3">
        <Cap>STANDING REGULATIONS</Cap>
        <div className="mt-3 space-y-2 text-xs text-slate">
          <p><strong>CA SB 122 (eff. Jan 1, 2027):</strong> AI-generated or AI-altered imagery in advertising must carry clear disclosure.</p>
          <p><strong>CO HB 26-1223:</strong> Colorado requires algorithmic-decision transparency when AI influences consumer-facing content.</p>
          <p><strong>FTC AI Enforcement:</strong> Unsubstantiated AI capability claims are treated as deceptive practices. Use "designed to" instead of "guarantees."</p>
          <p><strong>EUDR Art. 9:</strong> Due-diligence statements must be based on verified data, not aspirational claims.</p>
          <p><strong>EU AI Act Art. 12:</strong> AI-assisted compliance decisions must be logged with model ID, prompt hash, and response hash.</p>
        </div>
      </div>

      <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        THIS IS NOT LEGAL ADVICE. CONSULT QUALIFIED COUNSEL FOR YOUR JURISDICTION.
      </p>
    </div>
  );
}

function CampaignPlannerTab({ desk }: { desk: DeskTabId }) {
  const { rows, mode, insert, update, remove } = useTable<Campaign>("marketing_campaigns", FALLBACK_CAMPAIGNS);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [channel, setChannel] = useState<CampaignChannel>("email");
  const [budget, setBudget] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [lotCode, setLotCode] = useState(() => readPromotedLotCode());
  const [notes, setNotes] = useState("");

  useEffect(() => {
    return subscribePromotedLotCode((code) => {
      if (code) {
        setLotCode(code);
        setAdding(true);
      }
    });
  }, []);

  const accent = DESK_ACCENT[desk];
  const summary = useMemo(() => summarizeCampaignBudgets(rows), [rows]);

  async function handleAdd() {
    if (!name.trim()) return;
    const normalizedBudget = formatCentsToUsd(parseUsdToCents(budget || "0"));
    const cleanLot = lotCode.trim();
    const combinedNotes = cleanLot && !notes.includes(cleanLot)
      ? `${notes.trim() ? `${notes.trim()} ` : ""}[Lot ${cleanLot}]`
      : notes.trim();

    await insert({
      id: newId(),
      name: name.trim(),
      channel,
      status: "draft" as CampaignStatus,
      start_date: startDate,
      end_date: endDate,
      budget: normalizedBudget,
      notes: combinedNotes,
      lot_code: cleanLot || undefined,
    });
    setName("");
    setChannel("email");
    setBudget("");
    setStartDate("");
    setEndDate("");
    setLotCode("");
    setNotes("");
    setAdding(false);
  }

  async function cycleStatus(c: Campaign) {
    await update(c.id, { status: nextCampaignStatus(c.status) });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Cap>CAMPAIGN PLANNER</Cap>
          <p className="mt-1 text-sm text-slate">
            Plan, track, and roll up marketing budgets across channels using exact integer-cent math.
          </p>
        </div>
        <Btn onClick={() => setAdding(!adding)} accent={accent}>
          {adding ? "CANCEL" : "+ CAMPAIGN"}
        </Btn>
      </div>

      {/* Exact Decimal-String Budget Rollup Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "TOTAL PLANNED", value: `$${summary.totalUsd}` },
          { label: "ACTIVE", value: `$${summary.activeUsd}` },
          { label: "DRAFT", value: `$${summary.draftUsd}` },
          { label: "COMPLETED", value: `$${summary.completedUsd}` },
        ].map((card) => (
          <div key={card.label} className="border border-[var(--hairline)] bg-fabric-parchment p-3">
            <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">{card.label}</p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-ink">{card.value}</p>
          </div>
        ))}
      </div>

      {/* Channel Mix Breakdown */}
      {summary.byChannel.length > 0 && (
        <div className="border border-[var(--hairline)] bg-burlap-card p-3 space-y-2">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
            <span>Channel Budget Mix</span>
            <span className="tabular-nums">{rows.length} campaigns</span>
          </div>
          <div className="space-y-1.5">
            {summary.byChannel.map((slice) => {
              const pct = summary.totalCents > 0 ? Math.round((slice.cents / summary.totalCents) * 100) : 0;
              return (
                <div key={slice.channel} className="grid grid-cols-[120px_1fr_76px] items-center gap-2 text-xs">
                  <span className="truncate font-mono text-[10px] text-ink">{slice.label} ({slice.count})</span>
                  <div className="h-3 w-full border border-[var(--hairline)] bg-fabric-parchment">
                    <div className="h-full" style={{ width: `${pct}%`, backgroundColor: accent }} />
                  </div>
                  <span className="text-right font-mono text-[10px] tabular-nums text-slate">${slice.usd}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <ModeNote mode={mode} table="marketing_campaigns" />

      {adding && (
        <div className="border border-[var(--hairline)] p-4 space-y-3">
          <Cap>CREATE CAMPAIGN</Cap>
          <div className="grid gap-3 sm:grid-cols-2">
            <Lbl label="Name">
              <In value={name} onChange={(e) => setName(e.target.value)} placeholder="Holiday Blend Launch" />
            </Lbl>
            <Lbl label="Channel">
              <Sel value={channel} onChange={(e) => setChannel(e.target.value as CampaignChannel)}>
                {CAMPAIGN_CHANNELS.map((ch) => (
                  <option key={ch.value} value={ch.value}>{ch.label}</option>
                ))}
              </Sel>
            </Lbl>
            <Lbl label="Start Date">
              <In type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </Lbl>
            <Lbl label="End Date">
              <In type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </Lbl>
            <Lbl label="Budget (USD)">
              <In value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="500.00" />
            </Lbl>
            <Lbl label="Linked Lot Code (Optional)">
              <In value={lotCode} onChange={(e) => setLotCode(e.target.value)} placeholder="25-096B" />
            </Lbl>
            <Lbl label="Notes">
              <In value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes" />
            </Lbl>
          </div>
          <Btn onClick={handleAdd} accent={accent}>
            SAVE CAMPAIGN
          </Btn>
        </div>
      )}

      {rows.length === 0 ? (
        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
          NO CAMPAIGNS YET. TAP &quot;+ CAMPAIGN&quot; TO START.
        </p>
      ) : (
        <Table
          head={["Name", "Lot", "Channel", "Status", "Start", "End", "Budget", ""]}
          rows={rows.map((c) => [
            c.name,
            c.lot_code || "\u2014",
            c.channel,
            <button
              key={c.id}
              type="button"
              onClick={() => cycleStatus(c)}
              className="inline-block cursor-pointer border px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.12em]"
              style={{
                borderColor: c.status === "active" ? accent : "var(--hairline)",
                color: c.status === "active" ? accent : "var(--slate)",
              }}
            >
              {c.status}
            </button>,
            c.start_date || "\u2014",
            c.end_date || "\u2014",
            c.budget ? `$${c.budget}` : "\u2014",
            <button
              key={`del-${c.id}`}
              type="button"
              onClick={() => remove(c.id)}
              className="cursor-pointer text-slate hover:text-red-600"
              aria-label={`Remove ${c.name}`}
            >
              &times;
            </button>,
          ])}
        />
      )}
    </div>
  );
}

function UnitEconomicsTab({ desk }: { desk: DeskTabId }) {
  const metrics = DESK_UNIT_ECONOMICS[desk];

  return (
    <div className="space-y-5">
      <div>
        <Cap>UNIT ECONOMICS &amp; INCREMENTALITY</Cap>
        <p className="mt-1 text-sm text-slate">
          Track the metrics that prove marketing ROI for your supply-chain segment. Benchmarks are industry reference points, not guarantees.
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse font-mono text-xs">
          <thead>
            <tr className="border-b border-[var(--hairline)]">
              <th className="py-2 pr-3 text-left font-mono text-[9px] uppercase tracking-[0.14em] text-slate">METRIC</th>
              <th className="py-2 pr-3 text-left font-mono text-[9px] uppercase tracking-[0.14em] text-slate">FORMULA</th>
              <th className="py-2 text-left font-mono text-[9px] uppercase tracking-[0.14em] text-slate">BENCHMARK</th>
            </tr>
          </thead>
          <tbody>
            {metrics.map((m) => (
              <tr key={m.id} className="border-b border-[var(--hairline)]">
                <td className="py-2 pr-3 font-semibold">{m.label}</td>
                <td className="py-2 pr-3 text-slate">{m.formula}</td>
                <td className="py-2">
                  <span className="inline-block border px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.12em]" style={{ borderColor: DESK_ACCENT[desk], color: DESK_ACCENT[desk] }}>
                    {m.benchmark}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        BENCHMARKS ARE INDUSTRY REFERENCE POINTS AND MAY NOT REFLECT YOUR RESULTS. MONEY VALUES ARE APPROXIMATE.
      </p>
    </div>
  );
}

export default function MarketingStudioPro({ desk }: { desk: DeskTabId }) {
  const accent = DESK_ACCENT[desk];
  const pb = DESK_PLAYBOOKS[desk];

  const tabs: [string, React.ReactNode][] = STUDIO_TABS.map((t) => {
    switch (t.id) {
      case "poster":
        return [t.label, <MarketingStudio key="poster" />];
      case "journey":
        return [t.label, <JourneyPosterTab key="journey" />];
      case "playbook":
        return [t.label, <GrowthPlaybookTab key="playbook" desk={desk} />];
      case "channels":
        return [t.label, <ChannelEngineTab key="channels" desk={desk} />];
      case "campaigns":
        return [t.label, <CampaignPlannerTab key="campaigns" desk={desk} />];
      case "influencers":
        return [t.label, <InfluencersSpacesTab key="influencers" accent={accent} />];
      case "packaging":
        return [t.label, <ConnectedPackagingTab key="packaging" desk={desk} />];
      case "compliance":
        return [t.label, <ComplianceTab key="compliance" desk={desk} />];
      case "economics":
        return [t.label, <UnitEconomicsTab key="economics" desk={desk} />];
      default:
        return [t.label, null];
    }
  });

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ color: accent }}>
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <path d="M3 9h18M9 21V9" />
        </svg>
        <Cap>MARKETING STUDIO PRO</Cap>
        <span className="ml-auto font-mono text-[9px] uppercase tracking-[0.14em] text-slate">{pb.segment}</span>
      </div>
      <p className="text-sm text-slate">
        {pb.headline}. Nine modules tailored to your supply-chain role: poster studio, journey poster, growth playbook, channel engine, campaign planner, influencers &amp; spaces, connected packaging, compliance, and unit economics.
      </p>

      <div className="mt-4">
        <ToolTabs tabs={tabs} accent={accent} />
      </div>
    </div>
  );
}
