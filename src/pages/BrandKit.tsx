import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Copy, Download, ExternalLink, Lock, Maximize2, X } from "lucide-react";
import { useAuth } from "@/lib/auth";
import {
  BRAND_LOCKUPS,
  BRAND_SEALS,
  CAMPAIGN_VISUALS,
  COLOR_SWATCHES,
  DESK_BADGES,
  OFFICIAL_STATIONERY,
  type CampaignVisualAsset,
} from "@/lib/auctumBrandAssets";
import { GUIDES } from "@/lib/guides";

type BrandTab = "all" | "identity" | "stationery" | "social";

const TABS: { id: BrandTab; label: string }[] = [
  { id: "all", label: "All Kit Assets" },
  { id: "identity", label: "Lockups, Seals & Tokens" },
  { id: "stationery", label: "Guidelines & Letterheads" },
  { id: "social", label: "All-Persona Campaign" },
];

export default function BrandKit() {
  const { user, isAdmin, loading } = useAuth();
  const [tab, setTab] = useState<BrandTab>("all");
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [previewVisual, setPreviewVisual] = useState<CampaignVisualAsset | null>(null);

  useEffect(() => {
    document.title = "Official Brand & Press Kit — AUCTUM.COFFEE";
  }, []);

  useEffect(() => {
    if (!previewVisual) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreviewVisual(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previewVisual]);

  if (loading) {
    return (
      <main className="mx-auto max-w-[960px] px-4 py-20 md:px-8">
        <p className="font-mono text-xs uppercase tracking-[0.14em] text-slate">Checking admin access...</p>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="mx-auto max-w-[720px] px-4 py-20 md:px-8">
        <section className="border border-[var(--hairline)] bg-burlap-card p-8">
          <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-oxblood">
            <Lock size={14} />
            ADMIN ACCOUNTS ONLY
          </div>
          <h1 className="mt-3 font-display text-3xl text-ink">Official Brand &amp; Press Kit</h1>
          <p className="mt-3 text-sm leading-relaxed text-slate">
            The Official Brand &amp; Press Kit, vector lockups, and press stationery are restricted to AUCTUM administrator accounts.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {!user && (
              <Link
                to="/account?next=%2Fbrand"
                className="inline-flex min-h-[44px] items-center bg-[var(--ink)] px-5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-parchment"
              >
                Sign in as admin
              </Link>
            )}
            <Link
              to="/guides"
              className="inline-flex min-h-[44px] items-center border border-[var(--hairline)] bg-fabric-parchment px-5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink hover:border-ink"
            >
              Open User Guides
            </Link>
            <Link
              to="/"
              className="inline-flex min-h-[44px] items-center px-3 font-mono text-[11px] uppercase tracking-[0.14em] text-slate underline underline-offset-4 hover:text-ink"
            >
              Return Home
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const copyHex = async (hex: string) => {
    try {
      await navigator.clipboard.writeText(hex);
      setCopiedHex(hex);
      window.setTimeout(() => setCopiedHex((c) => (c === hex ? null : c)), 1600);
    } catch {
      /* ignore clipboard denial */
    }
  };

  const showIdentity = tab === "all" || tab === "identity";
  const showStationery = tab === "all" || tab === "stationery";
  const showSocial = tab === "all" || tab === "social";

  return (
    <main className="mx-auto max-w-[1296px] px-4 pb-24 pt-12 md:px-8 md:pt-16">
      {/* Header Hero Split */}
      <header className="grid items-stretch gap-8 border-b border-[var(--hairline)] pb-12 lg:grid-cols-12">
        <div className="flex flex-col justify-between lg:col-span-8">
          <div>
            <p className="kicker">OFFICIAL BRAND &amp; PRESS KIT</p>
            <h1 className="statement mt-3 max-w-2xl text-balance text-4xl text-ink md:text-6xl">
              Verified, from origin. Built in print and code.
            </h1>
            <p className="deck mt-4 max-w-[64ch] text-lg">
              Download vector wordmark lockups, four-ground compass seals, Door 06 Steward and Collector desk emblems,
              official A4 and US Letter correspondence sheets, design tokens, and the all-persona campaign library.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <a
              href={GUIDES.brandGuidelines.href}
              target="_blank"
              rel="noopener"
              className="inline-flex min-h-[44px] items-center gap-2 bg-[var(--ink)] px-5 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-parchment hover:bg-[var(--oxblood)] whitespace-nowrap shrink-0"
            >
              Brand Guidelines (PDF)
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <a
              href={GUIDES.narrativesPlaybook.href}
              target="_blank"
              rel="noopener"
              className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--hairline)] bg-burlap-card px-5 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink hover:border-ink whitespace-nowrap shrink-0"
            >
              Narratives Playbook (PDF)
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <Link
              to="/guides"
              className="font-mono text-[11px] uppercase tracking-[0.14em] text-oxblood underline underline-offset-4 hover:opacity-80 whitespace-nowrap shrink-0"
            >
              Open User Guides Hub →
            </Link>
          </div>
        </div>

        <div className="bg-burlap-card flex flex-col items-center justify-center border border-[var(--hairline)] p-6 text-center lg:col-span-4">
          <img
            src="/brand/auctum-lockup-stacked.svg"
            alt="AUCTUM.COFFEE Stacked Compass Lockup"
            width={460}
            height={250}
            className="h-auto w-full max-w-[300px]"
          />
          <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            AUCTUM.COFFEE · ARCHIVAL PARCHMENT EDITION
          </p>
        </div>
      </header>

      {/* Interactive Section Filter */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-b border-[var(--hairline)] pb-6">
        <div role="tablist" aria-label="Filter Brand & Press Kit" className="flex flex-wrap gap-2">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`min-h-[40px] cursor-pointer border px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? "border-[var(--ink)] bg-[var(--ink)] text-parchment"
                    : "border-[var(--hairline)] bg-burlap-card text-ink hover:border-ink"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
          SVG VECTOR &amp; HIGH-DPI PNG · ZERO WATERMARKS
        </p>
      </div>

      {/* Section 1: Lockups, Compass Seals, Specialist Badges & Swatches */}
      {showIdentity && (
        <section className="mt-12 space-y-14" aria-label="Wordmark Lockups, Seals, Badges and Tokens">
          {/* Wordmark Lockups */}
          <div>
            <p className="kicker">01 · WORDMARK LOCKUPS</p>
            <h2 className="statement mt-2 text-3xl text-ink md:text-4xl">Horizontal &amp; stacked marks.</h2>
            <div className="mt-6 grid gap-6 md:grid-cols-2">
              {BRAND_LOCKUPS.map((lockup) => (
                <article key={lockup.id} className="bg-burlap-card border border-[var(--hairline)]">
                  <div
                    className={`flex min-h-[190px] items-center justify-center border-b border-[var(--hairline)] p-6 ${
                      lockup.surface === "ink" ? "bg-[var(--ink)]" : "bg-[var(--parchment)]"
                    }`}
                  >
                    <img
                      src={lockup.svgHref}
                      alt={lockup.title}
                      loading="lazy"
                      className="max-h-32 w-auto max-w-full object-contain"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-4 p-5">
                    <div>
                      <h3 className="font-display text-xl text-ink">{lockup.title}</h3>
                      <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                        {lockup.subtitle}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.14em]">
                      <a href={lockup.svgHref} download className="text-oxblood underline underline-offset-4 hover:opacity-80 whitespace-nowrap shrink-0">
                        SVG ↓
                      </a>
                      <a href={lockup.pngHref} download className="text-ink underline underline-offset-4 hover:text-oxblood whitespace-nowrap shrink-0">
                        PNG ↓
                      </a>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>

          {/* Four Compass Seals */}
          <div>
            <p className="kicker">02 · COMPASS WAX SEALS</p>
            <h2 className="statement mt-2 text-3xl text-ink md:text-4xl">Four calibrated grounds.</h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {BRAND_SEALS.map((seal) => (
                <article key={seal.id} className="bg-burlap-card flex flex-col justify-between border border-[var(--hairline)]">
                  <div
                    className={`flex h-44 items-center justify-center border-b border-[var(--hairline)] p-5 ${
                      seal.surface === "ink" ? "bg-[var(--ink)]" : "bg-[var(--parchment)]"
                    }`}
                  >
                    <img
                      src={seal.svgHref}
                      alt={seal.title}
                      width={120}
                      height={120}
                      loading="lazy"
                      className="h-28 w-28"
                    />
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-lg text-ink">{seal.title}</h3>
                        <span className="font-mono text-[10px] tabular-nums text-slate">{seal.hex}</span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate">{seal.usage}</p>
                    </div>
                    <div className="mt-4 flex items-center gap-4 border-t border-[var(--hairline)] pt-3 font-mono text-[10px] uppercase tracking-[0.14em]">
                      <a href={seal.svgHref} download className="text-oxblood underline underline-offset-4 whitespace-nowrap shrink-0">
                        SVG ↓
                      </a>
                      {seal.pngHref && (
                        <a href={seal.pngHref} download className="text-ink underline underline-offset-4 whitespace-nowrap shrink-0">
                          PNG ↓
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>

          {/* Specialist Desk Emblems */}
          <div>
            <p className="kicker">03 · SPECIALIST DESK EMBLEMS</p>
            <h2 className="statement mt-2 text-3xl text-ink md:text-4xl">Origin Collector &amp; Door 06 Steward badges.</h2>
            <div className="mt-6 grid gap-6 md:grid-cols-2">
              {Object.values(DESK_BADGES).map((badge) => (
                <article key={badge.id} className="bg-burlap-card border border-[var(--hairline)] p-5">
                  <div className="flex items-center justify-center border border-[var(--hairline)] bg-[var(--parchment)] p-5">
                    <img
                      src={badge.svgHref}
                      alt={badge.title}
                      width={420}
                      height={112}
                      loading="lazy"
                      className="h-auto w-full max-w-[380px]"
                    />
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-xl text-ink">{badge.title}</h3>
                      <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                        {badge.deskLabel}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] uppercase tracking-[0.14em]">
                      <a href={badge.svgHref} download className="text-oxblood underline underline-offset-4">SVG ↓</a>
                      <a href={badge.pngHref} download className="text-ink underline underline-offset-4">PNG ↓</a>
                      <Link to={badge.route} className="text-ink underline underline-offset-4 hover:text-oxblood">
                        Open Desk →
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>

          {/* Color Tokens Palette */}
          <div>
            <p className="kicker">04 · COLOR TOKENS &amp; CONTRAST PAIRS</p>
            <h2 className="statement mt-2 text-3xl text-ink md:text-4xl">Palette standardized in JSON.</h2>
            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {COLOR_SWATCHES.map((swatch) => {
                const isCopied = copiedHex === swatch.hex;
                return (
                  <button
                    key={swatch.name}
                    type="button"
                    onClick={() => void copyHex(swatch.hex)}
                    className="bg-burlap-card group flex cursor-pointer items-stretch border border-[var(--hairline)] text-left transition-colors hover:border-ink"
                  >
                    <span
                      className="w-12 shrink-0 border-r border-[var(--hairline)]"
                      style={{ backgroundColor: swatch.hex }}
                      aria-hidden="true"
                    />
                    <div className="flex flex-1 flex-col justify-between p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold tabular-nums text-ink">{swatch.hex}</span>
                        {isCopied ? (
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-[var(--status-verified)]">
                            <Check className="h-3 w-3" aria-hidden="true" />
                            Copied
                          </span>
                        ) : (
                          <Copy className="h-3.5 w-3.5 text-slate opacity-60 group-hover:opacity-100" aria-hidden="true" />
                        )}
                      </div>
                      <p className="mt-1 font-display text-base text-ink">{swatch.name}</p>
                      <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-slate">
                        {swatch.role} · {swatch.contrastNote}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Section 2: Guidelines, Playbooks, Letterheads & Design Token Spec */}
      {showStationery && (
        <section className="mt-16 border-t border-[var(--hairline)] pt-12" aria-label="Brand Guidelines and Stationery">
          <p className="kicker">05 · GUIDELINES, PLAYBOOKS &amp; STATIONERY</p>
          <h2 className="statement mt-2 text-3xl text-ink md:text-4xl">Print specs and correspondence templates.</h2>
          <ul className="mt-6 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
            {[
              {
                title: GUIDES.brandGuidelines.title,
                spec: GUIDES.brandGuidelines.for,
                format: GUIDES.brandGuidelines.formatLabel,
                href: GUIDES.brandGuidelines.href,
              },
              {
                title: GUIDES.narrativesPlaybook.title,
                spec: GUIDES.narrativesPlaybook.for,
                format: GUIDES.narrativesPlaybook.formatLabel,
                href: GUIDES.narrativesPlaybook.href,
              },
              ...OFFICIAL_STATIONERY.map((s) => ({
                title: s.title,
                spec: s.spec,
                format: s.formatLabel,
                href: s.href,
              })),
            ].map((doc) => (
              <li key={doc.href} className="flex flex-wrap items-center justify-between gap-4 py-4">
                <div className="max-w-2xl">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">{doc.format}</p>
                  <a
                    href={doc.href}
                    target="_blank"
                    rel="noopener"
                    className="mt-1 inline-block font-display text-2xl text-ink hover:text-oxblood"
                  >
                    {doc.title}
                  </a>
                  <p className="mt-1 text-sm text-slate">{doc.spec}</p>
                </div>
                <div className="flex items-center gap-4 font-mono text-[11px] uppercase tracking-[0.14em]">
                  <a href={doc.href} target="_blank" rel="noopener" className="text-ink underline underline-offset-4 hover:text-oxblood whitespace-nowrap shrink-0">
                    Open ↗
                  </a>
                  <a href={doc.href} download className="text-oxblood underline underline-offset-4 hover:opacity-80 whitespace-nowrap shrink-0">
                    Download ↓
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Section 3: All-Persona Social Campaign Library */}
      {showSocial && (
        <section className="mt-16 border-t border-[var(--hairline)] pt-12" aria-label="All-Persona Social Campaign Visuals">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="kicker">06 · ALL-PERSONA SOCIAL CAMPAIGN</p>
              <h2 className="statement mt-2 text-3xl text-ink md:text-4xl">Ready-to-publish visual series.</h2>
              <p className="mt-2 max-w-2xl text-sm text-slate">
                Ten verified editorial assets spanning the 5-slide door carousel, LinkedIn landscape corridor card,
                portrait hero, and 9:16 origin story scenes.
              </p>
            </div>
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate">
              {CAMPAIGN_VISUALS.length} PNG ASSETS
            </span>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {CAMPAIGN_VISUALS.map((asset) => (
              <article key={asset.id} className="bg-burlap-card flex flex-col justify-between border border-[var(--hairline)]">
                <div>
                  <div className="relative flex h-64 items-center justify-center overflow-hidden border-b border-[var(--hairline)] bg-[var(--ink)] p-3">
                    <img
                      src={asset.src}
                      alt={asset.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="max-h-full w-auto max-w-full object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => setPreviewVisual(asset)}
                      aria-label={`Inspect ${asset.title}`}
                      className="absolute right-3 top-3 inline-flex h-9 w-9 cursor-pointer items-center justify-center border border-[var(--hairline-dark)] bg-[var(--ink)]/90 text-parchment hover:bg-[var(--oxblood)]"
                    >
                      <Maximize2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="p-4">
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                      {asset.formatLabel} · {asset.personaFocus}
                    </p>
                    <h3 className="mt-1.5 font-display text-xl text-ink">{asset.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate">{asset.caption}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-[var(--hairline)] px-4 py-3 font-mono text-[10px] uppercase tracking-[0.14em]">
                  <Link to={asset.route} className="text-ink underline underline-offset-4 hover:text-oxblood">
                    Open Desk →
                  </Link>
                  <a href={asset.src} download className="inline-flex items-center gap-1 text-oxblood underline underline-offset-4">
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download PNG
                  </a>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Lightbox Modal for Inspecting Social Assets */}
      {previewVisual && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewVisual.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewVisual(null)}
        >
          <div
            className="bg-fabric-parchment flex max-h-[92dvh] max-w-4xl flex-col border border-[var(--hairline)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 border-b border-[var(--hairline)] px-5 py-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                  {previewVisual.formatLabel} · {previewVisual.personaFocus}
                </p>
                <p className="font-display text-xl text-ink">{previewVisual.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewVisual(null)}
                aria-label="Close visual preview"
                className="inline-flex h-10 w-10 cursor-pointer items-center justify-center border border-[var(--hairline)] text-ink hover:border-ink"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-[var(--ink)] p-4">
              <img
                src={previewVisual.src}
                alt={previewVisual.title}
                className="max-h-[70dvh] w-auto max-w-full object-contain"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--hairline)] px-5 py-3">
              <p className="text-xs text-slate">{previewVisual.caption}</p>
              <a
                href={previewVisual.src}
                download
                className="inline-flex min-h-[40px] items-center gap-2 bg-[var(--oxblood)] px-4 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-parchment whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download Full Resolution
              </a>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
