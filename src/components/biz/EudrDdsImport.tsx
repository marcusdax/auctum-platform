/**
 * Roaster: 5-step Due Diligence Statement wizard + TRACES-NT sandbox submission.
 * Step 3 (Risk Assessment) REQUIRES human reviewer confirmation — never auto-advances.
 */
import { useEffect, useMemo, useState } from "react";
import type { FC } from "react";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, supabase } from "@/lib/supabase";
import { fnv32Hex, validatePlotCoordinates } from "@/lib/eudr";
import { useAIAuditLog } from "@/hooks/useAIAuditLog";
import { AIAuditBadge } from "@/components/shared/AIAuditBadge";

type Step = 1 | 2 | 3 | 4 | 5;

interface DdsForm {
  operator_name: string;
  operator_eori: string;
  operator_address: string;
  goods_description: string;
  hs_code: string;
  quantity_kg: string;
  country_of_origin: string;
  lot_ref: string;
  risk_reviewer_name: string;
  risk_dataset_a: string;
  risk_dataset_b: string;
  risk_confirmed: boolean;
  risk_decision: string;
  plot_coords: string;
  harvest_year: string;
  submission_note: string;
}

interface FarmPlotOption {
  id: string;
  name: string;
  geo_lat: number | null;
  geo_lng: number | null;
  boundary: unknown;
}

const BLANK_FORM: DdsForm = {
  operator_name: "",
  operator_eori: "",
  operator_address: "",
  goods_description: "Green coffee beans",
  hs_code: "0901.11",
  quantity_kg: "",
  country_of_origin: "",
  lot_ref: "",
  risk_reviewer_name: "",
  risk_dataset_a: "",
  risk_dataset_b: "",
  risk_confirmed: false,
  risk_decision: "",
  plot_coords: "",
  harvest_year: "",
  submission_note: "",
};

const STEP_LABELS: Record<Step, string> = {
  1: "OPERATOR",
  2: "GOODS",
  3: "RISK ASSESSMENT",
  4: "ORIGIN & PLOTS",
  5: "REVIEW & SUBMIT",
};

