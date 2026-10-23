import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import type { Variants } from "framer-motion";
import FolioMark from "@/components/FolioMark";
import KickerHeader from "@/components/KickerHeader";
import GhostButton from "@/components/GhostButton";
import StackChapter from "@/components/stack/StackChapter";
import type { FlowNode } from "@/components/stack/StackChapter";
import RepoCard from "@/components/stack/RepoCard";
import {
  FALLBACK_INTEGRATIONS,
  LICENSE_TONE_COLOR,
  fetchIntegrations,
  licenseTone,
} from "@/components/stack/data";
import type { Integration } from "@/components/stack/data";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const wordContainer: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
};
const word: Variants = {
  hidden: { y: 24, opacity: 0 },
  show: { y: 0, opacity: 1, transition: { duration: 0.7, ease: EASE } },
};

function WordReveal({ text, className = "" }: { text: string; className?: string }) {
  return (
    <motion.span
      className={className}
      variants={wordContainer}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.8 }}
    >
      <span className="sr-only">{text}</span>
      {text.split(" ").map((w, i) => (
        <motion.span key={i} variants={word} className="inline-block will-change-transform" aria-hidden="true">
          {w}
          {i < text.split(" ").length - 1 ? "\u00A0" : ""}
        </motion.span>
      ))}
    </motion.span>
  );
}

/* ------------------------------------------------------------------ */
/* Stack chapters — the pairing strategy, verbatim order               */
/* ------------------------------------------------------------------ */

const CHAPTERS: { stackId: "trust" | "market" | "biz" | "learn" | "feed"; index: string; deck: string; nodes: FlowNode[] }[] = [
  {
    stackId: "trust",
    index: "01",
    deck: "FIELD CAPTURE → FARM RECORDS → LEDGER → SCAN",
    nodes: [
      { label: "ODK COLLECT", sub: "FIELD CAPTURE · APACHE-2.0", slugs: ["odk-collect"] },
      { label: "FARMOS", sub: "FARM RECORDS · GPL-2.0", slugs: ["farmos"] },
      { label: "TRILLIAN", sub: "HASH-CHAINED LEDGER · APACHE-2.0", slugs: ["trillian"] },
      { label: "QR SCAN PAGES", sub: "OPEN-FOOD-FACTS PATTERN · ODBL DATA", slugs: ["openfoodfacts"] },
    ],
  },
  {
    stackId: "market",
    index: "02",
    deck: "CATALOG → ORDER CYCLES → BACK OFFICE",
    nodes: [
      { label: "MEDUSA", sub: "CATALOG / ORDERS · MIT", slugs: ["medusa"] },
      { label: "OFN / FOODSOFT", sub: "ORDER CYCLES · GROUP-BUY · AGPL-3.0", slugs: ["openfoodnetwork", "foodsoft"] },
      { label: "ERPNEXT", sub: "ROASTER BACK-OFFICE · GPL-3.0", slugs: ["erpnext"] },
    ],
  },
  {
    stackId: "biz",
    index: "03",
    deck: "POS → MARGINS → STORY",
    nodes: [
      { label: "ODOO / OSPOS", sub: "POS · INVENTORY · LGPL-3.0 / MIT", slugs: ["odoo", "ospos"] },
      { label: "SCHEMA.ORG WIDGET", sub: "REVIEWS → AGGREGATERATING JSON-LD", slugs: [], inHouse: true },
    ],
  },
  {
    stackId: "learn",
    index: "04",
    deck: "OFFLINE FIRST · CERTIFIED SECOND",
    nodes: [
      { label: "KOLIBRI", sub: "OFFLINE-FIRST, FARMERS · MIT", slugs: ["kolibri"] },
      { label: "FRAPPE LMS", sub: "CERTIFIED COURSES, ROASTERS · AGPL-3.0", slugs: ["frappe-lms"] },
    ],
  },
  {
    stackId: "feed",
    index: "05",
    deck: "SPACES → STORIES FROM THE LEDGER",
    nodes: [
      { label: "HUMHUB", sub: "SPACES · FOLLOW GRAPH · AGPL / DUAL", slugs: ["humhub"] },
      { label: "LEDGER STORIES", sub: "PROCUREMENT-LEDGER NARRATIVES", slugs: [], inHouse: true },
    ],
  },
];

/* ------------------------------------------------------------------ */
/* Gaps we build ourselves — Verification register                     */
/* ------------------------------------------------------------------ */

