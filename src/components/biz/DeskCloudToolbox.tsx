import { Link } from "react-router-dom";
import { ADMIN_CLOUD_TOOLS, DESK_CLOUD_TOOLBOX, type DeskTabId } from "@/lib/bizArchitecture";
import { useState } from "react";

/**
 * Replaces the former global GCP toolbar with a focused, desk-scoped Cloud & Science Toolbox
 * inside each persona's Biz workspace. Admin-only audits appear only for signed-in admins.
 */
export default function DeskCloudToolbox({
  desk,
  isMember,
  isAdmin,
}: {
  desk: DeskTabId;
  isMember: boolean;
  isAdmin: boolean;
}) {
  const [open, setOpen] = useState(true);
  const tools = DESK_CLOUD_TOOLBOX[desk] ?? [];
  const resolveHref = (to: string) => (isMember ? to : to.replace(/^\/app\/cloud/, "/cloud"));

  return (
    <section
      aria-label="Desk cloud and science toolbox"
      className="mt-4 border border-[var(--hairline)] bg-burlap-card px-4 py-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
            DESK CLOUD &amp; SCIENCE TOOLBOX
          </span>
          <span className="text-xs text-slate">
            Curated {desk} analysis, OCR, and telemetry tools built into this desk.
          </span>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="min-h-[32px] cursor-pointer border border-[var(--hairline)] bg-fabric-parchment px-2.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink hover:border-ink"
        >
          {open ? "Hide tools" : `Show ${tools.length} tools`}
        </button>
      </div>

      {open && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {tools.map((t) => (
            <Link
              key={t.tab}
              to={resolveHref(t.to)}
              className="group flex flex-col justify-between border border-[var(--hairline)] bg-fabric-parchment p-2.5 transition-colors hover:border-ink"
            >
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink group-hover:text-oxblood">
                {t.label}
              </span>
              <span className="mt-1 text-[11px] leading-snug text-slate">{t.detail}</span>
            </Link>
          ))}
          {isAdmin &&
            ADMIN_CLOUD_TOOLS.map((t) => (
              <Link
                key={t.tab}
                to={resolveHref(t.to)}
                className="group flex flex-col justify-between border border-[var(--oxblood)]/45 bg-fabric-parchment p-2.5 transition-colors hover:border-[var(--oxblood)]"
              >
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-oxblood">
                  {t.label}
                </span>
                <span className="mt-1 text-[11px] leading-snug text-slate">{t.detail}</span>
              </Link>
            ))}
        </div>
      )}
    </section>
  );
}
