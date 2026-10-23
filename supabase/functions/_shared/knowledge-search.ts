// Knowledge retrieval for the Copartner and the free simple assistant: BM25 over the generated
// chunks, accent-insensitive, with a Vietnamese → English coffee glossary so a farmer's question in
// Vietnamese still finds the (mostly English) expert bank. Pure TypeScript: runs in Deno (Edge
// Functions) and in the Cloudflare Worker. The index is built once per isolate.
import { KNOWLEDGE_CHUNKS } from "./copartner-knowledge.ts";

export type Chunk = (typeof KNOWLEDGE_CHUNKS)[number];

const STOP = new Set(("a an and are as at be by can do does for from has have how i in is it its me my of on or our so that the this to was what when where which who why will with you your " +
  "la va cua co cho toi minh nhu the nao gi khong duoc mot cac nhung voi trong de thi se da dang rat hay nay do khi neu vay").split(" "));

// Vietnamese (accent-folded) → English terms used in the knowledge bank
const GLOSSARY: Record<string, string> = {
  "len men": "fermentation ferment anaerobic", "say": "drying dry dryer", "phoi": "drying sun patio raised beds",
  "gia": "price prices market", "gia ca": "price market", "ban": "sell selling sale buyer", "mua": "buy buyer", "thu hoach": "harvest picking cherry",
  "hai": "picking harvest", "qua chin": "ripe cherry", "qua": "cherry", "vo": "robusta", "ca phe voi": "robusta", "che": "arabica", "ca phe che": "arabica",
  "phan bon": "fertilizer nutrition", "phan": "fertilizer", "sau benh": "pest disease", "benh": "disease rust", "sau": "pest", "ri sat": "leaf rust",
  "tuoi": "irrigation water", "nuoc": "water irrigation", "dat": "soil terroir", "cay giong": "seedling variety", "giong": "variety cultivar",
  "tai canh": "replanting renovation", "ghep": "grafting", "che bien": "processing process", "uot": "washed wet process", "kho": "natural dry process",
  "mat ong": "honey process", "rang": "roast roasting", "bao quan": "storage warehouse", "do am": "moisture humidity", "kho hang": "warehouse storage",
  "xuat khau": "export exporter", "nhap khau": "import", "hop dong": "contract", "chung nhan": "certification certificate", "nguon goc": "origin traceability",
  "truy xuat": "traceability", "phong rung": "deforestation eudr", "rung": "deforestation forest", "ban do": "map geolocation polygon", "lo": "lot",
  "diem": "score cupping", "thu nem": "cupping", "cham diem": "cupping score", "huong vi": "flavor taste", "chat luong": "quality grade",
  "hat": "bean green", "nhan xanh": "green coffee", "tieu chuan": "standard grade", "loi": "defect", "hat loi": "defects", "khoi luong": "weight volume",
  "tan": "tonne", "kg": "kg", "dong": "vnd price", "vay": "loan credit finance", "von": "finance capital", "bao hiem": "insurance hedge", "phong ho": "hedge hedging",
  "thoi tiet": "weather climate", "han han": "drought", "mua mua": "rain season", "khi hau": "climate", "hop tac xa": "cooperative coop", "nhom": "group cooperative",
  "dak lak": "dak lak central highlands", "lam dong": "lam dong da lat", "gia lai": "gia lai central highlands", "tay nguyen": "central highlands",
  "hoc": "learn course lesson", "khoa hoc": "course learn", "ung dung": "app platform", "tai khoan": "account", "dang nhap": "sign in account",
  // plant health and field work
  "vang la": "yellow leaves chlorosis nutrient deficiency nitrogen", "la": "leaf leaves", "rung la": "leaf drop defoliation", "dom la": "leaf spot disease",
  "kho canh": "dieback branch", "thoi re": "root rot", "re": "root roots", "tuyen trung": "nematode", "rep": "mealybug scale insect pest", "rep sap": "mealybug",
  "mot": "borer berry borer", "nam": "fungus fungal disease", "bon phan": "fertilizer fertilization nutrition", "bon": "fertilizer apply", "voi": "lime ph soil acidity",
  "dat chua": "soil acidity ph lime", "che bong": "shade trees agroforestry", "cay che bong": "shade trees agroforestry", "tia canh": "pruning", "cat canh": "pruning",
  "nang suat": "yield productivity", "ra hoa": "flowering bloom", "dau qua": "fruit set", "nuoc tuoi": "irrigation water", "phan huu co": "organic fertilizer compost",
  "u phan": "compost", "thuoc tru sau": "pesticide insecticide", "thuoc": "pesticide chemical", "an toan": "safety",
};

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");
const words = (s: string) => fold(s).split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w));

