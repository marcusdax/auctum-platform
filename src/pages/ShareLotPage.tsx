/**
 * /share/lot/:code — the public shareable provenance page, Phase 3 of
 * docs/map-surfaces-concept.md.
 *
 * NO MEMBER GATE. Anyone with the link can open this page and see the
 * JourneyPoster as a hero, plus a plain-language narrative of the journey.
 * The page sets <title> and a meta description at render time so the link
 * previews well in chat apps.
 *
 * Zero-PII: everything on this page comes from the journey resolver and the
 * public lot record — lot code, region, species, harvest window, cup score,
 * container, vessel, destination vault. No farmer displayName, no phone, no
 * wallet, no raw farm GPS.
 */
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import QRCode from "qrcode";
import { ShieldCheck, ArrowRight } from "lucide-react";
import JourneyPoster, { type JourneyPosterMeta } from "@/components/marketing/JourneyPoster";
import { FALLBACK_LOTS } from "@/lib/fallback-data";
import { resolveLotShippingJourney } from "../../packages/domain/src/index.ts";

function useDocumentMeta(title: string, description: string, imageUrl: string) {
  useEffect(() => {
    const prevTitle = document.title;
    document.title = title;

    const ensure = (selector: string, make: () => HTMLElement): HTMLElement => {
      const existing = document.head.querySelector(selector);
      if (existing) return existing as HTMLElement;
      const el = make();
      document.head.appendChild(el);
      return el;
    };

    const metaDesc = ensure('meta[name="description"]', () => {
      const m = document.createElement("meta");
      m.setAttribute("name", "description");
      return m;
    }) as HTMLMetaElement;
    const prevDesc = metaDesc.content;
    metaDesc.content = description;

    const og: Record<string, string> = {
      "og:title": title,
      "og:description": description,
      "og:type": "article",
      "og:image": imageUrl,
      "og:image:type": "image/svg+xml",
      "og:image:width": "800",
      "og:image:height": "1000",
      "twitter:card": "summary_large_image",
      "twitter:title": title,
      "twitter:description": description,
      "twitter:image": imageUrl,
    };
    const prevOg: Record<string, string> = {};
    for (const [prop, value] of Object.entries(og)) {
      const sel = `meta[property="${prop}"], meta[name="${prop}"]`;
      const el = ensure(sel, () => {
        const m = document.createElement("meta");
        if (prop.startsWith("og:")) m.setAttribute("property", prop);
        else m.setAttribute("name", prop);
        return m;
      }) as HTMLMetaElement;
      prevOg[prop] = el.content;
      el.content = value;
    }

    return () => {
      document.title = prevTitle;
      metaDesc.content = prevDesc;
      for (const [prop, prev] of Object.entries(prevOg)) {
        const sel = `meta[property="${prop}"], meta[name="${prop}"]`;
        const el = document.head.querySelector(sel) as HTMLMetaElement | null;
        if (el) el.content = prev;
      }
    };
  }, [title, description]);
}

