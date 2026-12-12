import crypto from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { db } from "./index.ts";
import {
  aiAuditLogs,
  custodyEvents,
  farmPlots,
  fcmSubscriptions,
  harvestLogs,
  ndviAlerts,
  type AiAuditLogRecord,
  type CustodyEventRecord,
  type FarmPlotRecord,
  type FcmSubscriptionRecord,
  type HarvestLogRecord,
  type NdviAlertRecord,
} from "./schema.ts";

const GENESIS_HASH = "0".repeat(64);
const TRUE_PRICE_FLOOR_USD = 3.0;

export function sha256Hex(payload: unknown): string {
  return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

export async function listUserPlots(userId: number): Promise<FarmPlotRecord[]> {
  try {
    return await db
      .select()
      .from(farmPlots)
      .where(eq(farmPlots.userId, userId))
      .orderBy(desc(farmPlots.createdAt))
      .limit(100);
  } catch (error) {
    throw new Error("Failed to load farm plots", { cause: error });
  }
}

export async function createFarmPlot(
  userId: number,
  input: {
    plotCode: string;
    farmName: string;
    corridor: string;
    countryCode: string;
    elevationM?: number;
    hectares?: number;
    cultivar?: string;
    ndviScore?: number;
    ndwiScore?: number;
    eudrCleared?: boolean;
    geojson: unknown;
  }
): Promise<FarmPlotRecord> {
  try {
    const [row] = await db
      .insert(farmPlots)
      .values({
        userId,
        plotCode: input.plotCode.slice(0, 64),
        farmName: input.farmName.slice(0, 160),
        corridor: input.corridor.slice(0, 64),
        countryCode: input.countryCode.slice(0, 8),
        elevationM: input.elevationM ?? 1450,
        hectares: input.hectares ?? 1.2,
        cultivar: (input.cultivar ?? "Coffea arabica").slice(0, 120),
        ndviScore: input.ndviScore ?? 0.76,
        ndwiScore: input.ndwiScore ?? 0.29,
        eudrCleared: input.eudrCleared ?? true,
        geojson: input.geojson,
      })
      .returning();
    return row;
  } catch (error) {
    throw new Error("Failed to save farm plot", { cause: error });
  }
}

export async function listUserHarvests(userId: number): Promise<HarvestLogRecord[]> {
  try {
    return await db
      .select()
      .from(harvestLogs)
      .where(eq(harvestLogs.userId, userId))
      .orderBy(desc(harvestLogs.createdAt))
      .limit(100);
  } catch (error) {
    throw new Error("Failed to load harvest logs", { cause: error });
  }
}

export async function recordHarvestLog(
  userId: number,
  input: {
    lotCode: string;
    weightKg: number;
    brixAvg?: number | null;
    moisturePct?: number | null;
    processMethod?: string;
    pricePerLbUsd?: number;
    clientMutationId?: string;
  }
): Promise<HarvestLogRecord> {
  try {
    const safePrice = Math.max(TRUE_PRICE_FLOOR_USD, Number(input.pricePerLbUsd ?? TRUE_PRICE_FLOOR_USD));
    const latest = await db
      .select({ leafHash: harvestLogs.leafHash })
      .from(harvestLogs)
      .where(eq(harvestLogs.userId, userId))
      .orderBy(desc(harvestLogs.id))
      .limit(1);
    const prevHash = latest[0]?.leafHash ?? GENESIS_HASH;
    const leafHash = sha256Hex({
      prevHash,
      userId,
      lotCode: input.lotCode,
      weightKg: input.weightKg,
      brixAvg: input.brixAvg ?? null,
      moisturePct: input.moisturePct ?? null,
      pricePerLbUsd: safePrice,
      clientMutationId: input.clientMutationId ?? null,
    });

    const [row] = await db
      .insert(harvestLogs)
      .values({
        userId,
        lotCode: input.lotCode.slice(0, 64),
        weightKg: Number(input.weightKg),
        brixAvg: input.brixAvg ?? null,
        moisturePct: input.moisturePct ?? null,
        processMethod: (input.processMethod ?? "Washed").slice(0, 64),
        pricePerLbUsd: safePrice,
        clientMutationId: input.clientMutationId?.slice(0, 128),
        leafHash,
        prevHash,
      })
      .onConflictDoUpdate({
        target: harvestLogs.clientMutationId,
        set: {
          weightKg: Number(input.weightKg),
          brixAvg: input.brixAvg ?? null,
          moisturePct: input.moisturePct ?? null,
          pricePerLbUsd: safePrice,
        },
      })
      .returning();
    return row;
  } catch (error) {
    throw new Error("Failed to persist harvest log", { cause: error });
  }
}

export async function listUserCustodyEvents(userId: number): Promise<CustodyEventRecord[]> {
  try {
    return await db
      .select()
      .from(custodyEvents)
      .where(eq(custodyEvents.userId, userId))
      .orderBy(desc(custodyEvents.createdAt))
      .limit(120);
  } catch (error) {
    throw new Error("Failed to load custody events", { cause: error });
  }
}

export async function recordCustodyEvent(
  userId: number,
  input: {
    lotCode: string;
    domain: string;
    eventType: string;
    severityTier?: number;
    sealCode?: string | null;
    tempC?: number | null;
    corridor?: string;
    notes: string;
    clientMutationId?: string;
  }
): Promise<CustodyEventRecord> {
  try {
    const latest = await db
      .select({ leafHash: custodyEvents.leafHash })
      .from(custodyEvents)
      .where(eq(custodyEvents.userId, userId))
      .orderBy(desc(custodyEvents.id))
      .limit(1);
    const prevHash = latest[0]?.leafHash ?? GENESIS_HASH;
    const leafHash = sha256Hex({
      prevHash,
      userId,
      lotCode: input.lotCode,
      domain: input.domain,
      eventType: input.eventType,
      severityTier: input.severityTier ?? 0,
      sealCode: input.sealCode ?? null,
      tempC: input.tempC ?? null,
      corridor: input.corridor ?? "COL-EU",
      notes: input.notes,
    });

    const [row] = await db
      .insert(custodyEvents)
      .values({
        userId,
        lotCode: input.lotCode.slice(0, 64),
        domain: input.domain.slice(0, 64),
        eventType: input.eventType.slice(0, 64),
        severityTier: Math.max(0, Math.min(3, Number(input.severityTier ?? 0))),
        sealCode: input.sealCode ? input.sealCode.slice(0, 64) : null,
        tempC: input.tempC ?? null,
        corridor: (input.corridor ?? "COL-EU").slice(0, 64),
        notes: input.notes.slice(0, 2000),
        clientMutationId: input.clientMutationId?.slice(0, 128),
        leafHash,
        prevHash,
      })
      .onConflictDoUpdate({
        target: custodyEvents.clientMutationId,
        set: {
          notes: input.notes.slice(0, 2000),
          severityTier: Math.max(0, Math.min(3, Number(input.severityTier ?? 0))),
        },
      })
      .returning();
    return row;
  } catch (error) {
    throw new Error("Failed to record chain-of-custody event", { cause: error });
  }
}

export async function recordAiAuditLog(input: {
  userId?: number | null;
  feature: string;
  modelId: string;
  promptSummary: string;
  verdictOrSummary: string;
  citationsJson?: unknown;
  clientAuditId?: string;
}): Promise<AiAuditLogRecord | null> {
  try {
    const reconciledHash = sha256Hex({
      userId: input.userId ?? null,
      feature: input.feature,
      modelId: input.modelId,
      promptSummary: input.promptSummary,
      verdictOrSummary: input.verdictOrSummary,
      clientAuditId: input.clientAuditId ?? null,
    });
    const [row] = await db
      .insert(aiAuditLogs)
      .values({
        userId: input.userId ?? null,
        feature: input.feature.slice(0, 64),
        modelId: input.modelId.slice(0, 64),
        promptSummary: input.promptSummary.slice(0, 1000),
        verdictOrSummary: input.verdictOrSummary.slice(0, 2000),
        citationsJson: input.citationsJson ?? null,
        clientAuditId: input.clientAuditId?.slice(0, 128),
        reconciledHash,
      })
      .onConflictDoUpdate({
        target: aiAuditLogs.clientAuditId,
        set: {
          reconciledHash,
          verdictOrSummary: input.verdictOrSummary.slice(0, 2000),
        },
      })
      .returning();
    return row;
  } catch (error) {
    console.warn("[aiAuditLogs] non-fatal audit insert skipped:", (error as Error).message);
    return null;
  }
}

export async function listAiAuditLogs(userId?: number): Promise<AiAuditLogRecord[]> {
  try {
    if (userId) {
      return await db
        .select()
        .from(aiAuditLogs)
        .where(eq(aiAuditLogs.userId, userId))
        .orderBy(desc(aiAuditLogs.createdAt))
        .limit(50);
    }
    return await db
      .select()
      .from(aiAuditLogs)
      .orderBy(desc(aiAuditLogs.createdAt))
      .limit(25);
  } catch (error) {
    throw new Error("Failed to load AI audit logs", { cause: error });
  }
}

export async function upsertFcmSubscription(
  userId: number,
  input: { fcmToken: string; platform?: string; ndviDropThreshold?: number; enabled?: boolean }
): Promise<FcmSubscriptionRecord> {
  try {
    const threshold = Math.max(0.03, Math.min(0.4, Number(input.ndviDropThreshold ?? 0.08)));
    const [row] = await db
      .insert(fcmSubscriptions)
      .values({
        userId,
        fcmToken: input.fcmToken.slice(0, 512),
        platform: (input.platform ?? "web-pwa").slice(0, 32),
        ndviDropThreshold: threshold,
        enabled: input.enabled !== false,
      })
      .onConflictDoUpdate({
        target: fcmSubscriptions.fcmToken,
        set: {
          userId,
          ndviDropThreshold: threshold,
          enabled: input.enabled !== false,
          updatedAt: new Date(),
        },
      })
      .returning();
    return row;
  } catch (error) {
    throw new Error("Failed to save FCM alert subscription", { cause: error });
  }
}

export async function listUserFcmSubscriptions(userId: number): Promise<FcmSubscriptionRecord[]> {
  try {
    return await db
      .select()
      .from(fcmSubscriptions)
      .where(and(eq(fcmSubscriptions.userId, userId), eq(fcmSubscriptions.enabled, true)))
      .limit(20);
  } catch (error) {
    throw new Error("Failed to list FCM subscriptions", { cause: error });
  }
}

export async function createNdviAlert(input: {
  userId?: number | null;
  plotCode: string;
  farmName: string;
  corridor: string;
  baselineNdvi: number;
  currentNdvi: number;
  ndviDelta: number;
  currentNdwi: number;
  severity: string;
  diagnosis: string;
  fcmDelivered: boolean;
}): Promise<NdviAlertRecord> {
  try {
    const [row] = await db
      .insert(ndviAlerts)
      .values({
        userId: input.userId ?? null,
        plotCode: input.plotCode.slice(0, 64),
        farmName: input.farmName.slice(0, 160),
        corridor: input.corridor.slice(0, 64),
        baselineNdvi: Number(input.baselineNdvi),
        currentNdvi: Number(input.currentNdvi),
        ndviDelta: Number(input.ndviDelta),
        currentNdwi: Number(input.currentNdwi),
        severity: input.severity.slice(0, 24),
        diagnosis: input.diagnosis.slice(0, 2000),
        fcmDelivered: input.fcmDelivered,
      })
      .returning();
    return row;
  } catch (error) {
    throw new Error("Failed to persist NDVI alert", { cause: error });
  }
}

export async function listNdviAlerts(userId?: number): Promise<NdviAlertRecord[]> {
  try {
    if (userId) {
      return await db
        .select()
        .from(ndviAlerts)
        .where(eq(ndviAlerts.userId, userId))
        .orderBy(desc(ndviAlerts.createdAt))
        .limit(40);
    }
    return await db
      .select()
      .from(ndviAlerts)
      .orderBy(desc(ndviAlerts.createdAt))
      .limit(20);
  } catch (error) {
    throw new Error("Failed to load NDVI alerts", { cause: error });
  }
}

export async function acknowledgeNdviAlert(userId: number, alertId: number): Promise<NdviAlertRecord | null> {
  try {
    const [row] = await db
      .update(ndviAlerts)
      .set({ acknowledged: true })
      .where(and(eq(ndviAlerts.id, alertId), eq(ndviAlerts.userId, userId)))
      .returning();
    return row ?? null;
  } catch (error) {
    throw new Error("Failed to acknowledge NDVI alert", { cause: error });
  }
}
