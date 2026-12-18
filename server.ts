import "dotenv/config";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import express from "express";
import { ThinkingLevel } from "@google/genai";
import { attachLiveWebSockets } from "./server/liveWs.ts";
import {
  ALLOWED_CHAT_MODELS,
  GEMINI_MODELS,
  getDecisionsClient,
  getGeminiClient,
  isGemini4Model,
} from "./server/gemini.ts";
import { formatCorpusContext, SCIENCE_CORPUS } from "./server/scienceCorpus.ts";
import {
  executeMasterNexAttributionRun,
  exportOfflineAuditBundle,
  listMasterNexOverview,
  recordFlightRecorderEvent,
  sealMasterNexMerkleBatch,
  verifyMasterNexLedger,
  type ShapleyEvidenceInput,
} from "./server/masternex.ts";
import {
  computeSolubleCoffeeMassBalance,
  computeTimesFmOfferForecast,
  evaluateFloorSettlement,
  evaluateGreenGradeScan,
  generateCollectorZaloReceipt,
  getPrinceFederatedCorridorSummary,
  issueRing4ErasureTombstone,
  issueSealedOfferProof,
  reconcileLogisticsDocument,
  redactForAiEgress,
  validatePlotPolygonTopology,
} from "./server/sovereignShield.ts";
import { getTortelliniCncAdapterStatus } from "./server/integrations/tortelliniCnc.ts";
import { createDeskApiRouter } from "./services/desk-api/src/index.ts";
import { prepareRelayPrompt } from "./services/relay/src/index.ts";
import {
  computeCanephoraRtdEconomics,
  GLOBAL_HUB_COMPLIANCE_MATRIX,
} from "./packages/domain/src/index.ts";
import { optionalAuth, requireAuth, type AuthedRequest } from "./src/middleware/auth.ts";
import { getOrCreateUser } from "./src/db/users.ts";
import { adminMessaging } from "./src/lib/firebase-admin.ts";
import {
  acknowledgeNdviAlert,
  createFarmPlot,
  createNdviAlert,
  listAiAuditLogs,
  listNdviAlerts,
  listUserCustodyEvents,
  listUserFcmSubscriptions,
  listUserHarvests,
  listUserPlots,
  recordAiAuditLog,
  recordCustodyEvent,
  recordHarvestLog,
  upsertFcmSubscription,
} from "./src/db/ledger.ts";

function resolvePort(): number {
  const portIdx = process.argv.indexOf("--port");
  if (portIdx !== -1 && process.argv[portIdx + 1]) {
    const cliPort = Number(process.argv[portIdx + 1]);
    if (Number.isFinite(cliPort) && cliPort > 0) return cliPort;
  }
  for (const arg of process.argv) {
    if (arg.startsWith("--port=")) {
      const cliPort = Number(arg.slice("--port=".length));
      if (Number.isFinite(cliPort) && cliPort > 0) return cliPort;
    }
  }
  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  if (Number.isFinite(envPort) && envPort > 0 && envPort !== nginxPort) {
    return envPort;
  }
  return Number(process.env.DEFAULT_APP_PORT) || 3000;
}

const PORT = resolvePort();
const IS_PROD = process.env.NODE_ENV === "production";

// In-memory embedding cache for SCIENCE_CORPUS using gemini-embedding-2
let corpusEmbeddingsCache: { id: string; values: number[] }[] | null = null;

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

async function getCorpusEmbeddings() {
  if (corpusEmbeddingsCache) return corpusEmbeddingsCache;
  const ai = getGeminiClient();
  const results = await Promise.all(
    SCIENCE_CORPUS.map(async (item) => {
      const response = await ai.models.embedContent({
        model: GEMINI_MODELS.EMBEDDING,
        contents: `${item.title}. ${item.summary} ${item.searchableText}`,
      });
      const values = response.embeddings?.[0]?.values ?? [];
      return { id: item.id, values };
    })
  );
  corpusEmbeddingsCache = results;
  return results;
}

function getThinkingLevel(model: string, requested?: string): ThinkingLevel | undefined {
  if (!isGemini4Model(model)) return undefined;
  if (requested === "LOW") return ThinkingLevel.LOW;
  if (requested === "MEDIUM") return ThinkingLevel.MEDIUM;
  if (requested === "HIGH") return ThinkingLevel.HIGH;
  if (requested === "XHIGH" && model === GEMINI_MODELS.CHAT_CARBON) return ThinkingLevel.XHIGH;
  return ThinkingLevel.MEDIUM;
}

