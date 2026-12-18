/**
 * /app/feed — The Commons (feed.md). Pillar I: social & professional
 * community. Scoped feed with persona filters (consumers never see farmer
 * scope), composer with lot-attach that injects a TrustStrip, the five post
 * types (story / knowledge / branded / update / question), and the
 * knowledge-bank rail. Live data: Supabase `feed_posts` joined to `profiles`,
 * with bundled fallback artifacts (graceful degradation built in).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { BookMarked, Share2, UserPlus } from "lucide-react";
import AppScaffold from "@/components/app/AppScaffold";
import { usePersona, TIER_COLORS, TIER_LABELS } from "@/components/app/persona";
import { useFeedPosts, useLots, useProfiles, useTrustBadges } from "@/components/app/useAuctumData";
import {
  followProfile,
  postFeedPost,
  readSessionJSON,
  writeSessionJSON,
} from "@/components/app/communityWrites";
import TrustStrip from "@/components/TrustStrip";
import DemoPill from "@/components/app/DemoPill";
import WaxSeal from "@/components/WaxSeal";
import SpacesHub from "@/components/social/SpacesHub";
import CommonsStream from "@/components/social/CommonsStream";
import { useSearchParams } from "react-router-dom";
import { FeedForSale } from "@/components/business/BusinessSuite";
import type { FeedPost, Lot, PersonaTier, Profile, TrustBadge } from "@/lib/fallback-data";
import { useAuth } from "@/lib/auth";
import { cuppingQuickScore, isCertifiedCupper, type CuppingGroup } from "@/lib/social/api";
import CuppingScorecardForm from "@/components/social/CuppingScorecardForm";
import { defaultScores, totalOf, type ScoreState } from "@/lib/social/scorecard";
import CuppingScoreCard from "@/components/social/CuppingScoreCard";
import ToolEmpty from "@/components/app/ToolEmpty";
import GuideLink from "@/components/app/GuideLink";
import { guideForDesk } from "@/lib/guides";
import { getActiveDesk } from "@/lib/personaDesks";
import { CuppingLog } from "@/components/oss/CuppingLog";
import { CupperProSessions } from "@/components/oss/CupperPro";
import { CupperBrandHeader, CupperProBadge } from "@/components/oss/CupperBrand";
import { PersonaProfileEditor, PersonaBadge } from "@/components/oss/PersonaBrand";
import { Gated } from "@/components/oss/extensions";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/* ---------------------------------------------------------------- model */

/** the five post types (assignment), plus a certified cupper's quick score — a real cupping_groups
 *  record (convened, scored, closed in one step), not a feed_posts row; see Composer's cupping branch. */
type PostType = "story" | "knowledge" | "branded" | "update" | "question" | "cupping_score";
type Artifact = "harvest" | "cupping" | "story" | "groupbuy" | "course" | null;

interface FeedItem {
  /** a public image shown under the body (Marketing Studio posters) */
  media?: string | null;
  id: string;
  authorHandle: string;
  authorName: string;
  authorTier: PersonaTier;
  plate: string;
  time: string;
  topic: string;
  type: PostType;
  title: string;
  body: string;
  lotCode?: string;
  artifact: Artifact;
  savedBy: string;
  /** sample / demo content — only admins ever receive it; shown with a DEMO label */
  demo?: boolean;
}

const PLATE_BY_TIER: Record<PersonaTier, string> = {
  farmer: "/plate-farmer-portrait.png",
  roaster: "/plate-roaster-cellar.png",
  shop: "/plate-shop-bar.png",
  consumer: "/plate-consumer-cup.png",
  patron: "/plate-consumer-cup.png",
};

/** Badges for the harvest-log artifact: origin ✓ green, the rest pending amber. */
function harvestBadges(lot: Lot | undefined): TrustBadge[] {
  if (!lot) return [];
  const types = ["origin", "process", "quality", "logistics", "story"] as const;
  return types.map((t, i) => ({
    id: `hb-${t}`,
    lot_id: lot.id,
    badge_type: t,
    status: i === 0 ? ("verified" as const) : ("in_review" as const),
    hash: lot.hash,
    prev_hash: lot.prev_hash,
    evidence: i === 0 ? "GPS fix + harvest log, plot ĐL-04" : "Awaiting verification",
  }));
}

function classifyPost(p: FeedPost): PostType {
  const explicit = (p as FeedPost & { post_type?: string }).post_type;
  if (explicit === "story" || explicit === "knowledge" || explicit === "branded" || explicit === "update" || explicit === "question") {
    return explicit;
  }
  const t = `${p.title} ${p.body}`.toLowerCase();
  if (t.includes("?")) return "question";
  if (/cupping|protocol|ledger|recipe|guide|course|quiz/.test(t)) return "knowledge";
  if (/brand|shelf|menu/.test(t)) return "branded";
  if (/story|narrative/.test(t)) return "story";
  return "update";
}

const TOPIC_BY_TYPE: Record<PostType, string> = {
  story: "STORY",
  knowledge: "KNOWLEDGE BANK",
  branded: "BRANDED",
  update: "UPDATE",
  question: "QUESTION",
  cupping_score: "CUPPING SCORE",
};

