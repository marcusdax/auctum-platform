/**
 * Farmer: shareable lot journey QR linking to /scan/:lot
 * Plain language only: "journey record", "proof link", "steps confirmed".
 */
import { useEffect, useState } from "react";
import type { FC } from "react";
import QRCode from "qrcode";
import { supabase } from "@/lib/supabase";
import { FALLBACK_LOTS } from "@/lib/fallback-data";
import { computeProvenanceHash } from "@/lib/eudr";

interface ProvenanceEvent {
  id: string;
  event_type: string;
  event_label: string;
  occurred_at: string;
  prev_hash?: string | null;
  last_hash: string;
}

interface LotOption {
  id: string;
  code: string;
  display: string;
}

const STEP_PRESETS = [
  { type: "harvested", label: "Cherries harvested" },
  { type: "processed", label: "Washed / fermented at mill" },
  { type: "dried", label: "Dried on raised beds" },
  { type: "cupped", label: "Sample cupped & scored" },
  { type: "bagged", label: "Bagged & sealed for shipment" },
  { type: "handed_off", label: "Handed to buyer / exporter" },
] as const;

function hash8(h: string): string {
  return h.length >= 8 ? h.slice(0, 8).toUpperCase() : h.toUpperCase().padEnd(8, "0");
}

function yearOf(dateStr?: string | null): string {
  if (!dateStr) return "";
  const m = dateStr.match(/\d{4}/);
  return m ? m[0] : "";
}

