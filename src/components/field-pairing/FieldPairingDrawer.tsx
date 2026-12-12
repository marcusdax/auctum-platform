import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { CheckCircle2, QrCode, Radio, RefreshCw, Send, ShieldAlert, ShieldCheck, Smartphone, X } from "lucide-react";

export type DeskPairingPersona =
  | "steward_admin"
  | "compliance"
  | "qc"
  | "ops"
  | "finance"
  | "collector"
  | "roaster"
  | "farmer";

export type FieldActorRole = "collector" | "auditor" | "qc" | "logistics" | "finance";
export type DeviceInboxTopic =
  | "register.updated.v1"
  | "lot.decided.v1"
  | "model.manifest.v1"
  | "booking.manifest.v1"
  | "device.revoked.v1";

interface PairedDeviceRow {
  id: string;
  label: string;
  actorRole?: FieldActorRole;
  allowedModes?: string[];
  regionShard?: string;
  keyAttestationLevel?: string;
  publicKeyMlDsa?: string | null;
  pairedAt: string;
  revokedAt: string | null;
  lastSyncLatencyMs?: number | null;
  outboxPendingCount?: number;
}

interface MintedPairingCode {
  code: string;
  qrUri?: string;
  actorRole?: FieldActorRole;
  allowedModes?: string[];
  regionShard?: string;
  expiresAt: string;
}

const PERSONA_CONFIG: Record<
  DeskPairingPersona,
  {
    label: string;
    roles: FieldActorRole[];
    topics: DeviceInboxTopic[];
    defaultRole: FieldActorRole;
  }
> = {
  steward_admin: {
    label: "Importer Desk Admin (Full Fleet)",
    roles: ["collector", "auditor", "qc", "logistics", "finance"],
    topics: ["register.updated.v1", "lot.decided.v1", "model.manifest.v1", "booking.manifest.v1"],
    defaultRole: "collector",
  },
  compliance: {
    label: "EUDR & Compliance Lead",
    roles: ["collector", "auditor"],
    topics: ["register.updated.v1", "lot.decided.v1"],
    defaultRole: "collector",
  },
  qc: {
    label: "Q-Grader / QC Lab Lead",
    roles: ["qc"],
    topics: ["model.manifest.v1", "lot.decided.v1"],
    defaultRole: "qc",
  },
  ops: {
    label: "Logistics & Port Ops",
    roles: ["logistics"],
    topics: ["booking.manifest.v1", "lot.decided.v1"],
    defaultRole: "logistics",
  },
  finance: {
    label: "Trade Finance & Settlement",
    roles: ["finance"],
    topics: ["lot.decided.v1"],
    defaultRole: "finance",
  },
  collector: {
    label: "Origin Collector & Wet Mill Desk",
    roles: ["collector", "qc"],
    topics: ["register.updated.v1", "model.manifest.v1"],
    defaultRole: "collector",
  },
  roaster: {
    label: "Roaster QC & Production Desk",
    roles: ["qc"],
    topics: ["model.manifest.v1", "lot.decided.v1"],
    defaultRole: "qc",
  },
  farmer: {
    label: "Farmer & Producer Desk",
    roles: ["collector"],
    topics: ["register.updated.v1"],
    defaultRole: "collector",
  },
};

const ROLE_LABELS: Record<FieldActorRole, { title: string; modes: string[] }> = {
  collector: { title: "Origin Collector (Plot Walk + Harvest)", modes: ["PLOT_WALK", "HARVEST"] },
  auditor: { title: "Origin Auditor (EUDR & Fair-Pay Audit)", modes: ["ORIGIN_AUDIT", "PLOT_WALK"] },
  qc: { title: "Warehouse / Mill QC Station (Intake + NIR)", modes: ["INTAKE_QC", "SPECLAB_NIR"] },
  logistics: { title: "Stuffing Supervisor (Container Seal)", modes: ["CONTAINER_STUFF"] },
  finance: { title: "Field Payment Attestor (80/20 Pass-Through)", modes: ["PAYMENT_ATTEST"] },
};

const REGIONS = [
  { id: "vn-central-highlands", label: "vn-central-highlands (Vietnam Law 91 Node)" },
  { id: "et-yirgacheffe", label: "et-yirgacheffe (Ethiopia Origin Vault)" },
  { id: "co-huila", label: "co-huila (Colombia Origin Vault)" },
];

