import { deskFetch } from "@/lib/deskServer";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CheckCircle2, Lock, ShieldCheck, XCircle } from "lucide-react";
import { hashLeafInBrowser, verifyHashInBrowser } from "../../packages/chain/src/browserVerify.ts";

interface ProofLinkResponse {
  proofId: string;
  lotId: string;
  watermarkId: string;
  expiresAt: string;
  openCount: number;
  grants: {
    discloseFarmerCode: boolean;
    discloseExactFarmgate: boolean;
    discloseCupperPanel: boolean;
  };
  claims: {
    schema: string;
    proofId: string;
    lotCode: string;
    province: string;
    altitudeBand: string;
    cultivar: string;
    cupScore: number;
    eudrCleared: boolean;
    floorPaidVerified: boolean;
    floorRule: string;
    upsideShareBand: string;
    farmgatePerLbUsd: string;
    farmerCodes: string[];
    cupperPanel: string[];
    watermarkId: string;
    issuedAt: string;
    expiresAt: string;
    zeroFarmerPii: boolean;
  };
  payloadSha256: string;
  merkleRoot: string;
  signatureHex: string;
  signerKeyId: string;
}

export default function ProofLink({ proofId: propProofId }: { proofId?: string }) {
  const params = useParams();
  const proofId = propProofId || params.proofId || params.handle || "";
  const [result, setResult] = useState<{
    proofId: string;
    data: ProofLinkResponse | null;
    errorMsg: string | null;
  } | null>(null);
  const [verifiedRoot, setVerifiedRoot] = useState<"idle" | "verified" | "mismatch">("idle");

  useEffect(() => {
    let alive = true;
    deskFetch(`/v1/proofs/${encodeURIComponent(proofId)}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.detail || json.title || "Proof Link unavailable.");
        }
        return json as ProofLinkResponse;
      })
      .then((json) => {
        if (alive) setResult({ proofId, data: json, errorMsg: null });
      })
      .catch((err) => {
        if (alive) {
          setResult({
            proofId,
            data: null,
            errorMsg: err instanceof Error ? err.message : "Unable to load proof.",
          });
        }
      });
    return () => {
      alive = false;
    };
  }, [proofId]);

  const loading = !result || result.proofId !== proofId;
  const data = result?.proofId === proofId ? result.data : null;
  const errorMsg = result?.proofId === proofId ? result.errorMsg : null;

  const verifyRootInBrowser = async () => {
    if (!data) return;
    const [payloadMatch, rootHash] = await Promise.all([
      verifyHashInBrowser(data.claims, data.payloadSha256),
      hashLeafInBrowser(data.claims),
    ]);
    const ok = payloadMatch && rootHash === data.merkleRoot;
    setVerifiedRoot(ok ? "verified" : "mismatch");
  };

  if (loading) {
    return (
      <div className="min-h-[60dvh] bg-fabric-parchment px-4 py-20 text-center font-mono text-xs uppercase tracking-[0.18em] text-slate">
        OPENING SEALED PROOF CARD…
      </div>
    );
  }

  if (errorMsg || !data) {
    return (
      <div className="min-h-[60dvh] bg-fabric-parchment px-4 py-20 text-center">
        <div className="mx-auto max-w-lg border border-[var(--status-flagged)] bg-burlap-card p-6 font-mono text-xs">
          <p className="uppercase tracking-[0.16em] text-[var(--status-flagged)]">SEALED PROOF UNAVAILABLE</p>
          <p className="mt-2 text-ink">{errorMsg || "This Proof Link was not found or expired."}</p>
          <Link to="/steward" className="mt-4 inline-block border border-[var(--hairline)] px-3 py-1.5 uppercase text-ink">
            RETURN TO STEWARD DESK →
          </Link>
        </div>
      </div>
    );
  }

  const { claims } = data;

  return (
    <div className="min-h-screen bg-fabric-parchment px-4 py-12 text-ink md:px-8">
      <article className="mx-auto max-w-3xl border border-[var(--hairline)] bg-burlap-card">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] bg-[var(--c-steward)] px-5 py-3 text-[var(--parchment)]">
          <span className="font-mono text-[10px] font-medium uppercase tracking-[0.16em]">
            AUCTUM SEALED BUYER PROOF · ZERO FARMER PII
          </span>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em]">
            WATERMARK {data.watermarkId}
          </span>
        </header>

        <div className="space-y-6 p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--hairline)] pb-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--c-steward)]">
                LOT {claims.lotCode} · {claims.province}
              </p>
              <h1 className="statement mt-1 text-3xl text-ink">{claims.cultivar}</h1>
              <p className="mt-1 font-mono text-xs text-slate">
                Altitude {claims.altitudeBand} · CQI Score {claims.cupScore.toFixed(2)} · Proof #{data.proofId}
              </p>
            </div>
            <div className="border border-[var(--status-verified)] bg-fabric-deep px-3 py-2 text-right font-mono">
              <p className="text-[10px] uppercase text-slate">RING 1 FAIRNESS</p>
              <p className="text-xs font-semibold text-[var(--status-verified)]">
                {claims.floorPaidVerified ? "FLOOR PAID ✓" : "PENDING SETTLEMENT"}
              </p>
              <p className="text-[10px] text-slate">{claims.floorRule}</p>
            </div>
          </div>

          <div className="grid gap-4 font-mono text-xs sm:grid-cols-2">
            <div className="border border-[var(--hairline)] bg-fabric-deep p-4">
              <p className="text-[10px] uppercase text-slate">EUDR GEOLOCATION STATUS</p>
              <p className="mt-1 font-semibold text-ink">
                {claims.eudrCleared ? "CLEARED · ART. 9 WGS84 VERIFIED ✓" : "PENDING TOPOLOGY REMEDIATION"}
              </p>
              <p className="mt-1 text-[11px] text-slate">Farmer Codes: {claims.farmerCodes.join(", ")}</p>
            </div>

            <div className="border border-[var(--hairline)] bg-fabric-deep p-4">
              <p className="text-[10px] uppercase text-slate">DISCLOSURE GRANTS (RING 2)</p>
              <p className="mt-1 text-ink">Farmgate $/lb: {claims.farmgatePerLbUsd}</p>
              <p className="text-ink">Upside Share: {claims.upsideShareBand}</p>
              <p className="text-[11px] text-slate">Panel: {claims.cupperPanel.join(", ")}</p>
            </div>
          </div>

          <div className="border border-[var(--hairline)] p-4 font-mono text-[11px]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-ink">
                <Lock className="h-3.5 w-3.5 text-[var(--c-steward)]" />
                Merkle Root: {data.merkleRoot.slice(0, 24)}…
              </span>
              <button
                type="button"
                onClick={() => void verifyRootInBrowser()}
                className="inline-flex items-center gap-1.5 border border-[var(--c-steward)] bg-[var(--c-steward)] px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] text-[var(--parchment)]"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                VERIFY PROOF ROOT IN BROWSER
              </button>
            </div>

            {verifiedRoot === "verified" && (
              <p className="mt-3 inline-flex items-center gap-1.5 text-[var(--status-verified)]">
                <CheckCircle2 className="h-4 w-4" />
                WebCrypto SHA-256 leaf hash matches Merkle root and signed payload hash ({data.payloadSha256.slice(0, 14)}…).
              </p>
            )}
            {verifiedRoot === "mismatch" && (
              <p className="mt-3 inline-flex items-center gap-1.5 text-[var(--status-flagged)]">
                <XCircle className="h-4 w-4" />
                Browser hash verification failed — do not accept altered proof copy.
              </p>
            )}

            <p className="mt-3 text-[10px] text-slate">
              Expires {new Date(data.expiresAt).toLocaleString()} · Signer {data.signerKeyId} · Views: {data.openCount}
            </p>
          </div>
        </div>
      </article>
    </div>
  );
}
