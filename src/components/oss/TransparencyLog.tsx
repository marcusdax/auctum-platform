/**
 * TRUST — Transparency log (Google Trillian / Certificate Transparency pattern).
 *
 * Every attestation (badges and their status changes, price benchmarks,
 * certificates, roast-recipe versions, farm logs) is a leaf in the append-only
 * public.transparency_log, in insertion order. The panel:
 *   1. computes the tree head (size + SHA-256 root) from the public log,
 *   2. lets anyone pick a leaf and verify its inclusion proof (audit path),
 *   3. asks the tree-head function for an Ed25519-signed head and verifies
 *      every signature in this browser against the published key,
 *   4. proves append-only growth between any signed head and now (consistency),
 *   5. demonstrates tamper-evidence: alter one leaf locally and watch it fail.
 * Without the log migration it falls back to deriving leaves from the tables.
 */
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useTable } from "@/lib/store";
import { SEED_TREE_HEADS, type TreeHead, type Certificate } from "@/lib/oss-seeds";
import {
  canonicalJson,
  consistencyProof,
  fromHex,
  inclusionProof,
  leafHash,
  rootOf,
  toHex,
  verifyConsistency,
  verifyInclusion,
  type Hash,
} from "@/lib/merkle";
import { Btn, Cap, Err, ModeNote, Receipt, fmtDate } from "@/components/oss/kit";

const TRUST = "var(--c-trust)";

interface LeafSrc {
  kind: "badge" | "benchmark" | "certificate" | "roast_version" | "farm_log" | "payment";
  id: string;
  label: string;
  at: string;
  body: Record<string, unknown>;
}

const labelOf = (l: Record<string, unknown>): string => {
  switch (l.kind) {
    case "badge": return `${l.badge_type} · ${l.status}${l.revision ? ` · rev ${l.revision}` : ""}`;
    case "benchmark": return `${l.origin} · ${l.grade} · $${l.price_per_lb}/lb`;
    case "certificate": return `${l.course_title} · ${l.holder_label}`;
    case "roast_version": return `roast v${l.version} · ${String(l.hash ?? "").slice(0, 10)}`;
    case "farm_log": return `${l.log_type} · ${l.name}${l.revision ? ` · rev ${l.revision}` : ""}`;
    case "payment": return `settled ${l.paymentKind} payment · $${(Number(l.amountCents) / 100).toFixed(2)}`;
    default: return String(l.kind);
  }
};

/** The append-only log itself, when the migration is applied (all pages, in seq order). */
async function fetchLog(): Promise<LeafSrc[] | null> {
  const out: LeafSrc[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("transparency_log").select("seq,leaf_type,ref_id,leaf,created_at").order("seq").range(from, from + 999);
    if (error) return from === 0 ? null : out;
    for (const r of (data ?? []) as { seq: number; leaf_type: LeafSrc["kind"]; ref_id: string; leaf: Record<string, unknown>; created_at: string }[]) {
      out.push({ kind: r.leaf_type, id: `${r.seq}`, label: labelOf(r.leaf), at: r.created_at, body: r.leaf });
    }
    if (!data || data.length < 1000) return out;
  }
}

async function fetchLeaves(): Promise<{ leaves: LeafSrc[]; live: boolean; log: boolean }> {
  const log = await fetchLog();
  if (log && log.length) return { leaves: log, live: true, log: true };
  const out: LeafSrc[] = [];
  let live = false;
  try {
    const { data } = await supabase
      .from("trust_badges")
      .select("id,entity_type,entity_id,badge_type,status,evidence_note,created_at");
    for (const b of (data ?? []) as Record<string, string>[]) {
      live = true;
      out.push({ kind: "badge", id: b.id, label: `${b.badge_type} · ${b.status}`, at: b.created_at ?? "", body: { ...b, kind: "badge" } });
    }
  } catch {
    /* offline — handled below */
  }
  try {
    const { data } = await supabase.from("price_benchmarks").select("id,origin,grade,price_per_lb,source,captured_at");
    for (const p of (data ?? []) as Record<string, string>[]) {
      out.push({ kind: "benchmark", id: p.id, label: `${p.origin} · ${p.grade} · $${p.price_per_lb}/lb`, at: p.captured_at ?? "", body: { ...p, kind: "benchmark" } });
    }
  } catch {
    /* optional source */
  }
  try {
    const { data, error } = await supabase.from("certificates").select("*");
    if (!error)
      for (const c of (data ?? []) as Certificate[]) {
        out.push({ kind: "certificate", id: c.id, label: `${c.course_title} · ${c.holder_label}`, at: c.issued_at, body: { ...c, kind: "certificate" } });
      }
  } catch {
    /* table may not exist yet */
  }
  if (!out.length) {
    // offline fallback: deterministic attestations so the verifier still runs
    const types = ["origin_verified", "process_documented", "quality_attested", "logistics_sealed", "story_published"];
    types.forEach((t, i) =>
      out.push({
        kind: "badge",
        id: `fallback-${t}`,
        label: `${t} · verified`,
        at: `2026-10-0${i + 1}T00:00:00Z`,
        body: { id: `fallback-${t}`, entity_type: "lot", entity_id: "lot-001", badge_type: t, status: "verified", kind: "badge" },
      })
    );
  }
  // append-only order: by timestamp, then id — the same on every client
  out.sort((a, b) => (a.at === b.at ? a.id.localeCompare(b.id) : a.at.localeCompare(b.at)));
  return { leaves: out, live, log: false };
}

