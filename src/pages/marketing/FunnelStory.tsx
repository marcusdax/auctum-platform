import GhostButton from "@/components/GhostButton";
import { FUNNEL_STAGES, PERSONA_TOOLS, STAGE_LABEL, type FunnelStage } from "@/lib/funnel";
import { signupHref } from "@/lib/gate";

/**
 * Public marketing page for the sales funnel (Phase 2, decision 7). Informative only:
 * no links into the app; one sign-up CTA. The in-app board stays at /app/funnel.
 */
const STAGE_WHAT: Record<FunnelStage, string> = {
  attract: "People find you — a first visit, a search result, a post about a lot.",
  capture: "They leave a way to stay in touch: an email, a table-QR sign-up, a buyer enquiry.",
  nurture: "You stay useful: harvest updates, new roasts, menu news to the people who asked for it.",
  convert: "Interest becomes a purchase — an order, a quote, a first card at the till.",
  retain: "A first purchase becomes a habit: loyalty cards, standing orders, buying cycles.",
  referral: "Regulars bring friends, and the referral is recorded and credited.",
};

const PERSONA_NAME = { farmer: "Farmer", roaster: "Roaster / Distiller", shop: "Shop / Bar" } as const;

export default function FunnelStory() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-16 md:py-24">
      <p className="kicker text-oxblood">SALES FUNNEL</p>
      <hr className="rule mt-4" />
      <h1 className="statement mt-8 text-[40px] leading-tight text-ink md:text-[56px]">Six stages, one ledger.</h1>
      <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink">
        Every coffee business runs the same loop: attract, capture, nurture, convert, retain, referral. Auctum counts each
        stage from your own records — not from estimates — and puts the tool that moves it next to the number.
      </p>

      <ol className="mt-14 grid gap-px border border-[var(--hairline)] bg-[var(--hairline)] md:grid-cols-2">
        {FUNNEL_STAGES.map((stage, i) => (
          <li key={stage} className="bg-[var(--parchment)] p-6">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-oxblood">
              {String(i + 1).padStart(2, "0")} · {STAGE_LABEL[stage]}
            </p>
            <p className="mt-3 text-ink">{STAGE_WHAT[stage]}</p>
            <ul className="mt-4 space-y-2 text-sm">
              {(Object.keys(PERSONA_NAME) as (keyof typeof PERSONA_NAME)[]).flatMap((p) =>
                (PERSONA_TOOLS[p] ?? [])
                  .filter((t) => t.stage === stage)
                  .map((t) => (
                    <li key={`${p}-${t.title}`}>
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{PERSONA_NAME[p]}</span>{" "}
                      <span className="text-ink">{t.title}</span> <span className="text-slate">— {t.detail}</span>
                    </li>
                  )),
              )}
            </ul>
          </li>
        ))}
      </ol>

      <section className="mt-14 max-w-2xl">
        <h2 className="statement text-2xl text-ink">How the board works</h2>
        <p className="mt-3 text-ink">
          Once you're a member, the funnel board reads your CRM stages, subscribers, campaign opens, loyalty cards and
          referral events, shows the step-to-step rate, and points at your weakest stage. The board and referral stage
          are free; capture and nurture tools come with paid plans (see Pricing).
        </p>
      </section>

      <div className="mt-14">
        <GhostButton to={signupHref()}>START FREE →</GhostButton>
      </div>
    </div>
  );
}