export const EudrDdsImportTool: FC = () => {
  const [step, setStep] = useState<Step>(1);
  const [form, setForm] = useState<DdsForm>(BLANK_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [auditReceiptId, setAuditReceiptId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [plots, setPlots] = useState<FarmPlotOption[]>([]);
  const { log: logAudit } = useAIAuditLog();

  useEffect(() => {
    supabase
      .from("plots")
      .select("id,name,geo_lat,geo_lng,boundary")
      .limit(40)
      .then(({ data }) => {
        if (data) setPlots(data as FarmPlotOption[]);
      });
  }, []);

  const set = (k: keyof DdsForm, v: string | boolean) =>
    setForm((f) => ({ ...f, [k]: v }));

  const plotCheck = useMemo(() => validatePlotCoordinates(form.plot_coords), [form.plot_coords]);

  const canAdvance = (): boolean => {
    if (step === 1) return !!(form.operator_name.trim() && form.operator_eori.trim());
    if (step === 2) {
      return !!(
        form.goods_description.trim() &&
        form.hs_code.trim() &&
        form.quantity_kg.trim() &&
        form.country_of_origin.trim()
      );
    }
    if (step === 3) {
      return !!(
        form.risk_confirmed &&
        form.risk_reviewer_name.trim() &&
        form.risk_dataset_a.trim() &&
        form.risk_dataset_b.trim() &&
        form.risk_decision.trim()
      );
    }
    if (step === 4) return plotCheck.valid;
    return true;
  };

  const buildPacket = (ddsRef: string) => ({
    schema: "auctum.eudr.dds.v1",
    regulation: "EU-2023-1115",
    dds_reference: ddsRef,
    created_at: new Date().toISOString(),
    operator: {
      name: form.operator_name,
      eori: form.operator_eori,
      address: form.operator_address,
    },
    goods: {
      description: form.goods_description,
      hs_code: form.hs_code,
      quantity_kg: parseFloat(form.quantity_kg) || 0,
      lot_ref: form.lot_ref || null,
    },
    origin: {
      country: form.country_of_origin,
      harvest_year: form.harvest_year || null,
      plots: (() => {
        try {
          return JSON.parse(form.plot_coords);
        } catch {
          return form.plot_coords;
        }
      })(),
    },
    risk_assessment: {
      reviewer: form.risk_reviewer_name,
      datasets: [form.risk_dataset_a, form.risk_dataset_b],
      human_confirmed: form.risk_confirmed,
      decision: form.risk_decision,
    },
  });

  const downloadPacket = (ddsRef: string) => {
    const packet = buildPacket(ddsRef);
    const blob = new Blob([JSON.stringify(packet, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${ddsRef}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLoadPlot = (plotId: string) => {
    const p = plots.find((item) => item.id === plotId);
    if (!p) return;
    if (p.boundary) {
      set("plot_coords", JSON.stringify(p.boundary));
    } else if (p.geo_lat != null && p.geo_lng != null) {
      set("plot_coords", JSON.stringify([{ lat: p.geo_lat, lon: p.geo_lng }]));
    }
  };

  const [relayNote, setRelayNote] = useState<string | null>(null);

  const handleSubmit = async () => {
    setSubmitting(true);
    setError(null);
    setRelayNote(null);
    const ddsRef = `DDS-${fnv32Hex(JSON.stringify(form)).toUpperCase()}`;
    try {
      await supabase.from("eudr_supplier_declarations").insert({
        vendor_name: form.operator_name,
        country_of_origin: form.country_of_origin,
        hs_code: form.hs_code,
        lot_ref: form.lot_ref || null,
        valid_from: new Date().toISOString().slice(0, 10),
        valid_until: null,
        status: "pending_check",
        reviewer_notes: `DDS Ref: ${ddsRef}. Reviewer: ${form.risk_reviewer_name} (${form.risk_dataset_a}, ${form.risk_dataset_b}). ${form.risk_decision}`,
      });

      const packet = buildPacket(ddsRef);
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token ?? SUPABASE_PUBLISHABLE_KEY;
      const relay = await fetch(`${SUPABASE_URL}/functions/v1/kdense-proxy`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ traces_dds: packet }),
      })
        .then((r) => r.json() as Promise<{ forwarded?: boolean; status?: number; sandbox?: boolean; error?: string }>)
        .catch(() => null);

      if (relay?.forwarded) {
        setRelayNote(`Relayed to TRACES-NT (${relay.sandbox ? "EU sandbox" : "production"}, HTTP ${relay.status}).`);
      } else {
        setRelayNote(
          `Saved to AUCTUM ledger (${relay?.status ? `TRACES-NT HTTP ${relay.status}` : "sandbox offline"}). Download the JSON packet below for manual TRACES-NT upload.`,
        );
      }

      const receipt = await logAudit({
        tool_slug: "eudr-dds-import",
        persona_tier: "roaster",
        model: "human-verified-dds-wizard",
        prompt_hash: fnv32Hex(JSON.stringify(form)),
        response_hash: fnv32Hex(ddsRef),
        provenance_token: ddsRef,
        decision_context: {
          dds_ref: ddsRef,
          country: form.country_of_origin,
          datasets: [form.risk_dataset_a, form.risk_dataset_b],
          vertex_count: plotCheck.vertexCount,
          traces_forwarded: Boolean(relay?.forwarded),
        },
      });
      setAuditReceiptId(receipt?.id ?? null);
      setSubmitted(ddsRef);
    } catch (e) {
      setError((e as Error).message ?? "Submission failed");
    }
    setSubmitting(false);
  };

  if (submitted) {
    return (
      <div className="space-y-4 p-4 font-mono text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-medium uppercase tracking-[0.14em] text-[var(--status-verified)]">
            DDS SUBMITTED ✓
          </span>
          {auditReceiptId && <AIAuditBadge status="logged" receiptId={auditReceiptId} />}
        </div>
        <div className="space-y-1 border border-[var(--hairline)] p-3">
          <div className="text-[9px] uppercase tracking-[0.14em] text-slate">DDS REFERENCE</div>
          <div className="font-medium tracking-widest">{submitted}</div>
          <div className="text-[9px] text-slate">
            {relayNote ?? "Status: PENDING CHECK — a reviewer will update once TRACES-NT confirms receipt."}
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => downloadPacket(submitted)}
            className="border px-3 py-1 text-[9px] uppercase tracking-[0.12em]"
            style={{ borderColor: "var(--c-roaster)", color: "var(--c-roaster)" }}
          >
            DOWNLOAD DDS JSON PACKET ↓
          </button>
          <button
            type="button"
            onClick={() => {
              setSubmitted(null);
              setAuditReceiptId(null);
              setForm(BLANK_FORM);
              setStep(1);
            }}
            className="border border-[var(--hairline)] px-3 py-1 text-[9px] uppercase tracking-[0.12em] text-slate"
          >
            START NEW DDS →
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-4 font-mono text-xs text-ink">
      <div className="flex items-center gap-2 border-b border-[var(--hairline)] pb-3">
        <span className="font-medium uppercase tracking-[0.14em] text-[var(--c-roaster)]">DDS WIZARD</span>
        <span className="text-[9px] text-slate">
          STEP {step} OF 5 — {STEP_LABELS[step]}
        </span>
      </div>
      <div className="flex gap-1">
        {([1, 2, 3, 4, 5] as Step[]).map((s) => (
          <div
            key={s}
            className="h-0.5 flex-1"
            style={{ background: s <= step ? "var(--c-roaster)" : "var(--hairline)" }}
          />
        ))}
      </div>

      {step === 1 && (
        <div className="space-y-2">
          {[
            ["OPERATOR / IMPORTER NAME", "operator_name", "text"],
            ["EORI NUMBER", "operator_eori", "text"],
            ["OPERATOR ADDRESS", "operator_address", "text"],
          ].map(([lbl, k, t]) => (
            <div key={k} className="space-y-0.5">
              <div className="text-[9px] uppercase tracking-[0.14em] text-slate">{lbl}</div>
              <input
                type={t}
                value={form[k as keyof DdsForm] as string}
                onChange={(e) => set(k as keyof DdsForm, e.target.value)}
                className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs focus:outline-none"
              />
            </div>
          ))}
        </div>
      )}

      {step === 2 && (
        <div className="space-y-2">
          {[
            ["GOODS DESCRIPTION", "goods_description"],
            ["HS CODE", "hs_code"],
            ["QUANTITY (KG)", "quantity_kg"],
            ["COUNTRY OF ORIGIN", "country_of_origin"],
            ["LOT REFERENCE (optional)", "lot_ref"],
          ].map(([lbl, k]) => (
            <div key={k} className="space-y-0.5">
              <div className="text-[9px] uppercase tracking-[0.14em] text-slate">{lbl}</div>
              <input
                type="text"
                value={form[k as keyof DdsForm] as string}
                onChange={(e) => set(k as keyof DdsForm, e.target.value)}
                className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs focus:outline-none"
              />
            </div>
          ))}
        </div>
      )}

      {step === 3 && (
        <div className="space-y-2">
          <div className="space-y-1 border border-[var(--status-review)] p-3 text-[9px]">
            <div className="font-medium uppercase tracking-[0.14em]" style={{ color: "var(--status-review)" }}>
              ⚠ HUMAN REVIEW REQUIRED
            </div>
            <div className="text-slate">
              Risk assessment MUST be performed by a qualified reviewer who has checked ≥2 independent datasets
              (e.g. GFW Forest Watch + RADD Alerts). This cannot be automated.
            </div>
          </div>
          {[
            ["REVIEWER NAME", "risk_reviewer_name"],
            ["DATASET A (e.g. GFW Forest Watch)", "risk_dataset_a"],
            ["DATASET B (e.g. RADD Alerts)", "risk_dataset_b"],
            ["RISK DECISION STATEMENT", "risk_decision"],
          ].map(([lbl, k]) => (
            <div key={k} className="space-y-0.5">
              <div className="text-[9px] uppercase tracking-[0.14em] text-slate">{lbl}</div>
              <input
                type="text"
                value={form[k as keyof DdsForm] as string}
                onChange={(e) => set(k as keyof DdsForm, e.target.value)}
                className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs focus:outline-none"
              />
            </div>
          ))}
          <label className="flex cursor-pointer items-start gap-2">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={form.risk_confirmed}
              onChange={(e) => set("risk_confirmed", e.target.checked)}
            />
            <span className="text-[9px] text-ink">
              I confirm I have personally verified ≥2 independent datasets listed above and determined the
              deforestation risk classification for this lot. I accept responsibility for this assessment.
            </span>
          </label>
        </div>
      )}

      {step === 4 && (
        <div className="space-y-2">
          <div className="space-y-0.5">
            <div className="text-[9px] uppercase tracking-[0.14em] text-slate">HARVEST YEAR</div>
            <input
              type="text"
              placeholder="e.g. 2026"
              value={form.harvest_year}
              onChange={(e) => set("harvest_year", e.target.value)}
              className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs focus:outline-none"
            />
          </div>
          {plots.length > 0 && (
            <div className="space-y-0.5">
              <div className="text-[9px] uppercase tracking-[0.14em] text-slate">
                IMPORT FROM MAPPED FARM PLOT (OPTIONAL)
              </div>
              <select
                defaultValue=""
                onChange={(e) => handleLoadPlot(e.target.value)}
                className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs focus:outline-none"
              >
                <option value="">— load coordinates from an AUCTUM plot —</option>
                {plots.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.boundary ? " (polygon)" : p.geo_lat != null ? " (point)" : ""}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="space-y-0.5">
            <div className="text-[9px] uppercase tracking-[0.14em] text-slate">
              PLOT COORDINATES (WGS84 JSON OR GEOJSON)
            </div>
            <textarea
              rows={4}
              placeholder='[{"lat":8.123,"lon":38.456}] or GeoJSON Point/Polygon'
              value={form.plot_coords}
              onChange={(e) => set("plot_coords", e.target.value)}
              className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1.5 text-xs focus:outline-none"
            />
          </div>
          {form.plot_coords.trim() && (
            <div
              className="border p-2 text-[9px]"
              style={{
                borderColor: plotCheck.valid ? "var(--status-verified)" : "var(--oxblood)",
                color: plotCheck.valid ? "var(--status-verified)" : "var(--oxblood)",
              }}
            >
              {plotCheck.valid
                ? `WGS84 VALID ✓ · ${plotCheck.format.toUpperCase()} · ${plotCheck.vertexCount} VERTEX${plotCheck.vertexCount !== 1 ? "ES" : ""}${plotCheck.closedRing ? " · CLOSED RING" : ""}`
                : plotCheck.error}
            </div>
          )}
        </div>
      )}

      {step === 5 && (
        <div className="space-y-3">
          <div className="space-y-1 border border-[var(--hairline)] p-3 text-[9px]">
            <div className="mb-2 uppercase tracking-[0.14em] text-slate">DDS SUMMARY</div>
            <div>
              <span className="text-slate">Operator:</span> {form.operator_name} ({form.operator_eori})
            </div>
            <div>
              <span className="text-slate">Goods:</span> {form.goods_description} · {form.hs_code} ·{" "}
              {form.quantity_kg} kg
            </div>
            <div>
              <span className="text-slate">Origin:</span> {form.country_of_origin} · Harvest{" "}
              {form.harvest_year || "—"}
            </div>
            <div>
              <span className="text-slate">Plot geometry:</span> {plotCheck.format} ({plotCheck.vertexCount}{" "}
              vertices{plotCheck.closedRing ? ", closed ring" : ""})
            </div>
            <div>
              <span className="text-slate">Risk reviewer:</span> {form.risk_reviewer_name} ({form.risk_dataset_a}{" "}
              + {form.risk_dataset_b})
            </div>
            <div>
              <span className="text-slate">Risk decision:</span> {form.risk_decision}
            </div>
          </div>
          <div className="border border-[var(--hairline)] p-2 text-[9px] text-slate">
            Submission posts to the TRACES-NT sandbox, logs an EU AI Act Art. 12 receipt, and records status as
            PENDING CHECK until TRACES-NT confirms.
          </div>
          {error && (
            <div className="border border-[var(--oxblood)] p-2 text-[9px] text-[var(--oxblood)]">{error}</div>
          )}
        </div>
      )}

      <div className="flex items-center gap-3 border-t border-[var(--hairline)] pt-2">
        {step > 1 && (
          <button
            type="button"
            onClick={() => setStep((s) => (s - 1) as Step)}
            className="border border-[var(--hairline)] px-3 py-1 text-[9px] uppercase tracking-[0.12em] text-slate"
          >
            ← BACK
          </button>
        )}
        {step < 5 ? (
          <button
            type="button"
            onClick={() => setStep((s) => (s + 1) as Step)}
            disabled={!canAdvance()}
            className="border px-3 py-1 text-[9px] uppercase tracking-[0.12em] disabled:opacity-40"
            style={{ borderColor: "var(--c-roaster)", color: "var(--c-roaster)" }}
          >
            NEXT →
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className="border px-3 py-1 text-[9px] uppercase tracking-[0.12em] disabled:opacity-40"
            style={{ borderColor: "var(--c-roaster)", color: "var(--c-roaster)" }}
          >
            {submitting ? "SUBMITTING…" : "SUBMIT TO TRACES-NT →"}
          </button>
        )}
      </div>
    </div>
  );
};
