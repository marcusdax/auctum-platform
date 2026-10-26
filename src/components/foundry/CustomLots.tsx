/**
 * Custom-lot pipeline views: the stage strip (roaster Order Pipeline, Market MY ORDERS, Fermentation Lab)
 * and the farmer group-sell board (Market CUSTOM LOT SELLS). Roasters and shops join a group sell through
 * Cooperative Purchase — the sell is an ordinary group_buy listing.
 */
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { FIELD_RECIPES } from "@/lib/menuCards.generated";
import {
  advanceRefusal,
  commitTotals,
  countdown,
  CUSTOM_LOT_STAGES,
  EXAMPLE_CUSTOM_LOTS,
  nextStage,
  qcStatus,
  stageIndex,
  STAGE_ACTOR,
  STAGE_LABEL,
  type CustomLot,
} from "@/lib/customLot";
import { advanceLot, createOffer, type PipelineData } from "@/lib/fermentLab";
import { usePipeline } from "@/lib/usePipeline";
import { Field, FormError, SelectInput, TextInput } from "@/components/primitives/biztools";
import ToolEmpty from "@/components/app/ToolEmpty";
import GuideLink from "@/components/app/GuideLink";

const mono = "font-mono text-[10px] uppercase tracking-[0.14em]";

export function PipelineStrip({ lot, accent, qc }: { lot: Pick<CustomLot, "stage">; accent: string; qc?: "none" | "pass" | "fail" }) {
  const at = stageIndex(lot.stage);
  return (
    <ol className="mt-2 grid grid-cols-7 gap-px border border-[var(--hairline)] bg-[var(--hairline)]" aria-label="Custom lot pipeline">
      {CUSTOM_LOT_STAGES.map((s, i) => (
        <li
          key={s}
          className="bg-[var(--parchment)] px-1 py-1.5 text-center font-mono text-[8px] uppercase leading-tight tracking-[0.08em]"
          style={{ color: i <= at ? accent : "var(--slate)", fontWeight: i === at ? 600 : 400, boxShadow: i === at ? `inset 0 -2px 0 ${accent}` : undefined }}
          aria-current={i === at ? "step" : undefined}
        >
          {STAGE_LABEL[s]}
          {s === "fermentation" && qc && qc !== "none" && (
            <span className="block" style={{ color: qc === "pass" ? accent : "var(--oxblood)" }}>
              QC {qc === "pass" ? "PASS ✓" : "FAIL ✕"}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

/** Live list of custom lots with their stage, QC state and the next move the signed-in party may make. */
export function CustomLotPipeline({ accent, scope = "all" }: { accent: string; scope?: "all" | "mine" }) {
  const { data, reload, userId } = usePipeline();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<{ id: string; msg: string } | null>(null);
  const [roastFor, setRoastFor] = useState<Record<string, string>>({});

  const rows = useMemo(() => {
    if (!data) return [];
    const role = (l: CustomLot): "farmer" | "buyer" | "other" =>
      l.farmer_account_id === userId ? "farmer" : data.myProfile && data.commits.some((c) => c.listing_id === l.listing_id && c.buyer_id === data.myProfile) ? "buyer" : "other";
    // members' own pipeline never shows the example lots (Phase 3 follow-up)
    const lots = data.live && data.lots.length ? data.lots : scope === "mine" ? [] : EXAMPLE_CUSTOM_LOTS;
    return lots
      .map((l) => ({ l, role: l.example ? ("other" as const) : role(l), checks: data.checks.filter((c) => c.custom_lot_id === l.id) }))
      .filter((r) => scope === "all" || r.l.example || r.role !== "other");
  }, [data, userId, scope]);

  const advance = async (l: CustomLot, role: "farmer" | "buyer" | "other", checks: PipelineData["checks"]) => {
    const to = nextStage(l.stage);
    if (!to) return;
    const roast = roastFor[l.id]?.trim() || null;
    const refusal = advanceRefusal({ from: l.stage, to, role, checks, roastVersionId: roast });
    if (refusal) return setErr({ id: l.id, msg: refusal });
    setBusy(l.id);
    setErr(null);
    try {
      await advanceLot(l.id, to, "", roast);
      reload();
    } catch (e) {
      setErr({ id: l.id, msg: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };

  if (!data) return scope === "mine" ? <ToolEmpty loading what="" action="" /> : <p className={`${mono} text-slate`}>READING CUSTOM LOTS…</p>;
  if (scope === "mine" && rows.length === 0)
    return <ToolEmpty what="Custom lots you sell or commit to show here, stage by stage from cherry to cup, each stage a ledger entry." action="Browse custom lot sells" to="/app/market?tab=groupsell" extra={<GuideLink guide="roaster" />} />;
  return (
    <div>
      <p className="caption">
        CUSTOM LOTS — {rows.filter((r) => !r.l.example).length} IN PIPELINE · EVERY STAGE IS A LEDGER LEAF · FERMENTATION CLOSES ONLY ON PASSING QC
      </p>
      <ul className="mt-3 space-y-3">
        {rows.map(({ l, role, checks }) => {
          const to = nextStage(l.stage);
          const canMove = !l.example && to && STAGE_ACTOR[to] === role;
          return (
            <li key={l.id} className="border border-[var(--hairline)] p-3" style={l.example ? { borderStyle: "dashed" } : undefined}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="font-display text-lg text-ink">{l.title}</h4>
                <span className={`${mono} text-slate`}>
                  {l.example ? "EXAMPLE — NOT A LIVE LOT" : `${l.source === "composition" ? "COMMUNITY COMPOSITION" : "CO-OP POOL"} · ${role === "other" ? "VIEWING" : role.toUpperCase()}`}
                </span>
              </div>
              {l.recipe_number && (
                <Link to={`/app/market?tab=community#field-${l.recipe_number}`} className={`${mono} underline`} style={{ color: accent }}>
                  FIELD MANUAL PROCESS {l.recipe_number} — {FIELD_RECIPES.find((r) => r.number === l.recipe_number)?.title ?? "—"} →
                </Link>
              )}
              <PipelineStrip lot={l} accent={accent} qc={qcStatus(checks)} />
              <p className={`mt-2 ${mono} text-slate`}>
                {checks.length} QC CHECK{checks.length === 1 ? "" : "S"} ON FILE · {checks.filter((c) => c.passed).length} PASS
                {l.roast_version_id && ` · ROAST VERSION ${l.roast_version_id.slice(0, 8)}`}
              </p>
              {canMove && to && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {to === "roast_linked" && (
                    <TextInput
                      placeholder="ROAST VERSION ID"
                      value={roastFor[l.id] ?? ""}
                      onChange={(e) => setRoastFor((m) => ({ ...m, [l.id]: e.target.value }))}
                      className="max-w-[260px]"
                      aria-label="Roast version id"
                    />
                  )}
                  <button
                    type="button"
                    disabled={busy === l.id}
                    onClick={() => advance(l, role, checks)}
                    className={`border px-3 py-1.5 ${mono} font-medium disabled:opacity-40`}
                    style={{ borderColor: accent, color: accent }}
                  >
                    MARK {STAGE_LABEL[to]} →
                  </button>
                </div>
              )}
              {err?.id === l.id && (
                <div className="mt-2">
                  <FormError msg={err.msg} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Countdown({ date, label, accent }: { date: string | null; label: string; accent: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!date) return null;
  const c = countdown(date, now);
  return (
    <div>
      <p className={`${mono} text-slate`}>{label} · {date}</p>
      <p className="font-mono text-sm font-semibold" style={{ color: c.past ? "var(--slate)" : accent }}>
        {c.label}
      </p>
    </div>
  );
}

/** Market: farmer group sells for custom experimental lots, with live countdowns and commit totals. */
export function GroupSellBoard({ accent }: { accent: string }) {
  const { data, reload } = usePipeline();
  const { entitlements, user } = useAuth();
  const isFarmer = entitlements.persona === "farmer";
  const [form, setForm] = useState({ title: "", recipe: "1", harvest: "", ready: "", kg: "", minCommit: "", price: "" });
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const sells = useMemo(() => (data?.lots ?? []).filter((l) => l.listing_id && l.harvest_date), [data]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setOk(null);
    const kg = Number(form.kg), minCommit = Number(form.minCommit), price = Number(form.price);
    if (!form.title.trim() || !form.harvest || !form.ready || !(kg > 0) || !(minCommit > 0) || !(price > 0)) {
      return setErr("TITLE, HARVEST DATE, READINESS DATE, KG AVAILABLE, MIN COMMIT AND PRICE ARE ALL REQUIRED.");
    }
    if (form.ready < form.harvest) return setErr("READINESS DATE MUST BE ON OR AFTER HARVEST DATE.");
    if (minCommit > kg) return setErr("MIN COMMIT CANNOT EXCEED KG AVAILABLE.");
    try {
      await createOffer({ title: form.title.trim(), recipe: Number(form.recipe), harvest: form.harvest, ready: form.ready, kg, minCommit, price, source: "coop_pool", composition: null });
      setOk("GROUP SELL OPENED — LISTED IN COOPERATIVE PURCHASE AND WRITTEN TO THE LEDGER ✓");
      setForm({ title: "", recipe: form.recipe, harvest: "", ready: "", kg: "", minCommit: "", price: "" });
      reload();
    } catch (x) {
      setErr((x as Error).message);
    }
  };

  return (
    <section aria-label="Custom lot group sells">
      <h2 className="font-display text-3xl text-ink">Custom lot group sells</h2>
      <p className="mt-2 max-w-2xl text-sm text-slate">
        Farmers open a group sell for a custom experimental lot run to a Field Manual process. Roasters and shops join through Cooperative Purchase; the lot then
        moves through harvest, fermentation (with signed QC checks), drying and milling, shipping and receipt — every stage on the ledger.
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        <Link to="/app/biz?tool=cooperative-purchase" className={`border px-3 py-1.5 ${mono} font-medium`} style={{ borderColor: accent, color: accent }}>
          JOIN AS A ROASTER →
        </Link>
        <Link to="/app/biz?tool=procurement-ledger&tab=co-op-purchase" className={`border px-3 py-1.5 ${mono} font-medium`} style={{ borderColor: accent, color: accent }}>
          JOIN AS A SHOP →
        </Link>
      </div>

      <ul className="mt-6 grid gap-4 md:grid-cols-2">
        {sells.map((l) => {
          const t = commitTotals(l.listing_id, l.kg_available, data?.commits ?? []);
          const r = FIELD_RECIPES.find((x) => x.number === l.recipe_number);
          return (
            <li key={l.id} className="border border-[var(--hairline)] p-4">
              <h3 className="font-display text-xl text-ink">{l.title}</h3>
              {r && (
                <Link to={`/app/market?tab=community#field-${r.number}`} className={`${mono} underline`} style={{ color: accent }}>
                  PROCESS — FIELD MANUAL {r.number} · {r.title} →
                </Link>
              )}
              <div className="mt-3 grid grid-cols-2 gap-3">
                <Countdown date={l.harvest_date} label="HARVEST" accent={accent} />
                <Countdown date={l.ready_date} label="READY" accent={accent} />
              </div>
              <div className={`mt-3 flex justify-between ${mono} text-slate`}>
                <span>
                  {t.committed.toFixed(0)} / {l.kg_available?.toFixed(0) ?? "—"} KG COMMITTED
                </span>
                <span>{t.left != null ? `${t.left.toFixed(0)} KG AVAILABLE` : ""}</span>
              </div>
              <div className="mt-1 h-2 w-full bg-[var(--parchment-deep)]">
                <div className="h-full" style={{ width: `${t.pct}%`, backgroundColor: accent }} />
              </div>
              <PipelineStrip lot={l} accent={accent} qc={qcStatus((data?.checks ?? []).filter((c) => c.custom_lot_id === l.id))} />
            </li>
          );
        })}
        {data && sells.length === 0 && (
          <li>
            <ToolEmpty what={data.live ? "No open group sells yet. Farmers open a custom lot sell from a harvest; roasters and shops commit kilos to it." : "Group sells go live when the custom-lot migration is applied."} action={isFarmer && user ? "Open the first sell" : "Follow farms to hear when one opens"} {...(isFarmer && user ? { onAction: () => { const el = document.querySelector<HTMLElement>("[data-groupsell-form] input"); el?.scrollIntoView({ behavior: "smooth", block: "center" }); el?.focus(); } } : { to: "/app/map" })} extra={<GuideLink guide="farmer" />} />
          </li>
        )}
      </ul>

      {isFarmer && user ? (
        <form data-groupsell-form onSubmit={submit} className="mt-6 grid grid-cols-2 gap-3 border border-[var(--hairline)] p-4">
          <p className={`col-span-2 ${mono} font-medium`} style={{ color: accent }}>
            OPEN A GROUP SELL — CUSTOM EXPERIMENTAL LOT
          </p>
          <Field label="TITLE">
            <TextInput value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="Lactic micro-lot — upper plot" />
          </Field>
          <Field label="FIELD MANUAL PROCESS">
            <SelectInput value={form.recipe} onChange={(e) => setForm((f) => ({ ...f, recipe: e.target.value }))}>
              {FIELD_RECIPES.map((r) => (
                <option key={r.number} value={r.number}>
                  {r.number} · {r.title}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field label="HARVEST DATE">
            <TextInput type="date" value={form.harvest} onChange={(e) => setForm((f) => ({ ...f, harvest: e.target.value }))} />
          </Field>
          <Field label="READINESS DATE">
            <TextInput type="date" value={form.ready} onChange={(e) => setForm((f) => ({ ...f, ready: e.target.value }))} />
          </Field>
          <Field label="KG AVAILABLE">
            <TextInput type="number" min="0" step="1" value={form.kg} onChange={(e) => setForm((f) => ({ ...f, kg: e.target.value }))} />
          </Field>
          <Field label="MIN COMMIT — KG (CYCLE TARGET)">
            <TextInput type="number" min="0" step="1" value={form.minCommit} onChange={(e) => setForm((f) => ({ ...f, minCommit: e.target.value }))} />
          </Field>
          <Field label="PRICE — $/KG">
            <TextInput type="number" min="0" step="0.05" value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))} />
          </Field>
          <div className="col-span-2 flex flex-wrap items-center gap-3">
            <button type="submit" className={`border px-4 py-2 ${mono} font-medium`} style={{ borderColor: accent, color: accent }}>
              OPEN GROUP SELL →
            </button>
            <FormError msg={err} />
            {ok && <span className={`${mono} font-semibold`} style={{ color: accent }}>{ok}</span>}
          </div>
        </form>
      ) : (
        <p className={`mt-6 ${mono} text-slate`}>GROUP SELLS ARE OPENED BY FARMERS — SIGN IN AS A FARMER TO OPEN ONE.</p>
      )}
    </section>
  );
}