/** Bundled artifact posts (feed.md §S3) — the realized proof, always present. */
function artifactPosts(profiles: Profile[], lots: Lot[]): FeedItem[] {
  const name = (handle: string, fallback: string) =>
    profiles.find((p) => p.handle === handle)?.display_name ?? fallback;
  const robusta = lots.find((l) => l.lot_code === "24-017");
  const arabica = lots.find((l) => l.lot_code === "24-031");
  return [
    {
      id: "a-harvest",
      authorHandle: "toi-nguyen",
      authorName: name("toi-nguyen", "Toi Nguyen"),
      authorTier: "farmer",
      plate: "/plate-farmer-portrait.png",
      time: "06:40 · ĐẮK LẮK",
      topic: "HARVEST LOG",
      type: "update",
      title: "Plot ĐL-04 picked at 21–23° Brix.",
      body: "38 pickers, 4 days. Cherry weighed at the plot gate, written down before the truck left.",
      lotCode: robusta?.lot_code,
      artifact: "harvest",
      savedBy: "SAVED BY 31 ROASTERS",
    },
    {
      id: "a-cupping",
      authorHandle: "hana-choi",
      authorName: name("hana-choi", "Hana Choi"),
      authorTier: "roaster",
      plate: "/plate-roaster-cellar.png",
      time: "YESTERDAY · ĐÀ LẠT",
      topic: "CUPPING PUBLISHED",
      type: "knowledge",
      title: "84.6 on the table.",
      body: "Panel convened on the Lạc Dương arabica. The scorecard is public — numbers before adjectives.",
      lotCode: arabica?.lot_code,
      artifact: "cupping",
      savedBy: "SAVED BY 12 ROASTERS",
    },
    {
      id: "a-story",
      authorHandle: "hana-choi",
      authorName: name("hana-choi", "Hana Choi"),
      authorTier: "roaster",
      plate: "/plate-roaster-cellar.png",
      time: "2 DAYS AGO",
      topic: "STORY PUBLISHED",
      type: "story",
      title: "From Lạc Dương to the shelf, written down.",
      body: "The roaster-to-shelf narrative for lot 24-031 is published and linked to the procurement ledger.",
      lotCode: arabica?.lot_code,
      artifact: "story",
      savedBy: "SAVED BY 19 SHOPS",
    },
    {
      id: "a-groupbuy",
      authorHandle: "meridian-bar",
      authorName: name("meridian-bar", "The Meridian Bar"),
      authorTier: "shop",
      plate: "/plate-shop-bar.png",
      time: "3 DAYS AGO · DISTRICT 1",
      topic: "GROUP BUY",
      type: "update",
      title: "Five shops pooling washed Robusta.",
      body: "Same lot, split five ways. Every shop gets the same TrustStrip on the receipt.",
      lotCode: robusta?.lot_code,
      artifact: "groupbuy",
      savedBy: "SAVED BY 8 SHOPS",
    },
    {
      id: "a-course",
      authorHandle: "hana-choi",
      authorName: name("hana-choi", "Hana Choi"),
      authorTier: "roaster",
      plate: "/plate-roaster-cellar.png",
      time: "4 DAYS AGO",
      topic: "LEARN",
      type: "knowledge",
      title: "Credential renewed.",
      body: "CUPPER_TIER_2 — renewed. The quiz does not grade itself; 87% is written into the transcript.",
      artifact: "course",
      savedBy: "SAVED BY 5 ROASTERS",
    },
  ];
}

/** Live rows joined to profiles (feed.md §data). */
function liveItems(posts: FeedPost[], profiles: Profile[]): FeedItem[] {
  return posts.map((p) => {
    const author = profiles.find((pr) => pr.handle === p.author_handle);
    const type = classifyPost(p);
    return {
      id: `live-${p.id}`,
      authorHandle: p.author_handle,
      authorName: author?.display_name ?? p.author_handle,
      demo: author?.is_demo === true,
      authorTier: author?.persona_tier ?? p.persona_tier,
      plate: PLATE_BY_TIER[author?.persona_tier ?? p.persona_tier],
      time: new Date(p.created_at).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
      }).toUpperCase(),
      topic: TOPIC_BY_TYPE[type],
      type,
      title: p.title,
      body: p.body ?? p.content ?? "",
      media: p.media_url ?? null,
      lotCode: p.persona_tier === "farmer" ? "24-017" : undefined,
      artifact: null,
      savedBy: "SAVED BY 3 ROASTERS",
    };
  });
}

/* ---------------------------------------------------------------- filters */

type FilterKey =
  | "all"
  | "farmers"
  | "roasters"
  | "shops"
  | "stories"
  | "knowledge"
  | "groupbuys"
  | "following";

const FILTERS: { key: FilterKey; label: string; dot?: string }[] = [
  { key: "all", label: "ALL" },
  { key: "farmers", label: "FARMERS", dot: "var(--c-farmer)" },
  { key: "roasters", label: "ROASTERS", dot: "var(--c-roaster)" },
  { key: "shops", label: "SHOPS", dot: "var(--c-shop)" },
  { key: "stories", label: "STORIES" },
  { key: "knowledge", label: "KNOWLEDGE BANK" },
  { key: "groupbuys", label: "GROUP BUYS" },
  { key: "following", label: "FOLLOWING" },
];

/* ---------------------------------------------------------------- composer */

