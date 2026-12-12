import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Download, Filter, Layers, Sparkles } from "lucide-react";
import {
  FULL_56_TOOL_AUDIT,
  NEW_PLATFORM_INNOVATIONS,
  type AuditPersona,
  type ToolReadinessState,
} from "@/lib/toolAuditCatalog";

const STATE_STYLE: Record<ToolReadinessState, { glyph: string; color: string }> = {
  "GCP Upgraded": { glyph: "●", color: "#1F5B3C" },
  "Interactive Local": { glyph: "◐", color: "#17231D" },
  "Cloud Upgrade Ready": { glyph: "▲", color: "#8A5A12" },
};

export default function ToolAuditWorkbench() {
  const [persona, setPersona] = useState<"all" | AuditPersona>("all");
  const [stateFilter, setStateFilter] = useState<"all" | ToolReadinessState>("all");
  const [query, setQuery] = useState("");

  const counts = useMemo(() => {
    const farmer = FULL_56_TOOL_AUDIT.filter((t) => t.persona === "farmer").length;
    const roaster = FULL_56_TOOL_AUDIT.filter((t) => t.persona === "roaster").length;
    const shop = FULL_56_TOOL_AUDIT.filter((t) => t.persona === "shop").length;
    const gcp = FULL_56_TOOL_AUDIT.filter((t) => t.currentState === "GCP Upgraded").length;
    const local = FULL_56_TOOL_AUDIT.filter((t) => t.currentState === "Interactive Local").length;
    const ready = FULL_56_TOOL_AUDIT.filter((t) => t.currentState === "Cloud Upgrade Ready").length;
    return { total: FULL_56_TOOL_AUDIT.length, farmer, roaster, shop, gcp, local, ready };
  }, []);

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FULL_56_TOOL_AUDIT.filter((t) => {
      if (persona !== "all" && t.persona !== persona) return false;
      if (stateFilter !== "all" && t.currentState !== stateFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q) ||
        t.intendedResult.toLowerCase().includes(q) ||
        t.crossSourceStack.toLowerCase().includes(q)
      );
    });
  }, [persona, stateFilter, query]);

  const filteredInnovations = useMemo(() => {
    if (persona === "all") return NEW_PLATFORM_INNOVATIONS;
    return NEW_PLATFORM_INNOVATIONS.filter((i) => i.persona === persona);
  }, [persona]);

  const exportMarkdown = () => {
    const lines = [
      "# AUCTUM 56-Tool Platform Audit & Cross-Source GCP Innovation Blueprint",
      "",
      "| Persona | Tool | State | Intended Result | Efficiency Requirements | Cross-Source Stack |",
      "| --- | --- | --- | --- | --- | --- |",
      ...FULL_56_TOOL_AUDIT.map(
        (t) =>
          `| ${t.persona.toUpperCase()} | ${t.name} (\`${t.slug}\`) | ${t.currentState} | ${t.intendedResult} | ${t.efficiencyRequirements} | ${t.crossSourceStack} |`
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "auctum-56-tool-gcp-audit.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      {/* Header & Summary Strip */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--hairline)] pb-4">
        <div className="max-w-3xl">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
            COMPLETE 56-TOOL PLATFORM AUDIT · K-DENSE · HUGGING FACE · NATURE.COM · GITHUB · GOOGLE APIs
          </p>
          <h2 className="mt-1 font-display text-2xl text-ink">
            All 56 Persona Tools Audit Matrix &amp; Cross-Source Innovation Blueprint
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate">
            Audits every Farmer (17), Roaster (19), and Shop (20) tool across current readiness, intended business outcome, operational efficiency requirements, and cross-source GCP + scientific add-on upgrades.
          </p>
        </div>

        <button
          type="button"
          onClick={exportMarkdown}
          className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--parchment)] px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink hover:bg-[var(--ink)] hover:text-[var(--parchment)]"
        >
          <Download size={12} /> EXPORT AUDIT (.MD)
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6 font-mono">
        <div className="border border-[var(--hairline)] bg-[var(--parchment)] p-3">
          <span className="block text-[9px] text-slate">TOTAL TOOLS AUDITED</span>
          <strong className="mt-1 block text-xl text-ink tabular-nums">{counts.total}</strong>
        </div>
        <div className="border border-[var(--hairline)] bg-[var(--parchment)] p-3">
          <span className="block text-[9px] text-slate">GCP UPGRADED LIVE</span>
          <strong className="mt-1 block text-xl text-[#1F5B3C] tabular-nums">{counts.gcp}</strong>
        </div>
        <div className="border border-[var(--hairline)] bg-[var(--parchment)] p-3">
          <span className="block text-[9px] text-slate">INTERACTIVE LOCAL</span>
          <strong className="mt-1 block text-xl text-ink tabular-nums">{counts.local}</strong>
        </div>
        <div className="border border-[var(--hairline)] bg-[var(--parchment)] p-3">
          <span className="block text-[9px] text-slate">CLOUD UPGRADE READY</span>
          <strong className="mt-1 block text-xl text-[#8A5A12] tabular-nums">{counts.ready}</strong>
        </div>
        <div className="border border-[var(--hairline)] bg-[var(--parchment)] p-3">
          <span className="block text-[9px] text-slate">PERSONA COVERAGE</span>
          <strong className="mt-1 block text-sm text-ink tabular-nums">
            {counts.farmer}F · {counts.roaster}R · {counts.shop}S
          </strong>
        </div>
        <div className="border border-[var(--hairline)] bg-[var(--parchment)] p-3">
          <span className="block text-[9px] text-slate">NET-NEW INNOVATIONS</span>
          <strong className="mt-1 block text-xl text-oxblood tabular-nums">
            {NEW_PLATFORM_INNOVATIONS.length}
          </strong>
        </div>
      </div>

      {/* Section 1: 9 Net-New Cross-Source Platform Innovations */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">
            <Sparkles size={13} className="text-oxblood" />
            NET-NEW CROSS-SOURCE INNOVATIONS FOR FARMERS, ROASTERS &amp; SHOPS
          </h3>
          <span className="font-mono text-[10px] text-slate">
            WIRED DIRECTLY TO LIVE GCP &amp; GEMINI WORKBENCH MODULES
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {filteredInnovations.map((inn) => (
            <article
              key={inn.id}
              className="flex flex-col justify-between border border-[var(--hairline)] bg-[var(--parchment)] p-4"
            >
              <div>
                <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-oxblood">
                  {inn.persona.toUpperCase()} INNOVATION
                </p>
                <h4 className="mt-1 font-display text-lg leading-snug text-ink">{inn.title}</h4>
                <p className="mt-1.5 text-xs leading-relaxed text-slate">{inn.tagline}</p>

                <div className="mt-3 space-y-1.5 border-t border-[var(--hairline)] pt-2.5 text-[11px]">
                  <p className="text-ink">
                    <span className="font-mono text-[9px] uppercase text-slate">SCIENTIFIC &amp; OSS: </span>
                    {inn.sourcesCombined.join(" · ")}
                  </p>
                  <p className="text-ink">
                    <span className="font-mono text-[9px] uppercase text-slate">GOOGLE APIs: </span>
                    {inn.googleApisUsed.join(" · ")}
                  </p>
                  <p className="text-[#1F5B3C]">
                    <span className="font-mono text-[9px] uppercase text-slate">IMPACT: </span>
                    {inn.expectedImpact}
                  </p>
                </div>
              </div>

              <div className="mt-4 pt-2">
                <Link
                  to={inn.launchRoute}
                  className="inline-flex items-center gap-1 border border-[var(--ink)] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink hover:bg-[var(--ink)] hover:text-[var(--parchment)]"
                >
                  {inn.launchLabel} <ArrowUpRight size={11} />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Section 2: Filterable 56-Tool Audit Table */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border border-[var(--hairline)] bg-[var(--parchment-deep)] p-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <Filter size={12} className="text-slate" />
            {(
              [
                ["all", `ALL (${counts.total})`],
                ["farmer", `FARMER (${counts.farmer})`],
                ["roaster", `ROASTER (${counts.roaster})`],
                ["shop", `SHOP (${counts.shop})`],
              ] as const
            ).map(([p, label]) => (
              <button
                key={p}
                type="button"
                onClick={() => setPersona(p)}
                className={`border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] ${
                  persona === p
                    ? "border-[var(--oxblood)] bg-[var(--oxblood)] text-[var(--parchment)]"
                    : "border-[var(--hairline)] bg-[var(--parchment)] text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by state"
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value as "all" | ToolReadinessState)}
              className="border border-[var(--hairline)] bg-[var(--parchment)] px-2 py-1 font-mono text-[10px] text-ink"
            >
              <option value="all">ALL STATES</option>
              <option value="GCP Upgraded">● GCP UPGRADED</option>
              <option value="Interactive Local">◐ INTERACTIVE LOCAL</option>
              <option value="Cloud Upgrade Ready">▲ CLOUD UPGRADE READY</option>
            </select>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tools, APIs, Nature, Hugging Face…"
              className="w-56 border border-[var(--hairline)] bg-[var(--parchment)] px-2.5 py-1 text-xs text-ink focus:border-[var(--ink)] focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto border border-[var(--hairline)] bg-[var(--parchment)]">
          <table className="w-full min-w-[920px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--hairline)] bg-[var(--parchment-deep)] font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
                <th className="px-3 py-2.5">TOOL &amp; PERSONA</th>
                <th className="px-3 py-2.5">CURRENT STATE</th>
                <th className="px-3 py-2.5">INTENDED RESULT</th>
                <th className="px-3 py-2.5">EFFICIENCY &amp; EFFECTIVENESS</th>
                <th className="px-3 py-2.5">CROSS-SOURCE ADD-ON STACK</th>
                <th className="px-3 py-2.5 text-right">OPEN</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--hairline)]">
              {filteredTools.map((t) => {
                const st = STATE_STYLE[t.currentState];
                return (
                  <tr key={t.slug} className="align-top hover:bg-[var(--parchment-deep)]/60">
                    <td className="px-3 py-3">
                      <span className="block font-mono text-[9px] uppercase tracking-[0.12em] text-oxblood">
                        {t.persona}
                      </span>
                      <strong className="text-ink">{t.name}</strong>
                      <span className="block font-mono text-[10px] text-slate">{t.slug}</span>
                    </td>
                    <td className="px-3 py-3 font-mono text-[10px] whitespace-nowrap" style={{ color: st.color }}>
                      {st.glyph} {t.currentState}
                    </td>
                    <td className="px-3 py-3 leading-relaxed text-ink">{t.intendedResult}</td>
                    <td className="px-3 py-3 leading-relaxed text-slate">{t.efficiencyRequirements}</td>
                    <td className="px-3 py-3 font-mono text-[10px] leading-relaxed text-ink">
                      <Layers size={10} className="mr-1 inline text-oxblood" />
                      {t.crossSourceStack}
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <Link
                        to={t.launchRoute}
                        className="inline-flex items-center gap-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-oxblood underline"
                      >
                        OPEN <ArrowUpRight size={10} />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
