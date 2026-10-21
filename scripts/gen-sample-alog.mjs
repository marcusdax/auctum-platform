// Generates public/samples/r23-cold-front-honey-sample.alog — a SYNTHETIC
// Artisan-format profile (Python-literal, like Artisan's own .alog) used to
// demonstrate the importer. It is labelled as a sample inside the file.
import { writeFileSync } from "node:fs";
const N = 273; // 2 s sampling → 544 s
const timex = [], et = [], bt = [];
const smooth = (a, b, t) => a + (b - a) * (t * t * (3 - 2 * t));
for (let i = 0; i < N; i++) {
  const t = i * 2;
  timex.push(t);
  let b;
  if (t <= 76) b = smooth(198, 92, t / 76);
  else if (t <= 270) b = smooth(92, 150, (t - 76) / 194);
  else if (t <= 452) b = smooth(150, 196, (t - 270) / 182);
  else b = smooth(196, 205.5, (t - 452) / 92);
  const e = t <= 60 ? smooth(232, 214, t / 60) : smooth(214, 238, Math.min(1, (t - 60) / 484));
  bt.push(Math.round(b * 10) / 10);
  et.push(Math.round(e * 10) / 10);
}
const idx = (s) => Math.round(s / 2);
const py = (v) => Array.isArray(v) ? `[${v.map(py).join(", ")}]` : typeof v === "string" ? `u'${v.replace(/'/g, "\'")}'` : typeof v === "number" ? (Number.isInteger(v) ? `${v}.0` : String(v)) : v === true ? "True" : v === false ? "False" : "None";
const ti = [0, idx(270), idx(452), 0, 0, 0, idx(544), 0];
const fields = [
  ["version", "2.10.6"], ["mode", "C"], ["title", "SAMPLE — R-23 Cold-Front Honey (synthetic test profile)"],
  ["beans", "LOT 26-014 Fine Robusta, Đắk Lắk"], ["roastdate", "Sat Oct 18 2026"], ["roastertype", "Sample generator"],
  ["weight", [1000.0, 838.0, "g"]], ["timex", timex], ["temp1", et], ["temp2", bt],
];
let s = "{" + fields.map(([k, v]) => `'${k}': ${py(v)}`).join(", ") + `, 'timeindex': [${ti.join(", ")}], 'specialevents': [], 'flavors': [], 'roastingnotes': u'Synthetic profile for importer demonstration.'}`;
writeFileSync("public/samples/r23-cold-front-honey-sample.alog", s);
console.log("bytes", s.length);