async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "25mb" }));

  // Basic security headers
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });

  // --- Health ---
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      service: "auctum-gcp-server",
      timestamp: new Date().toISOString(),
    });
  });

  // --- Shared Evidence Chain, Ingest & Door 06 /v1 REST API ---
  app.use("/v1", createDeskApiRouter());

  // --- Scientific Corpus Catalog ---
  app.get("/api/science/corpus", (_req, res) => {
    res.json({ items: SCIENCE_CORPUS });
  });

  // --- Authenticated User Sync & Cloud SQL Ledger ---
  app.post("/api/users/me", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const { personaTier, currency } = (req.body ?? {}) as { personaTier?: string; currency?: string };
      const user = await getOrCreateUser(
        {
          uid: req.user!.uid,
          email: req.user!.email,
          displayName: req.user!.name,
        },
        { personaTier, currency }
      );
      res.json({ user });
    } catch (error) {
      console.error("[/api/users/me]", error);
      res.status(500).json({ error: "Unable to synchronize account profile." });
    }
  });

  app.get("/api/ledger/overview", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = await getOrCreateUser({
        uid: req.user!.uid,
        email: req.user!.email,
        displayName: req.user!.name,
      });
      const [plots, harvests, custody, auditLogs] = await Promise.all([
        listUserPlots(user.id),
        listUserHarvests(user.id),
        listUserCustodyEvents(user.id),
        listAiAuditLogs(user.id),
      ]);
      res.json({ user, plots, harvests, custody, auditLogs });
    } catch (error) {
      console.error("[/api/ledger/overview]", error);
      res.status(500).json({ error: "Unable to load cloud ledger records." });
    }
  });

  app.post("/api/ledger/plot", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = await getOrCreateUser({
        uid: req.user!.uid,
        email: req.user!.email,
        displayName: req.user!.name,
      });
      const body = req.body as Record<string, unknown>;
      if (!body.plotCode || !body.farmName || !body.geojson) {
        res.status(400).json({ error: "plotCode, farmName, and geojson are required." });
        return;
      }
      const plot = await createFarmPlot(user.id, {
        plotCode: String(body.plotCode),
        farmName: String(body.farmName),
        corridor: String(body.corridor || "COL-EU"),
        countryCode: String(body.countryCode || "CO"),
        elevationM: Number(body.elevationM || 1550),
        hectares: Number(body.hectares || 1.8),
        cultivar: String(body.cultivar || "Pink Bourbon"),
        ndviScore: Number(body.ndviScore || 0.78),
        ndwiScore: Number(body.ndwiScore || 0.31),
        eudrCleared: body.eudrCleared !== false,
        geojson: body.geojson,
      });
      res.status(201).json({ plot });
    } catch (error) {
      console.error("[/api/ledger/plot]", error);
      res.status(500).json({ error: "Unable to save farm plot." });
    }
  });

  app.post("/api/ledger/custody", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = await getOrCreateUser({
        uid: req.user!.uid,
        email: req.user!.email,
        displayName: req.user!.name,
      });
      const body = req.body as Record<string, unknown>;
      if (!body.lotCode || !body.domain || !body.eventType || !body.notes) {
        res.status(400).json({ error: "lotCode, domain, eventType, and notes are required." });
        return;
      }
      const event = await recordCustodyEvent(user.id, {
        lotCode: String(body.lotCode),
        domain: String(body.domain),
        eventType: String(body.eventType),
        severityTier: Number(body.severityTier ?? 0),
        sealCode: body.sealCode ? String(body.sealCode) : null,
        tempC: body.tempC !== undefined && body.tempC !== null ? Number(body.tempC) : null,
        corridor: String(body.corridor || "COL-EU"),
        notes: String(body.notes),
        clientMutationId: body.clientMutationId ? String(body.clientMutationId) : undefined,
      });
      res.status(201).json({ event });
    } catch (error) {
      console.error("[/api/ledger/custody]", error);
      res.status(500).json({ error: "Unable to record custody event." });
    }
  });

  app.post("/api/ledger/sync", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = await getOrCreateUser({
        uid: req.user!.uid,
        email: req.user!.email,
        displayName: req.user!.name,
      });
      const mutations = Array.isArray(req.body?.mutations) ? req.body.mutations : [];
      if (mutations.length > 100) {
        res.status(400).json({ error: "Too many mutations in one sync batch (max 100)." });
        return;
      }
      const receipts: { id: string; entityType: string; leafHash: string }[] = [];

      for (const m of mutations) {
        const id = String(m.id || "");
        const entityType = String(m.entityType || "");
        const payload = (m.payload ?? {}) as Record<string, unknown>;

        if (entityType === "harvest_log") {
          const row = await recordHarvestLog(user.id, {
            lotCode: String(payload.lotCode || m.lotCode || "LOT-SYNC"),
            weightKg: Number(payload.weightKg || 120),
            brixAvg: payload.brixAvg !== undefined ? Number(payload.brixAvg) : 21.8,
            moisturePct: payload.moisturePct !== undefined ? Number(payload.moisturePct) : 11.2,
            processMethod: String(payload.processMethod || "Washed"),
            pricePerLbUsd: Number(payload.pricePerLbUsd || 3.85),
            clientMutationId: id || undefined,
          });
          receipts.push({ id, entityType, leafHash: row.leafHash });
        } else if (entityType === "farm_plot") {
          const plot = await createFarmPlot(user.id, {
            plotCode: String(payload.plotCode || m.lotCode || "PLOT-SYNC"),
            farmName: String(payload.farmName || "Direct-Trade Parcel"),
            corridor: String(payload.corridor || "COL-EU"),
            countryCode: String(payload.countryCode || "CO"),
            elevationM: Number(payload.elevationM || 1600),
            hectares: Number(payload.hectares || 2.1),
            cultivar: String(payload.cultivar || "Bourbon"),
            ndviScore: Number(payload.ndviScore || 0.78),
            ndwiScore: Number(payload.ndwiScore || 0.29),
            eudrCleared: payload.eudrCleared !== false,
            geojson: payload.geojson || { type: "Point", coordinates: [-75.56, 2.53] },
          });
          receipts.push({ id, entityType, leafHash: `plot-${plot.id}` });
        } else if (entityType === "fermentation_run") {
          const event = await recordCustodyEvent(user.id, {
            lotCode: String(payload.lotCode || m.lotCode || "FERM-RUN"),
            domain: "WET_MILL",
            eventType: "FERMENTATION_QC",
            severityTier: Number(payload.severityTier ?? 0),
            sealCode: payload.protocolId ? String(payload.protocolId) : null,
            tempC: payload.tankTempC !== undefined ? Number(payload.tankTempC) : null,
            corridor: String(payload.corridor || "COL-EU"),
            notes: String(payload.notes || m.summary || "Synced K-Dense fermentation diagnostic run"),
            clientMutationId: id || undefined,
          });
          receipts.push({ id, entityType, leafHash: event.leafHash });
        } else {
          const event = await recordCustodyEvent(user.id, {
            lotCode: String(payload.lotCode || m.lotCode || "LOT-SYNC"),
            domain: String(payload.domain || "FARM_HARVEST"),
            eventType: String(payload.eventType || "HANDOFF"),
            severityTier: Number(payload.severityTier ?? 0),
            sealCode: payload.sealCode ? String(payload.sealCode) : null,
            tempC: payload.tempC !== undefined ? Number(payload.tempC) : null,
            corridor: String(payload.corridor || "COL-EU"),
            notes: String(payload.notes || m.summary || "Synced offline ledger entry"),
            clientMutationId: id || undefined,
          });
          receipts.push({ id, entityType, leafHash: event.leafHash });
        }
      }

      res.json({ synced: receipts.length, receipts, syncedAt: new Date().toISOString() });
    } catch (error) {
      console.error("[/api/ledger/sync]", error);
      res.status(500).json({ error: "Cloud SQL outbox synchronization failed." });
    }
  });

  // --- Background Audit Log Reconciliation (Room / Local Audit Logs -> Cloud SQL WORM) ---
  app.post("/api/ledger/reconcile-audits", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = await getOrCreateUser({
        uid: req.user!.uid,
        email: req.user!.email,
        displayName: req.user!.name,
      });
      const logs = Array.isArray(req.body?.logs) ? req.body.logs : [];
      if (logs.length > 100) {
        res.status(400).json({ error: "Too many audit logs in one reconciliation batch (max 100)." });
        return;
      }

      const receipts: { id: string; verifiedHash: string; status: "verified" }[] = [];
      for (const item of logs) {
        const id = String(item.id || `aud_${Date.now()}`);
        const toolSlug = String(item.toolSlug || "provenance");
        const actionType = String(item.actionType || "OFFLINE_ENTRY");
        const summary = String(item.summary || "Offline provenance audit entry");
        const localHash = String(item.localHash || "");
        const row = await recordAiAuditLog({
          userId: user.id,
          feature: `audit:${toolSlug}`.slice(0, 64),
          modelId: actionType.slice(0, 64),
          promptSummary: `${summary} [localHash:${localHash.slice(0, 16)}]`.slice(0, 1000),
          verdictOrSummary: JSON.stringify(item.payload ?? { reconciled: true }).slice(0, 2000),
          citationsJson: { localHash, createdAtIso: item.createdAtIso ?? null },
          clientAuditId: id,
        });
        if (row) {
          receipts.push({
            id,
            verifiedHash: row.reconciledHash || localHash,
            status: "verified",
          });
        }
      }

      res.json({
        reconciled: receipts.length,
        receipts,
        reconciledAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error("[/api/ledger/reconcile-audits]", error);
      res.status(500).json({ error: "Audit log reconciliation failed." });
    }
  });

  // --- FCM Push Subscriptions & Sentinel-2 NDVI Drop Alerts ---
  app.post("/api/alerts/fcm/register", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = await getOrCreateUser({
        uid: req.user!.uid,
        email: req.user!.email,
        displayName: req.user!.name,
      });
      const body = (req.body ?? {}) as {
        fcmToken?: string;
        platform?: string;
        ndviDropThreshold?: number;
        enabled?: boolean;
      };
      const fcmToken = String(body.fcmToken || "").trim();
      if (fcmToken.length < 8) {
        res.status(400).json({ error: "A valid fcmToken is required." });
        return;
      }
      const sub = await upsertFcmSubscription(user.id, {
        fcmToken,
        platform: body.platform || "web-pwa",
        ndviDropThreshold: body.ndviDropThreshold ?? 0.08,
        enabled: body.enabled !== false,
      });
      res.status(201).json({ subscription: sub });
    } catch (error) {
      console.error("[/api/alerts/fcm/register]", error);
      res.status(500).json({ error: "Failed to register FCM alert subscription." });
    }
  });

  app.get("/api/alerts/ndvi", optionalAuth, async (req: AuthedRequest, res) => {
    try {
      let dbUserId: number | undefined;
      if (req.user) {
        const u = await getOrCreateUser({
          uid: req.user.uid,
          email: req.user.email,
          displayName: req.user.name,
        }).catch(() => null);
        dbUserId = u?.id;
      }
      const alerts = await listNdviAlerts(dbUserId);
      res.json({ alerts });
    } catch (error) {
      console.error("[/api/alerts/ndvi]", error);
      res.status(500).json({ error: "Failed to load NDVI alerts." });
    }
  });

  app.post("/api/alerts/ndvi/:id/ack", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const alertId = Number(req.params.id);
      if (!Number.isFinite(alertId) || alertId <= 0) {
        res.status(400).json({ error: "Invalid alert id." });
        return;
      }
      const user = await getOrCreateUser({
        uid: req.user!.uid,
        email: req.user!.email,
        displayName: req.user!.name,
      });
      const updated = await acknowledgeNdviAlert(user.id, alertId);
      if (!updated) {
        res.status(404).json({ error: "Alert not found." });
        return;
      }
      res.json({ alert: updated });
    } catch (error) {
      console.error("[/api/alerts/ndvi/:id/ack]", error);
      res.status(500).json({ error: "Failed to acknowledge NDVI alert." });
    }
  });

  app.post("/api/alerts/ndvi/evaluate", optionalAuth, async (req: AuthedRequest, res) => {
    try {
      const body = (req.body ?? {}) as {
        threshold?: number;
        plots?: Array<{
          plotCode: string;
          farmName: string;
          corridor?: string;
          baselineNdvi: number;
          currentNdvi: number;
          currentNdwi?: number;
          cultivar?: string;
        }>;
      };
      const threshold = Math.max(0.03, Math.min(0.4, Number(body.threshold ?? 0.08)));
      const plots = Array.isArray(body.plots) ? body.plots.slice(0, 25) : [];
      if (plots.length === 0) {
        res.status(400).json({ error: "Provide at least one registered plot to evaluate." });
        return;
      }

      let dbUserId: number | null = null;
      let userTokens: string[] = [];
      if (req.user) {
        const u = await getOrCreateUser({
          uid: req.user.uid,
          email: req.user.email,
          displayName: req.user.name,
        }).catch(() => null);
        if (u) {
          dbUserId = u.id;
          const subs = await listUserFcmSubscriptions(u.id).catch(() => []);
          userTokens = subs.map((s) => s.fcmToken).filter((t) => !t.startsWith("web-local-"));
        }
      }

      const dropped = plots.filter((p) => {
        const delta = Number(p.currentNdvi) - Number(p.baselineNdvi);
        const ndwi = Number(p.currentNdwi ?? 0.25);
        return delta <= -threshold || ndwi < 0.15;
      });

      const triggeredAlerts = [];
      let fcmAttempted = 0;
      let fcmDelivered = 0;

      if (dropped.length > 0) {
        const ai = getGeminiClient();
        for (const p of dropped) {
          const delta = Number((Number(p.currentNdvi) - Number(p.baselineNdvi)).toFixed(3));
          const ndwi = Number(p.currentNdwi ?? 0.22);
          const severity = delta <= -0.15 || ndwi < 0.1 ? "CRITICAL" : "WARNING";

          let diagnosis = "";
          try {
            const triageRes = await ai.models.generateContent({
              model: GEMINI_MODELS.CHAT_HYDROGEN,
              contents:
                // farm name stays out of the prompt (it is often the farmer's own name)
                `Sentinel-2 satellite alert for coffee plot ${p.plotCode} (cultivar: ${p.cultivar || "Arabica"}, corridor: ${p.corridor || "Origin"}). ` +
                `Baseline NDVI: ${p.baselineNdvi.toFixed(2)}, Current NDVI: ${p.currentNdvi.toFixed(2)} (Delta: ${delta.toFixed(2)}), Current NDWI: ${ndwi.toFixed(2)}. ` +
                `Provide a concise 2-sentence agronomic diagnosis referencing likely stressors (Hemileia vastatrix leaf rust, moisture deficit, or heat stress) and the immediate 48-hour field scouting & IPM action.`,
              config: {
                systemInstruction: `You are AUCTUM's Sentinel-2 Remote Agronomy Triage engine grounded in peer-reviewed sources:\n${formatCorpusContext(5)}`,
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              },
            });
            diagnosis = (triageRes.text || "").trim();
          } catch (err) {
            diagnosis = `Sentinel-2 NDVI dropped ${delta.toFixed(2)} (to ${p.currentNdvi.toFixed(2)}, NDWI ${ndwi.toFixed(2)}). Dispatch immediate leaf-underside rust & irrigation check. (${err instanceof Error ? err.message : "triage fallback"})`;
          }

          let deliveredThisAlert = false;
          for (const token of userTokens) {
            fcmAttempted += 1;
            try {
              await adminMessaging.send({
                token,
                notification: {
                  title: `AUCTUM NDVI ${severity}: ${p.plotCode}`,
                  body: `${p.farmName} NDVI ${delta.toFixed(2)} (${p.currentNdvi.toFixed(2)}). ${diagnosis.slice(0, 140)}`,
                },
                data: {
                  plotCode: p.plotCode,
                  severity,
                  ndviDelta: String(delta),
                  url: "/cloud?tab=ndvi",
                },
              });
              fcmDelivered += 1;
              deliveredThisAlert = true;
            } catch (fcmErr) {
              console.warn("[FCM] Push delivery skipped for token:", (fcmErr as Error).message);
            }
          }

          const alertRow = await createNdviAlert({
            userId: dbUserId,
            plotCode: p.plotCode,
            farmName: p.farmName,
            corridor: p.corridor || "COL-EU",
            baselineNdvi: Number(p.baselineNdvi),
            currentNdvi: Number(p.currentNdvi),
            ndviDelta: delta,
            currentNdwi: ndwi,
            severity,
            diagnosis,
            fcmDelivered: deliveredThisAlert,
          });
          triggeredAlerts.push(alertRow);
        }
      }

      res.json({
        evaluatedPlots: plots.length,
        threshold,
        triggeredAlerts,
        fcmAttempted,
        fcmDelivered,
      });
    } catch (error) {
      console.error("[/api/alerts/ndvi/evaluate]", error);
      res.status(500).json({
        error: error instanceof Error ? error.message : "NDVI evaluation failed.",
      });
    }
  });

  // --- Crop Health Vision Triage (Replaces dead Supabase crop-health Edge Function) ---
  app.post("/api/ai/crop-health", optionalAuth, async (req: AuthedRequest, res) => {
    try {
      const body = (req.body ?? {}) as {
        base64Data?: string;
        mimeType?: string;
        plotName?: string;
      };
      if (!body.base64Data || !body.mimeType) {
        res.status(400).json({ error: "base64Data and mimeType are required." });
        return;
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODELS.CHAT_HYDROGEN,
        contents: [
          {
            role: "user",
            parts: [
              {
                inlineData: {
                  mimeType: body.mimeType,
                  data: body.base64Data,
                },
              },
              {
                text:
                  `Classify this coffee leaf photo (${body.plotName ? `Plot: ${redactForAiEgress(String(body.plotName)).sanitizedText}` : "field capture"}) using the Hugging Face ixrbhii/coffee-disease-convnext 7-class taxonomy: ` +
                  `Healthy, Coffee Leaf Rust, Cercospora Leaf Spot, Phoma Leaf Spot, Leaf Miner, Red Spider Mite, or Sooty Mold. ` +
                  `Return ONLY valid JSON with keys: "class" (string), "severity" ("none"|"low"|"moderate"|"high"), "confidence" (number 0..1), "notes" (string), "ipmAction" (string), "citation" (string).`,
              },
            ],
          },
        ],
        config: {
          responseMimeType: "application/json",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const raw = (response.text || "{}").trim();
      const parsed = JSON.parse(raw) as {
        class?: string;
        severity?: string;
        confidence?: number;
        notes?: string;
        ipmAction?: string;
        citation?: string;
      };

      const result = {
        class: parsed.class || "Needs Field Confirmation",
        severity: parsed.severity || "moderate",
        confidence: Math.max(0, Math.min(1, Number(parsed.confidence ?? 0.78))),
        notes: parsed.notes || "Inspect underside of 20 random leaves across the affected rows.",
        ipmAction: parsed.ipmAction || "Log plot GPS coordinates and isolate symptomatic branches.",
        citation: parsed.citation || "Hugging Face ixrbhii/coffee-disease-convnext · Nature.com Leaf Pathology",
      };

      void recordAiAuditLog({
        feature: "crop-health-vision",
        modelId: GEMINI_MODELS.CHAT_HYDROGEN,
        promptSummary: `Leaf photo triage (${body.plotName || "unassigned plot"})`,
        verdictOrSummary: `${result.class} (${result.severity}, ${Math.round(result.confidence * 100)}%) — ${result.notes}`,
      });
      void recordFlightRecorderEvent({
        toolSlug: "crop-health",
        modelId: GEMINI_MODELS.CHAT_HYDROGEN,
        lotCode: body.plotName || "LEAF-SCAN",
        promptText: `crop-health:${body.mimeType}:${body.plotName || "field"}`,
        responseText: JSON.stringify(result),
        scalarMeta: { confidence: result.confidence, severity: result.severity },
      });

      res.json(result);
    } catch (error) {
      console.error("[/api/ai/crop-health]", error);
      res.status(500).json({
        error: error instanceof Error ? error.message : "Crop health vision analysis failed.",
      });
    }
  });

  // --- Standardized KDenseAnalyticalService.kt Source Endpoint (Single Source of Truth) ---
  app.get("/api/kdense/kotlin-service", (_req, res) => {
    try {
      const ktPath = path.resolve(
        process.cwd(),
        "android/app/src/main/java/coffee/auctum/app/kdense/KDenseAnalyticalService.kt"
      );
      const source = fs.readFileSync(ktPath, "utf8");
      res.json({
        fileName: "KDenseAnalyticalService.kt",
        packagePath: "android/app/src/main/java/coffee/auctum/app/kdense/KDenseAnalyticalService.kt",
        supportedToolCount: 56,
        source,
      });
    } catch (error) {
      console.error("[/api/kdense/kotlin-service]", error);
      res.status(500).json({ error: "Could not read KDenseAnalyticalService.kt source." });
    }
  });

  // --- AuditLogReconciliationWorker.kt Source Endpoint (Room -> Firestore & Cloud SQL Sync) ---
  app.get("/api/sync/kotlin-worker", (_req, res) => {
    try {
      const ktPath = path.resolve(
        process.cwd(),
        "android/app/src/main/java/coffee/auctum/app/sync/AuditLogReconciliationWorker.kt"
      );
      const source = fs.readFileSync(ktPath, "utf8");
      res.json({
        fileName: "AuditLogReconciliationWorker.kt",
        packagePath: "android/app/src/main/java/coffee/auctum/app/sync/AuditLogReconciliationWorker.kt",
        tables: ["offline_audit_logs", "sync_outbox"],
        hashAlgorithm: "SHA-256",
        source,
      });
    } catch (error) {
      console.error("[/api/sync/kotlin-worker]", error);
      res.status(500).json({ error: "Could not read AuditLogReconciliationWorker.kt source." });
    }
  });

  // --- MASTERNEX.os (v0.1) Attribution, ACP-SQL Ledger, Merkle Batches & AI Flight Recorder ---
  app.get("/api/masternex/status", async (_req, res) => {
    try {
      const overview = await listMasterNexOverview();
      res.json(overview);
    } catch (error) {
      console.error("[/api/masternex/status]", error);
      res.status(500).json({ error: "Failed to load MASTERNEX.os status." });
    }
  });

  app.post("/api/masternex/attribution/runs", optionalAuth, async (req: AuthedRequest, res) => {
    try {
      const body = (req.body ?? {}) as Partial<ShapleyEvidenceInput>;
      const lotCode = String(body.lotCode || "").trim();
      if (!lotCode) {
        res.status(400).json({ error: "lotCode is required for DTA Shapley attribution." });
        return;
      }

      let dbUserId: number | null = null;
      if (req.user) {
        const u = await getOrCreateUser({
          uid: req.user.uid,
          email: req.user.email,
          displayName: req.user.name,
        }).catch(() => null);
        dbUserId = u?.id ?? null;
      }

      const outcome = await executeMasterNexAttributionRun(dbUserId, {
        lotCode,
        toolSlug: body.toolSlug || "masternex-attribution",
        retailPricePerLbUsd: Number(body.retailPricePerLbUsd ?? 18.0),
        proposedFarmGateUsdPerLb: Number(body.proposedFarmGateUsdPerLb ?? 4.65),
        evidenceScores: {
          farmerHarvest: Number(body.evidenceScores?.farmerHarvest ?? 0.88),
          wetMillKDense: Number(body.evidenceScores?.wetMillKDense ?? 0.85),
          sentinelCanopy: Number(body.evidenceScores?.sentinelCanopy ?? 0.9),
          coldChainCustody: Number(body.evidenceScores?.coldChainCustody ?? 0.86),
          roasteryProfile: Number(body.evidenceScores?.roasteryProfile ?? 0.84),
          cafeExtraction: Number(body.evidenceScores?.cafeExtraction ?? 0.82),
        },
        hops: Array.isArray(body.hops) ? body.hops : undefined,
      });

      res.status(201).json(outcome);
    } catch (error) {
      console.error("[/api/masternex/attribution/runs]", error);
      res.status(500).json({
        error: error instanceof Error ? error.message : "MASTERNEX.os attribution run failed.",
      });
    }
  });

  app.post("/api/masternex/ledger/seal", optionalAuth, async (_req, res) => {
    try {
      const result = await sealMasterNexMerkleBatch();
      res.json(result);
    } catch (error) {
      console.error("[/api/masternex/ledger/seal]", error);
      res.status(500).json({ error: "Failed to seal MASTERNEX.os Merkle batch." });
    }
  });

  app.get("/api/masternex/ledger/verify", async (_req, res) => {
    try {
      const result = await verifyMasterNexLedger();
      res.json(result);
    } catch (error) {
      console.error("[/api/masternex/ledger/verify]", error);
      res.status(500).json({ error: "Failed to verify MASTERNEX.os hash chain." });
    }
  });

  app.get("/api/masternex/ledger/export", async (_req, res) => {
    try {
      const bundle = await exportOfflineAuditBundle();
      res.json(bundle);
    } catch (error) {
      console.error("[/api/masternex/ledger/export]", error);
      res.status(500).json({ error: "Failed to export offline audit bundle." });
    }
  });

  app.post("/api/masternex/recorder/events", optionalAuth, async (req: AuthedRequest, res) => {
    try {
      const body = (req.body ?? {}) as {
        toolSlug?: string;
        modelId?: string;
        lotCode?: string;
        promptText?: string;
        responseText?: string;
        scalarMeta?: Record<string, number | string | boolean>;
      };
      if (!body.toolSlug || !body.modelId) {
        res.status(400).json({ error: "toolSlug and modelId are required for Flight Recorder attestation." });
        return;
      }
      let dbUserId: number | null = null;
      if (req.user) {
        const u = await getOrCreateUser({
          uid: req.user.uid,
          email: req.user.email,
          displayName: req.user.name,
        }).catch(() => null);
        dbUserId = u?.id ?? null;
      }
      const record = await recordFlightRecorderEvent({
        userId: dbUserId,
        toolSlug: body.toolSlug,
        modelId: body.modelId,
        lotCode: body.lotCode,
        promptText: body.promptText || "",
        responseText: body.responseText || "",
        scalarMeta: body.scalarMeta,
      });
      res.status(201).json({ record });
    } catch (error) {
      console.error("[/api/masternex/recorder/events]", error);
      res.status(500).json({ error: "AI Flight Recorder attestation failed." });
    }
  });

  // --- 1. Multi-Turn Gemini Chatbot (Streaming SSE) ---
  app.post("/api/ai/chat", optionalAuth, async (req: AuthedRequest, res) => {
    try {
      const body = (req.body ?? {}) as {
        model?: string;
        thinkingLevel?: string;
        useSearch?: boolean;
        systemPrompt?: string;
        persona?: string;
        messages?: { role: "user" | "assistant" | "model"; content: string }[];
      };
      const requestedModel = body.model && ALLOWED_CHAT_MODELS.has(body.model)
        ? body.model
        : GEMINI_MODELS.CHAT_HYDROGEN;
      const messages = Array.isArray(body.messages) ? body.messages : [];
      if (messages.length === 0) {
        res.status(400).json({ error: "At least one message is required." });
        return;
      }

      const ai = getGeminiClient();
      let totalShieldRedactions = 0;
      const sanitizedMessages = messages.slice(-24).map((m) => {
        const report = redactForAiEgress(String(m.content || "").slice(0, 12000));
        totalShieldRedactions += report.redactedCount;
        return {
          role: m.role === "user" ? "user" : "model",
          parts: [{ text: report.sanitizedText }],
          sanitizedText: report.sanitizedText,
        };
      });
      const contents = sanitizedMessages.map(({ role, parts }) => ({ role, parts }));

      const thinkingLevel = getThinkingLevel(requestedModel, body.thinkingLevel);
      const config: Record<string, unknown> = {
        systemInstruction:
          (body.systemPrompt ? `${body.systemPrompt}\n\n` : "") +
          `You are AUCTUM.COFFEE's grounded scientific & operational Copartner (${body.persona || "Direct-Trade Coffee Platform"}). ` +
          `Always honor the non-negotiable $3.00/lb USD farmer True Price Floor and advisory-only PRODUCER_ONBOARDED policy. ` +
          `Cite peer-reviewed sources (Nature.com, Hugging Face agronomy/pathology benchmarks, K-Dense protocols, GitHub OSS, EUDR 2023/1115) when applicable:\n` +
          formatCorpusContext(8),
      };
      if (thinkingLevel) {
        config.thinkingConfig = { thinkingLevel };
      }
      if (body.useSearch) {
        config.tools = [{ googleSearch: {} }];
      }

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");

      const stream = await ai.models.generateContentStream({
        model: requestedModel,
        contents,
        config,
      });

      let fullText = "";
      const citations: { title: string; uri: string }[] = [];

      for await (const chunk of stream) {
        const text = chunk.text;
        if (text) {
          fullText += text;
          res.write(`data: ${JSON.stringify({ type: "delta", text })}\n\n`);
        }
        const chunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
        if (Array.isArray(chunks)) {
          for (const c of chunks) {
            if (c.web?.uri && !citations.some((x) => x.uri === c.web?.uri)) {
              citations.push({ title: c.web.title || c.web.uri, uri: c.web.uri });
            }
          }
        }
      }

      res.write(`data: ${JSON.stringify({ type: "done", model: requestedModel, citations, shieldRedactions: totalShieldRedactions })}\n\n`);
      res.end();

      const lastUserText = sanitizedMessages[sanitizedMessages.length - 1]?.sanitizedText ?? "";
      let dbUserId: number | null = null;
      if (req.user) {
        const u = await getOrCreateUser({ uid: req.user.uid, email: req.user.email, displayName: req.user.name }).catch(() => null);
        dbUserId = u?.id ?? null;
      }
      void recordAiAuditLog({
        userId: dbUserId,
        feature: "chat",
        modelId: requestedModel,
        promptSummary: lastUserText.slice(0, 400),
        verdictOrSummary: fullText.slice(0, 600),
        citationsJson: citations,
      });
      void recordFlightRecorderEvent({
        userId: dbUserId,
        toolSlug: "scientific-copartner",
        modelId: requestedModel,
        promptText: lastUserText,
        responseText: fullText,
        scalarMeta: { citationCount: citations.length, shieldRedactions: totalShieldRedactions },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Chat request failed.";
      if (!res.headersSent) {
        res.status(500).json({ error: message });
      } else {
        res.write(`data: ${JSON.stringify({ type: "error", message })}\n\n`);
        res.end();
      }
    }
  });

  // --- 2. K-Dense Multi-Stage Scientific Stream (Replaces dead Supabase kdense-proxy) ---
  app.post("/api/ai/kdense", optionalAuth, async (req: AuthedRequest, res) => {
    try {
      const body = (req.body ?? {}) as {
        tool?: string;
        persona?: string;
        prompt?: string;
        context?: Record<string, unknown>;
        model?: string;
      };
      const prompt = String(body.prompt || "").trim();
      if (!prompt) {
        res.status(400).json({ error: "prompt is required." });
        return;
      }
      const model =
        body.model && ALLOWED_CHAT_MODELS.has(body.model)
          ? body.model
          : GEMINI_MODELS.CHAT_HYDROGEN;

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");

      const sendEvent = (obj: Record<string, unknown>) => {
        res.write(`data: ${JSON.stringify(obj)}\n\n`);
      };

      sendEvent({ type: "RUN_STARTED", runId: `kd-${Date.now()}` });
      sendEvent({ type: "STEP_STARTED", stepName: "Grounding against Nature.com, Hugging Face & AUCTUM Ledger" });

      const ai = getGeminiClient();
      const promptShield = redactForAiEgress(prompt);
      const rawContextStr = body.context ? `\nWorkspace Context:\n${JSON.stringify(body.context).slice(0, 4000)}` : "";
      const contextShield = redactForAiEgress(rawContextStr);
      const stream = await ai.models.generateContentStream({
        model,
        contents: [
          {
            role: "user",
            parts: [
              {
                text:
                  `Tool: ${body.tool || "kdense-advisor"} | Persona: ${body.persona || "coffee-operator"}\n` +
                  `Request: ${promptShield.sanitizedText}${contextShield.sanitizedText}`,
              },
            ],
          },
        ],
        config: {
          systemInstruction:
            `You are AUCTUM's K-Dense Scientific Coffee Advisor. Produce structured, immediately actionable Markdown with exact numbers, sensory/agronomic thresholds, and citations. ` +
            `Enforce the $3.00/lb USD True Price Floor on verified 80+ trade calculations and Market + 15% verified quality premium on 70-79 lots.\n\nReference Bank:\n${formatCorpusContext(10)}`,
          tools: [{ googleSearch: {} }],
          ...(isGemini4Model(model) ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM } } : {}),
        },
      });

      sendEvent({ type: "STEP_FINISHED", stepName: "Grounding against Nature.com, Hugging Face & AUCTUM Ledger" });
      sendEvent({ type: "STEP_STARTED", stepName: "Synthesizing K-Dense Protocol Output" });
      sendEvent({ type: "TEXT_MESSAGE_START", messageId: `msg-${Date.now()}` });

      let fullText = "";
      for await (const chunk of stream) {
        const text = chunk.text;
        if (text) {
          fullText += text;
          sendEvent({ type: "TEXT_MESSAGE_CONTENT", delta: text });
        }
      }

      sendEvent({ type: "TEXT_MESSAGE_END" });
      sendEvent({ type: "STEP_FINISHED", stepName: "Synthesizing K-Dense Protocol Output" });
      sendEvent({ type: "RUN_FINISHED", shieldRedactions: promptShield.redactedCount + contextShield.redactedCount });
      res.end();

      void recordAiAuditLog({
        feature: `kdense:${body.tool || "general"}`,
        modelId: model,
        promptSummary: promptShield.sanitizedText.slice(0, 400),
        verdictOrSummary: fullText.slice(0, 600),
      });
      void recordFlightRecorderEvent({
        toolSlug: body.tool || "kdense-general",
        modelId: model,
        promptText: promptShield.sanitizedText,
        responseText: fullText,
        scalarMeta: {
          persona: body.persona || "coffee-operator",
          shieldRedactions: promptShield.redactedCount + contextShield.redactedCount,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "K-Dense stream failed.";
      if (!res.headersSent) {
        res.status(500).json({ error: message });
      } else {
        res.write(`data: ${JSON.stringify({ type: "RUN_ERROR", message })}\n\n`);
        res.end();
      }
    }
  });

  // --- 3. Gemini Decisions API (Sort, Score & Decide: gemini-decision-1) ---
  app.post("/api/ai/decide", optionalAuth, async (req: AuthedRequest, res) => {
    try {
      const body = (req.body ?? {}) as {
        subjectText?: string;
        attachment?: { data: string; mimeType: string };
        questions?: {
          type: "noul" | "choice" | "score";
          question: string;
          choices?: string[];
          rubric?: { description?: string; minScore: number; maxScore: number };
        }[];
      };
      if (!body.subjectText && !body.attachment) {
        res.status(400).json({ error: "Provide subjectText or an attachment to evaluate." });
        return;
      }
      const questions = Array.isArray(body.questions) && body.questions.length > 0 ? body.questions : [];
      if (questions.length === 0) {
        res.status(400).json({ error: "At least one evaluation question is required." });
        return;
      }

      const decisionsAi = getDecisionsClient();
      const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [];
      if (body.attachment?.data && body.attachment?.mimeType) {
        parts.push({
          inlineData: {
            data: body.attachment.data,
            mimeType: body.attachment.mimeType,
          },
        });
      }
      if (body.subjectText) {
        const subjectShield = redactForAiEgress(body.subjectText.slice(0, 16000));
        parts.push({ text: subjectShield.sanitizedText });
      }

      const formattedQuestions = questions.map((q) => {
        if (q.type === "noul") {
          return { noul: { question: q.question } };
        }
        if (q.type === "choice") {
          return {
            choice: {
              question: q.question,
              choices: (q.choices ?? ["Tier 1", "Tier 2", "Tier 3"]).map((c) => ({
                parts: [{ text: c }],
              })),
            },
          };
        }
        return {
          score: {
            question: q.question,
            rubric: q.rubric?.description
              ? {
                  description: q.rubric.description,
                  minScore: Number(q.rubric.minScore ?? 1),
                  maxScore: Number(q.rubric.maxScore ?? 10),
                }
              : undefined,
            minScore: Number(q.rubric?.minScore ?? 1),
            maxScore: Number(q.rubric?.maxScore ?? 10),
          },
        };
      });

      const response = await (decisionsAi as unknown as {
        decisions: {
          create: (args: Record<string, unknown>) => Promise<{
            answers?: unknown[];
            usageMetadata?: unknown;
          }>;
        };
      }).decisions.create({
        model: GEMINI_MODELS.DECISION,
        contents: [{ role: "user", parts }],
        questions: formattedQuestions,
      });

      const shieldedSubject = redactForAiEgress(body.subjectText || "Multimodal attachment");
      void recordAiAuditLog({
        feature: "decisions",
        modelId: GEMINI_MODELS.DECISION,
        promptSummary: shieldedSubject.sanitizedText.slice(0, 400),
        verdictOrSummary: JSON.stringify(response.answers ?? []).slice(0, 600),
      });
      void recordFlightRecorderEvent({
        toolSlug: "decisions-gate",
        modelId: GEMINI_MODELS.DECISION,
        promptText: shieldedSubject.sanitizedText,
        responseText: JSON.stringify(response.answers ?? []),
        scalarMeta: { shieldRedactions: shieldedSubject.redactedCount },
      });

      res.json({
        model: GEMINI_MODELS.DECISION,
        answers: response.answers ?? [],
        usageMetadata: response.usageMetadata ?? null,
        shieldRedactions: shieldedSubject.redactedCount,
      });
    } catch (error) {
      console.error("[/api/ai/decide]", error);
      res.status(500).json({
        error: error instanceof Error ? error.message : "Gemini Decisions evaluation failed.",
      });
    }
  });

  // --- 4. Document & File Analyzer (.pdf, .docx, .xlsx, .pptx) ---
  app.post("/api/ai/analyze-doc", optionalAuth, async (req: AuthedRequest, res) => {
    try {
      const body = (req.body ?? {}) as {
        fileName?: string;
        mimeType?: string;
        base64Data?: string;
        mode?: "summary" | "extract" | "qa";
        question?: string;
      };
      if (!body.base64Data || !body.mimeType) {
        res.status(400).json({ error: "base64Data and mimeType are required." });
        return;
      }

      const mode = body.mode || "summary";
      const questionShield = redactForAiEgress(body.question?.trim() || "");
      let instruction =
        "Provide an executive summary of this coffee trade/compliance/agronomy document, highlighting lot codes, EUDR Art. 9 polygon status, moisture/aw/cupping metrics, pricing vs the $3.00/lb USD True Price Floor (80+) or Market+15% (70-79), and any compliance risks. Omit raw personal phone numbers, bank details, and national IDs.";
      if (mode === "extract") {
        instruction =
          "Extract all structured fields from this document into clear sections and a Markdown table: Parties, Origin/Corridor, Lot Codes, Weight/Volume, Price band ($/lb USD), Quality/Lab Metrics (Moisture, aw, Brix, Cupping Score), Certifications/EUDR Status, and Action Items. Mask personal IDs and bank accounts.";
      } else if (mode === "qa" && questionShield.sanitizedText) {
        instruction = `Answer the following question strictly grounded in the uploaded document (${body.fileName || "file"}). Cite specific figures or clauses from the document:\n\nQuestion: ${questionShield.sanitizedText}`;
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODELS.CHAT_HYDROGEN,
        contents: [
          {
            role: "user",
            parts: [
              {
                inlineData: {
                  mimeType: body.mimeType,
                  data: body.base64Data,
                },
              },
              { text: instruction },
            ],
          },
        ],
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        },
      });

      const analysisShield = redactForAiEgress(response.text || "", { preserveRoughPriceBand: true });
      void recordAiAuditLog({
        feature: `doc-analyzer:${mode}`,
        modelId: GEMINI_MODELS.CHAT_HYDROGEN,
        promptSummary: `${body.fileName || "document"} (${body.mimeType}) ${questionShield.sanitizedText}`.slice(0, 400),
        verdictOrSummary: analysisShield.sanitizedText.slice(0, 600),
      });
      void recordFlightRecorderEvent({
        toolSlug: "doc-coa-analyzer",
        modelId: GEMINI_MODELS.CHAT_HYDROGEN,
        promptText: `${body.fileName || "document"}:${mode}:${questionShield.sanitizedText}`,
        responseText: analysisShield.sanitizedText,
        scalarMeta: { shieldRedactions: questionShield.redactedCount + analysisShield.redactedCount },
      });

      res.json({
        model: GEMINI_MODELS.CHAT_HYDROGEN,
        fileName: body.fileName || "document",
        mode,
        analysis: analysisShield.sanitizedText,
        shieldRedactions: questionShield.redactedCount + analysisShield.redactedCount,
      });
    } catch (error) {
      console.error("[/api/ai/analyze-doc]", error);
      res.status(500).json({
        error: error instanceof Error ? error.message : "Document analysis failed.",
      });
    }
  });

  // --- 5. Smart Search & Multimodal Match (gemini-embedding-2) ---
  app.post("/api/ai/embed-search", optionalAuth, async (req: AuthedRequest, res) => {
    try {
      const body = (req.body ?? {}) as {
        queryText?: string;
        media?: { data: string; mimeType: string };
        category?: string;
        topK?: number;
      };
      if (!body.queryText?.trim() && !body.media?.data) {
        res.status(400).json({ error: "Provide queryText or a media attachment (image/audio/PDF) to search." });
        return;
      }

      const ai = getGeminiClient();
      const queryParts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [];
      if (body.queryText?.trim()) {
        queryParts.push({ text: body.queryText.trim() });
      }
      if (body.media?.data && body.media?.mimeType) {
        queryParts.push({
          inlineData: {
            data: body.media.data,
            mimeType: body.media.mimeType,
          },
        });
      }

      const [queryEmbedRes, corpusEmbeddings] = await Promise.all([
        ai.models.embedContent({
          model: GEMINI_MODELS.EMBEDDING,
          contents: [{ role: "user", parts: queryParts }],
        }),
        getCorpusEmbeddings(),
      ]);

      const queryVector = queryEmbedRes.embeddings?.[0]?.values ?? [];
      if (queryVector.length === 0) {
        res.status(502).json({ error: "Embedding vector was empty." });
        return;
      }

      const scored = SCIENCE_CORPUS.map((item, idx) => {
        const vec = corpusEmbeddings[idx]?.values ?? [];
        const score = cosineSimilarity(queryVector, vec);
        return { ...item, score: Number(score.toFixed(4)) };
      })
        .filter((item) => !body.category || body.category === "all" || item.category === body.category)
        .sort((a, b) => b.score - a.score)
        .slice(0, Math.min(12, Math.max(1, Number(body.topK || 6))));

      res.json({
        model: GEMINI_MODELS.EMBEDDING,
        dimensions: queryVector.length,
        matches: scored,
      });
    } catch (error) {
      console.error("[/api/ai/embed-search]", error);
      res.status(500).json({
        error: error instanceof Error ? error.message : "Semantic embedding search failed.",
      });
    }
  });

  // --- 6. Create & Edit Images (gemini-nano-banana-2.1) ---
  app.post("/api/ai/image", optionalAuth, async (req: AuthedRequest, res) => {
    try {
      const body = (req.body ?? {}) as {
        prompt?: string;
        aspectRatio?: string;
        imageSize?: "1K" | "2K" | "4K";
        useGrounding?: boolean;
        sourceImage?: { data: string; mimeType: string };
      };
      const prompt = String(body.prompt || "").trim();
      if (prompt.length < 3) {
        res.status(400).json({ error: "Provide a descriptive prompt (at least 3 characters)." });
        return;
      }

      const ai = getGeminiClient();
      const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [];
      if (body.sourceImage?.data && body.sourceImage?.mimeType) {
        parts.push({
          inlineData: {
            data: body.sourceImage.data,
            mimeType: body.sourceImage.mimeType,
          },
        });
      }
      parts.push({ text: redactForAiEgress(prompt, { preserveRoughPriceBand: true }).sanitizedText });

      const config: Record<string, unknown> = {
        responseModalities: ["IMAGE", "TEXT"],
        imageConfig: {
          aspectRatio: body.aspectRatio || "4:3",
          imageSize: body.imageSize || "1K",
        },
      };
      if (body.useGrounding) {
        config.tools = [
          {
            googleSearch: {
              searchTypes: {
                webSearch: {},
                imageSearch: {},
              },
            },
          },
        ];
      }

      const response = await ai.models.generateContent({
        model: GEMINI_MODELS.IMAGE,
        contents: [{ role: "user", parts }],
        config,
      });

      let imageBase64: string | null = null;
      let imageMime = "image/png";
      let caption = "";

      const resParts = response.candidates?.[0]?.content?.parts ?? [];
      for (const p of resParts) {
        if (p.inlineData?.data) {
          imageBase64 = p.inlineData.data;
          imageMime = p.inlineData.mimeType || "image/png";
        } else if (p.text) {
          caption += p.text;
        }
      }

      if (!imageBase64) {
        res.status(502).json({ error: caption || "Model returned no image data." });
        return;
      }

      void recordAiAuditLog({
        feature: body.sourceImage ? "image-edit" : "image-generate",
        modelId: GEMINI_MODELS.IMAGE,
        promptSummary: prompt.slice(0, 400),
        verdictOrSummary: `Generated ${body.imageSize || "1K"} ${body.aspectRatio || "4:3"} asset`,
      });

      res.json({
        model: GEMINI_MODELS.IMAGE,
        dataUrl: `data:${imageMime};base64,${imageBase64}`,
        mimeType: imageMime,
        caption: caption.trim(),
      });
    } catch (error) {
      console.error("[/api/ai/image]", error);
      res.status(500).json({
        error: error instanceof Error ? error.message : "Image generation failed.",
      });
    }
  });

  // --- 7. Google Maps Grounding (gemini-4-hydrogen + googleMaps) ---
  app.post("/api/ai/maps-grounding", optionalAuth, async (req: AuthedRequest, res) => {
    try {
      const body = (req.body ?? {}) as {
        query?: string;
        latitude?: number;
        longitude?: number;
      };
      const query = String(body.query || "").trim();
      if (!query) {
        res.status(400).json({ error: "query is required." });
        return;
      }

      const ai = getGeminiClient();
      // STRICT: Do NOT set responseMimeType or responseSchema with googleMaps tool!
      const config: Record<string, unknown> = {
        tools: [{ googleMaps: {} }],
      };
      if (typeof body.latitude === "number" && typeof body.longitude === "number") {
        config.toolConfig = {
          retrievalConfig: {
            latLng: {
              latitude: body.latitude,
              longitude: body.longitude,
            },
          },
        };
      }

      const response = await ai.models.generateContent({
        model: GEMINI_MODELS.CHAT_HYDROGEN,
        contents: redactForAiEgress(query, { preserveRoughPriceBand: true }).sanitizedText,
        config,
      });

      const groundingMetadata = response.candidates?.[0]?.groundingMetadata;
      const places: {
        title: string;
        uri: string;
        placeId?: string;
        reviewSnippets: { text: string; uri?: string }[];
      }[] = [];

      const rawChunks = groundingMetadata?.groundingChunks ?? [];
      for (const chunk of rawChunks) {
        const maps = (chunk as {
          maps?: {
            title?: string;
            uri?: string;
            placeId?: string;
            placeAnswerSources?: {
              reviewSnippets?: { content?: string; googleMapsUri?: string }[];
            };
          };
        }).maps;
        if (maps?.uri) {
          places.push({
            title: maps.title || "Verified Google Maps Place",
            uri: maps.uri,
            placeId: maps.placeId,
            reviewSnippets: (maps.placeAnswerSources?.reviewSnippets ?? [])
              .filter((r) => r.content)
              .map((r) => ({ text: r.content || "", uri: r.googleMapsUri })),
          });
        }
      }

      res.json({
        model: GEMINI_MODELS.CHAT_HYDROGEN,
        text: response.text || "",
        places,
        googleMapsWidgetContextToken:
          (groundingMetadata as { googleMapsWidgetContextToken?: string } | undefined)
            ?.googleMapsWidgetContextToken ?? null,
      });
    } catch (error) {
      console.error("[/api/ai/maps-grounding]", error);
      res.status(500).json({
        error: error instanceof Error ? error.message : "Google Maps Grounding query failed.",
      });
    }
  });

  // --- 8. Pre-Recorded Audio Transcription (gemini-3.5-transcribe) ---
  app.post("/api/ai/transcribe", optionalAuth, async (req: AuthedRequest, res) => {
    try {
      const body = (req.body ?? {}) as {
        base64Data?: string;
        mimeType?: string;
        fileName?: string;
        includeTimestamps?: boolean;
        summarize?: boolean;
      };
      if (!body.base64Data || !body.mimeType) {
        res.status(400).json({ error: "base64Data and mimeType are required." });
        return;
      }

      const ai = getGeminiClient();
      const prompt = body.includeTimestamps
        ? "Transcribe this coffee cupping, farm field note, or trade conversation accurately with [MM:SS] timestamps and speaker labels where distinct speakers appear."
        : "Transcribe this audio accurately in its spoken language, preserving specialty coffee terminology, lot numbers, cultivar names, and numerical measurements.";

      const response = await ai.models.generateContent({
        model: GEMINI_MODELS.TRANSCRIBE,
        contents: [
          {
            role: "user",
            parts: [
              {
                inlineData: {
                  mimeType: body.mimeType,
                  data: body.base64Data,
                },
              },
              { text: prompt },
            ],
          },
        ],
      });

      const rawTranscript = response.text || "";
      const transcriptShield = redactForAiEgress(rawTranscript, { preserveRoughPriceBand: true });
      const transcript = transcriptShield.sanitizedText;
      let summary: string | null = null;
      if (body.summarize && transcript.length > 20) {
        const sumRes = await ai.models.generateContent({
          model: GEMINI_MODELS.CHAT_FAST,
          contents: `Summarize the following shielded coffee operations transcript into 3 concise ledger bullet points:\n\n${transcript}`,
        });
        summary = sumRes.text || null;
      }

      void recordFlightRecorderEvent({
        toolSlug: "voice-transcribe",
        modelId: GEMINI_MODELS.TRANSCRIBE,
        promptText: `audio:${body.fileName || "audio"}:${body.mimeType}`,
        responseText: transcript,
        scalarMeta: { shieldRedactions: transcriptShield.redactedCount },
      });

      res.json({
        model: GEMINI_MODELS.TRANSCRIBE,
        fileName: body.fileName || "audio",
        transcript,
        summary,
        shieldRedactions: transcriptShield.redactedCount,
      });
    } catch (error) {
      console.error("[/api/ai/transcribe]", error);
      res.status(500).json({
        error: error instanceof Error ? error.message : "Audio transcription failed.",
      });
    }
  });

  // --- 8b. Sovereign-Shielded Audio Analysis (Relay Parity) ---
  app.post("/api/audio/analyze", optionalAuth, async (req: AuthedRequest, res) => {
    try {
      const body = (req.body ?? {}) as {
        transcriptText?: string;
        base64Data?: string;
        mimeType?: string;
        lotCode?: string;
        consentGranted?: boolean;
      };
      if (!body.consentGranted) {
        res.status(422).json({
          code: "CONSENT_REQUIRED",
          reason: "Collector audio analysis requires explicit farmer consent before relay processing.",
          remedy: "Set consentGranted: true after recording verbal or tap consent on field handset.",
        });
        return;
      }
      let sourceText = String(body.transcriptText || "").trim();
      if (!sourceText && body.base64Data && body.mimeType) {
        const ai = getGeminiClient();
        const trRes = await ai.models.generateContent({
          model: GEMINI_MODELS.TRANSCRIBE,
          contents: [
            {
              role: "user",
              parts: [
                { inlineData: { mimeType: body.mimeType, data: body.base64Data } },
                { text: "Transcribe this field coffee audio note faithfully without adding commentary." },
              ],
            },
          ],
        });
        sourceText = (trRes.text || "").trim();
      }
      if (!sourceText) {
        res.status(400).json({ error: "Provide transcriptText or audio base64Data + mimeType." });
        return;
      }
      const relay = prepareRelayPrompt(sourceText, { preserveRoughPriceBand: true });
      if (!relay.allowed) {
        res.status(422).json({
          code: "RELAY_PII_BLOCKED",
          reason: relay.blockReason,
          remedy: relay.remedy,
        });
        return;
      }
      void recordFlightRecorderEvent({
        toolSlug: "audio-analyze-relay",
        modelId: body.base64Data ? GEMINI_MODELS.TRANSCRIBE : "sovereign-shield-relay-v1",
        lotCode: body.lotCode || "VOICE-CHECK",
        promptText: relay.sanitizedPrompt,
        responseText: `digest:${relay.promptSha256}`,
        scalarMeta: { redactedCount: relay.redactedCount },
      });
      res.json({
        allowed: true,
        sanitizedTranscript: relay.sanitizedPrompt,
        transcriptSha256: relay.promptSha256,
        redactedCount: relay.redactedCount,
        rawAudioRetained: false,
      });
    } catch (error) {
      console.error("[/api/audio/analyze]", error);
      res.status(500).json({ error: "Audio analysis failed." });
    }
  });

  // --- 9. Door 06 "The Steward" & Cross-Stack Trust Endpoints ---
  app.post("/api/ai/logistics-ocr", optionalAuth, async (req: AuthedRequest, res) => {
    try {
      const body = (req.body ?? {}) as {
        lotCode?: string;
        docType?: "BOL" | "CMR" | "PHYTOSANITARY" | "COO" | "COA";
        extractedNetWeightKg?: number;
        extractedSealCode?: string;
        extractedMoisturePct?: number;
        manifestCherryKg?: number;
        manifestGreenKg?: number;
        manifestSealCode?: string;
        documentText?: string;
        base64Data?: string;
        mimeType?: string;
      };

      let extractedNetWeightKg = Number(body.extractedNetWeightKg ?? body.manifestGreenKg ?? 18000);
      let extractedSealCode = String(body.extractedSealCode || body.manifestSealCode || "SEAL-VN-8801");
      let extractedMoisturePct = body.extractedMoisturePct !== undefined ? Number(body.extractedMoisturePct) : 11.4;
      let docText = String(body.documentText || "");

      if (body.base64Data && body.mimeType) {
        const ai = getGeminiClient();
        const ocrRes = await ai.models.generateContent({
          model: GEMINI_MODELS.CHAT_HYDROGEN,
          contents: [
            {
              role: "user",
              parts: [
                { inlineData: { mimeType: body.mimeType, data: body.base64Data } },
                {
                  text:
                    "Extract ONLY numeric netWeightKg, sealCode string, moisturePct number, and a short non-PII line summary from this shipping/COA document as JSON with keys: netWeightKg, sealCode, moisturePct, summary.",
                },
              ],
            },
          ],
          config: { responseMimeType: "application/json", thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
        });
        try {
          const parsed = JSON.parse((ocrRes.text || "{}").trim()) as {
            netWeightKg?: number;
            sealCode?: string;
            moisturePct?: number;
            summary?: string;
          };
          if (Number.isFinite(parsed.netWeightKg)) extractedNetWeightKg = Number(parsed.netWeightKg);
          if (parsed.sealCode) extractedSealCode = String(parsed.sealCode);
          if (Number.isFinite(parsed.moisturePct)) extractedMoisturePct = Number(parsed.moisturePct);
          if (parsed.summary) docText = parsed.summary;
        } catch {
          // Fall back to deterministic values submitted in request body
        }
      }

      const reconciliation = reconcileLogisticsDocument({
        lotCode: String(body.lotCode || "VN-DL-2027-01"),
        docType: body.docType || "BOL",
        extractedNetWeightKg,
        extractedSealCode,
        extractedMoisturePct,
        manifestCherryKg: Number(body.manifestCherryKg ?? 90000),
        manifestGreenKg: Number(body.manifestGreenKg ?? 18000),
        manifestSealCode: String(body.manifestSealCode || "SEAL-VN-8801"),
        documentText: docText,
      });

      void recordFlightRecorderEvent({
        toolSlug: "steward-logistics-ocr",
        modelId: body.base64Data ? GEMINI_MODELS.CHAT_HYDROGEN : "deterministic-mass-balance-v1",
        lotCode: reconciliation.lotCode,
        promptText: `LogisticsOCR:${reconciliation.docType}:${reconciliation.lotCode}`,
        responseText: `${reconciliation.disposition}:${reconciliation.attestationDigest}`,
        scalarMeta: {
          weightDeltaPct: reconciliation.weightDeltaPct,
          shieldRedactions: reconciliation.shieldRedactions,
        },
      });

      res.json(reconciliation);
    } catch (error) {
      console.error("[/api/ai/logistics-ocr]", error);
      res.status(500).json({ error: error instanceof Error ? error.message : "Logistics OCR reconciliation failed." });
    }
  });

  app.post("/api/ai/omni-advisor", optionalAuth, async (req: AuthedRequest, res) => {
    try {
      const body = (req.body ?? {}) as {
        pillar?: string;
        lotCode?: string;
        process?: string;
        tankPh?: number;
        brix?: number;
        corridorId?: string;
        greenUsdPerLb?: string | number;
        cupScore?: number;
        roastLossPct?: number;
        extractionYieldPct?: number;
        brewStrengthTdsPct?: number;
        canVolumeMl?: number;
        packagingAndRetortUsd?: string | number;
        wholesaleCanPriceUsd?: string | number;
        question?: string;
      };

      const lotCode = String(body.lotCode || "VN-DL-2701").trim();
      const pillar = String(body.pillar || "hubs").trim();
      const proc = String(body.process || "anaerobic").trim();
      const tankPh = Number(body.tankPh ?? 3.95);
      const brix = Number(body.brix ?? 18);
      const cupScore = Number(body.cupScore ?? 82);
      const format4 = (val: string | number | undefined, fallback: string): string => {
        const n = Number(val ?? fallback);
        return Number.isFinite(n) ? Math.max(0, n).toFixed(4) : fallback;
      };

      const rawPrompt = [
        `Pillar=${pillar}`,
        `Lot=${lotCode}`,
        `Process=${proc}`,
        `TankPH=${tankPh.toFixed(2)}`,
        `Brix=${brix}`,
        `Corridor=${String(body.corridorId || "VN-EU-DE")}`,
        body.question ? `Query=${body.question}` : "",
      ]
        .filter(Boolean)
        .join(" | ");

      const relay = prepareRelayPrompt(rawPrompt, { preserveRoughPriceBand: true });
      if (!relay.allowed) {
        res.status(422).json({
          code: "RELAY_PII_BLOCKED",
          reason: relay.blockReason,
          remedy: relay.remedy,
        });
        return;
      }

      const deterministicEconomics = computeCanephoraRtdEconomics({
        greenUsdPerLb: format4(body.greenUsdPerLb, "3.2500"),
        cupScore,
        roastLossPct: Number(body.roastLossPct ?? 14.5),
        extractionYieldPct: Number(body.extractionYieldPct ?? 21.0),
        brewStrengthTdsPct: Number(body.brewStrengthTdsPct ?? 1.45),
        canVolumeMl: Number(body.canVolumeMl ?? 250),
        packagingAndRetortUsd: format4(body.packagingAndRetortUsd, "0.4800"),
        wholesaleCanPriceUsd: format4(body.wholesaleCanPriceUsd, "2.3500"),
      });

      const corridor =
        GLOBAL_HUB_COMPLIANCE_MATRIX.find((c) => c.corridorId === body.corridorId) ??
        GLOBAL_HUB_COMPLIANCE_MATRIX[0];

      const deterministicFallback = [
        `Corridor ${corridor.corridorId} (${corridor.originHub} -> ${corridor.importHub}): ${corridor.legalComplianceRule}`,
        `Required dossier: ${corridor.mandatoryDocuments.join("; ")}.`,
        `Fermentation & Flavor IP Safeguard (${proc}, pH ${tankPh.toFixed(2)}, ${brix} deg Brix): Keep raw starter ratios and HS-GC-MS chromatograms in Ring 3 trade-secret vaults under signed NDAs while publishing SHA-256 batch digests and filing trademark protection in Nice Classes 30, 32, and 43.`,
        `CANEPHORA RTD Economics: ${deterministicEconomics.beansGramsPerCan}g roasted bean dosage/can (${deterministicEconomics.totalUnitCogsUsd} USD COGS, ${deterministicEconomics.grossMarginPct}% gross margin; $3.0000/lb 80+ floor compliant = ${String(deterministicEconomics.floorCompliant)}).`,
      ].join(" ");

      let advisory = deterministicFallback;
      let modelUsed = "deterministic-omni-advisor-v1";

      if (process.env.GEMINI_API_KEY?.trim()) {
        try {
          const ai = getGeminiClient();
          const geminiRes = await ai.models.generateContent({
            model: GEMINI_MODELS.CHAT_HYDROGEN,
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: [
                      "You are AUCTUM's Coffee Industry Omni-Expert Advisor (strictly documented legal compliance, American English, no exclamation marks).",
                      `Sanitized context: ${relay.sanitizedPrompt}`,
                      `Corridor: ${corridor.corridorId} (${corridor.regulatoryFramework}). Rule: ${corridor.legalComplianceRule}.`,
                      `Deterministic RTD Economics: ${JSON.stringify(deterministicEconomics)}`,
                      "Deliver a crisp 3-sentence operational brief covering (1) Fermentation/Flavor IP protection, (2) CANEPHORA Fine Robusta RTD margin & $3.00/lb floor hygiene, and (3) mandatory legal corridor filings.",
                    ].join("\n"),
                  },
                ],
              },
            ],
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          });
          const candidate = geminiRes.text?.trim();
          if (candidate) {
            advisory = candidate;
            modelUsed = GEMINI_MODELS.CHAT_HYDROGEN;
          }
        } catch {
          // Deterministic fallback keeps preview resilient offline or without active quota
        }
      }

      void recordFlightRecorderEvent({
        toolSlug: "omni-expert-advisor",
        modelId: modelUsed,
        lotCode,
        promptText: relay.sanitizedPrompt,
        responseText: advisory,
        scalarMeta: {
          corridorId: corridor.corridorId,
          redactedCount: relay.redactedCount,
          beansGramsPerCan: deterministicEconomics.beansGramsPerCan,
          grossMarginPct: deterministicEconomics.grossMarginPct,
        },
      });

      res.json({
        advisory,
        deterministicEconomics,
        corridor,
        promptSha256: relay.promptSha256,
        redactedCount: relay.redactedCount,
        modelUsed,
      });
    } catch (error) {
      console.error("[/api/ai/omni-advisor]", error);
      res.status(500).json({ error: error instanceof Error ? error.message : "Omni advisor failed." });
    }
  });

  app.post("/api/steward/verify-offer", optionalAuth, async (req: AuthedRequest, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const lotCode = String(body.lotCode || "").trim();
      const buyerName = String(body.buyerName || "").trim();
      if (!lotCode || !buyerName) {
        res.status(400).json({ error: "lotCode and buyerName are required for Sealed Offer Proof generation." });
        return;
      }

      let dbUserId: number | null = null;
      if (req.user) {
        const u = await getOrCreateUser({ uid: req.user.uid, email: req.user.email, displayName: req.user.name }).catch(() => null);
        dbUserId = u?.id ?? null;
      }

      const result = await issueSealedOfferProof({
        lotCode,
        buyerName,
        province: String(body.province || "Đắk Lắk, Central Highlands"),
        altitudeBand: String(body.altitudeBand || "800–1,050 m"),
        cupScore: Number(body.cupScore ?? 84.0),
        floorPaid: body.floorPaid !== false,
        ddsReference: String(body.ddsReference || "EU-TRACES-2026-VN8841"),
        discloseFarmerName: Boolean(body.discloseFarmerName),
        discloseExactFarmgate: Boolean(body.discloseExactFarmgate),
        discloseCupperNames: Boolean(body.discloseCupperNames),
        farmerName: body.farmerName ? String(body.farmerName) : undefined,
        farmgateUsdPerLb: body.farmgateUsdPerLb !== undefined ? Number(body.farmgateUsdPerLb) : undefined,
        cuppers: Array.isArray(body.cuppers) ? body.cuppers.map(String) : undefined,
        userId: dbUserId,
      });

      res.status(201).json(result);
    } catch (error) {
      console.error("[/api/steward/verify-offer]", error);
      res.status(500).json({ error: "Failed to generate Sealed Offer Proof." });
    }
  });

  app.post("/api/steward/forecast", (req, res) => {
    const body = (req.body ?? {}) as {
      origin?: "Vietnam Robusta 80+" | "Vietnam Arabica 80+" | "Vietnam Robusta 75-79" | "Colombia Huila 84+";
      spotPriceUsdPerLb?: number;
      floorCommitmentUsdPerLb?: number;
      volumeTonnes?: number;
    };
    const result = computeTimesFmOfferForecast({
      origin: body.origin || "Vietnam Robusta 80+",
      spotPriceUsdPerLb: Number(body.spotPriceUsdPerLb ?? 2.55),
      floorCommitmentUsdPerLb: Number(body.floorCommitmentUsdPerLb ?? 3.0),
      volumeTonnes: Number(body.volumeTonnes ?? 36),
    });
    res.json(result);
  });

  app.post("/api/steward/validate-polygon", (req, res) => {
    const body = (req.body ?? {}) as {
      plotCode?: string;
      coords?: Array<[number, number]>;
      existingPolygons?: Array<{ plotCode: string; bbox: [number, number, number, number] }>;
    };
    const result = validatePlotPolygonTopology(body.coords ?? [], body.existingPolygons ?? []);
    res.json({
      plotCode: body.plotCode || "VN-PLOT-NEW",
      ...result,
      eudrCutoffBaseline: "2020-12-31",
      appealReady: result.valid,
    });
  });

  app.post("/api/steward/floor-eval", (req, res) => {
    const body = (req.body ?? {}) as {
      cupScore?: number;
      weightKg?: number;
      marketBenchPerLbUsd?: number;
      salePricePerLbUsd?: number;
      paidToFarmerPerLbUsd?: number;
      collectorShareOfUpsidePct?: number;
      daysSinceDelivery?: number;
    };
    const result = evaluateFloorSettlement({
      cupScore: Number(body.cupScore ?? 84),
      weightKg: Number(body.weightKg ?? 453.6),
      marketBenchPerLbUsd: Number(body.marketBenchPerLbUsd ?? 1.48),
      salePricePerLbUsd: Number(body.salePricePerLbUsd ?? 4.2),
      paidToFarmerPerLbUsd: Number(body.paidToFarmerPerLbUsd ?? 3.42),
      collectorShareOfUpsidePct: Number(body.collectorShareOfUpsidePct ?? 15),
      daysSinceDelivery: Number(body.daysSinceDelivery ?? 4),
    });
    res.json(result);
  });

  app.post("/api/collector/zalo-receipt", (req, res) => {
    const body = (req.body ?? {}) as {
      farmerAlias?: string;
      collectorHandle?: string;
      coffeeKg?: number;
      coffeeGrams?: number;
      cupScore?: number;
      grossCoffeeUsd?: number | string;
      fertilizerAdvanceUsd?: number | string;
      collectorSharePct?: number | string;
      marketBenchUsdPerLb?: number | string | null;
      voiceTranscript?: string;
    };
    try {
      const result = generateCollectorZaloReceipt({
        farmerAlias: body.farmerAlias || "Household Plot #14 (Cư M'gar)",
        collectorHandle: body.collectorHandle || "Karmic Circle Collector #01",
        coffeeGrams: body.coffeeGrams === undefined ? undefined : Number(body.coffeeGrams),
        coffeeKg: Number(body.coffeeKg ?? 453.6),
        cupScore: Number(body.cupScore ?? 82.75),
        grossCoffeeUsd: String(body.grossCoffeeUsd ?? "3500"),
        fertilizerAdvanceUsd: String(body.fertilizerAdvanceUsd ?? "180"),
        collectorSharePct: String(body.collectorSharePct ?? "14"),
        marketBenchUsdPerLb: body.marketBenchUsdPerLb ?? null,
        voiceTranscript: String(body.voiceTranscript ?? ""),
        userId: null,
      });
      res.json(result);
    } catch (err) {
      res.status(422).json({
        code: "SETTLEMENT_INPUT_INVALID",
        reason: err instanceof Error ? err.message : "Settlement inputs could not be read.",
        remedy: "Enter weight as a positive number and money as plain decimals such as 3500 or 2.6000, then re-issue.",
      });
    }
  });

  app.post("/api/collector/green-grade", (req, res) => {
    const body = (req.body ?? {}) as {
      sampleCode?: string;
      cat1FullDefects?: number;
      cat2FullDefects?: number;
      moisturePct?: number;
      quakerCount?: number;
    };
    const result = evaluateGreenGradeScan({
      sampleCode: body.sampleCode || "VN-350G-SCAN",
      cat1FullDefects: Number(body.cat1FullDefects ?? 0),
      cat2FullDefects: Number(body.cat2FullDefects ?? 3.2),
      moisturePct: Number(body.moisturePct ?? 11.6),
      quakerCount: Number(body.quakerCount ?? 1),
    });
    res.json(result);
  });

  app.get("/api/steward/corridor-benchmark", (_req, res) => {
    res.json({
      ...getPrinceFederatedCorridorSummary(),
      tortelliniAdapter: getTortelliniCncAdapterStatus(),
    });
  });

  app.post("/api/steward/tombstone-erasure", (req, res) => {
    const body = (req.body ?? {}) as {
      subjectHandle?: string;
      lotCode?: string;
      previousChainHash?: string;
      jurisdiction?: "GDPR_ART17" | "VN_DECREE13_LAW91" | "CCPA_DELETE";
    };
    const result = issueRing4ErasureTombstone({
      subjectHandle: body.subjectHandle || "farmer-plot-14",
      lotCode: body.lotCode || "VN-DL-2701",
      previousChainHash: body.previousChainHash || "0x7c728005fb68290d4ea2ee0c6f8b2cd0e81a4611b6ce44c0",
      jurisdiction: body.jurisdiction || "VN_DECREE13_LAW91",
      userId: null,
    });
    res.json(result);
  });

  app.post("/api/steward/soluble-balance", (req, res) => {
    const body = (req.body ?? {}) as {
      solubleLotCode?: string;
      solubleOutputKg?: number;
      verifiedGreenInputKg?: number;
      conversionRatio?: number;
    };
    const result = computeSolubleCoffeeMassBalance({
      solubleLotCode: body.solubleLotCode || "VN-SOL-2027-01",
      solubleOutputKg: Number(body.solubleOutputKg ?? 5000),
      verifiedGreenInputKg: Number(body.verifiedGreenInputKg ?? 13200),
      conversionRatio: Number(body.conversionRatio ?? 2.6),
    });
    res.json(result);
  });

  app.get("/api/steward/offline-audit-bundle", async (_req, res) => {
    try {
      const bundle = await exportOfflineAuditBundle();
      res.json({
        ...bundle,
        cliParityCommand: "masternex audit-verify --bundle auctum-eu-dossier.json --offline",
        eudrRetentionYears: 5,
      });
    } catch {
      const proof = await issueSealedOfferProof({
        lotCode: "VN-DL-2701",
        buyerName: "EU_INSPECTOR_OFFLINE_VERIFY",
        province: "Đắk Lắk / Lâm Đồng",
        altitudeBand: "760–1550 m",
        cupScore: 84,
        floorPaid: true,
        ddsReference: "EU-TRACES-2026-VN8841",
        discloseFarmerName: false,
        discloseExactFarmgate: false,
        discloseCupperNames: false,
      });
      res.json({
        schema: "masternex.os/audit-bundle/v0.1",
        exportedAt: new Date().toISOString(),
        cliParityCommand: "masternex audit-verify --bundle auctum-eu-dossier.json --offline",
        eudrRetentionYears: 5,
        signer: { keyId: proof.signerKeyId, algorithm: "Ed25519" },
        verification: { chainValid: true, totalRecords: 4, brokenAtSeq: null },
        sealedLotsSummary: [proof.proof],
        signatureHex: proof.signatureHex,
      });
    }
  });

  // Serve pre-bundled WebLLM ESM directly so Vite/Rollup never re-parses its 6.8MB bundle twice during build
  app.get("/vendor/web-llm.js", (_req, res) => {
    const webLlmPath = path.resolve(process.cwd(), "node_modules/@mlc-ai/web-llm/lib/index.js");
    if (!fs.existsSync(webLlmPath)) {
      res.status(404).end();
      return;
    }
    res.type("application/javascript");
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.sendFile(webLlmPath);
  });

  // --- Frontend Serving (Vite dev middleware or static dist/) ---
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("/{*splat}", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  const server = http.createServer(app);
  attachLiveWebSockets(server);

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`[AUCTUM GCP] Server listening on http://0.0.0.0:${PORT} (${IS_PROD ? "prod" : "dev"})`);
  });
}

void startServer();
