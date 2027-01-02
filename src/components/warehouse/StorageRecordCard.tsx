import { useId, useRef } from "react";
import {
  describeClimateCard,
  extraReasons,
  plainDuration,
  storageTimelines,
  type BayClimateAuditResult,
  type RackSensorReading,
} from "../../../packages/domain/src/index.ts";
import { storageRecordWorkbook } from "@/lib/storageRecordXlsx";
import { XLSX_MIME } from "@/lib/xlsx";
import { downloadBytes } from "@/lib/zip";
import { SAMPLE_NOTE, type RecordNote } from "./storageRecordNotes";

const TONE = { good: "text-[#27693B]", look: "text-[#7A5A14]", stop: "text-oxblood", unknown: "text-ink" } as const;
const PLACE = { floor: "Sensor at floor level", low: "Sensor on the low rack", mid: "Sensor on the middle rack", top: "Sensor on the top rack" } as const;
/** Missing time is striped as well as pale, so it still reads in black and white print. */
const SEGMENT = {
  in: { label: "In range", words: "in range", style: { background: "#27693B" } },
  out: { label: "Out of range", words: "out of range", style: { background: "#8C2F22" } },
  missing: { label: "Not recorded", words: "not recorded", style: { background: "repeating-linear-gradient(135deg, transparent 0 5px, #8a8672 5px 7px)", outline: "1px solid #8a8672", outlineOffset: "-1px" } },
} as const;

/** Prints a copy of the record on its own, so the desk around it adds no blank pages. */
function printSheet(sheet: HTMLElement | null) {
  if (!sheet) return;
  const copy = sheet.cloneNode(true) as HTMLElement;
  copy.classList.add("print-copy");
  copy.removeAttribute("aria-labelledby");
  copy.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
  document.body.append(copy);
  document.documentElement.classList.add("printing-sheet");
  const done = () => { copy.remove(); document.documentElement.classList.remove("printing-sheet"); };
  window.addEventListener("afterprint", done, { once: true });
  window.print();
}

/** One lot's storage record: plain words, a timeline for each sensor, print and Excel. */
export default function StorageRecordCard({ audit, readings, note, timeZone = "UTC", floorMode }: {
  audit: BayClimateAuditResult; readings: RackSensorReading[]; note: RecordNote | null; timeZone?: string; floorMode: boolean;
}) {
  const sheet = useRef<HTMLElement>(null);
  const title = useId();
  const card = audit.proofCard;
  const text = describeClimateCard(card);
  const reasons = extraReasons(audit.blocks);
  const timelines = storageTimelines(readings, card);
  const stayMinutes = card.coveredMinutes + card.gapMinutes;
  const day = (iso: string) => new Date(iso).toLocaleString("en-US", { timeZone, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
  const zoneLabel = timeZone === "UTC" ? "UTC" : `${timeZone.split("/").pop()!.replace(/_/g, " ")} time`;
  const control = `cursor-pointer border px-4 text-sm ${floorMode ? "min-h-[56px]" : "min-h-[44px]"}`;

  return (
    <div className="space-y-4">
      <article ref={sheet} aria-labelledby={title} className="print-sheet border border-[var(--hairline)] bg-burlap-card p-5 text-ink md:p-7">
        <p className="text-sm text-slate">Storage record for {card.lotCode}.{note ? ` ${note[0]}. ${note[1]}` : ""}</p>
        <h3 id={title} aria-live="polite" className={`mt-2 font-display text-3xl leading-tight ${TONE[text.tone]}`}>{text.headline}</h3>
        <p className="mt-3 max-w-[68ch] text-base leading-relaxed">{text.summary}</p>

        {timelines.length > 0 && (
          <figure className="mt-6">
            <div className="space-y-3">
              {timelines.map((s) => (
                <div key={s.sensorId}>
                  <p className="mb-1 text-sm">{PLACE[s.rackTier]}{note === SAMPLE_NOTE ? "" : ` (${s.sensorId})`}</p>
                  <div role="img" aria-label={`${PLACE[s.rackTier]}: ${s.segments.map((g) => `${plainDuration(g.minutes)} ${SEGMENT[g.kind].words}`).join(", then ")}`} className="flex h-7 w-full gap-[2px]">
                    {s.segments.map((g, i) => (
                      <span key={i} title={`${plainDuration(g.minutes)} ${SEGMENT[g.kind].words}`} style={{ width: `${(g.minutes / stayMinutes) * 100}%`, ...SEGMENT[g.kind].style }} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap justify-between gap-x-6 text-sm text-slate"><span>{day(card.stayFrom)}</span><span>{day(card.stayTo)} {zoneLabel}</span></div>
            <figcaption className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {(["in", "out", "missing"] as const).filter((k) => timelines.some((s) => s.segments.some((g) => g.kind === k))).map((k) => (
                <span key={k} className="flex items-center gap-2"><span aria-hidden="true" className="inline-block h-4 w-4" style={SEGMENT[k].style} />{SEGMENT[k].label}</span>
              ))}
            </figcaption>
          </figure>
        )}

        <dl className="mt-6 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)] text-base">
          {text.facts.map((f) => (
            <div key={f.label} className="grid gap-x-6 py-3 sm:grid-cols-[14rem_1fr]"><dt className="text-slate">{f.label}</dt><dd>{f.value}</dd></div>
          ))}
        </dl>

        {reasons.length > 0 && (
          <ul className="mt-5 space-y-3 text-base">
            {reasons.map((b) => <li key={b.code}><strong className="font-semibold">{b.reason}</strong> {b.remedy}</li>)}
          </ul>
        )}

        <p className="mt-5 max-w-[68ch] text-base"><strong className="font-semibold">What to do next.</strong> {text.next}</p>
        <p className="mt-3 max-w-[68ch] text-sm text-slate">{text.limits}</p>
      </article>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => printSheet(sheet.current)} className={`${control} border-[var(--ink)] bg-[var(--ink)] text-parchment`}>Print or save as PDF</button>
        <button
          type="button" className={`${control} border-[var(--ink)] bg-fabric-parchment text-ink`}
          onClick={() => downloadBytes(`storage-record-${card.lotCode.replace(/[^A-Za-z0-9._-]+/g, "-")}.xlsx`, storageRecordWorkbook(audit, readings, note), XLSX_MIME)}
        >
          Download for Excel
        </button>
      </div>

      <details className="border border-[var(--hairline)] bg-burlap-card p-4">
        <summary className="min-h-[28px] cursor-pointer text-sm text-ink">Data for connected software</summary>
        <pre className="mt-3 overflow-x-auto bg-fabric-parchment p-3 font-mono text-[12px] text-slate">{JSON.stringify(card, null, 2)}</pre>
      </details>
    </div>
  );
}
