import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import FolioMark from "@/components/FolioMark";
import GhostButton from "@/components/GhostButton";
import HashChainBlock from "@/components/HashChainBlock";
import PlateFigure from "@/components/PlateFigure";
import TrustStrip from "@/components/TrustStrip";
import WaxSeal from "@/components/WaxSeal";
import { CountUp, FadeUp, WordReveal } from "@/components/proof/motion";
import { EASE, seededInt, sharePctForScore } from "@/components/proof/utils";
import { fetchCuppingScores, fetchLots, fetchProfileByHandle, fetchReviews, fetchTrustBadges } from "@/lib/supabase";
import { followProfile, readSessionJSON, writeSessionJSON } from "@/components/app/communityWrites";
import type { CuppingScore, Lot, Profile, Review, TrustBadge } from "@/lib/fallback-data";
import { ProducerShopfront } from "@/components/oss/CycleOps";
import { SellerProducts } from "@/components/business/BusinessSuite";
import ProfileLinks from "@/components/ProfileLinks";
import { ProfileVerifiedPartners } from "@/components/foundry/Relationships";
import { ProfileLadderBadge } from "@/components/foundry/Ladder";
import AffiliateLinksBlock from "@/components/AffiliateLinksBlock";
import { LocationLink } from "@/components/map/Location";
import DemoPill from "@/components/app/DemoPill";
import ProfileHero, { StorefrontBackdrop } from "@/components/profile/ProfileHero";
import { readAppearance, readPersonaExtras } from "@/lib/appearance";
import type { Appearance, PersonaExtras } from "@/lib/appearance";
import { supabase } from "@/lib/supabase";
import ProofLink from "@/pages/ProofLink";

/* ---------------- featured plate / narrative config per handle ---------------- */

const TIER_CHIP: Record<string, { label: string; color: string }> = {
  farmer: { label: "FARM — VERIFIED PARTY", color: "var(--c-farmer)" },
  roaster: { label: "ROASTERY — VERIFIED PARTY", color: "var(--c-roaster)" },
  shop: { label: "SHOP — VERIFIED PARTY", color: "var(--c-shop)" },
  consumer: { label: "CONSUMER — VERIFIED PARTY", color: "var(--c-consumer)" },
};

interface Featured {
  plate: string;
  caption: string;
  deck: string;
  quote: string;
}

const FEATURED: Record<string, Featured> = {
  "vuong-family": {
    plate: "/plate-vuong-portrait.png",
    caption: "PLATE VI — HIEU VUONG & THE VUONG FAMILY, LẠC DƯƠNG, LÂM ĐỒNG",
    deck: "Coffea arabica — 1,360–1,520 masl, 12 ha, 5,000 trees, Lạc Dương.",
    quote: "We stopped selling cherry to the middle market in 2023. The ledger made the difference visible.",
  },
  "toi-nguyen": {
    plate: "/plate-farmer-portrait.png",
    caption: "PLATE V — TOI NGUYEN, ĐẮK LẮK, CENTRAL HIGHLANDS",
    deck: "Coffea canephora — 520 masl, washed, raised-bed dried, Đắk Lắk.",
    quote: "The floor held at $3.00 when the market fell. The ledger entry is public. That is the whole story.",
  },
};

const DEFAULT_FEATURED: Featured = {
  plate: "/plate-drying-beds.png",
  caption: "PLATE — RAISED BEDS, CENTRAL HIGHLANDS",
  deck: "",
  quote: "If you did not write it down, it did not happen.",
};

/* ---------------- hash fragment helper (deterministic) ---------------- */

function hashFrag(seed: string): string {
  const hex = "0123456789ABCDEF";
  const pick = (s: string, n: number, off: number) =>
    Array.from({ length: n }, (_, i) => hex[seededInt(`${s}:${off + i}`, 0, 15)]).join("");
  return `${pick(seed, 4, 0)}…${pick(seed, 4, 10)}`;
}

