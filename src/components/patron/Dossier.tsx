/** The provenance dossier: what a Patron may see of one commission, filling in as the lot moves. Stage and time only for milestones; the protocol is shown by name, version, tier and hash, never its dials. */
import { timeline, type PatronDossier } from "@/lib/patron";
import { STAGE_LABEL } from "@/lib/lotRequests";
import { cupperFee } from "@/lib/lotRequests";

const mono = "font-mono text-[10px] uppercase tracking-[0.14em]";
const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }) : "");

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 border-t border-[var(--hairline)] py-3 sm:grid-cols-[160px_1fr]">
      <dt className={`${mono} text-slate`}>{label}</dt>
      <dd className="text-sm text-ink">{children}</dd>
    </div>
  );
}
const pending = (t: string) => <span className="text-slate">{t}</span>;

export function MilestoneStrip({ d, accent }: { d: Pick<PatronDossier, "stage" | "milestones">; accent: string }) {
  const steps = timeline(d);
  return (
    <ol className="grid grid-cols-4 gap-px border border-[var(--hairline)] bg-[var(--hairline)] sm:grid-cols-8" aria-label="Commission milestones">
      {steps.map((s) => (
        <li
          key={s.stage}
          className="bg-[var(--parchment)] px-1.5 py-2 text-center font-mono text-[8px] uppercase leading-tight tracking-[0.08em]"
          style={{ color: s.at ? accent : "var(--slate)", fontWeight: s.current ? 600 : 400, boxShadow: s.current ? `inset 0 -2px 0 ${accent}` : undefined }}
          aria-current={s.current ? "step" : undefined}
        >
          {s.label}
          <span className="mt-0.5 block text-[8px] normal-case tracking-normal text-slate">{s.at ? when(s.at) : "·"}</span>
        </li>
      ))}
    </ol>
  );
}

export default function DossierView({ d, accent }: { d: PatronDossier; accent: string }) {
  const results = d.cupping?.results ?? [];
  const st = d.cupping?.state;
  return (
    <section aria-label="Provenance dossier" data-testid="dossier">
      <p className={`${mono} text-slate`}>PROVENANCE DOSSIER · {d.tier} · {d.kg} KG · {d.delivery === "green" ? "GREEN" : "ROASTED"}</p>
      <div className="mt-3"><MilestoneStrip d={d} accent={accent} /></div>
      <dl className="mt-3">
        <Row label="Release">
          <span style={{ color: accent }}>{d.release.status}</span>
          {!d.release.fundingLive && <span className="ml-2 text-slate">Funding is coming soon, so nothing has been charged.</span>}
        </Row>
        <Row label="Farm">{d.farm ?? pending("Named when a roaster takes the commission and requests a farm.")}</Row>
        <Row label="Roaster of record">{d.roaster ?? pending("Named when a roaster takes the commission.")}</Row>
        <Row label="Protocol">
          {d.protocol ? (
            <>
              {d.protocol.name ?? "Protocol"} · version {d.protocol.version} · {d.protocol.tier}
              {d.protocol.hash && <span className="mt-1 block break-all font-mono text-[10px] text-slate">SHA-256 {d.protocol.hash}</span>}
              <span className="mt-1 block text-slate">The version is fixed by its hash. The settings stay with the roaster.</span>
            </>
          ) : pending("Fixed when the roaster chooses a protocol version.")}
        </Row>
        <Row label="Lab slot">{d.labSlot ? `${when(d.labSlot.startsOn)} to ${when(d.labSlot.endsOn)}` : pending("Booked when the farm accepts.")}</Row>
        <Row label="Cupping">
          {!d.cupping ? pending("Opens when the lot reaches QC cupping.") : (
            <>
              {st && <span>Round {st.round}: {st.approved} of {st.need} approvals{st.passed ? ", passed" : st.failed ? `, ${st.failed} below the pass mark` : ""}.</span>}
              {results.length > 0 && (
                <ul className="mt-1 space-y-0.5">
                  {results.map((r, i) => (
                    <li key={i} className="font-mono text-[11px]">ROUND {r.round} · {r.credential === "CUPPER_PANEL" ? "PANEL" : "TIER 2"} · {r.score} · {r.approved ? "APPROVED" : "BELOW PASS"} · {when(r.at)}</li>
                  ))}
                </ul>
              )}
              {results.length === 0 && <span className="text-slate"> No score recorded yet.</span>}
              <span className="mt-1 block text-slate">
                {d.namedCuppers > 0 ? `Scored by the ${d.namedCuppers} cuppers you named, independent of the farm and the roaster.` : "Scored by independent, credentialed cuppers."}{" "}
                Cupper fee ${cupperFee(d.tier).total}, paid by the roaster.
              </span>
            </>
          )}
        </Row>
        <Row label="Roast target">{d.roastTarget ?? pending("Set by the roaster.")}</Row>
        <Row label="Roast recipe">
          {d.roastRecipe ? <><span className="whitespace-pre-wrap">{d.roastRecipe}</span><span className="mt-1 block text-slate">Published by the roaster {when(d.recipePublishedAt)}.</span></> : pending(d.delivery === "green" ? "Not applicable: you take the coffee green." : "Published by the roaster, usually once roasting begins.")}
        </Row>
        <Row label="Brief"><span className="whitespace-pre-wrap">{d.brief}</span></Row>
        {d.stage && <Row label="Stage">{STAGE_LABEL[d.stage]}</Row>}
      </dl>
    </section>
  );
}
