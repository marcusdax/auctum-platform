/**
 * Persona studio cards, drawn on the device. Every card here is set from real records (a submitted score, a
 * commission, the member's own name) on flat color: the renderers take no image input, so nothing generated
 * can sit behind or beside a score. The only picture is a QR code to a real AUCTUM.COFFEE page.
 */
import QRCode from "qrcode";
import { BRAND_LINE } from "@/lib/brand";

export type CardPalette = { ground: string; ink: string; rule: string; muted: string };

export const PALETTES: Record<"cupper" | "patron", CardPalette> = {
  cupper: { ground: "#f4efe6", ink: "#1f1a16", rule: "#b4532a", muted: "#6b625a" },
  patron: { ground: "#16120f", ink: "#efe6d4", rule: "#b8975a", muted: "#a39684" },
};

export interface ScoreCardInput {
  name: string;
  credential: string;
  lot: string;
  total: number;
  attributes: [string, number | null][];
  date: string;
  link: string;
}

export interface InviteCardInput { host: string; session: string; when: string; where: string; protocol: string; link: string }

export interface ProvenanceCardInput {
  patron: string;
  tier: string;
  kg: number;
  delivery: string;
  roaster: string | null;
  farm: string | null;
  status: string;
  protocol: string | null;
  cupping: string | null;
  date: string;
  link: string;
}

const MONO = "ui-monospace, Menlo, monospace";
const SERIF = "Georgia, 'Times New Roman', serif";

function canvas(w: number, h: number, p: CardPalette) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (!g) throw new Error("This browser cannot draw the card. Try another browser.");
  g.fillStyle = p.ground;
  g.fillRect(0, 0, w, h);
  return { c, g };
}

function img(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error("The QR code could not be drawn."));
    i.src = src;
  });
}

async function qr(g: CanvasRenderingContext2D, link: string, x: number, y: number, size: number, p: CardPalette) {
  const q = await img(await QRCode.toDataURL(link, { errorCorrectionLevel: "Q", margin: 1, width: size, color: { dark: p.ground === "#16120f" ? "#16120f" : p.ink, light: "#ffffff" } }));
  g.drawImage(q, x, y, size, size);
}

function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, font: string, color: string, max?: number) {
  g.font = font;
  g.fillStyle = color;
  let t = s;
  if (max) while (t.length > 1 && g.measureText(t).width > max) t = t.slice(0, -2) + "…";
  g.fillText(t, x, y);
}

function rule(g: CanvasRenderingContext2D, x: number, y: number, w: number, color: string, h = 3) {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
}

const blob = (c: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("The card could not be exported."))), "image/png"));

/** 1080 × 1350: a submitted score, with every attribute the cupper entered. */
export async function renderScoreCard(s: ScoreCardInput, p: CardPalette = PALETTES.cupper): Promise<Blob> {
  const W = 1080, H = 1350, pad = 84;
  const { c, g } = canvas(W, H, p);
  text(g, s.credential, pad, pad + 10, `500 26px ${MONO}`, p.rule);
  text(g, s.name, pad, pad + 90, `400 64px ${SERIF}`, p.ink, W - pad * 2);
  rule(g, pad, pad + 130, W - pad * 2, p.rule);
  text(g, "LOT", pad, pad + 200, `500 22px ${MONO}`, p.muted);
  text(g, s.lot, pad, pad + 248, `400 40px ${SERIF}`, p.ink, W - pad * 2);
  text(g, s.total.toFixed(2), pad, pad + 420, `400 150px ${SERIF}`, p.ink);
  text(g, "TOTAL SCORE · AS SUBMITTED", pad, pad + 470, `500 22px ${MONO}`, p.muted);
  let y = pad + 560;
  const colW = (W - pad * 2) / 2;
  s.attributes.forEach(([k, v], i) => {
    const x = pad + (i % 2) * colW;
    if (i > 0 && i % 2 === 0) y += 52;
    text(g, k.toUpperCase(), x, y, `500 22px ${MONO}`, p.muted);
    text(g, v == null ? "—" : v.toFixed(2), x + colW - 150, y, `500 24px ${MONO}`, p.ink);
  });
  text(g, s.date, pad, H - pad - 40, `500 22px ${MONO}`, p.muted);
  text(g, BRAND_LINE, pad, H - pad, `500 22px ${MONO}`, p.muted);
  await qr(g, s.link, W - pad - 180, H - pad - 180, 180, p);
  return blob(c);
}

