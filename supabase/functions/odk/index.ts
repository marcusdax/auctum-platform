// odk — an OpenRosa server for real ODK Collect phones (getodk/collect interop).
//
// In ODK Collect: Settings → Project → Server → URL
//     https://<project>.supabase.co/functions/v1/odk/<device token>
// (the token comes from Harvest Log → ODK Form → "Connect ODK Collect"; only its hash is stored).
//
//   GET  …/formList                OpenRosa form list (the account's forms + the shared built-ins)
//   GET  …/forms/<form_id>.xml     the XForm, with the plot list filled from the account's plots
//   HEAD …/submission              OpenRosa pre-flight (204 + accepted size)
//   POST …/submission              multipart: xml_submission_file + photos → form_submissions
//                                  (idempotent on the instanceID Collect generates; photos go to
//                                  the private field-photos bucket under the account's folder)
import { XMLParser } from "npm:fast-xml-parser@4.5.0";
import { admin } from "../_shared/billing.ts";
import { formHash, formListXml, toXForm, type XRow } from "../_shared/xform.ts";

const OR_HEADERS = { "X-OpenRosa-Version": "1.0", "X-OpenRosa-Accept-Content-Length": "10485760", "Content-Type": "text/xml; charset=utf-8" };
const reply = (status: number, message: string) =>
  new Response(`<OpenRosaResponse xmlns="http://openrosa.org/http/response"><message nature="${status < 300 ? "submit_success" : "error"}">${message.replace(/[<&]/g, "")}</message></OpenRosaResponse>`, { status, headers: OR_HEADERS });

type Db = ReturnType<typeof admin>;

async function latestForms(db: Db, account: string) {
  const { data } = await db.from("form_definitions").select("form_id,version,title,survey,account_id").eq("published", true).or(`account_id.is.null,account_id.eq.${account}`);
  const best = new Map<string, { form_id: string; version: number; title: string; survey: XRow[]; mine: boolean }>();
  for (const f of data ?? []) {
    const mine = f.account_id === account;
    const cur = best.get(f.form_id);
    // the account's own versions win over the shared built-ins; within a source the latest version wins
    if (!cur || (mine && !cur.mine) || (mine === cur.mine && f.version > cur.version)) best.set(f.form_id, { ...f, mine });
  }
  return [...best.values()];
}

async function withPlots(db: Db, account: string, survey: XRow[]): Promise<XRow[]> {
  const { data: acct } = await db.from("accounts").select("profile_id").eq("user_id", account).maybeSingle();
  let { data: plots } = await db.from("plots").select("id,name,variety").eq("owner_id", acct?.profile_id ?? "00000000-0000-0000-0000-000000000000");
  if (!plots?.length) ({ data: plots } = await db.from("plots").select("id,name,variety").limit(200));
  return survey.map((r) => (r.name === "plot" ? { ...r, choices: (plots ?? []).map((p) => ({ value: p.id, label: p.variety ? `${p.name} · ${p.variety}` : p.name })) } : r));
}

