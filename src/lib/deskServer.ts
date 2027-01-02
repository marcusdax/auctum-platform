/**
 * The one way a desk talks to the desk server.
 *
 * 1. Calculations that need no stored data run here, on the device, from the shared rules in @auctum/domain.
 * 2. Everything else goes to the server. auctum.coffee doesn't run the desk server yet, so those calls get
 *    a 404, a 405 or the site's own web page back. Each becomes one plain "not connected" problem with a
 *    code, a reason and a remedy. A desk never has to guess, crash or fill the gap with made-up numbers.
 */
import {
  buildCollectorReceipt,
  computeSolubleCoffeeMassBalance,
  computeTimesFmOfferForecast,
  evaluateFloorSettlement,
  evaluateGreenGradeScan,
  reconcileDocumentValues,
  validatePlotPolygonTopology,
} from "../../packages/domain/src/index.ts";
import { redactForAiEgress } from "../../supabase/functions/_shared/pii-redact.ts";

export const NOT_CONNECTED_CODE = "DESK_SERVER_NOT_CONNECTED";
export const NOT_CONNECTED_TEXT =
  "This step needs the desk server, which isn't connected on this site yet. Nothing was saved, sent or calculated.";

export interface DeskProblem {
  code: string;
  detail: string;
  remedy: string;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const notConnected = () =>
  json(
    {
      code: NOT_CONNECTED_CODE,
      error: NOT_CONNECTED_TEXT,
      detail: NOT_CONNECTED_TEXT,
      reason: NOT_CONNECTED_TEXT,
      remedy: "Use the parts of this desk that run on your device, or write to the registry to ask for this step.",
    },
    503,
  );

/* eslint-disable @typescript-eslint/no-explicit-any -- request bodies arrive as JSON, exactly as on the server */
const ON_DEVICE: Record<string, (b: any) => unknown> = {
  "/api/steward/validate-polygon": (b) => {
    const r = validatePlotPolygonTopology(b.coords ?? [], b.existingPolygons ?? []);
    return { plotCode: b.plotCode || "NEW-PLOT", ...r, eudrCutoffBaseline: "2020-12-31", appealReady: r.valid };
  },
  "/api/steward/floor-eval": (b) => evaluateFloorSettlement(b),
  "/api/steward/forecast": (b) => computeTimesFmOfferForecast(b),
  "/api/steward/soluble-balance": (b) => computeSolubleCoffeeMassBalance(b),
  "/api/steward/document-check": ({ documentText, ...b }) =>
    reconcileDocumentValues({ ...b, shielded: redactForAiEgress(String(documentText ?? ""), { preserveRoughPriceBand: false }) }),
  "/api/collector/zalo-receipt": ({ voiceTranscript, ...b }) =>
    buildCollectorReceipt({ ...b, shielded: redactForAiEgress(String(voiceTranscript ?? "")) }),
  "/api/collector/green-grade": (b) => evaluateGreenGradeScan(b),
};
/* eslint-enable @typescript-eslint/no-explicit-any */

export const runsOnDevice = (path: string): boolean => path in ON_DEVICE;

export async function deskFetch(path: string, init?: RequestInit): Promise<Response> {
  const local = ON_DEVICE[path];
  if (local) {
    try {
      return json(local(JSON.parse(String(init?.body ?? "{}"))));
    } catch (e) {
      const reason = e instanceof Error ? e.message : "These inputs could not be read.";
      return json({ code: "INPUT_INVALID", error: reason, detail: reason, reason, remedy: "Check the numbers and try again." }, 422);
    }
  }
  const res = await fetch(path, init);
  if (res.status === 405 || res.status === 501) return notConnected();
  const type = res.headers.get("content-type") ?? "";
  if (type.includes("text/html")) return notConnected();
  if (res.status === 404) {
    const body = await res.clone().json().catch(() => null);
    // The desk server explains its own 404s with a code. The live site's worker only says "not found".
    if (!body || !body.code) return notConnected();
  }
  return res;
}

let known: Promise<boolean> | null = null;
/** True when this site runs the desk server. Asked once per visit. */
export function deskServerConnected(): Promise<boolean> {
  known ??= deskFetch("/api/health").then((r) => r.ok, () => false);
  return known;
}

/** Reads a reply as JSON, or as the problem that explains why there is none. */
export async function readDesk<T>(res: Response): Promise<{ data: T; problem: null } | { data: null; problem: DeskProblem }> {
  const body = (await res.json().catch(() => null)) as (T & Partial<DeskProblem> & { error?: string; reason?: string }) | null;
  if (res.ok && body) return { data: body, problem: null };
  return {
    data: null,
    problem: {
      code: body?.code || `HTTP_${res.status}`,
      detail: body?.detail || body?.reason || body?.error || "The desk server sent a reply that couldn't be read.",
      remedy: body?.remedy || "Try again in a minute.",
    },
  };
}
