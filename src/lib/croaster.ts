/**
 * Croaster (github.com/IiemB/Croaster, MIT) — an inexpensive open-source roast-temperature logger
 * (ESP32 + two MAX6675 thermocouples: bean temperature BT and environment ET). It broadcasts
 *   {"id":…, "name":"Croaster-A1B2", "data":{"interval":3,"timer":…,"BT":…,"DBT":…,"ET":…,"DET":…,"temp":"C"}}
 * every few seconds over BLE notifications (and a WebSocket on port 81 for Artisan).
 * Here: connect from the browser over Web Bluetooth (works on https, Chrome/Edge on Android and
 * desktop), turn readings into a roast log, and build a RoastProfile the recipe chain accepts.
 * Wi-Fi WebSocket only works when the page is served over plain http on the same network —
 * browsers block ws:// from https pages — so on auctum.coffee use Bluetooth, or record in Artisan
 * over Wi-Fi and import the .alog.
 */
import type { RoastProfile } from "@/lib/alog";

export const CROASTER_SERVICE = "1cc9b045-a6e9-4bd5-b874-07d4f2d57843";
export const CROASTER_DATA = "d56d0059-ad65-43f3-b971-431d48f89a69";

export interface Reading { at: number; bt: number | null; et: number | null; rorBt: number | null; rorEt: number | null; device: string }

const toC = (v: number | undefined | null, unit: string): number | null => {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  const c = unit === "F" ? ((v - 32) * 5) / 9 : unit === "K" ? v - 273.15 : v;
  return Math.round(c * 10) / 10;
};
const rate = (v: number | undefined | null, unit: string): number | null =>
  typeof v === "number" && Number.isFinite(v) ? Math.round((unit === "F" ? (v * 5) / 9 : v) * 10) / 10 : null;

/** Parse one Croaster JSON message (BLE notify or WebSocket frame); null for command replies. */
export function parseCroaster(text: string, at = Date.now()): Reading | null {
  let j: { name?: string; data?: { BT?: number; ET?: number; DBT?: number; DET?: number; temp?: string } };
  try {
    j = JSON.parse(text);
  } catch {
    return null;
  }
  const d = j?.data;
  if (!d || (d.BT === undefined && d.ET === undefined)) return null;
  const unit = (d.temp ?? "C").toUpperCase();
  return { at, bt: toC(d.BT, unit), et: toC(d.ET, unit), rorBt: rate(d.DBT, unit), rorEt: rate(d.DET, unit), device: j.name ?? "Croaster" };
}

export const bluetoothAvailable = () => typeof navigator !== "undefined" && "bluetooth" in navigator;

export interface Connection { name: string; stop: () => Promise<void> }

type BtDevice = { name?: string; gatt?: { connect: () => Promise<BtServer>; connected: boolean; disconnect: () => void }; addEventListener: (t: string, f: () => void) => void };
type BtServer = { getPrimaryService: (u: string) => Promise<{ getCharacteristic: (u: string) => Promise<BtChar> }> };
type BtChar = { startNotifications: () => Promise<BtChar>; stopNotifications: () => Promise<BtChar>; addEventListener: (t: string, f: (e: Event) => void) => void; value?: DataView };

/** Pair with a Croaster over Bluetooth and stream readings until stop(). */
export async function connectBluetooth(onReading: (r: Reading) => void, onDisconnect: () => void): Promise<Connection> {
  const bt = (navigator as unknown as { bluetooth: { requestDevice: (o: unknown) => Promise<BtDevice> } }).bluetooth;
  const device = await bt.requestDevice({ filters: [{ namePrefix: "Croaster" }, { services: [CROASTER_SERVICE] }], optionalServices: [CROASTER_SERVICE] });
  const server = await device.gatt!.connect();
  const ch = await (await server.getPrimaryService(CROASTER_SERVICE)).getCharacteristic(CROASTER_DATA);
  const dec = new TextDecoder();
  ch.addEventListener("characteristicvaluechanged", (e) => {
    const v = (e.target as unknown as BtChar).value;
    if (!v) return;
    const r = parseCroaster(dec.decode(v.buffer));
    if (r) onReading(r);
  });
  device.addEventListener("gattserverdisconnected", onDisconnect);
  await ch.startNotifications();
  return {
    name: device.name ?? "Croaster",
    stop: async () => {
      await ch.stopNotifications().catch(() => undefined);
      if (device.gatt?.connected) device.gatt.disconnect();
    },
  };
}

/** Croaster's own WebSocket (port 81) — only from an http page on the same Wi-Fi. */
export function connectWifi(host: string, onReading: (r: Reading) => void, onDisconnect: () => void): Connection {
  const ws = new WebSocket(`ws://${host.replace(/^ws:\/\//, "").replace(/[:/].*$/, "")}:81`);
  ws.onopen = () => ws.send(JSON.stringify({ command: "getArtisanData", id: 1 }));
  ws.onmessage = (e) => { const r = parseCroaster(String(e.data)); if (r) onReading(r); };
  ws.onclose = onDisconnect;
  return { name: `Croaster @ ${host}`, stop: async () => ws.close() };
}

