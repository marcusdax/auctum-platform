import { z } from "zod";

export const DecimalStringSchema = z
  .string()
  .regex(/^-?\d+\.\d{4}$/, "Money or decimal string must have exactly 4 fractional digits (numeric(14,4) parity)");

export const Sha256HexSchema = z
  .string()
  .regex(/^[a-f0-9]{64}$/i, "Expected 64-character SHA-256 hex digest");

export const ProblemDetailsSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  detail: z.string(),
  code: z.string(),
  remedy: z.string(),
  instance: z.string().optional(),
});

export type ProblemDetails = z.infer<typeof ProblemDetailsSchema>;

export const EventEnvelopeSchema = z.object({
  eventId: z.string().uuid(),
  tenantId: z.string().uuid(),
  occurredAt: z.string().datetime(),
  schemaVersion: z.literal("1.0.0"),
});

export const PlotSealedEventSchema = EventEnvelopeSchema.extend({
  topic: z.literal("plot.sealed.v1"),
  payload: z.object({
    plotId: z.string().min(1),
    farmerCode: z.string().min(1),
    areaHa: z.string(),
    geometrySha256: Sha256HexSchema,
    root: Sha256HexSchema,
    overlappingPlotIds: z.array(z.string()).default([]),
  }),
});

export const IntakeGradedEventSchema = EventEnvelopeSchema.extend({
  topic: z.literal("intake.graded.v1"),
  payload: z.object({
    lotId: z.string().min(1),
    netG: z.number().int().positive(),
    grade: z.string().min(1),
    defects: z.object({ cat1: z.number().nonnegative(), cat2: z.number().nonnegative() }),
    plotIds: z.array(z.string()).min(1),
    root: Sha256HexSchema,
  }),
});

export const AuditSealedEventSchema = EventEnvelopeSchema.extend({
  topic: z.literal("audit.sealed.v1"),
  payload: z.object({
    visitId: z.string().min(1),
    lotId: z.string().min(1),
    outcome: z.enum(["pass", "conditional", "fail"]),
    findings: z.array(z.string()),
    root: Sha256HexSchema,
  }),
});

export const PaymentAttestedEventSchema = EventEnvelopeSchema.extend({
  topic: z.literal("payment.attested.v1"),
  payload: z.object({
    lotId: z.string().min(1),
    farmerCode: z.string().min(1),
    paidUsd: DecimalStringSchema,
    floorUsd: DecimalStringSchema,
    sharePct: DecimalStringSchema,
    root: Sha256HexSchema,
  }),
});

export const ContainerSealedEventSchema = EventEnvelopeSchema.extend({
  topic: z.literal("container.sealed.v1"),
  payload: z.object({
    containerId: z.string().min(1),
    iso6346: z.string().length(11),
    scaleG: z.number().int().positive(),
    lotIds: z.array(z.string()).min(1),
    root: Sha256HexSchema,
  }),
});

export const LotDecidedEventSchema = EventEnvelopeSchema.extend({
  topic: z.literal("lot.decided.v1"),
  payload: z.object({
    lotId: z.string().min(1),
    verdict: z.enum(["ship", "hold"]),
    reasons: z.array(
      z.object({
        code: z.string(),
        severity: z.enum(["CRITICAL", "WARNING"]),
        reason: z.string(),
        remedy: z.string(),
      })
    ),
  }),
});

export const CanopyAlertEventSchema = EventEnvelopeSchema.extend({
  topic: z.literal("canopy.alert.v1"),
  payload: z.object({
    plotId: z.string().min(1),
    lossHa: z.number().nonnegative(),
    sceneDates: z.array(z.string()).min(2),
    confidence: z.number().min(0).max(1),
  }),
});

export const FilingSubmittedEventSchema = EventEnvelopeSchema.extend({
  topic: z.literal("filing.submitted.v1"),
  payload: z.object({
    filingId: z.string().uuid(),
    containerId: z.string().min(1),
    payloadSha256: Sha256HexSchema,
  }),
});

export const DomainEventSchema = z.discriminatedUnion("topic", [
  PlotSealedEventSchema,
  IntakeGradedEventSchema,
  AuditSealedEventSchema,
  PaymentAttestedEventSchema,
  ContainerSealedEventSchema,
  LotDecidedEventSchema,
  CanopyAlertEventSchema,
  FilingSubmittedEventSchema,
]);

export type DomainEvent = z.infer<typeof DomainEventSchema>;