export const LotProvenanceShareTool: FC = () => {
  const [lots, setLots] = useState<LotOption[]>([]);
  const [selectedLot, setSelectedLot] = useState<string>("");
  const [events, setEvents] = useState<ProvenanceEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const [addingStep, setAddingStep] = useState(false);
  const [stepType, setStepType] = useState<string>(STEP_PRESETS[0].type);
  const [stepLabel, setStepLabel] = useState<string>(STEP_PRESETS[0].label);
  const [savingStep, setSavingStep] = useState(false);
  const [stepNotice, setStepNotice] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from("lots")
      .select("id,name,harvest_date")
      .order("created_at", { ascending: false })
      .limit(50)
      .then(({ data }) => {
        if (data && data.length > 0) {
          setLots(
            data.map((l: { id: string; name: string; harvest_date?: string | null }) => {
              const yr = yearOf(l.harvest_date);
              return {
                id: l.id,
                code: l.id,
                display: l.name + (yr ? ` (${yr})` : ""),
              };
            }),
          );
        } else {
          setLots(
            FALLBACK_LOTS.map((l) => ({
              id: l.id,
              code: l.lot_code,
              display: `SAMPLE ${l.lot_code} · ${l.name}`,
            })),
          );
        }
      });
  }, []);

  const selectedOption = lots.find((l) => l.id === selectedLot) ?? null;

  useEffect(() => {
    if (!selectedLot) {
      setEvents([]);
      return;
    }
    setLoading(true);
    setStepNotice(null);
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(selectedLot);
    if (!isUuid) {
      try {
        const raw = localStorage.getItem(`auctum_journey_${selectedLot}`);
        setEvents(raw ? (JSON.parse(raw) as ProvenanceEvent[]) : []);
      } catch {
        setEvents([]);
      }
      setLoading(false);
      return;
    }
    supabase
      .from("lot_provenance_events")
      .select("id,event_type,event_label,occurred_at,prev_hash,last_hash")
      .eq("lot_id", selectedLot)
      .order("occurred_at", { ascending: true })
      .then(({ data }) => {
        setEvents((data as ProvenanceEvent[]) ?? []);
        setLoading(false);
      });
  }, [selectedLot]);

  const shareUrl = selectedOption
    ? `${window.location.origin}/scan/${encodeURIComponent(selectedOption.code)}`
    : null;
  const lastEvent = events.at(-1);

  useEffect(() => {
    if (!shareUrl) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(shareUrl, {
      width: 220,
      margin: 2,
      color: { dark: "#17231D", light: "#F1F2EA" },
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
  }, [shareUrl]);

  const handleCopy = () => {
    if (!shareUrl) return;
    navigator.clipboard.writeText(shareUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl || !selectedOption) return;
    const a = document.createElement("a");
    a.href = qrDataUrl;
    a.download = `auctum-journey-${selectedOption.code}.png`;
    a.click();
  };

  const handleAddStep = async () => {
    if (!selectedLot || !stepLabel.trim()) return;
    setSavingStep(true);
    setStepNotice(null);
    const occurredAt = new Date().toISOString();
    const prevHash = lastEvent?.last_hash ?? null;
    const nextHash = await computeProvenanceHash(selectedLot, stepType, occurredAt, prevHash);

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(selectedLot);
    if (isUuid) {
      const { data, error } = await supabase
        .from("lot_provenance_events")
        .insert({
          lot_id: selectedLot,
          event_type: stepType,
          event_label: stepLabel.trim(),
          occurred_at: occurredAt,
          prev_hash: prevHash,
          last_hash: nextHash,
        })
        .select("id,event_type,event_label,occurred_at,prev_hash,last_hash")
        .single();

      if (!error && data) {
        setEvents((prev) => [...prev, data as ProvenanceEvent]);
        setAddingStep(false);
        setSavingStep(false);
        return;
      }
      setStepNotice("Saved locally in this browser (sign in as the lot owner to sync to the live ledger).");
    }

    const localEv: ProvenanceEvent = {
      id: `local-${Date.now()}`,
      event_type: stepType,
      event_label: stepLabel.trim(),
      occurred_at: occurredAt,
      prev_hash: prevHash,
      last_hash: nextHash,
    };
    const next = [...events, localEv];
    setEvents(next);
    try {
      localStorage.setItem(`auctum_journey_${selectedLot}`, JSON.stringify(next));
    } catch {
      /* ignore storage quota */
    }
    setAddingStep(false);
    setSavingStep(false);
  };

  return (
    <div className="space-y-5 p-4 font-mono text-xs text-ink">
      <div className="flex items-center justify-between border-b border-[var(--hairline)] pb-3">
        <span className="font-medium uppercase tracking-[0.14em] text-[var(--c-farmer)]">
          LOT JOURNEY RECORD
        </span>
        {selectedLot && (
          <button
            type="button"
            onClick={() => setAddingStep((v) => !v)}
            className="border px-2.5 py-1 text-[9px] uppercase tracking-[0.12em]"
            style={{ borderColor: "var(--c-farmer)", color: "var(--c-farmer)" }}
          >
            + RECORD STEP
          </button>
        )}
      </div>

      <div className="space-y-1">
        <label className="text-[9px] uppercase tracking-[0.14em] text-slate">SELECT LOT</label>
        <select
          className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1.5 text-ink focus:outline-none"
          value={selectedLot}
          onChange={(e) => setSelectedLot(e.target.value)}
        >
          <option value="">— choose a lot —</option>
          {lots.map((l) => (
            <option key={l.id} value={l.id}>
              {l.display}
            </option>
          ))}
        </select>
      </div>

      {selectedLot && addingStep && (
        <div className="space-y-2 border border-[var(--hairline)] p-3">
          <div className="text-[9px] uppercase tracking-[0.14em] text-slate">ADD JOURNEY STEP</div>
          <div className="space-y-1">
            <div className="text-[9px] uppercase tracking-[0.14em] text-slate">MILESTONE</div>
            <select
              className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs focus:outline-none"
              value={stepType}
              onChange={(e) => {
                setStepType(e.target.value);
                const preset = STEP_PRESETS.find((p) => p.type === e.target.value);
                if (preset) setStepLabel(preset.label);
              }}
            >
              {STEP_PRESETS.map((p) => (
                <option key={p.type} value={p.type}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <div className="text-[9px] uppercase tracking-[0.14em] text-slate">NOTE FOR BUYERS</div>
            <input
              type="text"
              value={stepLabel}
              onChange={(e) => setStepLabel(e.target.value)}
              placeholder="e.g. Washed 36h, dried to 11.2% moisture"
              className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs focus:outline-none"
            />
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={handleAddStep}
              disabled={savingStep || !stepLabel.trim()}
              className="border px-3 py-1 text-[9px] uppercase tracking-[0.12em] disabled:opacity-40"
              style={{ borderColor: "var(--c-farmer)", color: "var(--c-farmer)" }}
            >
              {savingStep ? "SAVING…" : "CONFIRM STEP →"}
            </button>
            <button
              type="button"
              onClick={() => setAddingStep(false)}
              className="text-[9px] uppercase tracking-[0.14em] text-slate underline"
            >
              CANCEL
            </button>
          </div>
        </div>
      )}

      {stepNotice && (
        <div className="border border-[var(--hairline)] p-2 text-[9px] text-slate">{stepNotice}</div>
      )}

      {selectedLot && (
        <>
          {loading ? (
            <div className="text-[9px] uppercase tracking-[0.14em] text-slate">LOADING STEPS…</div>
          ) : events.length === 0 ? (
            <div className="border border-[var(--hairline)] p-3 text-[9px] uppercase tracking-[0.14em] text-slate">
              NO STEPS RECORDED YET FOR THIS LOT — ADD YOUR FIRST STEP ABOVE
            </div>
          ) : (
            <div className="space-y-1">
              <div className="mb-2 text-[9px] uppercase tracking-[0.14em] text-slate">
                {events.length} STEP{events.length !== 1 ? "S" : ""} CONFIRMED
              </div>
              {events.map((ev, i) => (
                <div
                  key={ev.id}
                  className="flex items-start gap-3 border-l-2 border-[var(--c-farmer)] py-1 pl-3"
                >
                  <span className="text-[9px] text-slate">{String(i + 1).padStart(2, "0")}</span>
                  <div className="flex-1">
                    <div className="font-medium">{ev.event_label || ev.event_type}</div>
                    <div className="text-[9px] text-slate">
                      {new Date(ev.occurred_at).toLocaleDateString("en-US", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                      {" · "}
                      {hash8(ev.last_hash)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {lastEvent && (
            <div className="space-y-1 border border-[var(--hairline)] p-3">
              <div className="text-[9px] uppercase tracking-[0.14em] text-slate">CHAIN PROOF</div>
              <div className="font-medium tracking-widest text-[var(--c-farmer)]">
                {hash8(lastEvent.last_hash)}
              </div>
              <div className="text-[9px] text-slate">
                This short code links all steps above into a tamper-evident chain.
              </div>
            </div>
          )}

          {shareUrl && (
            <div className="space-y-3 border-t border-[var(--hairline)] pt-4">
              <div className="text-[9px] uppercase tracking-[0.14em] text-slate">
                SHARE THIS LOT&apos;S STORY
              </div>
              {qrDataUrl && (
                <div className="flex flex-wrap items-center gap-4">
                  <img
                    src={qrDataUrl}
                    alt="Scannable proof link QR code"
                    className="h-32 w-32 border border-[var(--hairline)] p-1"
                  />
                  <div className="space-y-2">
                    <div className="text-[9px] text-slate">
                      Print on bag tags or farm-gate signs. Buyers scan to view every confirmed step.
                    </div>
                    <button
                      type="button"
                      onClick={handleDownloadQr}
                      className="border border-[var(--hairline)] px-3 py-1 text-[9px] uppercase tracking-[0.12em] text-ink"
                    >
                      DOWNLOAD QR PNG ↓
                    </button>
                  </div>
                </div>
              )}
              <div className="break-all border border-[var(--hairline)] px-2 py-1.5 text-[9px] text-slate">
                {shareUrl}
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="border px-3 py-1 text-[9px] uppercase tracking-[0.12em]"
                  style={{ borderColor: "var(--c-farmer)", color: "var(--c-farmer)" }}
                >
                  {copied ? "COPIED ✓" : "COPY PROOF LINK →"}
                </button>
                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="border border-[var(--hairline)] px-3 py-1 text-[9px] uppercase tracking-[0.12em] text-slate"
                >
                  OPEN PAGE →
                </a>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

/** Public read-only timeline rendered on /scan/:lot when a lot has recorded journey steps. */
export const LotJourneyTimeline: FC<{ lotId: string }> = ({ lotId }) => {
  const [events, setEvents] = useState<ProvenanceEvent[]>([]);

  useEffect(() => {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(lotId);
    if (!isUuid) return;
    supabase
      .from("lot_provenance_events")
      .select("id,event_type,event_label,occurred_at,last_hash")
      .eq("lot_id", lotId)
      .order("occurred_at", { ascending: true })
      .then(({ data }) => {
        if (data && data.length > 0) setEvents(data as ProvenanceEvent[]);
      });
  }, [lotId]);

  if (events.length === 0) return null;
  const head = events.at(-1);

  return (
    <section aria-label="Lot journey record" className="mt-8 border border-[var(--hairline)] p-4 font-mono text-xs text-ink">
      <div className="mb-3 flex items-center justify-between border-b border-[var(--hairline)] pb-2">
        <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--c-farmer)]">
          LOT JOURNEY RECORD · {events.length} STEP{events.length !== 1 ? "S" : ""} CONFIRMED
        </span>
        {head && (
          <span className="text-[9px] uppercase tracking-[0.14em] text-slate">
            PROOF {hash8(head.last_hash)}
          </span>
        )}
      </div>
      <div className="space-y-2">
        {events.map((ev, i) => (
          <div key={ev.id} className="flex items-start gap-3 border-l-2 border-[var(--c-farmer)] py-0.5 pl-3">
            <span className="text-[9px] text-slate">{String(i + 1).padStart(2, "0")}</span>
            <div className="flex-1">
              <div className="font-medium">{ev.event_label || ev.event_type}</div>
              <div className="text-[9px] text-slate">
                {new Date(ev.occurred_at).toLocaleDateString("en-US", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}
                {" · "}
                {hash8(ev.last_hash)}
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};