const GAPS = [
  {
    id: "G-01",
    title: "Liquor-license compliance.",
    status: "IN REVIEW — BUILD OR PARTNER",
    body: "For distillers and bars there is no meaningful open-source project; regulatory data is jurisdictional and decays quickly. We build a rules engine with manually maintained content per jurisdiction — or partner with whoever already keeps it current. No shortcut is claimed.",
  },
  {
    id: "G-02",
    title: "Review aggregation.",
    status: "IN BUILD — IN-HOUSE",
    body: "Only 0–2-star scripts exist for Google-review widgets. The pattern is trivial, so we build it: Google Places / Business Profile API ingestion, emitted as schema.org AggregateRating JSON-LD from Auctum review data on every SEO lot and shop page.",
  },
  {
    id: "G-03",
    title: "Price benchmarks and the income floor.",
    status: "IN BUILD — LEDGER-ANCHORED",
    body: "No maintained open-source benchmark exists. Source data comes from ICO and CEPEA; every benchmark snapshot is published through the Trillian ledger so the floor price we quote is tamper-evident, not self-declared.",
  },
  {
    id: "G-04",
    title: "Turnkey coffee blockchain traceability.",
    status: "REJECTED — COMPOSED INSTEAD",
    body: "Dozens of demo repos, none production-grade. The Trust primitive is better served by farmOS records, ODK field capture, and Trillian anchoring than by any blockchain-specific repo. We verify with Merkle proofs, not with marketing.",
  },
];