export const PacketUploadRequestSchema = z.object({
  schemaVersion: z.literal("1.0.0"),
  tenantId: z.string().uuid(),
  deviceId: z.string().uuid(),
  kind: z.enum([
    "plot.sealed",
    "intake.graded",
    "audit.sealed",
    "payment.attested",
    "container.sealed",
  ]),
  sealedAt: z.string().datetime(),
  records: z
    .array(
      z.object({
        id: z.string().min(1),
        kind: z.string().min(1),
        tenantId: z.string().uuid(),
        sealedAt: z.string().datetime(),
        payload: z.record(z.string(), z.unknown()),
      })
    )
    .min(1),
  recordHashes: z.array(Sha256HexSchema).min(1),
  merkleRoot: Sha256HexSchema,
  signature: z.object({
    algorithm: z.literal("ed25519+ml-dsa-87-slot-v1"),
    keyId: z.string().min(1),
    ed25519PublicKeyPem: z.string().min(16),
    ed25519SignatureHex: z.string().min(32),
    mlDsa87PublicKeySha256: z.string().nullable(),
    mlDsa87AttestationSlot: z.string().min(32),
    liboqsNativeActive: z.boolean(),
  }),
});

export const DecisionCreateRequestSchema = z.object({
  verdict: z.enum(["ship", "hold"]),
  note: z.string().max(1000).optional(),
  overrideOpenCanopyReview: z.boolean().optional(),
});

export const OfferCreateRequestSchema = z.object({
  lotId: z.string().min(1),
  buyerName: z.string().min(2).max(160),
  expiresHours: z.number().int().min(1).max(720).default(168),
  discloseFarmerCode: z.boolean().default(false),
  discloseExactFarmgate: z.boolean().default(false),
  discloseCupperPanel: z.boolean().default(true),
});

export const DeskToolFlagSchema = z.enum([
  "operator_filing_desk",
  "network_register",
  "container_seal",
  "ship_hold_gate",
  "shipping_doc_reader",
  "passthrough_monitor",
  "collector_voice_check",
  "canopy_watch",
  "false_forest_appeal",
  "green_grade_camera",
  "sealed_offer_proof",
  "offer_price_band",
  "ask_the_ledger",
]);

export type DeskToolFlag = z.infer<typeof DeskToolFlagSchema>;

export const DEFAULT_DESK_FEATURE_FLAGS: Record<DeskToolFlag, boolean> = {
  operator_filing_desk: true,
  network_register: true,
  container_seal: true,
  ship_hold_gate: true,
  shipping_doc_reader: true,
  passthrough_monitor: true,
  collector_voice_check: true,
  canopy_watch: true,
  false_forest_appeal: true,
  green_grade_camera: true,
  sealed_offer_proof: true,
  offer_price_band: true,
  ask_the_ledger: true,
};

export const ExceptionDispositionRequestSchema = z.object({
  action: z.enum(["RELEASE", "SORT_CLEAN", "DISCOUNT_ESCROW", "REJECT_RETURN"]),
  reviewerActorId: z.string().min(2).max(120),
  reason: z.string().min(8).max(1000),
  remedy: z.string().min(8).max(1000),
  blindSampleRef: z.string().max(80).optional(),
  clientMutationId: z.string().min(4).max(128).optional(),
});

export const RetainedSampleCreateSchema = z.object({
  lotId: z.string().min(1).max(64),
  containerId: z.string().max(64).optional(),
  sealCode: z.string().min(3).max(64),
  sampleWeightG: z.number().int().min(100).max(100000).default(350),
  storageTempC: z.number().min(0).max(30).default(12),
  relativeHumidityPct: z.number().min(20).max(85).default(52),
  panelBlindCode: z.string().min(4).max(64).optional(),
});

export const KeyRotationRequestSchema = z.object({
  deviceId: z.string().uuid(),
  reason: z.enum(["scheduled_rotation", "suspected_compromise", "device_decommissioned"]),
  newPublicKeyEd25519: z.string().min(16),
  newPublicKeyMlDsa: z.string().nullable().optional(),
  confirmOperatorReview: z.boolean(),
});

export const PasskeyChallengeRequestSchema = z.object({
  actorUid: z.string().min(2).max(128),
  displayName: z.string().min(2).max(128).default("AUCTUM Desk Steward"),
  ceremony: z.enum(["registration", "authentication"]).default("registration"),
});