const STATEMENT = (size: number, root: string, signedAt: string) => `auctum-transparency-log-v1\n${size}\n${root}\n${new Date(signedAt).toISOString()}`;

/** Verify a head's Ed25519 signature here, in the browser, against the published key. */
async function verifyHead(h: TreeHead, jwk: JsonWebKey | null): Promise<boolean | null> {
  if (!h.signature || !h.signed_at || !jwk) return null;
  try {
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "Ed25519" }, false, ["verify"]);
    const sig = Uint8Array.from(atob(h.signature), (c) => c.charCodeAt(0));
    return await crypto.subtle.verify({ name: "Ed25519" }, key, sig, new TextEncoder().encode(STATEMENT(h.tree_size, h.root_hash, h.signed_at)));
  } catch {
    return null; // this browser has no Ed25519 in WebCrypto
  }
}

export default function TransparencyLog() {
  const [src, setSrc] = useState<LeafSrc[]>([]);
  const [live, setLive] = useState(false);
  const [fromLog, setFromLog] = useState(false);
  const [pub, setPub] = useState<{ publicKey: JsonWebKey; keyId: string } | null>(null);
  const [sigOk, setSigOk] = useState<Record<string, boolean | null>>({});
  const [hashes, setHashes] = useState<Hash[]>([]);
  const [root, setRoot] = useState<Hash | null>(null);
  const [sel, setSel] = useState(0);
  const [proof, setProof] = useState<Hash[] | null>(null);
  const [inclusionOk, setInclusionOk] = useState<boolean | null>(null);
  const [tamper, setTamper] = useState(false);
  const heads = useTable<TreeHead>("tree_heads", SEED_TREE_HEADS, { column: "created_at" });
  const [consFor, setConsFor] = useState<string>("");
  const [consResult, setConsResult] = useState<{ ok: boolean; size: number; proofLen: number } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const r = await fetchLeaves();
      setSrc(r.leaves);
      setLive(r.live);
      setFromLog(r.log);
      if (r.log) {
        const { data } = await supabase.functions.invoke("tree-head", { method: "GET" });
        if (data?.publicKey) setPub({ publicKey: data.publicKey, keyId: data.keyId });
      }
    })();
  }, []);

  // check every signed head against the published key
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const out: Record<string, boolean | null> = {};
      for (const h of heads.rows) out[h.id] = await verifyHead(h, pub?.publicKey ?? null);
      if (!cancelled) setSigOk(out);
    })();
    return () => {
      cancelled = true;
    };
  }, [heads.rows, pub]);

  // leaf hashes — the tamper toggle rewrites leaf `sel`'s status locally
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const hs = await Promise.all(
        src.map((l, i) => leafHash(canonicalJson(tamper && i === sel ? { ...l.body, status: "verified-FORGED" } : l.body)))
      );
      if (cancelled) return;
      setHashes(hs);
      if (!tamper) setRoot(await rootOf(hs));
    })();
    return () => {
      cancelled = true;
    };
  }, [src, tamper, sel]);

  const honestRootHex = root ? toHex(root) : "";

  const prove = async () => {
    setErr(null);
    if (!hashes.length || !root) return;
    // proof is generated from the (possibly tampered) local tree but checked
    // against the root published before tampering — exactly what an auditor does
    const p = await inclusionProof(hashes, sel);
    setProof(p);
    setInclusionOk(await verifyInclusion(hashes[sel], sel, hashes.length, p, root));
  };

  const recordHead = async () => {
    setErr(null);
    setMsg(null);
    if (!root || tamper) {
      setErr("TURN TAMPER OFF — ONLY AN HONEST TREE HEAD MAY BE RECORDED.");
      return;
    }
    if (fromLog) {
      // heads are computed and signed by the server over the public log, never written by a browser
      const { data, error } = await supabase.functions.invoke("tree-head", { method: "POST", body: {} });
      if (error || !data?.head) {
        setErr("SIGN IN TO REQUEST A SIGNED TREE HEAD.");
        return;
      }
      await heads.reload();
      const same = data.head.root_hash === honestRootHex && data.head.tree_size === hashes.length;
      setMsg(`${data.duplicate ? "ALREADY SIGNED" : "SIGNED"} — SIZE ${data.head.tree_size} · ROOT ${String(data.head.root_hash).slice(0, 12)}… · KEY ${data.head.key_id}${same ? " · MATCHES THE ROOT THIS BROWSER COMPUTED" : " · DIFFERS FROM THIS BROWSER'S ROOT — RELOAD"}${data.witness ? ` · WITNESSED (${data.witness})` : ""}`);
      return;
    }
    if (heads.rows.some((h) => h.tree_size === hashes.length && h.root_hash === honestRootHex)) {
      setMsg(`TREE HEAD ${hashes.length} ALREADY RECORDED`);
      return;
    }
    await heads.insert({ tree_size: hashes.length, root_hash: honestRootHex, created_at: new Date().toISOString() });
    setMsg(`TREE HEAD RECORDED — SIZE ${hashes.length} · ROOT ${honestRootHex.slice(0, 12)}…`);
  };

  const checkConsistency = async () => {
    setErr(null);
    const head = heads.rows.find((h) => h.id === consFor);
    if (!head || !root) {
      setErr("PICK A RECORDED TREE HEAD.");
      return;
    }
    if (head.tree_size > hashes.length || head.tree_size < 1) {
      setConsResult({ ok: false, size: head.tree_size, proofLen: 0 });
      return;
    }
    const p = await consistencyProof(hashes, head.tree_size);
    const currentRoot = await rootOf(hashes);
    const ok = await verifyConsistency(head.tree_size, hashes.length, fromHex(head.root_hash), currentRoot, p);
    setConsResult({ ok, size: head.tree_size, proofLen: p.length });
  };

  const selected = src[sel];
  const counts = useMemo(
    () => ({
      badge: src.filter((s) => s.kind === "badge").length,
      benchmark: src.filter((s) => s.kind === "benchmark").length,
      certificate: src.filter((s) => s.kind === "certificate").length,
      roast: src.filter((s) => s.kind === "roast_version").length,
      farm: src.filter((s) => s.kind === "farm_log").length,
      payment: src.filter((s) => s.kind === "payment").length,
    }),
    [src]
  );

  return (
    <div className="border border-[var(--hairline)] bg-[var(--parchment)] p-5 text-ink">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="kicker" style={{ color: TRUST }}>
          TRANSPARENCY LOG — RFC 6962 MERKLE TREE · SHA-256
        </p>
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
          {fromLog ? "APPEND-ONLY LOG · IN INSERTION ORDER" : live ? "LEAVES DERIVED FROM LIVE RECORDS (APPEND-ONLY LOG NOT YET ACTIVE)" : "OFFLINE — DETERMINISTIC FALLBACK LEAVES"}
        </span>
      </div>

      {/* tree head */}
      <div className="mt-4 grid gap-3 sm:grid-cols-3 [&>*]:min-w-0">
        <div className="border border-[var(--hairline)] p-3">
          <Cap>TREE SIZE</Cap>
          <p className="mt-1 font-mono text-3xl text-ink">{hashes.length}</p>
          <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
            {counts.badge} BADGES · {counts.benchmark} BENCHMARKS · {counts.certificate} CERTS{counts.roast ? ` · ${counts.roast} ROASTS` : ""}{counts.farm ? ` · ${counts.farm} FARM LOGS` : ""}{counts.payment ? ` · ${counts.payment} SETTLED PAYMENTS` : ""}
          </p>
        </div>
        <div className="border border-[var(--hairline)] p-3 sm:col-span-2">
          <Cap>ROOT HASH (PUBLISHED)</Cap>
          <p className="mt-1 break-all font-mono text-[11px] text-ink">{honestRootHex || "computing…"}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Btn accent={TRUST} onClick={recordHead}>
              {fromLog ? "REQUEST A SIGNED TREE HEAD" : "RECORD TREE HEAD"}
            </Btn>
            {pub && <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">ED25519 KEY {pub.keyId}</span>}
            <ModeNote mode={heads.mode} table="tree_heads" />
          </div>
        </div>
      </div>
      <Receipt msg={msg} accent={TRUST} />
      <Err msg={err} />

      {/* inclusion */}
      <div className="mt-5 grid gap-4 md:grid-cols-2 [&>*]:min-w-0 [overflow-wrap:anywhere]">
        <div>
          <Cap>1 · PICK A LEAF — PROVE IT IS IN THE LOG</Cap>
          <ul className="mt-2 max-h-56 overflow-y-auto border-y border-[var(--hairline)]">
            {src.map((l, i) => (
              <li key={l.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSel(i);
                    setProof(null);
                    setInclusionOk(null);
                  }}
                  className="flex w-full items-baseline justify-between gap-2 px-1 py-1.5 text-left hover:bg-[var(--parchment-deep)]"
                  style={i === sel ? { background: "color-mix(in srgb, var(--c-trust) 8%, transparent)" } : undefined}
                >
                  <span className="font-mono text-[10px] text-slate">#{i}</span>
                  <span className="flex-1 truncate font-mono text-[10px] uppercase tracking-[0.08em] text-ink">
                    {l.kind} · {l.label}
                  </span>
                  <span className="font-mono text-[9px] text-slate">{hashes[i] ? toHex(hashes[i]).slice(0, 8) : ""}</span>
                </button>
              </li>
            ))}
          </ul>
          <label className="mt-3 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink">
            <input
              type="checkbox"
              checked={tamper}
              onChange={(e) => {
                setTamper(e.target.checked);
                setProof(null);
                setInclusionOk(null);
              }}
            />
            TAMPER DEMO — FORGE LEAF #{sel}'S STATUS LOCALLY
          </label>
          <div className="mt-3 flex items-center gap-3">
            <Btn accent={TRUST} solid onClick={prove} disabled={!hashes.length}>
              VERIFY INCLUSION
            </Btn>
            {inclusionOk !== null && (
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: inclusionOk ? "var(--status-verified)" : "var(--status-flagged)" }}>
                {inclusionOk ? `INCLUDED — LEAF #${sel} OF ${hashes.length}` : "PROOF FAILS — LEAF DOES NOT MATCH THE PUBLISHED ROOT"}
              </span>
            )}
          </div>
        </div>

        <div>
          <Cap>AUDIT PATH — {proof ? `${proof.length} SIBLING HASHES` : "RUN VERIFY"}</Cap>
          {selected && (
            <p className="mt-2 break-all font-mono text-[10px] text-slate">
              LEAF = SHA-256(0x00 ‖ {canonicalJson(tamper ? { ...selected.body, status: "verified-FORGED" } : selected.body).slice(0, 120)}…)
            </p>
          )}
          <ol className="mt-2 space-y-1">
            {proof?.map((h, k) => (
              <li key={k} className="flex gap-2 font-mono text-[10px]">
                <span className="text-slate">L{k + 1}</span>
                <span className="break-all text-ink">{toHex(h)}</span>
              </li>
            ))}
          </ol>
          {proof && proof.length === 0 && <Cap className="mt-2">SINGLE-LEAF TREE — THE LEAF IS THE ROOT.</Cap>}
        </div>
      </div>

      {/* consistency */}
      <div className="mt-6 border-t border-[var(--hairline)] pt-4">
        <Cap>2 · PROVE THE LOG ONLY GREW — CONSISTENCY BETWEEN A RECORDED HEAD AND NOW</Cap>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <select
            aria-label="Recorded tree head to check against"
            value={consFor}
            onChange={(e) => {
              setConsFor(e.target.value);
              setConsResult(null);
            }}
            className="border border-[var(--hairline)] bg-transparent px-2 py-1.5 font-mono text-xs text-ink"
          >
            <option value="">— recorded tree heads ({heads.rows.length}) —</option>
            {heads.rows.map((h) => (
              <option key={h.id} value={h.id}>
                SIZE {h.tree_size} · {h.root_hash.slice(0, 10)}… · {fmtDate(h.created_at)}
                {h.signature ? (sigOk[h.id] === true ? " · SIGNED ✓" : sigOk[h.id] === false ? " · SIGNATURE INVALID ✗" : " · SIGNED (UNVERIFIED IN THIS BROWSER)") : " · UNSIGNED"}
              </option>
            ))}
          </select>
          <Btn accent={TRUST} onClick={checkConsistency} disabled={!consFor}>
            VERIFY CONSISTENCY
          </Btn>
          {consResult && (
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: consResult.ok ? "var(--status-verified)" : "var(--status-flagged)" }}>
              {consResult.ok
                ? `APPEND-ONLY — ${consResult.size} → ${hashes.length} PROVEN (${consResult.proofLen} HASHES)`
                : `INCONSISTENT — HISTORY BEFORE LEAF ${consResult.size} WAS REWRITTEN`}
            </span>
          )}
        </div>
        {heads.rows.length === 0 && <Cap className="mt-2">NO HEADS YET — RECORD ONE, ADD AN ATTESTATION, THEN VERIFY.</Cap>}
      </div>

      <p className="mt-5 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        APPEND-ONLY MERKLE LOG (RFC 6962) · VERIFIED IN YOUR BROWSER, NOT BY AUCTUM
      </p>
    </div>
  );
}
