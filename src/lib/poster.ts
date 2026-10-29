/**
 * Marketing Studio poster rendering, entirely on the device: a canvas drawn from the member's brand kit and a
 * locally generated QR code. Export downloads the PNG; Share uploads it to space-images and posts it to the Feed.
 */
import QRCode from "qrcode";
import type { Brand } from "@/lib/brandKit";
import { BRAND_LINE } from "@/lib/brand";

export type PosterInput = { brand: Brand; link: string; templateLabel: string; size: { w: number; h: number } };

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("The logo could not be read. Upload a PNG, JPEG or SVG and try again."));
    img.src = src;
  });
}

export async function renderPoster({ brand, link, templateLabel, size }: PosterInput): Promise<Blob> {
  const { w, h } = size;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (!g) throw new Error("This browser cannot draw the poster. Try another browser.");
  const pad = Math.round(w * 0.07);
  g.fillStyle = brand.primary || "#1a4d2e";
  g.fillRect(0, 0, w, h);
  g.fillStyle = brand.accent || "#c4a35a";
  g.fillRect(0, h - Math.round(h * 0.012), w, Math.round(h * 0.012));
  let y = pad;
  if (brand.logo) {
    const logo = await loadImage(brand.logo);
    const box = Math.round(w * 0.18);
    g.fillStyle = "#ffffff";
    g.fillRect(pad, y, box, box);
    const s = Math.min((box - 16) / logo.width, (box - 16) / logo.height);
    g.drawImage(logo, pad + (box - logo.width * s) / 2, y + (box - logo.height * s) / 2, logo.width * s, logo.height * s);
    y += box + Math.round(pad * 0.6);
  }
  g.fillStyle = "#ffffff";
  g.font = `600 ${Math.round(w * 0.07)}px ui-monospace, Menlo, monospace`;
  g.fillText((brand.business || "Your business name").slice(0, 28), pad, y + Math.round(w * 0.07));
  g.font = `${Math.round(w * 0.028)}px ui-monospace, Menlo, monospace`;
  g.fillStyle = "rgba(255,255,255,0.8)";
  g.fillText(BRAND_LINE, pad, y + Math.round(w * 0.12));
  g.fillText(templateLabel.toUpperCase(), pad, h - pad);
  const qrSize = Math.round(Math.min(w, h) * 0.38);
  const qr = await loadImage(await QRCode.toDataURL(link || "https://auctum.coffee", { errorCorrectionLevel: "Q", margin: 2, width: qrSize, color: { dark: brand.primary || "#1a4d2e", light: "#ffffff" } }));
  g.drawImage(qr, w - pad - qrSize, h - pad - qrSize - Math.round(w * 0.05), qrSize, qrSize);
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("The poster could not be exported."))), "image/png"));
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