export interface FieldPairingDrawerProps {
  deskPersona: DeskPairingPersona;
  allowPersonaSwitch?: boolean;
  triggerLabel?: string;
  triggerClassName?: string;
}

export default function FieldPairingDrawer({
  deskPersona,
  allowPersonaSwitch = false,
  triggerLabel,
  triggerClassName,
}: FieldPairingDrawerProps) {
  const titleId = useId();
  const tableCaptionId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const [activePersona, setActivePersona] = useState<DeskPairingPersona>(deskPersona);
  const cfg = PERSONA_CONFIG[activePersona];

  const [actorRole, setActorRole] = useState<FieldActorRole>(cfg.defaultRole);
  const [regionShard, setRegionShard] = useState("vn-central-highlands");
  const [deviceLabel, setDeviceLabel] = useState("DL-HANDSET-019 · Android Keystore");
  const [devices, setDevices] = useState<PairedDeviceRow[]>([]);
  const [minted, setMinted] = useState<MintedPairingCode | null>(null);
  const [qrSvg, setQrSvg] = useState<string>("");
  const [countdownSec, setCountdownSec] = useState(0);
  const [busy, setBusy] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    setActivePersona(deskPersona);
  }, [deskPersona]);

  useEffect(() => {
    const nextCfg = PERSONA_CONFIG[activePersona];
    if (!nextCfg.roles.includes(actorRole)) {
      setActorRole(nextCfg.defaultRole);
    }
  }, [activePersona, actorRole]);

  const loadDevices = useCallback(async () => {
    try {
      const res = await fetch("/v1/devices");
      if (!res.ok) return;
      const json = await res.json();
      if (Array.isArray(json.devices)) {
        setDevices(json.devices);
      }
    } catch {
      /* offline-tolerant */
    }
  }, []);

  useEffect(() => {
    void loadDevices();
  }, [loadDevices]);

  // Countdown timer for active 15-minute code
  useEffect(() => {
    if (!minted) return;
    const tick = () => {
      const rem = Math.max(0, Math.floor((Date.parse(minted.expiresAt) - Date.now()) / 1000));
      setCountdownSec(rem);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [minted]);

  // Render scannable QR SVG whenever a code is minted
  useEffect(() => {
    if (!minted?.qrUri) {
      setQrSvg("");
      return;
    }
    let alive = true;
    QRCode.toString(minted.qrUri, {
      type: "svg",
      margin: 1,
      width: 128,
      color: { dark: "#17231d", light: "#ffffff" },
    })
      .then((svg) => {
        if (alive) setQrSvg(svg);
      })
      .catch(() => {
        if (alive) setQrSvg("");
      });
    return () => {
      alive = false;
    };
  }, [minted?.qrUri]);

  // Progressive-enhancement click-outside light-dismiss fallback when closedBy is unsupported
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onClose = () => setIsOpen(false);
    dialog.addEventListener("close", onClose);

    if ("closedBy" in HTMLDialogElement.prototype) {
      return () => dialog.removeEventListener("close", onClose);
    }

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("close", onClose);
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  const openModal = () => {
    setIsOpen(true);
    void loadDevices();
    const el = dialogRef.current;
    if (el && !el.open) {
      el.showModal();
    }
  };

  const closeModal = () => {
    const el = dialogRef.current;
    if (el?.open) el.close();
  };

  const mintCode = async () => {
    setBusy(true);
    setStatusNotice(null);
    try {
      const res = await fetch("/v1/pairing-codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          createdBy: `${activePersona}-desk`,
          issuedByPersona: activePersona,
          actorRole,
          allowedModes: ROLE_LABELS[actorRole].modes,
          regionShard,
          deviceLabel,
          ttlMinutes: 15,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setStatusNotice({
          kind: "err",
          text: `${json.code || "PAIR_ERROR"}: ${json.detail || "Unable to issue pairing code."} Remedy: ${json.remedy || "Check persona permissions."}`,
        });
        return;
      }
      setMinted({
        code: json.code,
        qrUri: json.qrUri,
        actorRole: json.actorRole,
        allowedModes: json.allowedModes,
        regionShard: json.regionShard,
        expiresAt: json.expiresAt,
      });
      setStatusNotice({
        kind: "ok",
        text: `Issued single-use pairing code ${json.code} for role "${actorRole}" (${regionShard}).`,
      });
    } catch {
      setStatusNotice({
        kind: "err",
        text: "Network unreachable — start the AUCTUM server to mint live pairing codes.",
      });
    } finally {
      setBusy(false);
    }
  };

  const simulateHandsetScan = async () => {
    if (!minted) return;
    setBusy(true);
    setStatusNotice(null);
    try {
      const deviceId =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `cccccccc-cccc-4ccc-8ccc-${Date.now().toString().slice(-12)}`;
      const res = await fetch("/v1/devices/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pairingCode: minted.code,
          deviceId,
          label: deviceLabel,
          publicKeyEd25519: `-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA${deviceId.replace(/-/g, "").slice(0, 28)}\n-----END PUBLIC KEY-----`,
          publicKeyMlDsa: `mldsa87:${deviceId.replace(/-/g, "")}`,
          keyAttestationLevel: "strongbox",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setStatusNotice({
          kind: "err",
          text: `${json.code || "PAIR_FAILED"}: ${json.detail} Remedy: ${json.remedy || ""}`,
        });
        return;
      }
      setMinted(null);
      setStatusNotice({
        kind: "ok",
        text: `Handset ${deviceId.slice(0, 8)}… paired with Android StrongBox Ed25519+ML-DSA-87 cert (${String(json.deviceCert?.certSha256 || "").slice(0, 12)}…).`,
      });
      await loadDevices();
    } finally {
      setBusy(false);
    }
  };

  const pushReturnCommand = async (devId: string) => {
    const topic = cfg.topics[0] ?? "register.updated.v1";
    setBusy(true);
    try {
      const res = await fetch(`/v1/devices/${encodeURIComponent(devId)}/inbox`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-actor-uid": `${activePersona}-desk` },
        body: JSON.stringify({
          topic,
          payload: {
            sourcePersona: activePersona,
            issuedAt: new Date().toISOString(),
            note: `Synchronized ${topic} directive from ${cfg.label}`,
          },
        }),
      });
      if (res.ok) {
        setStatusNotice({
          kind: "ok",
          text: `Queued return-path command ${topic} for handset ${devId.slice(0, 8)}… (delivered on next 2G heartbeat).`,
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const revokeDevice = async (devId: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/v1/devices/${encodeURIComponent(devId)}/revoke`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-actor-uid": `${activePersona}-desk` },
        body: JSON.stringify({
          reasonCode: "lost_device",
          note: `Revoked from ${cfg.label} pairing console`,
        }),
      });
      if (res.ok) {
        setStatusNotice({
          kind: "ok",
          text: `Revoked handset ${devId.slice(0, 8)}…. Future packets rejected; historical Merkle proofs remain intact.`,
        });
        await loadDevices();
      }
    } finally {
      setBusy(false);
    }
  };

  const activeCount = useMemo(() => devices.filter((d) => !d.revokedAt).length, [devices]);
  const countdownText = `${String(Math.floor(countdownSec / 60)).padStart(2, "0")}:${String(countdownSec % 60).padStart(2, "0")}`;

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        className={
          triggerClassName ||
          "inline-flex items-center gap-2 border border-[var(--c-steward)] bg-burlap-card px-3 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-ink hover:bg-fabric-deep"
        }
      >
        <Smartphone className="h-3.5 w-3.5 text-[var(--status-verified)]" aria-hidden="true" />
        <span>{triggerLabel || `FIELD FLEET (${activeCount}) · PAIR`}</span>
      </button>

      {/* Native <dialog> per Modern Web Guidance: no redundant role="dialog" or aria-modal */}
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        {...({ closedby: "any" } as Record<string, string>)}
        className="auctum-pairing-dialog m-auto w-[min(96vw,960px)] max-h-[90dvh] overflow-y-auto border border-[var(--hairline)] bg-fabric-parchment p-0 text-ink shadow-2xl"
      >
        {isOpen && (
          <div className="p-4 sm:p-6 space-y-5">
            {/* Dialog Header with H1 as first heading in modal scope */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--hairline)] pb-4">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--c-steward)]">
                  AUCTUM FIELD INSTRUMENT PAIRING · ED25519 + ML-DSA-87
                </p>
                <h1 id={titleId} className="mt-1 font-display text-2xl text-ink">
                  Pair Origin Handsets — {cfg.label}
                </h1>
                <p className="mt-1 text-xs text-slate">
                  Scoped to this desk persona. Single-use 15-minute QR &amp; Crockford Base32 codes; raw farmer PII stays in the origin shard.
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close Field Pairing Console"
                autoFocus
                className="inline-flex items-center gap-1 border border-[var(--hairline)] bg-burlap-card px-2.5 py-1.5 font-mono text-[11px] uppercase text-ink hover:border-ink"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                CLOSE
              </button>
            </div>

            {statusNotice && (
              <div
                className={`flex items-start gap-2 border p-3 font-mono text-xs ${
                  statusNotice.kind === "ok"
                    ? "border-[var(--status-verified)] bg-fabric-deep text-ink"
                    : "border-[var(--status-alert)] bg-fabric-deep text-[var(--status-alert)]"
                }`}
              >
                {statusNotice.kind === "ok" ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-verified)]" aria-hidden="true" />
                ) : (
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>{statusNotice.text}</span>
              </div>
            )}

            <div className="grid gap-5 lg:grid-cols-12">
              {/* Left: Scoped Code Minting */}
              <div className="lg:col-span-5 border border-[var(--hairline)] bg-burlap-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-ink">
                    1. Mint 15-Min Pairing Code
                  </h2>
                  <QrCode className="h-4 w-4 text-[var(--c-steward)]" aria-hidden="true" />
                </div>

                {allowPersonaSwitch && (
                  <label className="block space-y-1 font-mono text-[11px]">
                    <span className="text-slate uppercase">Desk Persona Scope</span>
                    <select
                      value={activePersona}
                      onChange={(e) => setActivePersona(e.target.value as DeskPairingPersona)}
                      className="w-full border border-[var(--hairline)] bg-burlap-input px-2.5 py-2 text-xs text-ink"
                    >
                      {(Object.keys(PERSONA_CONFIG) as DeskPairingPersona[]).map((k) => (
                        <option key={k} value={k}>
                          {PERSONA_CONFIG[k].label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <label className="block space-y-1 font-mono text-[11px]">
                  <span className="text-slate uppercase">Authorized Field Role</span>
                  <select
                    value={actorRole}
                    onChange={(e) => setActorRole(e.target.value as FieldActorRole)}
                    className="w-full border border-[var(--hairline)] bg-burlap-input px-2.5 py-2 text-xs text-ink"
                  >
                    {cfg.roles.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r].title}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1 font-mono text-[11px]">
                  <span className="text-slate uppercase">Origin Data-Residency Shard</span>
                  <select
                    value={regionShard}
                    onChange={(e) => setRegionShard(e.target.value)}
                    className="w-full border border-[var(--hairline)] bg-burlap-input px-2.5 py-2 text-xs text-ink"
                  >
                    {REGIONS.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1 font-mono text-[11px]">
                  <span className="text-slate uppercase">Handset Label (No Farmer PII)</span>
                  <input
                    type="text"
                    value={deviceLabel}
                    onChange={(e) => setDeviceLabel(e.target.value)}
                    className="w-full border border-[var(--hairline)] bg-burlap-input px-2.5 py-2 font-mono text-xs text-ink"
                  />
                </label>

                <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                  {ROLE_LABELS[actorRole].modes.map((m) => (
                    <span key={m} className="border border-[var(--c-steward)] bg-fabric-deep px-2 py-0.5 text-ink">
                      MODE: {m}
                    </span>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={mintCode}
                  className="w-full border border-[var(--c-steward)] bg-[var(--c-steward)] px-3 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[var(--parchment)] disabled:opacity-60"
                >
                  {busy ? "MINTING…" : "MINT SIGNED QR & BASE32 CODE"}
                </button>

                {minted && (
                  <div className="mt-3 border border-[var(--hairline)] bg-fabric-deep p-3 space-y-3">
                    <div className="flex flex-col sm:flex-row items-center gap-3">
                      {qrSvg && (
                        <div
                          className="shrink-0 border border-[var(--hairline)] bg-white p-1.5"
                          dangerouslySetInnerHTML={{ __html: qrSvg }}
                        />
                      )}
                      <div className="min-w-0 flex-1 space-y-1 font-mono">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate">BASE32 CODE</span>
                          <span className="font-semibold tabular-nums text-[var(--status-review)]">{countdownText}</span>
                        </div>
                        <p className="text-base font-bold tracking-wider text-ink">{minted.code}</p>
                        <p className="truncate text-[10px] text-slate">{minted.qrUri}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={simulateHandsetScan}
                      className="w-full inline-flex items-center justify-center gap-1.5 border border-[var(--status-verified)] bg-[var(--status-verified)] px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-white"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      SIMULATE HANDSET SCAN &amp; KEYSTORE PAIR
                    </button>
                  </div>
                )}
              </div>

              {/* Right: Responsive @container Paired Fleet Table */}
              <div className="lg:col-span-7 border border-[var(--hairline)] bg-burlap-card p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 id={tableCaptionId} className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-ink">
                      2. Paired Field Fleet ({activeCount} active / {devices.length} total)
                    </h2>
                    <p className="text-xs text-slate">
                      Push return-path directives ({cfg.topics.join(", ")}) or revoke lost handsets immediately.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadDevices()}
                    className="inline-flex items-center gap-1 border border-[var(--hairline)] bg-fabric-deep px-2.5 py-1 font-mono text-[10px] uppercase text-ink"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    REFRESH
                  </button>
                </div>

                <div
                  tabIndex={0}
                  role="region"
                  aria-labelledby={tableCaptionId}
                  className="auctum-table-wrapper max-h-[400px] overflow-auto border border-[var(--hairline)]"
                >
                  <table className="auctum-responsive-table w-full text-left font-mono text-xs tabular-nums">
                    <thead>
                      <tr className="border-b border-[var(--hairline)] bg-fabric-deep text-[10px] uppercase text-slate">
                        <th scope="col" className="px-3 py-2">Handset</th>
                        <th scope="col" className="px-3 py-2">Role &amp; Shard</th>
                        <th scope="col" className="px-3 py-2">Attestation</th>
                        <th scope="col" className="px-3 py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--hairline)]">
                      {devices.map((d) => {
                        const revoked = Boolean(d.revokedAt);
                        return (
                          <tr key={d.id} className={revoked ? "opacity-60" : ""}>
                            <th scope="row" className="px-3 py-2.5 font-semibold text-ink">
                              <div>{d.label}</div>
                              <div className="text-[10px] font-normal text-slate">
                                {d.id.slice(0, 8)}… · {d.lastSyncLatencyMs ? `${d.lastSyncLatencyMs}ms` : "paired"}
                              </div>
                            </th>
                            <td data-label="Role & Shard" className="px-3 py-2.5">
                              <div className="uppercase">{d.actorRole || "collector"}</div>
                              <div className="text-[10px] text-slate">{d.regionShard || "vn-central-highlands"}</div>
                            </td>
                            <td data-label="Attestation" className="px-3 py-2.5">
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] font-semibold uppercase ${
                                  revoked ? "text-[var(--status-alert)]" : "text-[var(--status-verified)]"
                                }`}
                              >
                                <Radio className="h-3 w-3" aria-hidden="true" />
                                {revoked ? "REVOKED" : `${d.keyAttestationLevel || "keystore"} · ${d.publicKeyMlDsa ? "ML-DSA" : "ED25519"}`}
                              </span>
                            </td>
                            <td data-label="Actions" className="px-3 py-2.5 text-right">
                              {revoked ? (
                                <span className="text-[10px] text-slate">LOCKED</span>
                              ) : (
                                <div className="inline-flex flex-wrap justify-end gap-1.5">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void pushReturnCommand(d.id)}
                                    className="inline-flex items-center gap-1 border border-[var(--hairline)] bg-fabric-deep px-2 py-1 text-[10px] uppercase text-ink hover:border-ink"
                                  >
                                    <Send className="h-3 w-3" aria-hidden="true" />
                                    SYNC CMD
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void revokeDevice(d.id)}
                                    className="border border-[var(--status-alert)] px-2 py-1 text-[10px] uppercase text-[var(--status-alert)] hover:bg-fabric-deep"
                                  >
                                    REVOKE
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