export default function ShareLotPage() {
  const { code = "24-017" } = useParams<{ code: string }>();
  const lot = useMemo(
    () => FALLBACK_LOTS.find((l) => l.lot_code === code || l.id === code) ?? FALLBACK_LOTS[0],
    [code]
  );
  const journey = useMemo(() => resolveLotShippingJourney(code), [code]);
  const [qr, setQr] = useState<string | undefined>(undefined);

  const shareUrl = useMemo(() => {
    if (typeof window === "undefined") return `/share/lot/${journey.lotCode}`;
    return `${window.location.origin}/share/lot/${journey.lotCode}`;
  }, [journey.lotCode]);

  useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(shareUrl, {
      errorCorrectionLevel: "M",
      margin: 1,
      color: { dark: "#1B1C1F", light: "#F1F2EA" },
      width: 180,
    })
      .then((dataUrl) => {
        if (!cancelled) setQr(dataUrl);
      })
      .catch(() => {
        /* fall back to placeholder */
      });
    return () => {
      cancelled = true;
    };
  }, [shareUrl]);

  const destPort = journey.waypoints.find((w) => w.role === "DEST_PORT");
  const vault = journey.waypoints.find((w) => w.role === "ROASTERY_VAULT");

  const title = `AUCTUM Journey — Lot ${journey.lotCode} (${journey.regionLabel})`;
  const description = `${journey.regionLabel} → ${destPort?.label ?? "destination"} → ${
    vault?.label ?? "vault"
  }. ${journey.voyageProgressPct}% of sea leg complete on ${journey.vesselName}. Verified origin, zero PII.`;
  const ogImageUrl =
    typeof window === "undefined"
      ? `/og/lot/${journey.lotCode}.svg`
      : `${window.location.origin}/og/lot/${journey.lotCode}.svg`;
  useDocumentMeta(title, description, ogImageUrl);

  const meta: JourneyPosterMeta = {
    originLabel: lot?.region,
    species: lot?.species,
    process: lot?.process,
    altitude: lot?.altitude,
    harvestWindow: lot?.harvest_window,
    cupScore: lot?.cup_score,
    qrDataUrl: qr,
  };

  return (
    <main className="min-h-screen bg-[var(--parchment)] text-ink">
      <header className="border-b border-[var(--hairline)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-6 py-4">
          <Link to="/" className="font-display text-lg font-semibold tracking-wider text-ink">
            AUCTUM.COFFEE
          </Link>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            VERIFIED ORIGIN · JOURNEY BRIEF
          </p>
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-6 py-10">
        <p
          className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--c-steward)]"
          data-testid="share-lot-kicker"
        >
          THE JOURNEY · LOT {journey.lotCode} · {journey.iso6346}
        </p>
        <hr className="rule mt-3 mb-5" />
        <h1 className="statement text-3xl text-ink md:text-5xl">
          {journey.regionLabel} → {vault?.label ?? destPort?.label ?? "destination vault"}.
        </h1>
        <p className="deck mt-3 max-w-3xl text-lg">
          This coffee left a verified origin and is traveling on {journey.vesselName}, {journey.voyageProgressPct}% of
          its sea leg complete, milestone {journey.milestoneStatus.replace(/_/g, " ").toLowerCase()}. The route passes{" "}
          {journey.waypoints
            .slice(1, -1)
            .map((w) => w.code)
            .join(" → ")}
          .
        </p>

        <p className="mt-6 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--gold)]">
          <ShieldCheck size={14} /> VERIFIED ORIGIN · MAPPED PLOTS · ZERO PII
        </p>

        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="border border-[var(--hairline)] bg-[#F7F5EE] p-4">
            <JourneyPoster journey={journey} meta={meta} />
          </div>
          <aside className="space-y-4">
            <div className="border border-[var(--hairline)] bg-burlap-card p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">LOT BRIEF</p>
              <h2 className="mt-2 font-display text-xl text-ink">{lot?.name ?? journey.lotCode}</h2>
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 font-mono text-[10px] uppercase tracking-[0.12em]">
                <dt className="text-slate">REGION</dt>
                <dd className="text-ink">{lot?.region ?? journey.regionLabel}</dd>
                <dt className="text-slate">SPECIES</dt>
                <dd className="text-ink">{lot?.species ?? "—"}</dd>
                <dt className="text-slate">PROCESS</dt>
                <dd className="text-ink">{lot?.process ?? "—"}</dd>
                <dt className="text-slate">ALTITUDE</dt>
                <dd className="text-ink">{lot?.altitude ?? "—"}</dd>
                <dt className="text-slate">HARVEST</dt>
                <dd className="text-ink">{lot?.harvest_window ?? "—"}</dd>
                {lot?.cup_score != null && (
                  <>
                    <dt className="text-slate">CUP SCORE</dt>
                    <dd className="text-ink">{lot.cup_score.toFixed(2)}</dd>
                  </>
                )}
                <dt className="text-slate">CONTAINER</dt>
                <dd className="text-ink">{journey.iso6346}</dd>
                <dt className="text-slate">VESSEL</dt>
                <dd className="text-ink">{journey.vesselName}</dd>
              </dl>
            </div>

            <div className="border border-[var(--hairline)] bg-burlap-card p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">CHAIN NOTE</p>
              <p className="mt-2 text-sm text-ink">
                Every row behind this page is append-only and chain-verified. We publish the journey without the farmer's
                name, phone number, wallet, or raw farm GPS. EU TRACES-NT / EUDR obligations are met through mapped plots
                and due-diligence attestations carried by the Steward desk.
              </p>
            </div>

            <Link
              to="/app/globe"
              className="inline-flex items-center gap-2 border border-[var(--c-steward)] px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--c-steward)] hover:bg-[rgba(26,102,102,0.08)]"
            >
              See every verified origin on the globe <ArrowRight size={13} />
            </Link>
          </aside>
        </div>

        <p className="mt-10 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
          Share this link: <span className="text-ink">{shareUrl}</span>
        </p>
      </section>

      <footer className="border-t border-[var(--hairline)]">
        <div className="mx-auto max-w-5xl px-6 py-6 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
          AUCTUM.COFFEE · SPECIALTY COFFEE PROVENANCE · ZERO PII CROSSES THE DOOR
        </div>
      </footer>
    </main>
  );
}