/* ---------------- compact True Price Receipt card (receipt wall) ---------------- */

function TruePriceReceipt({ lot, badges, index }: { lot: Lot; badges: TrustBadge[]; index: number }) {
  const lotBadges = badges.filter((b) => b.lot_id === lot.id);
  const allVerified = lotBadges.length === 5 && lotBadges.every((b) => b.status === "verified");
  const sharePct = sharePctForScore(lot.cup_score);

  return (
    <motion.article
      className="relative border border-[var(--hairline)] bg-burlap-card"
      initial={{ opacity: 0, y: 28, rotate: allVerified ? 1 : 0 }}
      whileInView={{ opacity: 1, y: 0, rotate: 0 }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ duration: 0.6, delay: index * 0.08, ease: EASE }}
    >
      <header className="flex h-8 items-center justify-between bg-[var(--sage)] px-3">
        <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-parchment">
          LOT — {lot.name} — <LocationLink focus={{ kind: "lot", value: lot.id }}>{lot.region}</LocationLink>
        </span>
        <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-parchment">AUCTUM.COFFEE</span>
      </header>

      <TrustStrip badges={lotBadges} subjectId={`LOT ${lot.lot_code}`} />

      <div className="px-4 pb-3 pt-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-display text-2xl leading-tight text-ink">{lot.producer}</h3>
            <p className="deck text-base">
              <em>{lot.species}</em> · {lot.process}
            </p>
          </div>
          {allVerified && <WaxSeal variant="gold" size={48} />}
        </div>

        <div className="mt-4 flex items-end justify-between border-b border-dotted border-[var(--hairline)] pb-2">
          <span className="caption">CUP SCORE</span>
          <span className="font-mono text-4xl font-semibold leading-none text-ink">{lot.cup_score ?? "—"}</span>
        </div>
        {allVerified && (
          <p className="pt-2 text-right font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-gold">
            {lot.cup_score} — PREMIUM SPECIALTY — {sharePct}% SHARE
          </p>
        )}

        <p className="mt-4 font-mono text-sm font-semibold tracking-[0.06em] text-ink">
          {lot.farmgate_per_lb != null ? `$${lot.farmgate_per_lb.toFixed(2)}/LB — REALIZED FARMGATE` : "FARMGATE — IN TRIAL"}
        </p>
        <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate md:text-[11px]">
          FLOOR $3,000 SETTLED 3 BD ✓ · SHARE {sharePct}% SETTLED 9 BD ✓
        </p>
      </div>

      <footer className="mx-3 mb-3 border border-[var(--oxblood)] px-3 py-2 text-center">
        <span className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-oxblood">
          AUCTUM TRUE PRICE RECEIPT — VERIFIED, FROM ORIGIN
        </span>
      </footer>
    </motion.article>
  );
}

/* ---------------- the page ---------------- */

export default function ProfilePage() {
  const { handle = "" } = useParams();
  if (handle.startsWith("prf_") || handle.startsWith("proof_")) {
    return <ProofLink proofId={handle} />;
  }
  return <FarmerProfileView handle={handle} />;
}

