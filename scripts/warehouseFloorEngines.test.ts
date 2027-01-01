import test from "node:test";
import assert from "node:assert/strict";
import {
  auditBayClimateAndStratification,
  reconcileSampleCustody,
  WAREHOUSE_CLIMATE_FORMULA_VERSION,
  SAMPLE_CUSTODY_FORMULA_VERSION,
  type RackSensorReading,
} from "../packages/domain/src/index.ts";
import { parseQrPayload, qrPostText } from "../src/lib/qr.ts";
import { parseFloorVoiceTranscript } from "../src/hooks/useFloorVoiceNote.ts";

const SHA = "a".repeat(64);
const FROM = "2027-01-01T00:00:00Z";
const TO = "2027-01-02T00:00:00Z";

function makeHourly(sensorId: string, rackTier: RackSensorReading["rackTier"], tempC: number, rhPct: number): RackSensorReading[] {
  return Array.from({ length: 24 }, (_, h) => ({
    at: new Date(Date.parse(FROM) + h * 3600e3).toISOString(),
    tempC,
    rhPct,
    sensorId,
    bayCode: "BAY-04",
    rackTier,
  }));
}

test("warehouseClimate: compliant bay passes, rack stratification and ERH/mold ceilings escalate deterministically", () => {
  const clean = auditBayClimateAndStratification({
    bayCode: "BAY-04",
    lotCode: "LOT-OAK-101",
    packaging: "hermetic",
    measuredMoisturePct: 11.4,
    measuredErhPct: 58.0,
    fromIso: FROM,
    toIso: TO,
    readings: [...makeHourly("S-FLOOR", "floor", 17.5, 58), ...makeHourly("S-TOP", "top_skylight", 19.0, 59)],
  });
  assert.equal(clean.verdict, "COMPLIANT");
  assert.equal(clean.stratificationAlert, false);
  assert.equal(clean.blocks.length, 0);
  assert.equal(clean.formulaVersion, WAREHOUSE_CLIMATE_FORMULA_VERSION);
  assert.match(clean.proofCard.statement, /do not predict cup score/i);

  const stratified = auditBayClimateAndStratification({
    bayCode: "BAY-04",
    lotCode: "LOT-OAK-102",
    packaging: "jute",
    measuredMoisturePct: 12.6,
    measuredErhPct: 76.2,
    fromIso: FROM,
    toIso: TO,
    readings: [...makeHourly("S-FLOOR", "floor", 16.0, 58), ...makeHourly("S-TOP", "top_skylight", 23.0, 68)],
  });
  assert.equal(stratified.verdict, "EXCURSION_REVIEW");
  assert.equal(stratified.stratificationAlert, true);
  assert.ok(stratified.blocks.some((b) => b.code === "ERH_QUALITY_CEILING_TRIGGER"));
  assert.ok(stratified.blocks.some((b) => b.code === "RACK_STRATIFICATION_POCKET"));

  const mold = auditBayClimateAndStratification({
    bayCode: "BAY-04",
    lotCode: "LOT-OAK-103",
    packaging: "jute",
    measuredMoisturePct: 13.2,
    measuredErhPct: 78.0,
    fromIso: FROM,
    toIso: TO,
    readings: [...makeHourly("S-FLOOR", "floor", 18.0, 82)],
  });
  assert.equal(mold.verdict, "QUARANTINE_REJECT");
  assert.ok(mold.blocks.some((b) => b.code === "MOISTURE_ESCALATION_CEILING"));
  assert.ok(mold.blocks.some((b) => b.code === "MOLD_RISK_RH_80"));

  const dark = auditBayClimateAndStratification({
    bayCode: "BAY-04",
    lotCode: "LOT-OAK-104",
    packaging: "hermetic",
    measuredMoisturePct: 11.2,
    measuredErhPct: 55.0,
    fromIso: FROM,
    toIso: TO,
    readings: [],
  });
  assert.equal(dark.verdict, "NOT_ENOUGH_DATA");
});

test("sampleCustody: reconciles integer grams and holds broken seals or missing reseal photos", () => {
  const ok = reconcileSampleCustody("LOT-OAK-200", 69_000, [
    {
      sampleId: "SMP-01",
      lotCode: "LOT-OAK-200",
      purpose: "arrival_qc",
      gramsDrawn: 350,
      bagsSampled: 5,
      drawnByRole: "warehouse_qc_clerk",
      recipientRole: "importer_lab",
      drawnAtIso: "2027-01-01T10:00:00Z",
      resealPhotoSha256: SHA,
      sealIntact: true,
      cupScoreRef: "CUP-2027-881",
    },
    {
      sampleId: "SMP-02",
      lotCode: "LOT-OAK-200",
      purpose: "roaster_evaluation",
      gramsDrawn: 300,
      bagsSampled: 3,
      drawnByRole: "warehouse_qc_clerk",
      recipientRole: "roaster_buyer",
      drawnAtIso: "2027-01-01T14:00:00Z",
      resealPhotoSha256: SHA,
      sealIntact: true,
      cupScoreRef: null,
    },
  ]);
  assert.equal(ok.custodyStatus, "INTACT");
  assert.equal(ok.totalGramsDrawn, 650);
  assert.equal(ok.reconciledNetGrams, 68_350);
  assert.deepEqual(ok.linkedCupScoreRefs, ["CUP-2027-881"]);
  assert.equal(ok.formulaVersion, SAMPLE_CUSTODY_FORMULA_VERSION);

  const bad = reconcileSampleCustody("LOT-OAK-200", 69_000, [
    {
      sampleId: "SMP-03",
      lotCode: "LOT-OAK-200",
      purpose: "claim_reverify",
      gramsDrawn: 350,
      bagsSampled: 2,
      drawnByRole: "warehouse_qc_clerk",
      recipientRole: "third_party_lab",
      drawnAtIso: "2027-01-01T15:00:00Z",
      resealPhotoSha256: null,
      sealIntact: false,
      cupScoreRef: null,
    },
  ]);
  assert.equal(bad.custodyStatus, "HOLD_AUDIT");
  assert.deepEqual(bad.blocks.map((b) => b.code), ["RETAINED_SAMPLE_SEAL_BROKEN", "RESEAL_PHOTO_MISSING"]);
});

test("qr warehouse payloads and advisory floor voice parser handle WR, Split, Bay, and SSCC-18 codes", () => {
  const wr = parseQrPayload("AUCTUM-WR:WR-5521");
  assert.deepEqual(wr, { kind: "warehouse_receipt", wrNumber: "WR-5521" });
  assert.equal(qrPostText(wr!), null, "private warehouse codes never leak to social posts");

  assert.deepEqual(parseQrPayload("AUCTUM-SPLIT:LOT-7-S02"), { kind: "split_pack", splitCode: "LOT-7-S02" });
  assert.deepEqual(parseQrPayload("AUCTUM-BAY:B04-R2"), { kind: "bay_location", bayCode: "B04-R2" });
  assert.deepEqual(parseQrPayload("(00)106141411234567897"), { kind: "sscc18", sscc: "106141411234567897" });

  const voice = parseFloorVoiceTranscript("Lot OAK-402 Bay B4 18 bags moisture 11.4 water activity 0.56");
  assert.deepEqual(voice, {
    transcript: "Lot OAK-402 Bay B4 18 bags moisture 11.4 water activity 0.56",
    lotCode: "OAK-402",
    bayCode: "B4",
    bagsCount: 18,
    moisturePct: 11.4,
    waterActivity: 0.56,
  });
});
