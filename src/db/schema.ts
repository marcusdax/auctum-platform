import {
  pgTable,
  serial,
  varchar,
  text,
  integer,
  doublePrecision,
  boolean,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  uid: varchar("uid", { length: 128 }).notNull().unique(),
  email: varchar("email", { length: 255 }).notNull(),
  displayName: varchar("display_name", { length: 255 }),
  personaTier: varchar("persona_tier", { length: 32 }).notNull().default("farmer"),
  currency: varchar("currency", { length: 8 }).notNull().default("USD"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const farmPlots = pgTable("farm_plots", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  plotCode: varchar("plot_code", { length: 64 }).notNull(),
  farmName: varchar("farm_name", { length: 160 }).notNull(),
  corridor: varchar("corridor", { length: 64 }).notNull(),
  countryCode: varchar("country_code", { length: 8 }).notNull(),
  elevationM: integer("elevation_m").notNull().default(1400),
  hectares: doublePrecision("hectares").notNull().default(1.0),
  cultivar: varchar("cultivar", { length: 120 }).notNull().default("Coffea arabica"),
  ndviScore: doublePrecision("ndvi_score").notNull().default(0.74),
  ndwiScore: doublePrecision("ndwi_score").notNull().default(0.28),
  eudrCleared: boolean("eudr_cleared").notNull().default(true),
  geojson: jsonb("geojson").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const harvestLogs = pgTable("harvest_logs", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  plotId: integer("plot_id").references(() => farmPlots.id, { onDelete: "set null" }),
  lotCode: varchar("lot_code", { length: 64 }).notNull(),
  weightKg: doublePrecision("weight_kg").notNull(),
  brixAvg: doublePrecision("brix_avg"),
  moisturePct: doublePrecision("moisture_pct"),
  processMethod: varchar("process_method", { length: 64 }).notNull().default("Washed"),
  pricePerLbUsd: doublePrecision("price_per_lb_usd").notNull().default(3.0),
  clientMutationId: varchar("client_mutation_id", { length: 128 }).unique(),
  leafHash: varchar("leaf_hash", { length: 64 }).notNull(),
  prevHash: varchar("prev_hash", { length: 64 }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const custodyEvents = pgTable("custody_events", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  lotCode: varchar("lot_code", { length: 64 }).notNull(),
  domain: varchar("domain", { length: 64 }).notNull(),
  eventType: varchar("event_type", { length: 64 }).notNull(),
  severityTier: integer("severity_tier").notNull().default(0),
  sealCode: varchar("seal_code", { length: 64 }),
  tempC: doublePrecision("temp_c"),
  corridor: varchar("corridor", { length: 64 }).notNull().default("COL-EU"),
  notes: text("notes").notNull(),
  clientMutationId: varchar("client_mutation_id", { length: 128 }).unique(),
  leafHash: varchar("leaf_hash", { length: 64 }).notNull(),
  prevHash: varchar("prev_hash", { length: 64 }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const aiAuditLogs = pgTable("ai_audit_logs", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
  feature: varchar("feature", { length: 64 }).notNull(),
  modelId: varchar("model_id", { length: 64 }).notNull(),
  promptSummary: text("prompt_summary").notNull(),
  verdictOrSummary: text("verdict_or_summary").notNull(),
  citationsJson: jsonb("citations_json"),
  clientAuditId: varchar("client_audit_id", { length: 128 }).unique(),
  reconciledHash: varchar("reconciled_hash", { length: 64 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const fcmSubscriptions = pgTable("fcm_subscriptions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  fcmToken: varchar("fcm_token", { length: 512 }).notNull().unique(),
  platform: varchar("platform", { length: 32 }).notNull().default("web-pwa"),
  ndviDropThreshold: doublePrecision("ndvi_drop_threshold").notNull().default(0.08),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const ndviAlerts = pgTable("ndvi_alerts", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }),
  plotCode: varchar("plot_code", { length: 64 }).notNull(),
  farmName: varchar("farm_name", { length: 160 }).notNull(),
  corridor: varchar("corridor", { length: 64 }).notNull(),
  baselineNdvi: doublePrecision("baseline_ndvi").notNull(),
  currentNdvi: doublePrecision("current_ndvi").notNull(),
  ndviDelta: doublePrecision("ndvi_delta").notNull(),
  currentNdwi: doublePrecision("current_ndwi").notNull().default(0.22),
  severity: varchar("severity", { length: 24 }).notNull(),
  diagnosis: text("diagnosis").notNull(),
  fcmDelivered: boolean("fcm_delivered").notNull().default(false),
  acknowledged: boolean("acknowledged").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const masternexMerkleBatches = pgTable("masternex_merkle_batches", {
  id: serial("id").primaryKey(),
  batchCode: varchar("batch_code", { length: 64 }).notNull().unique(),
  fromSeq: integer("from_seq").notNull(),
  toSeq: integer("to_seq").notNull(),
  recordCount: integer("record_count").notNull(),
  merkleRoot: varchar("merkle_root", { length: 64 }).notNull(),
  signerKeyId: varchar("signer_key_id", { length: 64 }).notNull(),
  signatureHex: varchar("signature_hex", { length: 128 }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const masternexAttributions = pgTable("masternex_attributions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
  runId: varchar("run_id", { length: 96 }).notNull().unique(),
  recordType: varchar("record_type", { length: 32 }).notNull().default("DTA_SHAPLEY"),
  lotCode: varchar("lot_code", { length: 64 }).notNull(),
  toolSlug: varchar("tool_slug", { length: 64 }).notNull().default("masternex-attribution"),
  retailPricePerLbUsd: doublePrecision("retail_price_per_lb_usd").notNull().default(18.0),
  farmerShareUsdPerLb: doublePrecision("farmer_share_usd_per_lb").notNull().default(3.0),
  floorEnforced: boolean("floor_enforced").notNull().default(true),
  collusionRiskScore: doublePrecision("collusion_risk_score").notNull().default(0.0),
  shapleyJson: jsonb("shapley_json").notNull(),
  intentGraphJson: jsonb("intent_graph_json").notNull(),
  promptDigest: varchar("prompt_digest", { length: 64 }).notNull(),
  responseDigest: varchar("response_digest", { length: 64 }).notNull(),
  prevHash: varchar("prev_hash", { length: 64 }).notNull(),
  leafHash: varchar("leaf_hash", { length: 64 }).notNull(),
  merkleBatchId: integer("merkle_batch_id").references(() => masternexMerkleBatches.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type UserRecord = typeof users.$inferSelect;
export type FarmPlotRecord = typeof farmPlots.$inferSelect;
export type HarvestLogRecord = typeof harvestLogs.$inferSelect;
export type CustodyEventRecord = typeof custodyEvents.$inferSelect;
export type AiAuditLogRecord = typeof aiAuditLogs.$inferSelect;
export type FcmSubscriptionRecord = typeof fcmSubscriptions.$inferSelect;
export type NdviAlertRecord = typeof ndviAlerts.$inferSelect;
export type MasterNexMerkleBatchRecord = typeof masternexMerkleBatches.$inferSelect;
export type MasterNexAttributionRecord = typeof masternexAttributions.$inferSelect;