/** XML submission → the same JSON shape the web form submits (repeats become arrays). */
function toData(root: Record<string, unknown>, survey: XRow[]): Record<string, unknown> {
  const repeats = new Set(survey.filter((r) => r.type === "begin_repeat").map((r) => r.name));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(root)) {
    if (k === "meta" || k.startsWith("@_")) continue;
    if (repeats.has(k)) {
      out[k] = (Array.isArray(v) ? v : [v]).map((inst) => Object.fromEntries(Object.entries(inst as Record<string, unknown>).map(([a, b]) => [a, b == null ? "" : String(b)])));
    } else out[k] = v == null || typeof v === "object" ? "" : String(v);
  }
  return out;
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const m = url.pathname.match(/\/odk\/([0-9a-f]{48})(\/.*)?$/);
  if (!m) return reply(404, "Unknown server URL — copy it again from Harvest Log → ODK Form.");
  const db = admin();
  const { data: account } = await db.rpc("odk_account", { p_token: m[1] });
  if (!account) return reply(401, "This device token was revoked or never existed.");
  const route = m[2] ?? "/";
  const base = `${url.origin}${url.pathname.slice(0, url.pathname.indexOf(m[1]) + m[1].length)}`;

  if (req.method === "GET" && route === "/formList") {
    const forms = await latestForms(db, account);
    const list = [];
    for (const f of forms) {
      const xml = toXForm(f.form_id, f.version, f.title, await withPlots(db, account, f.survey));
      list.push({ formId: f.form_id, name: f.title, version: f.version, hash: await formHash(xml), downloadUrl: `${base}/forms/${f.form_id}.xml` });
    }
    return new Response(formListXml(list), { headers: OR_HEADERS });
  }

  const fm = route.match(/^\/forms\/([a-z][a-z0-9_]*)\.xml$/);
  if (req.method === "GET" && fm) {
    const f = (await latestForms(db, account)).find((x) => x.form_id === fm[1]);
    if (!f) return reply(404, "No such form.");
    return new Response(toXForm(f.form_id, f.version, f.title, await withPlots(db, account, f.survey)), { headers: OR_HEADERS });
  }

  if (route === "/submission" && req.method === "HEAD") return new Response(null, { status: 204, headers: OR_HEADERS });
  if (route === "/submission" && req.method === "POST") {
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return reply(400, "Expected multipart/form-data.");
    }
    const xmlFile = form.get("xml_submission_file");
    if (!(xmlFile instanceof File)) return reply(400, "Missing xml_submission_file.");
    const parsed = new XMLParser({ ignoreAttributes: false, parseTagValue: false, isArray: () => false }).parse(await xmlFile.text());
    const rootName = Object.keys(parsed).find((k) => !k.startsWith("?"))!;
    const root = parsed[rootName] as Record<string, unknown>;
    const formId = String(root["@_id"] ?? "");
    const version = Number(root["@_version"] ?? 0);
    const instanceId = String((root.meta as Record<string, unknown> | undefined)?.instanceID ?? "");
    const { data: def } = await db.from("form_definitions").select("survey").eq("form_id", formId).eq("version", version).or(`account_id.is.null,account_id.eq.${account}`).limit(1).maybeSingle();
    if (!def) return reply(400, `Form ${formId} version ${version} is not on this server — get blank forms again.`);
    // repeats: fast-xml-parser returns one object or an array; normalise every repeat to an array
    const multi = new XMLParser({ ignoreAttributes: false, parseTagValue: false, isArray: (_n, jpath) => (def.survey as XRow[]).some((r) => r.type === "begin_repeat" && jpath === `${rootName}.${r.name}`) }).parse(await xmlFile.text());
    const data = toData(multi[rootName], def.survey as XRow[]);

    const media: { field: string; path: string; type: string; bytes: number }[] = [];
    for (const [name, v] of form.entries()) {
      if (name === "xml_submission_file" || !(v instanceof File)) continue;
      if (!/^image\/(jpeg|png|webp)$/.test(v.type) || v.size > 5_242_880) continue;
      const path = `${account}/${instanceId.replace(/[^\w-]/g, "")}/${v.name.replace(/[^\w.-]/g, "_")}`;
      const { error } = await db.storage.from("field-photos").upload(path, v, { contentType: v.type, upsert: true });
      if (error) continue;
      const field = Object.entries(data).find(([, val]) => val === v.name)?.[0] ?? "";
      if (field) data[field] = path;
      media.push({ field, path, type: v.type, bytes: v.size });
    }
    const { data: res, error } = await db.rpc("submit_form_for", { p_account: account, p_form_id: formId, p_version: version, p_instance: instanceId, p_data: data, p_media: media, p_source: "odk_collect" });
    if (error) return reply(400, error.message);
    return reply(res.duplicate ? 202 : 201, res.duplicate ? "Already received — nothing duplicated." : "Received by AUCTUM.");
  }

  return reply(404, "Unknown route.");
});
