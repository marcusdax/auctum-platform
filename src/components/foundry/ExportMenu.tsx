/**
 * EXPORT TO MACHINE — drop-down of roasting machines / logging software. Artisan (.alog) and Kaffelogic Studio (.kpro) are live; Aillio
 * RoasTime is listed as coming soon (disabled): it has no documented profile file. Downloads from the browser; nothing is uploaded.
 */
import { useState } from "react";
import { Btn, Cap, Err, Lbl, Receipt, Sel } from "@/components/oss/kit";
import { EXPORT_TARGETS, canExport, exportFor, type ExportTarget, type ExportVersion } from "@/lib/alogExport";

export function ExportMenu({ version, accent, label = "EXPORT TO MACHINE" }: { version: ExportVersion | null; accent: string; label?: string }) {
  const [target, setTarget] = useState<ExportTarget["key"]>("artisan");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const t = EXPORT_TARGETS.find((x) => x.key === target) ?? EXPORT_TARGETS[0];
  const ready = !!version && canExport(version) && t.enabled;

  const download = () => {
    if (!version) return;
    setMsg(null);
    setErr(null);
    try {
      const out = exportFor(target, version);
      const url = URL.createObjectURL(new Blob([out.text], { type: out.mime }));
      const a = document.createElement("a");
      a.href = url;
      a.download = out.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMsg(`${out.filename.toUpperCase()} DOWNLOADED — ${out.synthetic ? `TARGET CURVE, ${out.points} POINTS` : `STORED CURVE, ${out.points} POINTS`}`);
    } catch (e) {
      setErr((e as Error).message.toUpperCase());
    }
  };

  return (
    <div role="group" aria-label={label} className="border border-[var(--hairline)] p-4">
      <Cap>{label}</Cap>
      <div className="mt-2 flex flex-wrap items-end gap-3">
        <div className="min-w-[220px]">
          <Lbl label="MACHINE / SOFTWARE">
            <Sel value={target} onChange={(e) => { setTarget(e.target.value as ExportTarget["key"]); setMsg(null); setErr(null); }} aria-label="Machine or software to export to">
              {EXPORT_TARGETS.map((x) => (
                <option key={x.key} value={x.key} disabled={!x.enabled}>
                  {x.label}{x.ext ? ` (${x.ext})` : ""}{x.enabled ? "" : " — coming soon"}
                </option>
              ))}
            </Sel>
          </Lbl>
        </div>
        <Btn accent={accent} solid onClick={download} disabled={!ready}>
          DOWNLOAD {t.ext.toUpperCase() || "PROFILE"}
        </Btn>
      </div>
      <p className="mt-2 max-w-[68ch] text-[11px] text-slate">
        {version ? t.blurb : "Save a roast version to export it."} {version && !canExport(version) ? "This version has no curve and no charge / drop / time to build one from." : ""}
        {" "}Where a version has no stored curve, the file carries a target curve built from its charge, drop, time and development — a plan to roast toward, not a measured roast.
      </p>
      <p className="mt-1 text-[11px] text-slate">Kaffelogic Studio (Nano 7) is live. Aillio RoasTime is on the list, but it has no documented profile file; use Artisan for the Bullet. Kaffelogic Studio can also import Artisan files.</p>
      <Receipt msg={msg} accent={accent} />
      <Err msg={err} />
    </div>
  );
}