function GapsSection() {
  return (
    <section className="border-t border-[var(--hairline)]" aria-label="Gaps we build ourselves">
      <div className="mx-auto max-w-[1296px] px-4 py-20 md:px-8 md:py-28">
        <KickerHeader
          kicker="VERIFICATION REGISTER — GAPS"
          statement={<WordReveal text="Gaps we build ourselves." />}
          deck="Where no maintained open-source project exists, the register says so — and says what we are doing about it."
        />
        <ul className="mt-12">
          {GAPS.map((g) => (
            <motion.li
              key={g.id}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 0.7, ease: EASE }}
              className="grid gap-3 border-b border-[var(--hairline)] py-6 md:grid-cols-[80px_1fr_220px] md:gap-8"
            >
              <span className="font-mono text-xs tracking-[0.14em] text-slate">{g.id}</span>
              <div>
                <h3 className="font-display text-xl md:text-2xl font-semibold text-ink">{g.title}</h3>
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ink">{g.body}</p>
              </div>
              <span className="self-start font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--status-review)] md:justify-self-end">
                {g.status}
              </span>
            </motion.li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* License doctrine                                                    */
/* ------------------------------------------------------------------ */

const DOCTRINE = [
  {
    license: "MIT / APACHE-2.0",
    rule: "Adopt outright. Embed, fork, ship. Attribution preserved in NOTICES; patents covered under Apache-2.0.",
  },
  {
    license: "LGPL-3.0",
    rule: "Module-safe. Integrated as a separate, replaceable module; the library itself is never modified inside a closed build.",
  },
  {
    license: "GPL-2.0 / GPL-3.0",
    rule: "SaaS isolation. Runs server-side or internally; never distributed inside a closed binary. Any fork we do distribute stays open under the same license.",
  },
  {
    license: "AGPL-3.0 / DUAL",
    rule: "SaaS copyleft. Isolated behind its own service boundary, or the corresponding source is published. Where isolation is impractical (HumHub), the commercial license is bought.",
  },
  {
    license: "DESKTOP APPS — ARTISAN, BREWTARGET",
    rule: "File-format integration, not linking. We parse .alog roast profiles and batch records as documents; the desktop binaries are never linked into Auctum code.",
  },
];

function LicenseDoctrine() {
  return (
    <section className="border-t border-[var(--hairline)] bg-[var(--parchment-deep)]" aria-label="License doctrine">
      <div className="mx-auto max-w-[1296px] px-4 py-20 md:px-8 md:py-28">
        <p className="kicker">LEDGER REGISTER — LICENSE DOCTRINE</p>
        <hr className="rule mt-4 mb-8" />
        <h2 className="statement text-3xl md:text-4xl text-ink">
          <WordReveal text="Every license is a term of trade. We read them." />
        </h2>

        <div className="mt-12 rounded-[2px] border border-[var(--hairline)] bg-[var(--parchment)] p-1.5">
          <div className="rounded-[2px] border border-[var(--hairline)] px-5 py-6 md:px-8 md:py-8">
            <ul>
              {DOCTRINE.map((d) => (
                <li
                  key={d.license}
                  className="grid gap-2 border-b border-[var(--hairline)] py-4 last:border-b-0 md:grid-cols-[280px_1fr] md:gap-8"
                >
                  <span
                    className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em]"
                    style={{ color: LICENSE_TONE_COLOR[licenseTone(d.license)] }}
                  >
                    {d.license}
                  </span>
                  <span className="text-sm leading-relaxed text-ink">{d.rule}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-6 space-y-1">
          <p className="font-mono text-[10px] tracking-[0.08em] text-slate">
            ¹ Star counts and licenses verified via the GitHub API, 2026-10.
          </p>
          <p className="font-mono text-[10px] tracking-[0.08em] text-slate">
            ² Medusa's enterprise-licensed directories are excluded from any Auctum build; only the MIT core is used.
          </p>
          <p className="font-mono text-[10px] tracking-[0.08em] text-slate">
            ³ Open Food Facts data is ODbL share-alike: derived databases are published back, not enclosed.
          </p>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* CTA                                                                 */
/* ------------------------------------------------------------------ */

function StackCta() {
  return (
    <section className="border-t border-[var(--hairline)]" aria-label="Continue">
      <div className="mx-auto flex max-w-[1296px] flex-col items-start gap-8 px-4 py-20 md:flex-row md:items-center md:justify-between md:px-8 md:py-28">
        <div>
          <p className="kicker">CONTINUE THE FOLIO</p>
          <hr className="rule mt-4 mb-6 w-24" />
          <h2 className="statement text-3xl md:text-5xl text-ink">
            <WordReveal text="The ledger is only as good as its proofs." />
          </h2>
        </div>
        <div className="flex flex-wrap gap-4">
          <GhostButton to="/trust">READ THE TRUST LEDGER</GhostButton>
          <GhostButton to="/doors">THE FOUR DOORS</GhostButton>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function Stack() {
  const [integrations, setIntegrations] = useState<Integration[]>(FALLBACK_INTEGRATIONS);

  useEffect(() => {
    document.title = "The Open Stack — Auctum";
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchIntegrations().then((rows) => {
      if (!cancelled && rows.length) setIntegrations(rows);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const sorted = [...integrations].sort((a, b) => a.rank - b.rank);

  return (
    <>
      {/* Header — kicker + hairline + Fraunces statement + italic deck */}
      <section className="relative" aria-label="The Open Stack">
        <FolioMark folio="12" section="THE OPEN STACK" />
        <div className="mx-auto max-w-[1296px] px-4 pt-24 pb-20 md:px-8 md:pt-36 md:pb-28">
          <KickerHeader
            kicker="FOLIO 12 — THE OPEN STACK"
            statement={
              <h1 className="statement text-5xl md:text-7xl text-ink">
                <WordReveal text="Standing on public work." />
              </h1>
            }
            deck="Every primitive below names the open-source project it is built with — license, stars, and where the risk sits. Numbers before adjectives."
          />
          <p className="caption mt-10">
            15 REPOS · 5 STACKS · LICENSES VERIFIED 2026-10 · FALLBACK-PROOF
          </p>
        </div>
      </section>

      {/* Five stack chapters — ledger-flow diagrams */}
      <div role="region" aria-label="Stack chapters">
        {CHAPTERS.map((c) => (
          <StackChapter
            key={c.stackId}
            stackId={c.stackId}
            index={c.index}
            deck={c.deck}
            nodes={c.nodes}
            integrations={integrations}
          />
        ))}
      </div>

      {/* Repo ledger — all 15 repos as receipt-style cards */}
      <section className="border-t border-[var(--hairline)]" aria-label="Repo ledger">
        <div className="mx-auto max-w-[1296px] px-4 py-20 md:px-8 md:py-28">
          <KickerHeader
            kicker="THE REPO LEDGER"
            statement={<WordReveal text="Fifteen entries, ranked and receipted." />}
            deck="Rank, stars, license, the primitive it powers, the concrete integration, and the risk — in that order, for every entry."
          />
          <div className="mt-12 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {sorted.map((i) => (
              <RepoCard key={i.slug} integration={i} />
            ))}
          </div>
        </div>
      </section>

      <GapsSection />
      <LicenseDoctrine />
      <StackCta />
    </>
  );
}