/** Demo playback speed: one 3 s device reading every 300 ms. */
export const DEMO_SPEED = 10;

/** BT (°C) and its RoR (°C/min) of the demo roast at `t` seconds: charge 200 °C, turning point
 *  ≈ 95 °C at 1:30, first crack ≈ 196 °C near 10:40, ≈ 206 °C by 13:00. */
export function demoCurve(t: number): { bt: number; ror: number } {
  if (t <= 90) {
    const x = t / 90;
    return { bt: 200 - 105 * x * (2 - x), ror: (-105 * (2 - 2 * x) * 60) / 90 };
  }
  const e = Math.exp(-(t - 90) / 400);
  return { bt: 95 + 135 * (1 - e), ror: (135 / 400) * e * 60 };
}

/** A demo roast at 10× speed, so the screen can be tried without a device. */
export function simulate(onReading: (r: Reading) => void): Connection {
  let t = 0;
  const id = setInterval(() => {
    const { bt, ror } = demoCurve(t);
    const et = 235 - 15 * Math.exp(-t / 120) + Math.sin(t / 50);
    const r1 = (n: number) => Math.round(n * 10) / 10;
    onReading({ at: Date.now(), bt: r1(bt), et: r1(et), rorBt: r1(ror), rorEt: null, device: "Croaster demo" });
    t += 3;
  }, 3000 / DEMO_SPEED);
  return { name: "Croaster demo (10× speed)", stop: async () => clearInterval(id) };
}

export type Marks = { charge?: number; dryEnd?: number; fcStart?: number; drop?: number };

/** The roast log (readings in arrival order, `at` in ms) + marks → a RoastProfile for the recipe chain. */
export function buildProfile(log: Reading[], marks: Marks, opts: { title: string; beans?: string; weightIn?: number | null; weightOut?: number | null; speed?: number }): RoastProfile {
  const speed = opts.speed ?? 1;
  const t0 = marks.charge ?? log[0]?.at ?? Date.now();
  const sec = (ms: number) => Math.round(((ms - t0) / 1000) * speed);
  const after = log.filter((r) => r.at >= t0 && (!marks.drop || r.at <= marks.drop));
  const bt = after.filter((r) => r.bt != null).map((r) => ({ t: sec(r.at), temp: r.bt as number }));
  const et = after.filter((r) => r.et != null).map((r) => ({ t: sec(r.at), temp: r.et as number }));
  const at = (ms?: number) => {
    if (ms == null) return null;
    const near = after.reduce<Reading | null>((best, r) => (r.bt != null && (!best || Math.abs(r.at - ms) < Math.abs(best.at - ms)) ? r : best), null);
    return near ? { t: sec(ms), temp: near.bt as number } : null;
  };
  const charge = at(marks.charge);
  const early = bt.filter((p) => p.t <= 240);
  const low = early.length ? early.reduce((m, p) => (p.temp < m.temp ? p : m)) : null;
  // a turning point only once the beans have clearly started warming again after it
  const tp = low && bt.some((p) => p.t > low.t && p.temp >= low.temp + 2) ? low : null;
  const drop = at(marks.drop);
  const fc = at(marks.fcStart);
  const duration = drop ? drop.t : null;
  const weightLoss = opts.weightIn && opts.weightOut ? Math.round(((opts.weightIn - opts.weightOut) / opts.weightIn) * 1000) / 10 : null;
  return {
    title: opts.title,
    roastDate: new Date(t0).toISOString().slice(0, 10),
    mode: "C",
    beans: opts.beans ?? null,
    weightIn: opts.weightIn ?? null,
    weightOut: opts.weightOut ?? null,
    weightUnit: opts.weightIn ? "g" : null,
    roasterType: "Croaster",
    operator: null,
    notes: null,
    artisanVersion: null,
    bt,
    et,
    milestones: { chargeTempC: charge?.temp ?? null, turningPoint: tp && tp !== bt[0] ? tp : null, dryEnd: at(marks.dryEnd), fcStart: fc, drop },
    durationS: duration,
    dtrPct: drop && fc && drop.t > 0 ? Math.round(((drop.t - fc.t) / drop.t) * 1000) / 10 : null,
    weightLossPct: weightLoss,
    meanRoR: drop && charge && drop.t > 0 ? Math.round(((drop.temp - (tp?.temp ?? charge.temp)) / (drop.t / 60)) * 10) / 10 : null,
  };
}

/** The raw log as CSV (time, BT, ET, RoR) — Artisan and spreadsheets read it. */
export function logCsv(log: Reading[], t0: number, speed = 1): string {
  return ["seconds,bean_temp_c,env_temp_c,bt_ror_c_per_min,et_ror_c_per_min",
    ...log.map((r) => [Math.round(((r.at - t0) / 1000) * speed), r.bt ?? "", r.et ?? "", r.rorBt ?? "", r.rorEt ?? ""].join(","))].join("\n");
}
