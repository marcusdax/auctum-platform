import GhostButton from "@/components/GhostButton";
import {
  BOX_MAX_ITEMS,
  BOX_PICKUP_WINDOW_DAYS,
  CIRCLE_QUALIFY_AFTER_INVOICES,
  CIRCLE_REFEREE_DISCOUNT_PCT,
  CIRCLE_REWARD_CENTS,
  CIRCLE_SHARE_DISCLOSURE,
  SWITCH_COOLDOWN_DAYS,
} from "@/lib/circles";
import { signupHref } from "@/lib/gate";

/**
 * Public marketing page for Cupper Pro Circles (Phase 2, decision 7): the social loop.
 * Facts come from src/lib/circles.ts only. No app links; one sign-up CTA.
 */
const usd = (cents: number) => `$${(cents / 100).toFixed(0)}`;

const STEPS: [string, string][] = [
  ["START A CIRCLE", "A café or roaster opens its circle in a few minutes and gets one link and one QR code."],
  ["SHARE IT EVERYWHERE", "Post the link on Instagram, TikTok, your newsletter and your story; print the QR at the bar and on the bag. One link works everywhere."],
  ["REGULARS JOIN AND POST", "Joining is free. Members taste, score and post to the feed, and can attach your circle's QR code to what they share."],
  ["THE MONTHLY HOUSE BOX", `Each month you build a box from your own menu (up to ${BOX_MAX_ITEMS} items). Members pick up with a QR code within ${BOX_PICKUP_WINDOW_DAYS} days, or choose shipping and pay it themselves.`],
  ["YOU EARN CREDIT", `When someone who joined through your link pays for their ${CIRCLE_QUALIFY_AFTER_INVOICES === 2 ? "second" : `${CIRCLE_QUALIFY_AFTER_INVOICES}th`} month of Cupper Pro ($19/month), you get ${usd(CIRCLE_REWARD_CENTS)} of AUCTUM plan credit on your bill — and they get ${CIRCLE_REFEREE_DISCOUNT_PCT}% off their first month.`],
];

export default function CirclesStory() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-16 md:py-24">
      <p className="kicker text-oxblood">CUPPER PRO CIRCLES</p>
      <hr className="rule mt-4" />
      <h1 className="statement mt-8 text-[40px] leading-tight text-ink md:text-[56px]">Your regulars are your best marketing.</h1>
      <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink">
        A circle turns the people who already love your coffee into a community that grows itself on social media. You
        share one link; every member who joins, tastes and posts spreads it further — and the referrals are recorded and
        credited to you.
      </p>

      <ol className="mt-14 space-y-px border border-[var(--hairline)] bg-[var(--hairline)]">
        {STEPS.map(([title, body], i) => (
          <li key={title} className="bg-[var(--parchment)] p-6 md:flex md:gap-8">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-oxblood md:w-56 md:shrink-0">
              {String(i + 1).padStart(2, "0")} · {title}
            </p>
            <p className="mt-2 text-ink md:mt-0">{body}</p>
          </li>
        ))}
      </ol>

      <section className="mt-14 grid gap-8 md:grid-cols-2">
        <div>
          <h2 className="statement text-2xl text-ink">Why it spreads</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-ink">
            <li>One link and one QR — the same on every platform, in store and on the bag.</li>
            <li>Members can attach your circle's QR code to their posts.</li>
            <li>Joining is free, so the share costs your followers nothing to act on.</li>
            <li>Every join through your link is attributed to your circle.</li>
          </ul>
        </div>
        <div>
          <h2 className="statement text-2xl text-ink">The fine print, up front</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-ink">
            <li>Cupper Pro is $19/month, billed by AUCTUM; members can cancel any time.</li>
            <li>Members belong to one home circle and can switch once every {SWITCH_COOLDOWN_DAYS} days.</li>
            <li>Credit is AUCTUM plan credit applied to your bill, not cash.</li>
          </ul>
          <p className="mt-4 border-l-2 border-[var(--oxblood)] pl-3 text-sm text-slate">{CIRCLE_SHARE_DISCLOSURE}</p>
        </div>
      </section>

      <div className="mt-14">
        <GhostButton to={signupHref()}>START YOUR CIRCLE — SIGN UP FREE →</GhostButton>
      </div>
    </div>
  );
}