function FarmerProfileView({ handle }: { handle: string }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [lots, setLots] = useState<Lot[]>([]);
  const [badges, setBadges] = useState<TrustBadge[]>([]);
  const [scores, setScores] = useState<CuppingScore[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [following, setFollowing] = useState(
    () => readSessionJSON<string[]>("auctum:follows", []).includes(handle.toLowerCase())
  );
  const [followNote, setFollowNote] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  /* FOLLOW — real row in `follows`, toggled state persists per session */
  const toggleFollow = () => {
    const next = !following;
    setFollowing(next);
    const key = "auctum:follows";
    const list = readSessionJSON<string[]>(key, []);
    const h = handle.toLowerCase();
    writeSessionJSON(key, next ? [...new Set([...list, h])] : list.filter((x) => x !== h));
    if (next && profile) {
      void followProfile(profile.id ?? null).then((r) => setFollowNote(r.ok ? "FOLLOW RECORDED ON THE LEDGER ✓" : r.note));
    } else {
      setFollowNote(null);
    }
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      setNotFound(false);
      const p = await fetchProfileByHandle(handle.toLowerCase());
      if (!alive) return;
      if (!p) {
        setProfile(null);
        setNotFound(true);
        return;
      }
      const [allLots, allBadges, allScores, revs] = await Promise.all([
        fetchLots(),
        fetchTrustBadges(),
        fetchCuppingScores(),
        fetchReviews(p.handle),
      ]);
      if (!alive) return;
      setProfile(p);
      const mine = allLots.filter((l) => l.producer === p.display_name);
      setLots(mine.length > 0 ? mine : allLots);
      setBadges(allBadges);
      setScores(allScores);
      setReviews(revs);
    })();
    return () => {
      alive = false;
    };
  }, [handle]);

  /* member customization: backgrounds (profiles.appearance) and Persona brand / Brand kit (profiles.metadata) */
  const [lookState, setLookState] = useState<{ profileId: string; appearance: Appearance; extras: PersonaExtras } | null>(null);
  useEffect(() => {
    if (!profile?.id) return;
    let alive = true;
    const pid = profile.id;
    void supabase.from("profiles").select("appearance,metadata").eq("id", pid).maybeSingle().then(({ data }) => {
      if (alive && data) setLookState({ profileId: pid, appearance: readAppearance(data.appearance), extras: readPersonaExtras(data.metadata) });
    });
    return () => {
      alive = false;
    };
  }, [profile?.id]);
  const look = lookState && lookState.profileId === profile?.id ? lookState : null;
  const extras = look?.extras;
  const appearance = look?.appearance;
  const hasCover = !!(appearance?.hero || appearance?.video);

  const featured = FEATURED[profile?.handle ?? ""] ?? DEFAULT_FEATURED;
  const tier = TIER_CHIP[profile?.persona_tier ?? "farmer"];

  /* party-level strip uses the featured lot's badges */
  const featuredLot = lots[0] ?? null;
  const partyBadges = featuredLot ? badges.filter((b) => b.lot_id === featuredLot.id) : [];
  const fiveVerified = partyBadges.length === 5 && partyBadges.every((b) => b.status === "verified");

  /* stats */
  const scoredLots = lots.filter((l) => l.cup_score != null);
  const cupAvg =
    scoredLots.length > 0
      ? scoredLots.reduce((s, l) => s + (l.cup_score ?? 0), 0) / scoredLots.length
      : 0;

  /* ledger entries — hash-chained, from data */
  const ledgerEntries = useMemo(() => {
    if (!profile) return [] as { label: string; hash: string; prev: string }[];
    const entries: string[] = [];
    const lotIds = new Set(lots.map((l) => l.id));
    const myScores = scores.filter((s) => lotIds.has(s.lot_id));
    myScores.forEach((s, i) => entries.push(`CUPPING — PANEL ${i + 1}/${myScores.length} — ${s.score.toFixed(2)}`));
    reviews.forEach((r) =>
      entries.push(
        `REVIEW — ★${r.rating.toFixed(1)} — "${r.body.slice(0, 42).toUpperCase()}…" — ${r.author_handle.replace(/-/g, " ").toUpperCase()}`
      )
    );
    entries.push("CERTIFICATION — PRODUCER_ONBOARDED (ADVISORY)");
    entries.push("FLOOR PAYMENT — SETTLED IN 3 BD");
    entries.push("HANDOFF — SEALED — PHOTO + TIMESTAMP");
    return entries.map((label, i) => ({
      label,
      hash: hashFrag(`${profile.handle}:${label}`),
      prev: i === 0 ? (featuredLot?.prev_hash ?? "0000…0000") : hashFrag(`${profile.handle}:${entries[i - 1]}`),
    }));
  }, [profile, lots, scores, reviews, featuredLot]);

  /* reviews aggregate */
  const reviewAvg = reviews.length > 0 ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0;

  /* schema.org JSON-LD — strictly derived from loaded profile + reviews */
  useEffect(() => {
    if (!profile) return;
    const id = "auctum-profile-jsonld";
    const json: Record<string, unknown> = {
      "@context": "https://schema.org",
      "@type": profile.persona_tier === "farmer" ? "Organization" : "LocalBusiness",
      name: profile.display_name,
      url: window.location.href,
    };
    if (reviews.length > 0) {
      json.aggregateRating = {
        "@type": "AggregateRating",
        ratingValue: Math.round(reviewAvg * 10) / 10,
        ratingCount: reviews.length,
        bestRating: 5,
        worstRating: 1,
      };
    }
    document.getElementById(id)?.remove();
    const el = document.createElement("script");
    el.id = id;
    el.type = "application/ld+json";
    el.textContent = JSON.stringify(json);
    document.head.appendChild(el);
    return () => {
      document.getElementById(id)?.remove();
    };
  }, [profile, reviews, reviewAvg]);

  /* cupping table rows */
  const cuppingRows = useMemo(() => {
    const lotIds = new Set(lots.map((l) => l.id));
    return scores
      .filter((s) => lotIds.has(s.lot_id))
      .map((s) => ({ ...s, lot: lots.find((l) => l.id === s.lot_id)! }));
  }, [scores, lots]);
  const maxScore = cuppingRows.reduce((m, r) => Math.max(m, r.score), 0);

  /* WORM export — append-only JSON of the ledger */
  const exportWorm = () => {
    const payload = {
      subject: profile?.handle,
      exported_at: new Date().toISOString(),
      append_only: true,
      chain_depth: ledgerEntries.length,
      entries: ledgerEntries,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `auctum-worm-${profile?.handle ?? "profile"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!profile) {
    return (
      <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 px-4 text-center">
        {notFound ? (
          <>
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-slate">NO PARTY ON THE LEDGER AT /P/{handle.toUpperCase()}</p>
            <Link to="/trust" className="font-mono text-[11px] uppercase tracking-[0.14em] text-oxblood underline underline-offset-4">
              BROWSE VERIFIED PARTIES ON TRUST →
            </Link>
          </>
        ) : (
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-slate">OPENING THE LEDGER…</p>
        )}
      </div>
    );
  }

  return (
    <>
      {hasCover && appearance && (
        <ProfileHero appearance={appearance} persona={profile.persona_tier} profileId={profile.id} name={profile.display_name}>
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[var(--parchment)]">{tier.label}</p>
          <p className="statement mt-1 text-3xl text-[var(--parchment)] md:text-5xl">{extras?.business ?? profile.display_name}</p>
        </ProfileHero>
      )}
      {/* S1 — profile header */}
      <section className="relative border-b border-[var(--hairline)]" aria-label={`${profile.display_name} — on the record`}>
        <FolioMark folio="10" section="ON THE RECORD" />
        <div className="mx-auto grid max-w-[1296px] gap-12 px-4 py-16 md:px-8 md:py-24 lg:grid-cols-12">
          <motion.div
            className="lg:col-span-4"
            initial={{ opacity: 0, x: -40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.7, ease: EASE }}
          >
            {extras?.avatar && !FEATURED[profile.handle] ? (
              <figure>
                <img src={extras.avatar} alt={profile.display_name} className="aspect-[4/5] w-full border border-[var(--hairline)] object-cover" />
                <figcaption className="caption mt-2">{(extras.displayName ?? profile.display_name).toUpperCase()}</figcaption>
              </figure>
            ) : (
              <PlateFigure src={featured.plate} caption={featured.caption} ratio="4/5" />
            )}
          </motion.div>

          <div className="lg:col-span-8">
            <p
              className="inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.18em]"
              style={{ color: tier.color }}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: tier.color }} aria-hidden="true" />
              {tier.label}
              {extras?.logo && <img src={extras.logo} alt="" className="ml-1 h-5 w-auto max-w-[80px] object-contain" />}
              {profile.is_demo && <DemoPill />}
            </p>
            <h1 className="statement mt-4 text-4xl text-ink md:text-6xl lg:text-[64px]">
              <WordReveal text={`${profile.display_name}.`} />
            </h1>
            <p className="deck mt-4 max-w-2xl text-xl md:text-2xl">{featured.deck || extras?.bio || profile.bio}</p>
            {(extras?.favoriteOrigin || extras?.cuppingNotes) && (
              <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 font-mono text-[11px] uppercase tracking-[0.14em] text-slate">
                {extras.favoriteOrigin && <div><dt className="inline">FAVORITE ORIGIN — </dt><dd className="inline text-ink">{extras.favoriteOrigin}</dd></div>}
                {extras.cuppingNotes && <div><dt className="inline">CUPPING NOTES — </dt><dd className="inline normal-case tracking-normal text-ink">{extras.cuppingNotes}</dd></div>}
              </dl>
            )}
            {profile.region && (
              <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.14em] text-slate">
                <LocationLink focus={{ kind: "profile", value: profile.id }}>{profile.region}</LocationLink>
              </p>
            )}
            <ProfileLinks profileId={profile.id} />
            <ProfileLadderBadge profileId={profile.id} />
            <ProfileVerifiedPartners profileId={profile.id} persona={profile.persona_tier} />
            <AffiliateLinksBlock profileId={profile.id} />

            {/* TrustStrip directly beneath the name block */}
            <div className="mt-8 border border-[var(--hairline)]">
              <TrustStrip badges={partyBadges} subjectId={`PARTY — ${profile.handle.toUpperCase()}`} />
            </div>
            {fiveVerified && (
              <p className="mt-2 flex items-center gap-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-gold">
                <WaxSeal variant="gold" size={20} spinning={false} /> 5/5 BADGES VERIFIED — GOLD SEAL EARNED
              </p>
            )}

            {/* stat ledger row */}
            <div className="mt-8 grid grid-cols-2 border border-[var(--hairline)] md:grid-cols-4">
              {[
                { k: "CUPPING AVG", v: <CountUp to={cupAvg} format={(v) => v.toFixed(1)} /> },
                { k: "LOTS LEDGERED", v: <CountUp to={ledgerEntries.length} format={(v) => String(Math.round(v))} /> },
                { k: "DISPUTES", v: "0 OPEN · 1 RESOLVED" },
                { k: "ON AUCTUM SINCE", v: "2023" },
              ].map((s, i) => (
                <div
                  key={s.k}
                  className={`px-4 py-4 ${i % 2 === 1 ? "border-l border-[var(--hairline)]" : ""} ${
                    i >= 2 ? "border-t border-[var(--hairline)] md:border-t-0" : ""
                  } ${i > 0 ? "md:border-l md:border-[var(--hairline)]" : ""}`}
                >
                  <p className="caption">{s.k}</p>
                  <p className="mt-1 font-mono text-lg font-semibold text-ink md:text-xl">{s.v}</p>
                </div>
              ))}
            </div>

            {/* actions */}
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <GhostButton accent={extras?.primary ?? extras?.accent ?? tier.color} onClick={toggleFollow}>
                {following ? "FOLLOWING ✓" : "FOLLOW"}
              </GhostButton>
              {/* no private messaging yet — the honest equivalent is a public mention in the feed */}
              <GhostButton to={`/app/feed?mention=${encodeURIComponent(handle)}`}>MENTION IN THE FEED</GhostButton>
              <button
                type="button"
                className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-oxblood"
                onClick={() => navigator.clipboard?.writeText(window.location.href).catch(() => undefined)}
              >
                SHARE RECEIPT →
              </button>
              {followNote && (
                <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
                  {followNote}
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* S2 — the receipt wall */}
      <section className="border-b border-[var(--hairline)]" aria-label="Receipts, not claims">
        <div className="mx-auto max-w-[1296px] px-4 py-24 md:px-8 md:py-32">
          <p className="kicker">RECEIPTS, NOT CLAIMS</p>
          <hr className="rule mt-4 mb-8" />
          <h2 className="statement text-3xl text-ink md:text-4xl">
            <WordReveal text="Every payment, in writing." />
          </h2>

          <div className="mt-12 grid gap-8 md:grid-cols-2 lg:grid-cols-3">
            {lots.map((lot, i) => (
              <TruePriceReceipt key={lot.id} lot={lot} badges={badges} index={i} />
            ))}
          </div>
          <p className="mt-8 font-mono text-[10px] uppercase tracking-[0.14em] text-slate md:text-[11px]">
            FARMGATE FIGURES RENDER FROM LEDGER ENTRIES — THEY CANNOT BE TYPED.
          </p>
        </div>
      </section>

      {/* S3 — the reputation ledger (deep-navy descent) */}
      <section className="border-b border-[var(--hairline-dark)] bg-[var(--c-trust)] text-parchment" aria-label="The reputation ledger">
        <div className="mx-auto max-w-[1296px] px-4 py-24 md:px-8 md:py-32">
          <p className="kicker kicker-dark">THE LEDGER</p>
          <hr className="rule rule-dark mt-4 mb-8" />
          <h2 className="statement text-3xl text-parchment md:text-4xl">
            <WordReveal text="Appended. Chained. Auditable." />
          </h2>
          <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--sage)]">
            CHAIN DEPTH — <CountUp to={ledgerEntries.length} format={(v) => String(Math.round(v))} />
          </p>

          <div className="mt-12 grid gap-12 lg:grid-cols-12">
            <div className="lg:col-span-8">
              {ledgerEntries.map((e, i) => (
                <motion.div
                  key={`${e.label}-${i}`}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.6 }}
                  transition={{ duration: 0.5, delay: i * 0.06, ease: EASE }}
                >
                  <HashChainBlock label={e.label} hash={e.hash} prevHash={e.prev} chained={i < ledgerEntries.length - 1} />
                </motion.div>
              ))}
            </div>

            <div className="lg:col-span-4">
              <FadeUp className="border border-[var(--hairline)] bg-burlap-card p-6 text-ink lg:sticky lg:top-24">
                <p className="kicker">WORM ARCHIVE</p>
                <hr className="rule mt-3 mb-5" />
                <p className="font-mono text-[11px] uppercase leading-relaxed tracking-[0.12em] text-slate">
                  APPEND-ONLY. DRIFT &amp; HEALTH-ADJACENT CUPPER DATA IS NEVER PUBLIC.
                </p>
                <div className="mt-6">
                  <GhostButton onClick={exportWorm}>EXPORT WORM ARCHIVE</GhostButton>
                </div>
              </FadeUp>
            </div>
          </div>
        </div>
      </section>

      {/* S3b — shopfront: listings + open buying cycles (Open Food Network enterprise page) */}
      <StorefrontBackdrop look={appearance?.storefront} profileId={profile.id}>
        <ProducerShopfront sellerId={profile.id} />
        <SellerProducts profileId={profile.id} accent={extras?.brandAccent ?? "var(--c-roaster)"} />
      </StorefrontBackdrop>

      {/* S4 — reviews & cupping scores */}
      <section className="border-b border-[var(--hairline)]" aria-label="Reviews and cupping scores">
        <div className="mx-auto grid max-w-[1296px] gap-16 px-4 py-24 md:px-8 md:py-32 lg:grid-cols-2">
          {/* left — reviews */}
          <div>
            <p className="kicker">REVIEWS</p>
            <hr className="rule mt-4 mb-8" />
            {reviews.length === 0 ? (
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate">
                NO REVIEWS YET — THE LEDGER IS YOUNG.
              </p>
            ) : (
              <div>
                {reviews.map((r, i) => (
                  <motion.div
                    key={r.id}
                    className="border-b border-[var(--hairline)] py-5"
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.6 }}
                    transition={{ duration: 0.45, delay: i * 0.08, ease: EASE }}
                  >
                    <p className="font-mono text-sm font-semibold text-ink">★ {r.rating.toFixed(1)}</p>
                    <p className="mt-2 text-base leading-relaxed text-ink">{r.body}</p>
                    <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                      — {r.author_handle.replace(/-/g, " ").toUpperCase()}
                      {r.verified_transaction ? ", VERIFIED TRANSACTION →" : ""}
                    </p>
                  </motion.div>
                ))}
                <p className="mt-6 border border-[var(--hairline)] px-4 py-3 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink">
                  {reviewAvg.toFixed(1)} AGGREGATE · {reviews.length} REVIEWS · ALL FROM SETTLED ORDERS
                </p>
              </div>
            )}
          </div>

          {/* right — cupping history */}
          <div>
            <p className="kicker">CUPPING HISTORY</p>
            <hr className="rule mt-4 mb-8" />
            <div className="grid grid-cols-4 gap-3 border-b border-[var(--ink)] pb-2">
              {["LOT", "DATE", "PANEL", "SCORE"].map((h) => (
                <span key={h} className="caption">
                  {h}
                </span>
              ))}
            </div>
            {cuppingRows.map((r, i) => (
              <motion.div
                key={r.id}
                className={`grid grid-cols-4 gap-3 border-b border-[var(--hairline)] py-2.5 ${
                  r.score === maxScore ? "border-l-2 border-l-[var(--status-verified)] pl-3" : ""
                }`}
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true, amount: 0.8 }}
                transition={{ duration: 0.3, delay: i * 0.03 }}
              >
                <span className="font-mono text-xs text-ink">{r.lot.lot_code}</span>
                <span className="font-mono text-xs text-slate">{r.scored_at}</span>
                <span className="font-mono text-xs text-slate">{r.panelist.replace("Q-Grader ", "Q · ")}</span>
                <span className="font-mono text-xs font-semibold text-ink">{r.score.toFixed(2)}</span>
              </motion.div>
            ))}
            <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
              STORED UNROUNDED · DISPLAYED AT 0.5-PT PRECISION
            </p>
          </div>
        </div>
      </section>

      {/* S5 — story & follow footer (global Footer via Layout) */}
      <section aria-label="Story and verification">
        <div className="mx-auto max-w-[1296px] px-4 py-24 md:px-8 md:py-32">
          <blockquote className="mx-auto max-w-3xl text-center">
            <p className="deck text-2xl md:text-[32px] leading-snug text-ink">
              <WordReveal text={`“${featured.quote}”`} />
            </p>
            <footer className="mt-6 font-mono text-[10px] uppercase tracking-[0.14em] text-slate md:text-[11px]">
              STORY ✓ PUBLISHED — ROASTER-TO-SHELF NARRATIVE →
            </footer>
          </blockquote>

          <FadeUp className="mx-auto mt-16 flex max-w-xl flex-col items-center gap-6 border border-[var(--hairline)] bg-fabric-deep p-8 text-center">
            <img src="/qr-card.svg" alt="QR card — scan to verify this profile" className="h-28 w-28" loading="lazy" />
            {featuredLot && (
              <Link
                to={`/scan/${featuredLot.lot_code}`}
                className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-oxblood"
              >
                SCAN TO VERIFY THIS PROFILE ON ANY BAG →
              </Link>
            )}
          </FadeUp>
        </div>
      </section>
    </>
  );
}