/** 1080 × 1080: an invitation to a cupping session the member convenes. */
export async function renderInviteCard(s: InviteCardInput, p: CardPalette = PALETTES.cupper): Promise<Blob> {
  const W = 1080, H = 1080, pad = 84;
  const { c, g } = canvas(W, H, p);
  text(g, "YOU ARE INVITED TO THE TABLE", pad, pad + 10, `500 26px ${MONO}`, p.rule);
  text(g, s.session, pad, pad + 110, `400 72px ${SERIF}`, p.ink, W - pad * 2);
  rule(g, pad, pad + 150, W - pad * 2, p.rule);
  const rows: [string, string][] = [["HOSTED BY", s.host], ["WHEN", s.when], ["WHERE", s.where], ["PROTOCOL", s.protocol]];
  rows.forEach(([k, v], i) => {
    text(g, k, pad, pad + 240 + i * 110, `500 22px ${MONO}`, p.muted);
    text(g, v, pad, pad + 285 + i * 110, `400 38px ${SERIF}`, p.ink, W - pad * 2 - 240);
  });
  text(g, BRAND_LINE, pad, H - pad, `500 22px ${MONO}`, p.muted);
  await qr(g, s.link, W - pad - 200, H - pad - 200, 200, p);
  return blob(c);
}

/** 1080 × 1350: the record of one commission, set quietly on a dark ground. */
export async function renderProvenanceCard(s: ProvenanceCardInput, p: CardPalette = PALETTES.patron): Promise<Blob> {
  const W = 1080, H = 1350, pad = 96;
  const { c, g } = canvas(W, H, p);
  g.strokeStyle = p.rule;
  g.lineWidth = 2;
  g.strokeRect(40, 40, W - 80, H - 80);
  text(g, "PRIVATE COMMISSION · PROVENANCE", pad, pad + 20, `500 24px ${MONO}`, p.rule);
  text(g, `Commissioned by ${s.patron}`, pad, pad + 110, `italic 400 48px ${SERIF}`, p.ink, W - pad * 2);
  rule(g, pad, pad + 150, 160, p.rule, 2);
  const rows: [string, string][] = [
    ["LOT", `${s.tier} · ${s.kg} kg · ${s.delivery}`],
    ["ROASTER OF RECORD", s.roaster ?? "Not yet claimed"],
    ["FARM", s.farm ?? "Not yet named"],
    ["PROTOCOL", s.protocol ?? "Not yet recorded"],
    ["INDEPENDENT CUPPING", s.cupping ?? "Not yet scored"],
    ["STATUS", s.status],
  ];
  rows.forEach(([k, v], i) => {
    text(g, k, pad, pad + 250 + i * 120, `500 22px ${MONO}`, p.muted);
    text(g, v, pad, pad + 295 + i * 120, `400 38px ${SERIF}`, p.ink, W - pad * 2 - 40);
  });
  text(g, `RECORDED ${s.date}`, pad, H - pad - 40, `500 22px ${MONO}`, p.muted);
  text(g, BRAND_LINE, pad, H - pad, `500 22px ${MONO}`, p.muted);
  await qr(g, s.link, W - pad - 170, H - pad - 170, 170, p);
  return blob(c);
}

export const monogramOf = (name: string) =>
  name.trim().split(/\s+/).filter(Boolean).slice(0, 3).map((w) => w[0]!.toUpperCase()).join("") || "A";

/** 1050 × 600 (a 3.5 × 2 in card at 300 dpi): monogram and name. */
export async function renderNameCard(name: string, line: string, p: CardPalette = PALETTES.patron): Promise<Blob> {
  const W = 1050, H = 600;
  const { c, g } = canvas(W, H, p);
  g.strokeStyle = p.rule;
  g.lineWidth = 2;
  g.strokeRect(28, 28, W - 56, H - 56);
  g.textAlign = "center";
  text(g, monogramOf(name), W / 2, 250, `400 150px ${SERIF}`, p.rule);
  rule(g, W / 2 - 60, 290, 120, p.rule, 2);
  text(g, name, W / 2, 370, `400 52px ${SERIF}`, p.ink, W - 160);
  text(g, line.toUpperCase(), W / 2, 420, `500 20px ${MONO}`, p.muted, W - 160);
  text(g, BRAND_LINE, W / 2, H - 70, `500 18px ${MONO}`, p.muted);
  return blob(c);
}