/** Add English glossary terms for Vietnamese phrases found in the query (1- and 2-word phrases). */
export function expandQuery(q: string): string[] {
  const w = fold(q).split(/[^a-z0-9]+/).filter(Boolean);
  const extra: string[] = [];
  for (let i = 0; i < w.length; i++) {
    const two = i + 1 < w.length ? `${w[i]} ${w[i + 1]}` : "";
    if (two && GLOSSARY[two]) extra.push(...GLOSSARY[two].split(" "));
    else if (GLOSSARY[w[i]]) extra.push(...GLOSSARY[w[i]].split(" "));
  }
  return [...words(q), ...extra];
}

interface Index { docs: { id: number; len: number; tf: Map<string, number> }[]; df: Map<string, number>; avg: number }
let INDEX: Index | null = null;
function index(): Index {
  if (INDEX) return INDEX;
  const df = new Map<string, number>();
  const docs = KNOWLEDGE_CHUNKS.map((c) => {
    const tf = new Map<string, number>();
    const toks = words(`${c.t} ${c.t} ${c.x}`); // heading words count double
    for (const t of toks) tf.set(t, (tf.get(t) ?? 0) + 1);
    for (const t of tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
    return { id: c.id, len: toks.length, tf };
  });
  INDEX = { docs, df, avg: docs.reduce((a, d) => a + d.len, 0) / Math.max(1, docs.length) };
  return INDEX;
}

/**
 * The most relevant chunks for a question, within a character budget. `prefer` boosts sources
 * (e.g. "guide:farmer" for a farmer, "expert" for trade questions).
 */
export function searchKnowledge(query: string, opts: { budget?: number; max?: number; prefer?: string[] } = {}): Chunk[] {
  const { budget = 9000, max = 8, prefer = [] } = opts;
  const q = [...new Set(expandQuery(query))];
  if (!q.length) return [];
  const ix = index();
  const N = ix.docs.length, k1 = 1.4, b = 0.75;
  const scored = ix.docs.map((d) => {
    let s = 0;
    for (const t of q) {
      const f = d.tf.get(t);
      if (!f) continue;
      const n = ix.df.get(t) ?? 0;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      s += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.len) / ix.avg)));
    }
    const c = KNOWLEDGE_CHUNKS[d.id];
    if (s > 0 && prefer.some((p) => c.s === p || c.s.startsWith(p))) s *= 1.35;
    return { c, s };
  }).filter((x) => x.s > 0.8).sort((a, b2) => b2.s - a.s);
  // keep only chunks close to the best match: weak matches mislead small models more than no background
  const top = scored[0]?.s ?? 0;
  const strong = scored.filter((x) => x.s >= top * 0.45);
  const out: Chunk[] = [];
  let used = 0;
  for (const { c } of strong) {
    if (out.length >= max) break;
    if (used + c.x.length > budget && out.length) continue;
    out.push(c);
    used += c.x.length;
  }
  return out;
}

/** The retrieved chunks as one tagged block for the model. */
export function knowledgeBlock(chunks: Chunk[]): string {
  if (!chunks.length) return "";
  return `<knowledge note="Retrieved from the Auctum knowledge bank for this question; figures are as of the 2025–2026 crop and trade years.">\n` +
    chunks.map((c) => `## ${c.t || c.s}\n${c.x}`).join("\n\n") + `\n</knowledge>`;
}