function Composer({
  tier,
  lots,
  badges,
  authorId,
  onPost,
}: {
  tier: PersonaTier;
  lots: Lot[];
  badges: TrustBadge[];
  authorId: string | null;
  onPost: (item: FeedItem, note: string, ok: boolean) => void;
}) {
  const accent = TIER_COLORS[tier];
  const { user } = useAuth();
  // /app/feed?mention=<handle> (from a profile) starts the post with the mention
  const [text, setText] = useState(() => {
    const m = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("mention");
    return m && /^[a-z0-9-]{2,64}$/i.test(m) ? `@${m} ` : "";
  });
  const [postType, setPostType] = useState<PostType>("update");
  const [scope, setScope] = useState<string>("all");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [attached, setAttached] = useState<Lot | null>(null);
  const typeRef = useRef<HTMLSelectElement>(null);
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);

  // the cupping scorecard — a certified cupper's quick solo score, chained into the real cupping
  // pipeline (cupping_quick_score), never into feed_posts; see submitScorecard below
  const [certified, setCertified] = useState<boolean | null>(null);
  const [cScores, setCScores] = useState<ScoreState>(() => defaultScores());
  const [cDesc, setCDesc] = useState("");
  const [cNotes, setCNotes] = useState("");
  const [cResult, setCResult] = useState<CuppingGroup | null>(null);
  const [cBusy, setCBusy] = useState(false);
  const [cErr, setCErr] = useState<string | null>(null);
  useEffect(() => {
    if (!user) {
      setCertified(null);
      return;
    }
    let alive = true;
    void isCertifiedCupper(user.id).then((c) => alive && setCertified(c)).catch(() => alive && setCertified(false));
    return () => {
      alive = false;
    };
  }, [user]);

  /* consumers read and follow — businesses write (feed.md S2) */
  if (tier === "consumer" || tier === "patron") {
    return (
      <p className="border border-[var(--hairline)] px-4 py-3 text-center font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-slate">
        CONSUMERS READ, FOLLOW, AND SCAN. BUSINESSES WRITE.
      </p>
    );
  }

  const attachedBadges = attached ? badges.filter((b) => b.lot_id === attached.id) : [];

  const submit = async () => {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    /* optimistic render at the top of the feed — the ledger write follows */
    const item: FeedItem = {
      id: `local-${Date.now()}`,
      authorHandle: "you",
      authorName: "Your desk",
      authorTier: tier,
      plate: PLATE_BY_TIER[tier],
      time: "JUST NOW",
      topic: attached ? "LOT ENTRY" : TOPIC_BY_TYPE[postType],
      type: postType,
      title: body.split(".")[0] + ".",
      body,
      lotCode: attached?.lot_code,
      artifact: attached ? "harvest" : null,
      savedBy: "SAVED BY 0 — BE THE FIRST",
    };
    const res = await postFeedPost({
      title: item.title,
      content: body,
      postType,
      personaScope: scope,
      authorId,
    });
    onPost(item, res.note, res.ok);
    setText("");
    setAttached(null);
    setBusy(false);
  };

  // cupping_quick_score convenes, scores and closes a real (one-cupper) cupping_groups record in one
  // call — it lands on the lot's public ledger and offers itself to the farmer's and roaster's spaces,
  // same as a full panel (SPRINT-PLAN: cupping, lot tagging). Never writes feed_posts.
  const submitScorecard = async () => {
    if (!attached || cBusy) return;
    setCBusy(true);
    setCErr(null);
    try {
      const g = await cuppingQuickScore({
        lot: attached.id,
        scores: cScores,
        descriptors: cDesc.split(",").map((x) => x.trim()).filter(Boolean),
        notes: cNotes,
      });
      setCResult(g);
      const total = totalOf(cScores).toFixed(2);
      const item: FeedItem = {
        id: `local-${Date.now()}`,
        authorHandle: "you",
        authorName: "Your desk",
        authorTier: tier,
        plate: PLATE_BY_TIER[tier],
        time: "JUST NOW",
        topic: "CUPPING SCORE",
        type: "cupping_score",
        title: `Cupped LOT ${attached.lot_code} — ${total}.`,
        body: `Scorecard — LOT ${attached.lot_code} · ${total}${cDesc.trim() ? ` · ${cDesc.trim()}` : ""}`,
        lotCode: attached.lot_code,
        artifact: "cupping",
        savedBy: "SAVED BY 0 — BE THE FIRST",
      };
      onPost(item, "Logged to the lot's public ledger.", true);
      setAttached(null);
      setCScores(defaultScores());
      setCDesc("");
      setCNotes("");
    } catch (e) {
      setCErr((e as Error).message);
    } finally {
      setCBusy(false);
    }
  };

  return (
    <motion.div
      className="relative border border-[var(--hairline)] bg-burlap-card"
      animate={{ y: focused ? -2 : 0 }}
      transition={{ duration: 0.2, ease: EASE }}
    >
      {/* attached lot injects its TrustStrip into the post (feed.md S2) */}
      {attached && <TrustStrip badges={attachedBadges} subjectId={`LOT ${attached.lot_code}`} />}
      {postType !== "cupping_score" && (
        <div className="flex items-start gap-3 px-4 pt-4">
          <WaxSeal variant="light" size={36} spinning={false} />
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            rows={2}
            placeholder="Write it down, or it did not happen…"
            className="w-full resize-none border border-[var(--hairline)]/50 bg-burlap-input px-2.5 py-1.5 font-display text-lg italic text-ink placeholder:text-slate focus:outline-none"
            aria-label="Compose a post"
          />
        </div>
      )}
      {/* tier-color hairline draws under the input on focus */}
      <motion.span
        className="mx-4 block h-px origin-left"
        style={{ backgroundColor: accent }}
        animate={{ scaleX: focused ? 1 : 0 }}
        transition={{ duration: 0.25, ease: EASE }}
        aria-hidden="true"
      />
      {/* post type + persona scope — the composer's ledger controls */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 pb-1 pt-3">
        <label className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
          TYPE
          <select
            ref={typeRef}
            value={postType}
            onChange={(e) => setPostType(e.target.value as PostType)}
            className="border border-[var(--hairline)] bg-burlap-input px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-ink focus:outline-none"
            aria-label="Post type"
          >
            {(["story", "knowledge", "branded", "update", "question", "cupping_score"] as PostType[]).map((t) => (
              <option key={t} value={t}>
                {TOPIC_BY_TYPE[t]}
              </option>
            ))}
          </select>
        </label>
        {postType !== "cupping_score" && (
          <label className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
            SCOPE
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              className="border border-[var(--hairline)] bg-burlap-input px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-ink focus:outline-none"
              aria-label="Persona scope"
            >
              {["all", "farmers", "roasters", "shops"].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3">
        <button
          type="button"
          onClick={() => setPickerOpen((v) => !v)}
          className="font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
          style={{ color: attached ? accent : "var(--oxblood)" }}
        >
          {attached ? `LOT ${attached.lot_code} ATTACHED ×` : postType === "cupping_score" ? "PICK THE LOT TO SCORE →" : "ATTACH LOT →"}
        </button>
        {postType !== "cupping_score" && (
          <button
            type="button"
            onClick={() => {
              typeRef.current?.focus();
              try {
                typeRef.current?.showPicker?.();
              } catch {
                /* showPicker needs a user gesture in some browsers — focus is enough */
              }
            }}
            className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate hover:text-ink"
          >
            TAG TOPIC — {TOPIC_BY_TYPE[postType]}
          </button>
        )}
        {postType !== "cupping_score" && tier === "roaster" && (
          <Link
            to="/app/biz?tool=marketing-composer"
            className="font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
            style={{ color: accent }}
          >
            BRANDED POST COMPOSER →
          </Link>
        )}
        {postType !== "cupping_score" && (
          <button
            type="button"
            onClick={submit}
            disabled={!text.trim() || busy}
            className="ml-auto border px-4 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] disabled:opacity-40"
            style={{ borderColor: accent, color: accent }}
          >
            {busy ? "WRITING…" : "WRITE IT DOWN"}
          </button>
        )}
      </div>

      {/* cupping score — a certified cupper's quick solo scorecard on the attached lot; see
          submitScorecard. Carries the AUCTUM seal; same card shown on /scan/:lot and in CuppingGroups. */}
      {postType === "cupping_score" && (
        <div className="border-t border-[var(--hairline)] px-4 py-3">
          {!user ? (
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
              <Link to="/account" className="underline">SIGN IN</Link> TO LOG A CUPPING SCORE.
            </p>
          ) : !attached ? (
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">PICK A LOT ABOVE TO SCORE IT.</p>
          ) : certified === null ? null : !certified ? (
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
              CERTIFIED CUPPERS LOG SCORES. <Link to="/app/learn" className="underline">EARN A CUPPER CREDENTIAL IN LEARN →</Link>
            </p>
          ) : (
            <>
              <CuppingScorecardForm
                scores={cScores}
                onChange={setCScores}
                descriptors={cDesc}
                onDescriptors={setCDesc}
                notes={cNotes}
                onNotes={setCNotes}
                accent={accent}
                lotName={`${attached.name} — LOT ${attached.lot_code}`}
              />
              <div className="mt-3 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => void submitScorecard()}
                  disabled={cBusy}
                  className="border px-4 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] disabled:opacity-40"
                  style={{ borderColor: accent, color: accent }}
                >
                  {cBusy ? "WRITING…" : "WRITE IT DOWN"}
                </button>
                {cErr && <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-oxblood">{cErr}</span>}
              </div>
            </>
          )}
          {cResult && (
            <div className="mt-4 border-t border-[var(--hairline)] pt-4">
              <p className="caption">LOGGED — ON THE LOT'S PUBLIC LEDGER</p>
              <div className="mt-2">
                <CuppingScoreCard group={cResult} accent={accent} />
              </div>
            </div>
          )}
        </div>
      )}

      {/* lot picker drawer */}
      <AnimatePresence>
        {pickerOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: EASE }}
            className="overflow-hidden border-t border-[var(--hairline)]"
          >
            <p className="caption px-4 pt-3">PICK A LOT — ITS TRUSTSTRIP RIDES WITH THE POST</p>
            <ul className="divide-y divide-[var(--hairline)]">
              {lots.map((l) => (
                <li key={l.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setAttached(l);
                      setPickerOpen(false);
                    }}
                    className="flex w-full items-baseline gap-3 px-4 py-2.5 text-left hover:bg-fabric-deep"
                  >
                    <span className="font-mono text-xs text-slate">LOT {l.lot_code}</span>
                    <span className="font-display text-base text-ink">{l.producer}</span>
                    <span className="ml-auto font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                      {l.name} — {l.region}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/* ---------------------------------------------------------------- artifacts */

const CUPPING_BARS: [string, number][] = [
  ["FRAG", 8.5],
  ["AROM", 8.5],
  ["FLAV", 8.75],
  ["AFTR", 8.5],
  ["ACID", 8.5],
  ["BODY", 8.25],
  ["BAL", 8.5],
  ["UNIF", 8.5],
  ["CLEN", 8.5],
  ["SWET", 8.5],
];

function CuppingSparkline() {
  return (
    <div className="mt-4">
      <div className="flex items-end gap-1.5" role="img" aria-label="SCA attribute scores, ten bars">
        {CUPPING_BARS.map(([k, v]) => (
          <div key={k} className="flex flex-col items-center gap-1">
            <span className="font-mono text-[8px] text-slate">{v.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")}</span>
            <motion.span
              className="block w-4 bg-[var(--c-roaster)]"
              initial={{ height: 0 }}
              animate={{ height: `${((v - 7.5) / 1.5) * 36 + 4}px` }}
              transition={{ duration: 0.6, ease: EASE }}
            />
            <span className="font-mono text-[8px] uppercase tracking-[0.08em] text-slate">{k}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate">
        3/3 PANELISTS · RANGE ±1.5
      </p>
    </div>
  );
}

function HarvestTable() {
  const rows: [string, string][] = [
    ["PLOT", "ĐL-04"],
    ["BRIX", "21–23°"],
    ["CHERRY KG", "4,120"],
  ];
  return (
    <dl className="mt-4 max-w-[320px]">
      {rows.map(([k, v]) => (
        <div
          key={k}
          className="flex items-baseline justify-between gap-3 border-b border-dotted border-[var(--hairline)] py-1.5 last:border-b-0"
        >
          <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate">{k}</dt>
          <dd className="font-mono text-xs text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function GroupBuyBlock() {
  return (
    <div className="mt-4 max-w-[420px] border border-[var(--hairline)] p-4">
      <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-oxblood">
        CLOSES IN 2D 14H
      </p>
      <div className="mt-3 h-2 w-full border border-[var(--hairline)]">
        <motion.div
          className="h-full bg-[var(--sage)]"
          initial={{ width: 0 }}
          animate={{ width: "69%" }}
          transition={{ duration: 0.9, ease: EASE }}
        />
      </div>
      <p className="mt-2 font-mono text-xs text-ink">412/600 LB</p>
      <Link
        to="/app/market"
        className="mt-2 inline-block font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-oxblood"
      >
        JOIN THE BUY →
      </Link>
    </div>
  );
}

/* ---------------------------------------------------------------- post card */

function PostCard({
  item,
  lots,
  badges,
  accent,
  isConsumer,
  followed,
  onToggleFollow,
  onOpenArtifact,
}: {
  item: FeedItem;
  lots: Lot[];
  badges: TrustBadge[];
  accent: string;
  isConsumer: boolean;
  followed: boolean;
  onToggleFollow: (handle: string) => void;
  onOpenArtifact: (item: FeedItem) => void;
}) {
  const [saved, setSaved] = useState(false);
  const [shared, setShared] = useState<string | null>(null);
  /* a lot post shares its public receipt (/scan/<lot>); others share the feed */
  const shareReceipt = async () => {
    const url = `${window.location.origin}${item.lotCode ? `/scan/${item.lotCode}` : "/app/feed"}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: item.title, url });
        setShared("SHARED ✓");
      } else {
        await navigator.clipboard.writeText(url);
        setShared("LINK COPIED ✓");
      }
    } catch {
      setShared(url);
    }
  };
  const lot = item.lotCode ? lots.find((l) => l.lot_code === item.lotCode) : undefined;
  const stripBadges =
    item.artifact === "harvest" ? harvestBadges(lot) : lot ? badges.filter((b) => b.lot_id === lot.id) : [];
  const tierColor = TIER_COLORS[item.authorTier];

  return (
    <article className="group">
      {/* hover tints the hairline above the post tier-color */}
      <div
        className="h-px w-full bg-[var(--hairline)] transition-colors duration-200 group-hover:bg-[var(--tier-line)]"
        style={{ ["--tier-line" as string]: tierColor }}
        aria-hidden="true"
      />
      <div className="py-6">
        {/* header row — plate avatar → Fraunces author → mono meta */}
        <header className="flex items-center gap-3">
          <img
            src={item.plate}
            alt=""
            className="h-12 w-12 border border-[var(--hairline)] object-cover"
            loading="lazy"
          />
          <div>
            <p className="font-display text-lg leading-tight text-ink">{item.authorName}{item.demo && <DemoPill />}</p>
            <p className="font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate">
              <span style={{ color: tierColor }}>{TIER_LABELS[item.authorTier]}</span> · {item.time} · {item.topic}
            </p>
          </div>
        </header>

        {/* TrustStrip above the referenced receipt block — the law */}
        {lot && (
          <div className="mt-4 border border-[var(--hairline)]">
            <TrustStrip badges={stripBadges} subjectId={`LOT ${lot.lot_code}`} />
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                {lot.process.toUpperCase()} · {lot.altitude.toUpperCase()} ·{" "}
                {lot.farmgate_per_lb != null ? `$${lot.farmgate_per_lb.toFixed(2)}/LB` : "IN TRIAL"} ·{" "}
                {lot.cup_score != null ? `CUP ${lot.cup_score}` : "PANEL PENDING"}
              </span>
              {isConsumer && (
                <Link
                  to={`/scan/LOT-${lot.lot_code}`}
                  className="ml-auto font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
                  style={{ color: accent }}
                >
                  SCAN THIS LOT →
                </Link>
              )}
            </div>
          </div>
        )}

        {/* body */}
        <h3 className="statement mt-4 text-2xl text-ink">{item.title}</h3>
        <p className="mt-2 max-w-[62ch] text-[15px] leading-relaxed text-ink">{item.body}</p>
        {item.media && <img src={item.media} alt={item.title} loading="lazy" className="mt-3 max-h-[480px] w-auto border border-[var(--hairline)]" />}

        {/* artifact bodies */}
        {item.artifact === "harvest" && (
          <>
            <HarvestTable />
            <button
              type="button"
              onClick={() => onOpenArtifact(item)}
              className="mt-3 font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
              style={{ color: tierColor }}
            >
              READ THE LOG →
            </button>
          </>
        )}
        {item.artifact === "cupping" && (
          <>
            <CuppingSparkline />
            <img
              src="/plate-cupping-table.png"
              alt="Cupping table — bowls, spoons, and scorecards"
              className="mt-4 w-full max-w-[420px] border border-[var(--hairline)] object-cover"
              loading="lazy"
            />
          </>
        )}
        {item.artifact === "story" && (
          <blockquote className="mt-4 border-l-2 pl-4" style={{ borderColor: tierColor }}>
            <p className="font-display text-2xl italic leading-snug text-ink">
              “Each lot is an argument for what coffee can become.”
            </p>
            <p className="mt-3 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--status-verified)]">
              STORY ✓ PUBLISHED — LINKED TO PROCUREMENT LEDGER
            </p>
          </blockquote>
        )}
        {item.artifact === "groupbuy" && <GroupBuyBlock />}
        {item.artifact === "course" && (
          <div className="mt-4 flex items-center gap-3 border border-[var(--hairline)] px-4 py-3">
            <WaxSeal variant="light" size={28} />
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink">
              CUPPER_TIER_2 — RENEWED · QUIZ 87%
            </p>
          </div>
        )}

        {/* footer — saves are the metric; no vanity counts */}
        <footer className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
          <button
            type="button"
            onClick={() => onToggleFollow(item.authorHandle)}
            className="font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
            style={{ color: followed ? tierColor : "var(--slate)" }}
          >
            {followed ? "FOLLOWING ✓" : "FOLLOW"}
          </button>
          <button
            type="button"
            onClick={() => setSaved((v) => !v)}
            className="flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
            style={{ color: saved ? tierColor : "var(--slate)" }}
          >
            <BookMarked size={12} strokeWidth={1.6} />
            {saved ? "IN YOUR KNOWLEDGE BANK ✓" : "SAVE TO KNOWLEDGE BANK"}
          </button>
          <button
            type="button"
            onClick={() => void shareReceipt()}
            className="flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate hover:text-ink"
          >
            <Share2 size={12} strokeWidth={1.6} /> {shared ?? "SHARE RECEIPT"}
          </button>
          <span className="ml-auto font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
            {item.savedBy}
          </span>
        </footer>
      </div>
    </article>
  );
}

/* ---------------------------------------------------------------- rails */

/* every entry opens the lesson or tool that holds it */
const BANK_ENTRIES = [
  { index: "01", title: "Fermentation & roast recipes, versioned", tag: "RECIPES · REFERENCE", to: "/app/biz?tool=recipe-versioning" },
  { index: "02", title: "Reading your True Price Receipt", tag: "PRIMER · TRACK D2", to: "/app/learn?module=D2" },
  { index: "03", title: "Moisture & drying — field guide", tag: "FIELD · TRACK D5", to: "/app/learn?module=D5" },
  { index: "04", title: "The five tiers, worked at the edge", tag: "LEDGER · TRACK D4", to: "/app/learn?module=D4" },
  { index: "05", title: "Collector pass-through, on one page", tag: "COLLECTORS · TRACK D8", to: "/app/learn?module=D8" },
];

function KnowledgeBankRail({ accent }: { accent: string }) {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), 150);
    return () => clearTimeout(t);
  }, [query]);
  const matches = BANK_ENTRIES.filter(
    (e) =>
      debounced.trim() === "" ||
      `${e.title} ${e.tag}`.toLowerCase().includes(debounced.trim().toLowerCase())
  );
  return (
    <section>
      <p className="kicker" style={{ color: accent }}>
        KNOWLEDGE BANK
      </p>
      <hr className="rule mt-3 mb-4" />
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="SEARCH THE BANK…"
        className="w-full border border-[var(--hairline)] bg-burlap-input px-3 py-2 font-mono text-[11px] uppercase tracking-[0.12em] text-ink placeholder:text-slate focus:outline-none"
        style={{ borderColor: debounced ? accent : undefined }}
        aria-label="Search the knowledge bank"
      />
      <ul className="mt-2 divide-y divide-[var(--hairline)]">
        {matches.map((e, i) => (
          <motion.li
            key={e.index}
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.4, delay: i * 0.05, ease: EASE }}
          >
            <Link
              to={e.to}
              className="group flex w-full items-baseline gap-3 py-3 text-left transition-colors hover:bg-fabric-deep"
            >
              <span className="w-6 shrink-0 font-mono text-xs text-slate">{e.index}</span>
              <span className="font-display text-base leading-snug text-ink">{e.title}</span>
              <span className="ml-auto shrink-0 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                {e.tag} →
              </span>
            </Link>
          </motion.li>
        ))}
        {matches.length === 0 && (
          <li className="py-4 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            NO ENTRIES — THE BANK ONLY HOLDS WHAT IS WRITTEN DOWN.
          </li>
        )}
      </ul>
    </section>
  );
}

const SUGGESTIONS: { handle: string; plate: string; name: string; meta: string; tier: PersonaTier }[] = [
  { handle: "toi-nguyen", plate: "/plate-farmer-portrait.png", name: "Toi Nguyen", meta: "FARM · ĐẮK LẮK · CUP AVG 84.2", tier: "farmer" },
  { handle: "vuong-family", plate: "/plate-vuong-portrait.png", name: "The Vuong family", meta: "FARM · LÂM ĐỒNG · 1,360–1,520 MASL", tier: "farmer" },
  { handle: "hana-choi", plate: "/plate-roaster-cellar.png", name: "Hana Choi", meta: "ROASTER · ĐÀ LẠT · LIBERICA 96B", tier: "roaster" },
];

function FollowRail({
  following,
  onToggle,
}: {
  following: Set<string>;
  onToggle: (handle: string) => void;
}) {
  return (
    <section>
      <p className="kicker">FOLLOW THE CHAIN</p>
      <hr className="rule mt-3 mb-2" />
      <ul className="divide-y divide-[var(--hairline)]">
        {SUGGESTIONS.map((s) => {
          const isFollowing = following.has(s.handle);
          return (
            <li key={s.handle} className="flex items-center gap-3 py-3">
              <img
                src={s.plate}
                alt=""
                className="h-10 w-10 border border-[var(--hairline)] object-cover"
                loading="lazy"
              />
              <div className="min-w-0">
                <p className="truncate font-display text-base text-ink">{s.name}</p>
                <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-slate">{s.meta}</p>
              </div>
              <button
                type="button"
                onClick={() => onToggle(s.handle)}
                className="ml-auto flex shrink-0 items-center gap-1.5 border px-3 py-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.14em] transition-colors"
                style={{
                  borderColor: TIER_COLORS[s.tier],
                  color: TIER_COLORS[s.tier],
                  backgroundColor: isFollowing
                    ? `color-mix(in srgb, ${TIER_COLORS[s.tier]} 12%, transparent)`
                    : "transparent",
                }}
              >
                {isFollowing ? (
                  "FOLLOWING ✓"
                ) : (
                  <>
                    <UserPlus size={11} strokeWidth={1.6} /> FOLLOW
                  </>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ---------------------------------------------------------------- drawer */

/** READ THE LOG → — right drawer with the full referenced artifact + hash chain. */
function ArtifactDrawer({
  item,
  lots,
  badges,
  onClose,
}: {
  item: FeedItem | null;
  lots: Lot[];
  badges: TrustBadge[];
  onClose: () => void;
}) {
  const lot = item?.lotCode ? lots.find((l) => l.lot_code === item.lotCode) : undefined;
  const lotBadges = lot ? badges.filter((b) => b.lot_id === lot.id) : [];
  return (
    <AnimatePresence>
      {item && (
        <>
          <motion.div
            className="bg-fabric-parchment fixed inset-0 z-[60] backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.82 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
          />
          <motion.aside
            className="bg-fabric-parchment fixed bottom-0 right-0 top-0 z-[70] w-[320px] overflow-y-auto border-l border-[var(--ink)]/20 shadow-[0_14px_40px_rgb(23_35_29/0.16)]"
            initial={{ x: 320 }}
            animate={{ x: 0 }}
            exit={{ x: 320 }}
            transition={{ duration: 0.3, ease: EASE }}
            aria-label="Referenced artifact"
          >
            <div className="flex items-center justify-between border-b border-[var(--hairline)] px-4 py-3">
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink">
                {item.topic}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="font-mono text-[10px] uppercase tracking-[0.14em] text-oxblood"
              >
                CLOSE ×
              </button>
            </div>
            <div className="p-4">
              <p className="font-display text-xl text-ink">{item.title}</p>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                {item.authorName} · {item.time}{item.demo && <DemoPill />}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-ink">{item.body}</p>
              {item.artifact === "harvest" && <HarvestTable />}
              {item.artifact === "cupping" && <CuppingSparkline />}
              {lot && (
                <div className="mt-6">
                  <p className="caption mb-2">HASH CHAIN</p>
                  <div className="border border-[var(--hairline-dark)] bg-[var(--c-trust)] px-4 py-3">
                    <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-parchment">
                      LOT {lot.lot_code}
                    </p>
                    <p className="mt-1 font-mono text-[10px] tracking-[0.08em] text-[var(--sage)]">
                      HASH {lot.hash} / PREV {lot.prev_hash}
                    </p>
                  </div>
                  <div className="mt-4 space-y-2">
                    {lotBadges.map((b) => (
                      <p
                        key={b.id}
                        className="font-mono text-[10px] uppercase tracking-[0.12em]"
                        style={{
                          color:
                            b.status === "verified"
                              ? "var(--status-verified)"
                              : b.status === "flagged"
                                ? "var(--status-flagged)"
                                : "var(--status-review)",
                        }}
                      >
                        {b.status === "verified" ? "✓" : b.status === "flagged" ? "⚑" : "◷"}{" "}
                        {b.badge_type.toUpperCase()} — {b.evidence}
                      </p>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

/* ---------------------------------------------------------------- page */

/** Word-by-word headline reveal (design.md §4). */
function WordReveal({ text, className = "" }: { text: string; className?: string }) {
  const words = text.split(" ");
  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      {words.map((w, i) => (
        <span key={i} className="inline-block overflow-hidden align-bottom" aria-hidden="true">
          <motion.span
            className="inline-block"
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.7, delay: i * 0.06, ease: EASE }}
          >
            {w}
            {i < words.length - 1 ? "\u00A0" : ""}
          </motion.span>
        </span>
      ))}
    </span>
  );
}


export default function Feed() {
  const [tier] = usePersona();
  const accent = TIER_COLORS[tier];
  const posts = useFeedPosts();
  const profiles = useProfiles();
  const lots = useLots();
  const badges = useTrustBadges();

  const [params, setParams] = useSearchParams();
  const rawTab = params.get("space") ? "spaces" : params.get("tab");
  const tab: "commons" | "spaces" | "ledger" | "cupping" = rawTab === "spaces" ? "spaces" : rawTab === "ledger" ? "ledger" : rawTab === "cupping" ? "cupping" : "commons";
  const setTab = (t: "commons" | "spaces" | "ledger" | "cupping") => {
    const next = new URLSearchParams();
    if (t !== "commons") next.set("tab", t);
    setParams(next);
  };
  const [filter, setFilter] = useState<FilterKey>("all");
  const [localPosts, setLocalPosts] = useState<FeedItem[]>([]);
  /* follow graph persists per session; writes go to Supabase `follows` */
  const [following, setFollowing] = useState<Set<string>>(
    () => new Set(readSessionJSON<string[]>("auctum:follows", []))
  );
  const [drawerItem, setDrawerItem] = useState<FeedItem | null>(null);
  const [stamp, setStamp] = useState<{ note: string; ok: boolean } | null>(null);
  /* author = the signed-in account's own profile (never a seeded profile); null when signed out */
  const { profileId: authorId, isAdmin } = useAuth();

  const toggleFollow = (handle: string) => {
    setFollowing((prev) => {
      const next = new Set(prev);
      if (next.has(handle)) next.delete(handle);
      else next.add(handle);
      writeSessionJSON("auctum:follows", [...next]);
      return next;
    });
    if (!following.has(handle)) {
      const followedId = profiles.find((p) => p.handle === handle)?.id ?? null;
      void followProfile(followedId); /* graceful local-only on error */
    }
  };

  const handlePosted = (item: FeedItem, note: string, ok: boolean) => {
    setLocalPosts((prev) => [item, ...prev]);
    setStamp({ note, ok });
  };

  /* consumers never see farmer scope (assignment / feed.md) */
  const visibleFilters = FILTERS.filter((f) => !((tier === "consumer" || tier === "patron") && f.key === "farmers"));

  const allItems = useMemo(() => {
    // sample artifact posts are demo content: admins only (Phase 1, decision 2)
    const items = [...localPosts, ...(isAdmin ? artifactPosts(profiles, lots).map((i) => ({ ...i, demo: true })) : []), ...liveItems(posts, profiles)];
    if (tier === "consumer" || tier === "patron") return items.filter((i) => i.authorTier !== "farmer");
    return items;
  }, [localPosts, profiles, lots, posts, tier, isAdmin]);

  const filtered = allItems.filter((i) => {
    switch (filter) {
      case "farmers":
        return i.authorTier === "farmer";
      case "roasters":
        return i.authorTier === "roaster";
      case "shops":
        return i.authorTier === "shop";
      case "stories":
        return i.type === "story" || i.type === "branded";
      case "knowledge":
        return i.type === "knowledge";
      case "groupbuys":
        return i.artifact === "groupbuy";
      case "following":
        return following.has(i.authorHandle);
      default:
        return true;
    }
  });


  return (
    <AppScaffold primitive="feed">
      <main className="mx-auto max-w-[1296px] px-4 pb-16 pt-20 md:px-12 md:pt-14">
        {/* S1 — feed header */}
        <header className="max-w-[720px]">
          <p className="kicker" style={{ color: accent }}>
            FEED — THE COMMONS
          </p>
          <hr className="rule mt-3 mb-6" />
          <h1 className="statement text-4xl text-ink md:text-[40px]">
            <WordReveal text="The knowledge bank, written by the chain." />
          </h1>
          <p className="deck mt-4 text-xl">
            Harvest logs, published cuppings, roaster-to-shelf stories, group-buy calls. Everything
            referenced is receipted.
          </p>
        </header>

        {/* COMMONS (live posts from every public space) · SPACES (HumHub model) · LEDGER (receipted artifacts) · CUPPING (cuppers/patrons: practice scoring, Cupper Pro, your profile) */}
        <div className="mt-8 flex gap-6 border-b border-[var(--hairline)]" role="tablist" aria-label="Feed sections">
          {([["commons", "COMMONS"], ["spaces", "SPACES"], ["ledger", "LEDGER"], ...(tier === "consumer" || tier === "patron" ? [["cupping", "YOUR CUPPING"] as const] : [])] as const).map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className="-mb-px border-b-2 pb-2 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] transition-colors"
              style={tab === k ? { borderColor: accent, color: accent } : { borderColor: "transparent", color: "var(--slate)" }}>{label}</button>
          ))}
        </div>

        {tab === "commons" && (
          <div className="mt-6">
            <CommonsStream accent={accent} />
            {/* products members promoted — order or contact the seller from the post */}
            <FeedForSale accent={accent} />
          </div>
        )}

        {tab === "spaces" && (
          <div className="mt-6">
            <SpacesHub accent={accent} />
          </div>
        )}

        {tab === "ledger" && (<>

        {/* filter rail — sticky under the header, thumb-height horizontal scroll */}
        <div className="sticky top-16 z-30 -mx-4 mt-8 border-y border-[var(--hairline)] bg-fabric-parchment px-4 md:mx-0 md:px-0">
          <div className="flex gap-1 overflow-x-auto py-2" role="tablist" aria-label="Feed filters">
            {visibleFilters.map((f, i) => {
              const active = filter === f.key;
              return (
                <motion.button
                  key={f.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(f.key)}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.3, delay: i * 0.04, ease: EASE }}
                  className="flex shrink-0 items-center gap-1.5 px-3 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
                  style={{
                    color: active ? accent : "var(--slate)",
                    backgroundColor: active
                      ? `color-mix(in srgb, ${accent} 12%, transparent)`
                      : "transparent",
                  }}
                >
                  {f.dot && (
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: f.dot }} aria-hidden="true" />
                  )}
                  {f.label}
                </motion.button>
              );
            })}
          </div>
        </div>

        <div className="mt-8 grid gap-12 lg:grid-cols-[minmax(0,720px)_320px] lg:justify-between">
          {/* stream */}
          <div>
            <Composer
              tier={tier}
              lots={lots}
              badges={badges}
              authorId={authorId}
              onPost={handlePosted}
            />

            {/* stamped confirmation / graceful local-only note */}
            <AnimatePresence>
              {stamp && (
                <motion.p
                  key={stamp.note}
                  initial={{ opacity: 0, rotate: -1, scale: 1.04 }}
                  animate={{ opacity: 1, rotate: 0, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.3, ease: EASE }}
                  className="mt-2 inline-block border px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
                  style={{
                    borderColor: stamp.ok ? "var(--status-verified)" : "var(--status-review)",
                    color: stamp.ok ? "var(--status-verified)" : "var(--status-review)",
                  }}
                >
                  {stamp.note}
                  <button
                    type="button"
                    onClick={() => setStamp(null)}
                    className="ml-3 text-slate hover:text-ink"
                    aria-label="Dismiss"
                  >
                    ×
                  </button>
                </motion.p>
              )}
            </AnimatePresence>

            {/* filter change cross-fades the list with a 12px rise */}
            <AnimatePresence mode="wait">
              <motion.div
                key={`${filter}-${tier}`}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25, ease: EASE }}
                className="mt-2"
              >
                {filtered.map((item, i) => (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, delay: Math.min(i, 6) * 0.08, ease: EASE }}
                  >
                    <PostCard
                      item={item}
                      lots={lots}
                      badges={badges}
                      accent={accent}
                      isConsumer={tier === "consumer" || tier === "patron"}
                      followed={following.has(item.authorHandle)}
                      onToggleFollow={toggleFollow}
                      onOpenArtifact={setDrawerItem}
                    />
                  </motion.div>
                ))}
                {filtered.length === 0 && (
                  <ToolEmpty
                    what="Your feed shows harvest logs, cuppings and stories from the farms, roasters and shops you follow, and posts in your spaces. Follow a few to fill it."
                    action="Find producers to follow"
                    to="/app/map"
                    extra={<GuideLink guide={guideForDesk(getActiveDesk(), tier)} />}
                  />
                )}
              </motion.div>
            </AnimatePresence>

            <p className="mt-6 border-t border-[var(--hairline)] pt-6 text-center font-mono text-[10px] uppercase tracking-[0.18em] text-slate">
              END OF THE LEDGER — NEW POSTS LIVE IN THE COMMONS AND SPACES.
            </p>

          </div>

          {/* S4/S5 — right rail (desktop) */}
          <aside className="space-y-12 lg:sticky lg:top-28 lg:self-start">
            <KnowledgeBankRail accent={accent} />
            <FollowRail following={following} onToggle={toggleFollow} />
          </aside>
        </div>
        </>)}

        {tab === "cupping" && (tier === "consumer" || tier === "patron") && (
          <div className="mt-6 max-w-[720px] space-y-10">
            <section>
              <CupperBrandHeader />
              <CuppingLog />
            </section>
            <section>
              <Gated feature="cupper:samples" title="Cupper Pro sessions" accent={accent}>
                <CupperProBadge />
                <CupperProSessions />
              </Gated>
            </section>
            <section>
              <PersonaProfileEditor />
              <PersonaBadge />
            </section>
          </div>
        )}
      </main>

      <ArtifactDrawer item={drawerItem} lots={lots} badges={badges} onClose={() => setDrawerItem(null)} />
    </AppScaffold>
  );
}
