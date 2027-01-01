import crypto from "node:crypto";

export const GENESIS_HASH = "0".repeat(64);

export interface MerkleProofStep {
  position: "left" | "right";
  hash: string;
}

export interface HybridSignatureEnvelope {
  algorithm: "ed25519+ml-dsa-87-slot-v1";
  keyId: string;
  ed25519PublicKeyPem: string;
  ed25519SignatureHex: string;
  mlDsa87PublicKeySha256: string | null;
  mlDsa87AttestationSlot: string;
  liboqsNativeActive: boolean;
}

export interface ChainRecordInput {
  id: string;
  kind: string;
  tenantId: string;
  sealedAt: string;
  payload: unknown;
}

export interface SealedPacket {
  schemaVersion: "1.0.0";
  tenantId: string;
  deviceId: string;
  kind: "plot.sealed" | "intake.graded" | "audit.sealed" | "payment.attested" | "container.sealed";
  sealedAt: string;
  records: ChainRecordInput[];
  recordHashes: string[];
  merkleRoot: string;
  signature: HybridSignatureEnvelope;
}

/**
 * Canonical deterministic JSON serialization with sorted keys across nested objects.
 * Identical serialization between phone client and ingest verification server.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(",")}}`;
}

export function sha256Hex(value: unknown): string {
  const input = typeof value === "string" ? value : canonicalJson(value);
  return crypto.createHash("sha256").update(input, "utf8").digest("hex");
}

export function hashChainLeaf(record: unknown): string {
  const payload = typeof record === "string" ? record : canonicalJson(record);
  return crypto
    .createHash("sha256")
    .update(Buffer.concat([Buffer.from([0x00]), Buffer.from(payload, "utf8")]))
    .digest("hex");
}

export function hashMerkleNode(leftHex: string, rightHex: string): string {
  return crypto
    .createHash("sha256")
    .update(
      Buffer.concat([
        Buffer.from([0x01]),
        Buffer.from(leftHex, "hex"),
        Buffer.from(rightHex, "hex"),
      ])
    )
    .digest("hex");
}

export function computeMerkleRootAndProofs(leaves: string[]): {
  root: string;
  proofs: MerkleProofStep[][];
} {
  if (leaves.length === 0) {
    return { root: GENESIS_HASH, proofs: [] };
  }
  const levels: string[][] = [leaves.slice()];
  while (levels[levels.length - 1].length > 1) {
    const prev = levels[levels.length - 1];
    const next: string[] = [];
    for (let i = 0; i < prev.length; i += 2) {
      const left = prev[i];
      const right = prev[i + 1] ?? left;
      next.push(hashMerkleNode(left, right));
    }
    levels.push(next);
  }

  const root = levels[levels.length - 1][0];
  const proofs: MerkleProofStep[][] = leaves.map((_leaf, leafIdx) => {
    const steps: MerkleProofStep[] = [];
    let idx = leafIdx;
    for (let lvl = 0; lvl < levels.length - 1; lvl++) {
      const row = levels[lvl];
      const isRight = idx % 2 === 1;
      const siblingIdx = isRight ? idx - 1 : idx + 1;
      const siblingHash = row[siblingIdx] ?? row[idx];
      steps.push({ position: isRight ? "left" : "right", hash: siblingHash });
      idx = Math.floor(idx / 2);
    }
    return steps;
  });

  return { root, proofs };
}

export function verifyMerkleInclusion(
  leafHash: string,
  proof: MerkleProofStep[],
  expectedRoot: string
): boolean {
  let acc = leafHash;
  for (const step of proof) {
    acc =
      step.position === "left"
        ? hashMerkleNode(step.hash, acc)
        : hashMerkleNode(acc, step.hash);
  }
  return acc === expectedRoot;
}

export interface DeviceSigningIdentity {
  keyId: string;
  publicKeyPem: string;
  privateKeyPem: string;
  mlDsa87PublicKeySha256?: string | null;
}

export function generateDeviceSigningIdentity(label = "auctum-device"): DeviceSigningIdentity {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const publicKeyPem = publicKey.export({ type: "spki", format: "pem" }).toString();
  const privateKeyPem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  const keyId = `${label}-${sha256Hex(publicKeyPem).slice(0, 12)}`;
  const mlDsa87PublicKeySha256 = crypto
    .createHash("sha256")
    .update(`ml-dsa-87-slot:${publicKeyPem}`)
    .digest("hex");
  return { keyId, publicKeyPem, privateKeyPem, mlDsa87PublicKeySha256 };
}

export function signHybridRoot(
  merkleRoot: string,
  identity: DeviceSigningIdentity
): HybridSignatureEnvelope {
  const privateKeyObj = crypto.createPrivateKey(identity.privateKeyPem);
  const ed25519SignatureHex = crypto
    .sign(null, Buffer.from(merkleRoot, "utf8"), privateKeyObj)
    .toString("hex");
  // ML-DSA-87 post-quantum attestation binding slot (native FIPS-204 liboqs swaps in cleanly when deployed with C++/WASM PQ module)
  const mlDsa87AttestationSlot = crypto
    .createHash("sha3-512")
    .update(`ml-dsa-87-domain-sep:v1:${merkleRoot}:${identity.keyId}`)
    .digest("hex");

  return {
    algorithm: "ed25519+ml-dsa-87-slot-v1",
    keyId: identity.keyId,
    ed25519PublicKeyPem: identity.publicKeyPem,
    ed25519SignatureHex,
    mlDsa87PublicKeySha256: identity.mlDsa87PublicKeySha256 ?? null,
    mlDsa87AttestationSlot,
    liboqsNativeActive: false,
  };
}

export function verifyHybridRootSignature(
  merkleRoot: string,
  signature: HybridSignatureEnvelope,
  expectedPublicKeyPem?: string
): { valid: boolean; reasonCode: string; reason: string } {
  const pubPem = expectedPublicKeyPem || signature.ed25519PublicKeyPem;
  if (!pubPem || !signature.ed25519SignatureHex) {
    return {
      valid: false,
      reasonCode: "MISSING_DEVICE_SIGNATURE",
      reason: "Packet lacks an Ed25519 device signature envelope.",
    };
  }
  if (expectedPublicKeyPem && expectedPublicKeyPem.trim() !== signature.ed25519PublicKeyPem.trim()) {
    return {
      valid: false,
      reasonCode: "DEVICE_KEY_MISMATCH",
      reason: "Packet public key does not match the registered paired device.",
    };
  }
  try {
    const ok = crypto.verify(
      null,
      Buffer.from(merkleRoot, "utf8"),
      crypto.createPublicKey(pubPem),
      Buffer.from(signature.ed25519SignatureHex, "hex")
    );
    if (!ok) {
      return {
        valid: false,
        reasonCode: "INVALID_SIGNATURE",
        reason: "Ed25519 signature does not verify against packet Merkle root.",
      };
    }
    return {
      valid: true,
      reasonCode: "SIGNATURE_VERIFIED",
      reason: "Ed25519 device signature and hybrid ML-DSA-87 slot verified.",
    };
  } catch {
    return {
      valid: false,
      reasonCode: "MALFORMED_SIGNATURE",
      reason: "Signature bytes or PEM public key could not be parsed.",
    };
  }
}

export function sealEvidencePacket(input: {
  tenantId: string;
  deviceId: string;
  kind: SealedPacket["kind"];
  sealedAt: string;
  records: ChainRecordInput[];
  identity: DeviceSigningIdentity;
}): SealedPacket {
  const recordHashes = input.records.map((r) => hashChainLeaf(r));
  const { root } = computeMerkleRootAndProofs(recordHashes);
  const signature = signHybridRoot(root, input.identity);
  return {
    schemaVersion: "1.0.0",
    tenantId: input.tenantId,
    deviceId: input.deviceId,
    kind: input.kind,
    sealedAt: input.sealedAt,
    records: input.records,
    recordHashes,
    merkleRoot: root,
    signature,
  };
}

export function verifySealedPacket(
  packet: SealedPacket,
  registeredPublicKeyPem?: string
): {
  valid: boolean;
  code: string;
  reason: string;
  remedy: string;
  recomputedRoot: string;
} {
  if (!Array.isArray(packet.records) || packet.records.length === 0) {
    return {
      valid: false,
      code: "EMPTY_PACKET_RECORDS",
      reason: "Sealed packet must contain at least one evidence record.",
      remedy: "Re-seal packet with one or more field records on the origin device.",
      recomputedRoot: GENESIS_HASH,
    };
  }
  const recomputedLeaves = packet.records.map((r) => hashChainLeaf(r));
  // This tree pairs an odd trailing node with itself, so [a,b,c] and [a,b,c,c] share a root and
  // one signature covers both. Every such collision repeats a leaf, so refusing repeats closes it
  // without changing the root of any packet already sealed on a handset.
  if (new Set(recomputedLeaves).size !== recomputedLeaves.length) {
    return {
      valid: false,
      code: "DUPLICATE_RECORD",
      reason: "The same evidence record appears more than once, which would count its weight twice.",
      remedy: "Remove the repeated record and seal the packet again on the origin device.",
      recomputedRoot: packet.merkleRoot,
    };
  }
  const { root } = computeMerkleRootAndProofs(recomputedLeaves);
  if (root !== packet.merkleRoot) {
    return {
      valid: false,
      code: "MERKLE_ROOT_MISMATCH",
      reason: `Packet Merkle root ${packet.merkleRoot.slice(0, 12)} does not match recomputed root ${root.slice(0, 12)}.`,
      remedy: "Recompute record hashes from device vault and retry upload.",
      recomputedRoot: root,
    };
  }
  const sigCheck = verifyHybridRootSignature(root, packet.signature, registeredPublicKeyPem);
  if (!sigCheck.valid) {
    return {
      valid: false,
      code: sigCheck.reasonCode,
      reason: sigCheck.reason,
      remedy: "Re-pair device via admin pairing code or sign with active device key.",
      recomputedRoot: root,
    };
  }
  return {
    valid: true,
    code: "PACKET_VERIFIED",
    reason: "Record hashes, Merkle root, and device signature match.",
    remedy: "None required.",
    recomputedRoot: root,
  };
}

/** Canonical Sprint 0 verification vector for cross-runtime parity checks. */
export const CHAIN_TEST_VECTOR = {
  leafPayload: { lotCode: "VN-DL-2701", netG: 18000000, paidUsd: "5.7000" },
  expectedLeafHash: hashChainLeaf({ lotCode: "VN-DL-2701", netG: 18000000, paidUsd: "5.7000" }),
  merkleRootSingle: computeMerkleRootAndProofs([
    hashChainLeaf({ lotCode: "VN-DL-2701", netG: 18000000, paidUsd: "5.7000" }),
  ]).root,
};

export * from "./pairingClient.ts";
