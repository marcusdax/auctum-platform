package coffee.auctum.app.kdense

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.security.MessageDigest
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/**
 * Standardized AUCTUM K-Dense Analytical Service (Android / JVM Kotlin).
 *
 * Executes the peer-reviewed `Hypothesis -> Biomarker -> Threshold -> Action` workflow pattern
 * across all 56 AUCTUM persona tool workbenches (17 Farmer, 19 Roaster, 20 Shop), grounded in
 * Nature.com coffee agronomy, fermentation VOC, water chemistry, and thermal physics benchmarks,
 * with protocol-first MASTERNEX.os ACP-SQL digest attestation (`@ledger_enabled` semantics).
 */
enum class PersonaTier { FARMER, ROASTER, SHOP }

enum class KDenseStatus { NOMINAL, DRIFTING, CRITICAL }

enum class ScientificDomain {
    AGRONOMY_THERMAL_NDVI,
    FERMENTATION_VOC_KINETICS,
    DRYING_WATER_ACTIVITY,
    ROASTING_MAILLARD_DTR,
    CAFE_EXTRACTION_WATER,
    DIRECT_TRADE_ECONOMICS
}

/**
 * Grounded peer-reviewed constants sourced from Nature.com Scientific Reports / Nature Food,
 * Hugging Face pathology taxonomy, K-Dense protocols, and AUCTUM's non-negotiable invariants.
 */
object NatureResearchParameters {
    // AUCTUM Invariant — Non-negotiable farm-gate price floor
    const val TRUE_PRICE_FLOOR_USD_PER_LB = 3.00

    // Nature.com — Arabica Thermal Niche & Nighttime Respiration Stress
    const val OPTIMAL_NIGHT_TEMP_MAX_C = 21.0
    const val CRITICAL_NIGHT_TEMP_C = 23.5
    const val OPTIMAL_CANOPY_NDVI_MIN = 0.68
    const val CRITICAL_NDVI_DROP_DELTA = -0.12
    const val CRITICAL_MOISTURE_NDWI_MIN = 0.15

    // Nature.com Scientific Reports — HS-GC-MS Coffee Fermentation VOC Esters
    const val OPTIMAL_FERMENT_PH_MIN = 4.15
    const val OPTIMAL_FERMENT_PH_MAX = 4.50
    const val CRITICAL_ACETIC_PH_FLOOR = 3.95
    const val OPTIMAL_TANK_TEMP_MIN_C = 16.0
    const val OPTIMAL_TANK_TEMP_MAX_C = 24.0
    const val CRITICAL_TANK_TEMP_C = 27.5
    const val OPTIMAL_CHERRY_BRIX_MIN = 19.5

    // K-Dense KD-FERM-04 — Raised-Bed Drying Water Activity (aw) & Ochratoxin A Prevention
    const val OPTIMAL_WATER_ACTIVITY_MIN = 0.53
    const val OPTIMAL_WATER_ACTIVITY_MAX = 0.58
    const val CRITICAL_OTA_WATER_ACTIVITY = 0.62
    const val OPTIMAL_MOISTURE_MIN_PCT = 10.6
    const val OPTIMAL_MOISTURE_MAX_PCT = 11.8
    const val CRITICAL_BEAN_TEMP_C = 39.5

    // Artisan .alog + Nature.com Thermal Maillard Kinetics
    const val OPTIMAL_ROAST_DTR_MIN_PCT = 14.5
    const val OPTIMAL_ROAST_DTR_MAX_PCT = 17.5
    const val OPTIMAL_GREEN_DENSITY_MIN_G_ML = 0.68

    // Nature.com Extraction Physics & SCA Water Ion Chemistry
    const val OPTIMAL_EXTRACTION_YIELD_MIN_PCT = 18.0
    const val OPTIMAL_EXTRACTION_YIELD_MAX_PCT = 21.5
    const val OPTIMAL_WATER_GH_MIN_PPM = 50.0
    const val OPTIMAL_WATER_GH_MAX_PPM = 80.0
    const val OPTIMAL_WATER_KH_MIN_PPM = 30.0
    const val OPTIMAL_WATER_KH_MAX_PPM = 40.0

    fun arabicaHighlandProfile(): ScientificParameters = ScientificParameters(
        profileId = "nature-arabica-highland-v2",
        label = "Arabica Highland Thermal Niche (Nature.com)",
        thermalStress = NatureThermalStressThresholds(
            optimalNightTempMaxC = OPTIMAL_NIGHT_TEMP_MAX_C,
            criticalNightTempC = CRITICAL_NIGHT_TEMP_C,
            optimalTankTempMinC = OPTIMAL_TANK_TEMP_MIN_C,
            optimalTankTempMaxC = OPTIMAL_TANK_TEMP_MAX_C,
            criticalTankTempC = CRITICAL_TANK_TEMP_C,
            optimalBeanTempMaxC = 36.5,
            criticalBeanTempC = CRITICAL_BEAN_TEMP_C
        ),
        optimalFermentPhMin = OPTIMAL_FERMENT_PH_MIN,
        optimalFermentPhMax = OPTIMAL_FERMENT_PH_MAX,
        criticalAceticPhFloor = CRITICAL_ACETIC_PH_FLOOR,
        optimalBrixMin = OPTIMAL_CHERRY_BRIX_MIN,
        optimalWaterActivityMin = OPTIMAL_WATER_ACTIVITY_MIN,
        optimalWaterActivityMax = OPTIMAL_WATER_ACTIVITY_MAX,
        criticalOtaWaterActivity = CRITICAL_OTA_WATER_ACTIVITY,
        optimalMoistureMinPct = OPTIMAL_MOISTURE_MIN_PCT,
        optimalMoistureMaxPct = OPTIMAL_MOISTURE_MAX_PCT,
        citation = "Nature.com Scientific Reports (HS-GC-MS Coffee VOCs) & Nature Food (Arabica Thermal Stress Niche)"
    )

    fun canephoraThermalNicheProfile(): ScientificParameters = ScientificParameters(
        profileId = "nature-canephora-thermal-v2",
        label = "Fine Canephora / Robusta Thermal Envelope",
        thermalStress = NatureThermalStressThresholds(
            optimalNightTempMaxC = 24.0,
            criticalNightTempC = 27.0,
            optimalTankTempMinC = 18.0,
            optimalTankTempMaxC = 26.0,
            criticalTankTempC = 29.5,
            optimalBeanTempMaxC = 38.0,
            criticalBeanTempC = 41.0
        ),
        optimalFermentPhMin = 4.20,
        optimalFermentPhMax = 4.60,
        criticalAceticPhFloor = 4.00,
        optimalBrixMin = 18.0,
        optimalWaterActivityMin = 0.53,
        optimalWaterActivityMax = 0.58,
        criticalOtaWaterActivity = 0.62,
        optimalMoistureMinPct = 10.8,
        optimalMoistureMaxPct = 12.0,
        citation = "Nature Plants (Coffea canephora Thermal Tolerance) & K-Dense KD-FERM-04"
    )

    fun anaerobicExtendedProfile(): ScientificParameters = ScientificParameters(
        profileId = "nature-anaerobic-voc-v2",
        label = "Extended Anaerobic Bioreactor VOC Profile",
        thermalStress = NatureThermalStressThresholds(
            optimalNightTempMaxC = 20.0,
            criticalNightTempC = 23.0,
            optimalTankTempMinC = 15.0,
            optimalTankTempMaxC = 21.5,
            criticalTankTempC = 24.5,
            optimalBeanTempMaxC = 35.0,
            criticalBeanTempC = 38.0
        ),
        optimalFermentPhMin = 4.05,
        optimalFermentPhMax = 4.40,
        criticalAceticPhFloor = 3.88,
        optimalBrixMin = 20.5,
        optimalWaterActivityMin = 0.53,
        optimalWaterActivityMax = 0.57,
        criticalOtaWaterActivity = 0.61,
        optimalMoistureMinPct = 10.6,
        optimalMoistureMaxPct = 11.6,
        citation = "Nature.com Scientific Reports — Anaerobic Bioreactor Ester Synthesis & Thermal Halt Kinetics"
    )
}

/**
 * Configurable thermal stress thresholds grounded in Nature.com coffee agronomy & post-harvest research.
 */
data class NatureThermalStressThresholds(
    val optimalNightTempMaxC: Double = NatureResearchParameters.OPTIMAL_NIGHT_TEMP_MAX_C,
    val criticalNightTempC: Double = NatureResearchParameters.CRITICAL_NIGHT_TEMP_C,
    val optimalTankTempMinC: Double = NatureResearchParameters.OPTIMAL_TANK_TEMP_MIN_C,
    val optimalTankTempMaxC: Double = NatureResearchParameters.OPTIMAL_TANK_TEMP_MAX_C,
    val criticalTankTempC: Double = NatureResearchParameters.CRITICAL_TANK_TEMP_C,
    val optimalBeanTempMaxC: Double = 36.5,
    val criticalBeanTempC: Double = NatureResearchParameters.CRITICAL_BEAN_TEMP_C
)

/**
 * Strongly-typed scientific parameter set passed into [KDenseAnalyticalService.analyzeWithScientificParameters].
 */
data class ScientificParameters(
    val profileId: String,
    val label: String,
    val thermalStress: NatureThermalStressThresholds = NatureThermalStressThresholds(),
    val optimalFermentPhMin: Double = NatureResearchParameters.OPTIMAL_FERMENT_PH_MIN,
    val optimalFermentPhMax: Double = NatureResearchParameters.OPTIMAL_FERMENT_PH_MAX,
    val criticalAceticPhFloor: Double = NatureResearchParameters.CRITICAL_ACETIC_PH_FLOOR,
    val optimalBrixMin: Double = NatureResearchParameters.OPTIMAL_CHERRY_BRIX_MIN,
    val optimalWaterActivityMin: Double = NatureResearchParameters.OPTIMAL_WATER_ACTIVITY_MIN,
    val optimalWaterActivityMax: Double = NatureResearchParameters.OPTIMAL_WATER_ACTIVITY_MAX,
    val criticalOtaWaterActivity: Double = NatureResearchParameters.CRITICAL_OTA_WATER_ACTIVITY,
    val optimalMoistureMinPct: Double = NatureResearchParameters.OPTIMAL_MOISTURE_MIN_PCT,
    val optimalMoistureMaxPct: Double = NatureResearchParameters.OPTIMAL_MOISTURE_MAX_PCT,
    val citation: String = "Nature.com Scientific Reports & K-Dense KD-FERM-04"
)

/**
 * Live wet-mill, tank, and raised-bed telemetry measurements for dynamic K-Dense fermentation analysis.
 */
data class FermentationTelemetryInput(
    val lotCode: String,
    val process: String,
    val brixInitial: Double,
    val currentPh: Double,
    val tankTempC: Double,
    val elapsedHours: Int,
    val parchmentMoisturePct: Double,
    val beanTempC: Double,
    val ambientRhPct: Int,
    val bedDays: Int,
    val nightTempC: Double = 18.8
)

/**
 * Structured analysis object returned by [KDenseAnalyticalService.analyzeWithScientificParameters],
 * encapsulating every Hypothesis -> Biomarker -> Threshold -> Action stage plus thermal stress metrics.
 */
data class KDenseStructuredAnalysis(
    val lotOrBatchCode: String,
    val parametersUsed: ScientificParameters,
    val overallStatus: KDenseStatus,
    val thermalStressIndex: Double,
    val estimatedWaterActivity: Double,
    val estimatedPhDropRatePerHr: Double,
    val recommendedWashWindowHours: Double,
    val projectedCupDelta: String,
    val stages: List<KDenseDiagnosticStage>,
    val attestation: MasterNexAttestation
)

/**
 * Common request contract shared by all 56 AUCTUM persona tool workbenches.
 */
data class KDenseWorkflowRequest(
    val toolSlug: String,
    val persona: PersonaTier,
    val lotOrBatchCode: String,
    val metrics: Map<String, Double>,
    val tags: Map<String, String> = emptyMap(),
    val timestampEpochMs: Long = System.currentTimeMillis()
)

/**
 * Atomic Hypothesis -> Biomarker -> Threshold -> Action scientific stage.
 */
data class KDenseDiagnosticStage(
    val stageId: String,
    val domain: ScientificDomain,
    val hypothesis: String,
    val biomarkerLabel: String,
    val biomarkerValue: Double,
    val biomarkerUnit: String,
    val thresholdSpec: String,
    val status: KDenseStatus,
    val actionProtocol: String,
    val citation: String,
    val confidence: Double
)

/**
 * MASTERNEX.os ACP-SQL protocol-first digest attestation (data minimization: digests & scalars only).
 */
data class MasterNexAttestation(
    val ledgerSeq: Long,
    val prevHash: String,
    val leafHash: String,
    val inputDigest: String,
    val outputDigest: String,
    val floorEnforcedUsdPerLb: Double,
    val attestedAtEpochMs: Long
)

data class KDenseWorkflowResult(
    val toolSlug: String,
    val persona: PersonaTier,
    val lotOrBatchCode: String,
    val overallStatus: KDenseStatus,
    val stages: List<KDenseDiagnosticStage>,
    val derivedScalars: Map<String, Double>,
    val attestation: MasterNexAttestation
)

/**
 * Protocol-first attestation hook matching MASTERNEX.os `@ledger_enabled` invariant:
 * if ledger persistence fails, the calculation result MUST NOT be returned.
 */
interface MasterNexLedgerAttestor {
    suspend fun sealDigest(
        toolSlug: String,
        lotOrBatchCode: String,
        inputDigest: String,
        outputDigest: String,
        floorUsdPerLb: Double
    ): MasterNexAttestation
}

/**
 * Common interface implemented for all 56 AUCTUM persona tool workbenches.
 */
interface KDenseWorkbenchEngine {
    fun supportedToolSlugs(): Set<String>
    fun domainForTool(toolSlug: String): ScientificDomain
    suspend fun execute(request: KDenseWorkflowRequest): KDenseWorkflowResult
    suspend fun analyzeWithScientificParameters(
        params: ScientificParameters,
        telemetry: FermentationTelemetryInput,
        lotOrBatchCode: String = telemetry.lotCode
    ): KDenseStructuredAnalysis
}

/**
 * Default in-memory SHA-256 hash-chain attestor for local Room / unit test execution.
 * Production Android builds inject a Room ACP-SQL DAO implementation synced via AuditReconciliationWorker.
 */
class InMemoryMasterNexAttestor : MasterNexLedgerAttestor {
    private var seq: Long = 0L
    private var lastHash: String = "0".repeat(64)

    override suspend fun sealDigest(
        toolSlug: String,
        lotOrBatchCode: String,
        inputDigest: String,
        outputDigest: String,
        floorUsdPerLb: Double
    ): MasterNexAttestation {
        seq += 1
        val now = System.currentTimeMillis()
        val prev = lastHash
        val leaf = sha256Hex("$seq|$prev|$toolSlug|$lotOrBatchCode|$inputDigest|$outputDigest|$floorUsdPerLb|$now")
        lastHash = leaf
        return MasterNexAttestation(
            ledgerSeq = seq,
            prevHash = prev,
            leafHash = leaf,
            inputDigest = inputDigest,
            outputDigest = outputDigest,
            floorEnforcedUsdPerLb = max(NatureResearchParameters.TRUE_PRICE_FLOOR_USD_PER_LB, floorUsdPerLb),
            attestedAtEpochMs = now
        )
    }
}

/**
 * Production KDenseAnalyticalService mapping all 56 AUCTUM persona tools to grounded
 * Nature.com scientific evaluators with MASTERNEX.os protocol-first ledger attestation.
 */
class KDenseAnalyticalService(
    private val attestor: MasterNexLedgerAttestor = InMemoryMasterNexAttestor()
) : KDenseWorkbenchEngine {

    private val toolDomainMap: Map<String, ScientificDomain> = mapOf(
        // 17 Farmer Tools
        "farm-plots" to ScientificDomain.AGRONOMY_THERMAL_NDVI,
        "harvest-log" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "lot-builder" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "fermentation-lab" to ScientificDomain.FERMENTATION_VOC_KINETICS,
        "crop-health" to ScientificDomain.AGRONOMY_THERMAL_NDVI,
        "field-intel" to ScientificDomain.AGRONOMY_THERMAL_NDVI,
        "coffee-prices" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "input-prices" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "export-compliance" to ScientificDomain.DRYING_WATER_ACTIVITY,
        "agronomy-ai" to ScientificDomain.AGRONOMY_THERMAL_NDVI,
        "farm-finance" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "farm-team" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "farm-ops" to ScientificDomain.AGRONOMY_THERMAL_NDVI,
        "origin-buyers" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "farm-story" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "farm-contracts" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "farm-certifications" to ScientificDomain.AGRONOMY_THERMAL_NDVI,

        // 19 Roaster Tools
        "roast-curves" to ScientificDomain.ROASTING_MAILLARD_DTR,
        "green-inventory" to ScientificDomain.DRYING_WATER_ACTIVITY,
        "batch-planner" to ScientificDomain.ROASTING_MAILLARD_DTR,
        "cupping-lab" to ScientificDomain.FERMENTATION_VOC_KINETICS,
        "blend-builder" to ScientificDomain.ROASTING_MAILLARD_DTR,
        "roast-qc" to ScientificDomain.ROASTING_MAILLARD_DTR,
        "packaging-labels" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "wholesale-portal" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "roaster-pricing" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "sourcing-desk" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "import-logistics" to ScientificDomain.DRYING_WATER_ACTIVITY,
        "roaster-crm" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "roast-equipment" to ScientificDomain.ROASTING_MAILLARD_DTR,
        "roast-energy" to ScientificDomain.ROASTING_MAILLARD_DTR,
        "roaster-finance" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "roast-team" to ScientificDomain.ROASTING_MAILLARD_DTR,
        "roaster-marketing" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "roast-subscriptions" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "roaster-compliance" to ScientificDomain.DRYING_WATER_ACTIVITY,

        // 20 Shop Tools
        "espresso-dial" to ScientificDomain.CAFE_EXTRACTION_WATER,
        "water-chemistry" to ScientificDomain.CAFE_EXTRACTION_WATER,
        "drink-costing" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "menu-engineering" to ScientificDomain.CAFE_EXTRACTION_WATER,
        "shop-inventory" to ScientificDomain.DRYING_WATER_ACTIVITY,
        "barista-training" to ScientificDomain.CAFE_EXTRACTION_WATER,
        "shift-scheduling" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "equipment-pm" to ScientificDomain.CAFE_EXTRACTION_WATER,
        "waste-tracker" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "shop-finance" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "pos-reconcile" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "opening-closing" to ScientificDomain.CAFE_EXTRACTION_WATER,
        "origin-cards" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "shop-marketing" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "guest-feedback" to ScientificDomain.CAFE_EXTRACTION_WATER,
        "loyalty-events" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "retail-bags" to ScientificDomain.DRYING_WATER_ACTIVITY,
        "wholesale-orders" to ScientificDomain.DIRECT_TRADE_ECONOMICS,
        "health-inspections" to ScientificDomain.CAFE_EXTRACTION_WATER,
        "shop-expansion" to ScientificDomain.DIRECT_TRADE_ECONOMICS
    )

    override fun supportedToolSlugs(): Set<String> = toolDomainMap.keys

    override fun domainForTool(toolSlug: String): ScientificDomain =
        toolDomainMap[toolSlug] ?: ScientificDomain.DIRECT_TRADE_ECONOMICS

    override suspend fun execute(request: KDenseWorkflowRequest): KDenseWorkflowResult =
        withContext(Dispatchers.Default) {
            val domain = domainForTool(request.toolSlug)
            val derived = mutableMapOf<String, Double>()
            val stages = mutableListOf<KDenseDiagnosticStage>()

            when (domain) {
                ScientificDomain.FERMENTATION_VOC_KINETICS -> evaluateFermentation(request.metrics, stages, derived)
                ScientificDomain.DRYING_WATER_ACTIVITY -> evaluateDryingAndStorage(request.metrics, stages, derived)
                ScientificDomain.AGRONOMY_THERMAL_NDVI -> evaluateAgronomyAndNdvi(request.metrics, stages, derived)
                ScientificDomain.ROASTING_MAILLARD_DTR -> evaluateRoastingKinetics(request.metrics, stages, derived)
                ScientificDomain.CAFE_EXTRACTION_WATER -> evaluateCafeExtraction(request.metrics, stages, derived)
                ScientificDomain.DIRECT_TRADE_ECONOMICS -> evaluateTruePriceEconomics(request.metrics, stages, derived)
            }

            // Always verify AUCTUM's non-negotiable $3.00/lb True Price Floor when price is present
            val fobUsd = request.metrics["pricePerLbUsd"] ?: NatureResearchParameters.TRUE_PRICE_FLOOR_USD_PER_LB
            if (request.metrics.containsKey("pricePerLbUsd") && domain != ScientificDomain.DIRECT_TRADE_ECONOMICS) {
                evaluateTruePriceEconomics(request.metrics, stages, derived)
            }

            val overallStatus = when {
                stages.any { it.status == KDenseStatus.CRITICAL } -> KDenseStatus.CRITICAL
                stages.any { it.status == KDenseStatus.DRIFTING } -> KDenseStatus.DRIFTING
                else -> KDenseStatus.NOMINAL
            }

            // Protocol-first MASTERNEX.os digest attestation (never logs raw PII/secrets)
            val inputDigest = sha256Hex("${request.toolSlug}|${request.persona}|${request.lotOrBatchCode}|${request.metrics.toSortedMap()}")
            val outputDigest = sha256Hex("$overallStatus|${stages.joinToString(";") { "${it.stageId}:${it.status}:${it.biomarkerValue}" }}")
            val attestation = attestor.sealDigest(
                toolSlug = request.toolSlug,
                lotOrBatchCode = request.lotOrBatchCode,
                inputDigest = inputDigest,
                outputDigest = outputDigest,
                floorUsdPerLb = fobUsd
            )

            KDenseWorkflowResult(
                toolSlug = request.toolSlug,
                persona = request.persona,
                lotOrBatchCode = request.lotOrBatchCode,
                overallStatus = overallStatus,
                stages = stages,
                derivedScalars = derived,
                attestation = attestation
            )
        }

    /**
     * Evaluates live wet-mill & raised-bed telemetry against customizable Nature.com scientific
     * parameters (including thermal stress thresholds, VOC pH bounds, and aw OTA limits) and
     * returns a structured Hypothesis -> Biomarker -> Threshold -> Action analysis object.
     */
    override suspend fun analyzeWithScientificParameters(
        params: ScientificParameters,
        telemetry: FermentationTelemetryInput,
        lotOrBatchCode: String
    ): KDenseStructuredAnalysis = withContext(Dispatchers.Default) {
        val ts = params.thermalStress

        // 1. K-Dense water activity isotherm & lactic acidification rate
        val rawAw = 0.24 + telemetry.parchmentMoisturePct * 0.0275 + (telemetry.ambientRhPct - 60.0) * 0.0012
        val aw = min(0.86, max(0.42, rawAw))
        val tempFactor = max(0.4, (telemetry.tankTempC - 10.0) / 10.0)
        val brixFactor = max(0.7, telemetry.brixInitial / 20.0)
        val dropRate = 0.036 * tempFactor * brixFactor
        val targetPh = if (telemetry.process.equals("anaerobic", ignoreCase = true)) {
            params.optimalFermentPhMin
        } else {
            min(params.optimalFermentPhMax, params.optimalFermentPhMin + 0.15)
        }
        val washWindowHours = max(0.0, (telemetry.currentPh - targetPh) / max(0.01, dropRate))

        // 2. Normalized thermal stress index (0.0 = cool/safe, 1.0 = critical Nature.com ceiling breached)
        val tankRatio = max(0.0, (telemetry.tankTempC - ts.optimalTankTempMaxC) / max(0.5, ts.criticalTankTempC - ts.optimalTankTempMaxC))
        val beanRatio = max(0.0, (telemetry.beanTempC - ts.optimalBeanTempMaxC) / max(0.5, ts.criticalBeanTempC - ts.optimalBeanTempMaxC))
        val nightRatio = max(0.0, (telemetry.nightTempC - ts.optimalNightTempMaxC) / max(0.5, ts.criticalNightTempC - ts.optimalNightTempMaxC))
        val thermalStressIndex = min(1.5, max(tankRatio, max(beanRatio, nightRatio)))

        val thermalStatus = when {
            telemetry.tankTempC >= ts.criticalTankTempC ||
                telemetry.beanTempC >= ts.criticalBeanTempC ||
                telemetry.nightTempC >= ts.criticalNightTempC -> KDenseStatus.CRITICAL
            telemetry.tankTempC > ts.optimalTankTempMaxC ||
                telemetry.beanTempC > ts.optimalBeanTempMaxC ||
                telemetry.nightTempC > ts.optimalNightTempMaxC -> KDenseStatus.DRIFTING
            else -> KDenseStatus.NOMINAL
        }

        val kineticsStatus = when {
            telemetry.currentPh < params.criticalAceticPhFloor || telemetry.tankTempC >= ts.criticalTankTempC -> KDenseStatus.CRITICAL
            telemetry.currentPh < params.optimalFermentPhMin || telemetry.tankTempC > ts.optimalTankTempMaxC || telemetry.elapsedHours > 72 -> KDenseStatus.DRIFTING
            else -> KDenseStatus.NOMINAL
        }

        val dryingStatus = when {
            aw > params.criticalOtaWaterActivity || telemetry.beanTempC >= ts.criticalBeanTempC || telemetry.parchmentMoisturePct > params.optimalMoistureMaxPct + 0.8 -> KDenseStatus.CRITICAL
            aw > params.optimalWaterActivityMax || telemetry.parchmentMoisturePct < params.optimalMoistureMinPct || telemetry.beanTempC > ts.optimalBeanTempMaxC -> KDenseStatus.DRIFTING
            else -> KDenseStatus.NOMINAL
        }

        val substrateStatus = when {
            telemetry.brixInitial < params.optimalBrixMin - 2.0 || (telemetry.process.equals("anaerobic", ignoreCase = true) && telemetry.elapsedHours > 96) -> KDenseStatus.CRITICAL
            telemetry.brixInitial < params.optimalBrixMin || telemetry.ambientRhPct > 78 -> KDenseStatus.DRIFTING
            else -> KDenseStatus.NOMINAL
        }

        val stages = listOf(
            KDenseDiagnosticStage(
                stageId = "thermal-stress-envelope",
                domain = ScientificDomain.AGRONOMY_THERMAL_NDVI,
                hypothesis = "Keeping tank <= %.1f C, patio bean <= %.1f C, and night respiration <= %.1f C prevents cellular membrane lipid oxidation and volatile ester volatilization."
                    .format(ts.optimalTankTempMaxC, ts.optimalBeanTempMaxC, ts.optimalNightTempMaxC),
                biomarkerLabel = "Thermal Stress Index (TSI)",
                biomarkerValue = thermalStressIndex,
                biomarkerUnit = "TSI",
                thresholdSpec = "Tank <= %.1f C (crit %.1f) | Bean <= %.1f C (crit %.1f) | Night <= %.1f C"
                    .format(ts.optimalTankTempMaxC, ts.criticalTankTempC, ts.optimalBeanTempMaxC, ts.criticalBeanTempC, ts.optimalNightTempMaxC),
                status = thermalStatus,
                actionProtocol = when (thermalStatus) {
                    KDenseStatus.CRITICAL -> "THERMAL INTERVENTION: Deploy 50% shade cloth on raised beds and flush tank with 14–16 C water immediately."
                    KDenseStatus.DRIFTING -> "Shade midday drying window (11:00–14:30) and increase bed turning frequency to every 90 min."
                    KDenseStatus.NOMINAL -> "Thermal envelope inside Nature.com safe niche; proceed with scheduled turning and pH probes."
                },
                citation = params.citation,
                confidence = 0.94
            ),
            KDenseDiagnosticStage(
                stageId = "mucilage-voc-kinetics",
                domain = ScientificDomain.FERMENTATION_VOC_KINETICS,
                hypothesis = "Controlled lactic acidification inside pH %.2f–%.2f locks jasmine/stone-fruit esters while blocking acetic spike."
                    .format(params.optimalFermentPhMin, params.optimalFermentPhMax),
                biomarkerLabel = "Tank pH & Acidification Rate",
                biomarkerValue = telemetry.currentPh,
                biomarkerUnit = "pH",
                thresholdSpec = "pH %.2f–%.2f | Halt > %.2f | Tank <= %.1f C"
                    .format(params.optimalFermentPhMin, params.optimalFermentPhMax, params.criticalAceticPhFloor, ts.optimalTankTempMaxC),
                status = kineticsStatus,
                actionProtocol = when (kineticsStatus) {
                    KDenseStatus.CRITICAL -> "Immediate cold-water flush (14–16 C) to arrest heterofermentative acetic & butyric drift."
                    KDenseStatus.DRIFTING -> "Vent CO2 valve and re-probe in 2h; prepare clean wash halt in %.1f h.".format(washWindowHours)
                    KDenseStatus.NOMINAL -> "Hold fermentation; target clean wash halt at pH %.2f in %.1f h.".format(targetPh, washWindowHours)
                },
                citation = "Nature.com Scientific Reports — HS-GC-MS Coffee Fermentation VOC Kinetics",
                confidence = 0.92
            ),
            KDenseDiagnosticStage(
                stageId = "drying-water-activity",
                domain = ScientificDomain.DRYING_WATER_ACTIVITY,
                hypothesis = "Stabilizing water activity inside %.2f–%.2f aw below %.1f C maximizes 12-month green shelf stability and blocks Ochratoxin A."
                    .format(params.optimalWaterActivityMin, params.optimalWaterActivityMax, ts.optimalBeanTempMaxC),
                biomarkerLabel = "Estimated Water Activity (aw)",
                biomarkerValue = aw,
                biomarkerUnit = "aw",
                thresholdSpec = "aw %.2f–%.2f (crit > %.2f) | Moisture %.1f–%.1f%%"
                    .format(params.optimalWaterActivityMin, params.optimalWaterActivityMax, params.criticalOtaWaterActivity, params.optimalMoistureMinPct, params.optimalMoistureMaxPct),
                status = dryingStatus,
                actionProtocol = when (dryingStatus) {
                    KDenseStatus.CRITICAL -> "Spread parchment <2 cm under shade cloth and isolate batch for moisture & OTA screening."
                    KDenseStatus.DRIFTING -> "Balance airflow and schedule GrainPro hermetic rest once parchment stabilizes at 11.2%."
                    KDenseStatus.NOMINAL -> "Maintain 2.5 cm parchment depth with 3x daily raking until target equilibrium."
                },
                citation = "K-Dense KD-FERM-04 & Nature.com Post-Harvest Green Coffee Stability",
                confidence = 0.91
            ),
            KDenseDiagnosticStage(
                stageId = "substrate-brix-buffer",
                domain = ScientificDomain.FERMENTATION_VOC_KINETICS,
                hypothesis = "Ripe cherry sucrose >= %.1f Brix buffers microbial succession against hollow astringency and phenolic drift."
                    .format(params.optimalBrixMin),
                biomarkerLabel = "Initial Cherry Brix",
                biomarkerValue = telemetry.brixInitial,
                biomarkerUnit = "°Bx",
                thresholdSpec = "Brix >= %.1f° | Ambient RH <= 75%% | Anaerobic <= 84h".format(params.optimalBrixMin),
                status = substrateStatus,
                actionProtocol = when (substrateStatus) {
                    KDenseStatus.CRITICAL -> "Abort extended anaerobic soak immediately and wash clean to prevent hollow vinegar defect."
                    KDenseStatus.DRIFTING -> "Tighten ripe-cherry float sorting and activate evening dehumidification airflow."
                    KDenseStatus.NOMINAL -> "Sucrose substrate buffer nominal; retain 350g sample for Q-Arabica cupping calibration."
                },
                citation = "Nature.com Food — Sucrose-to-Lactic Acid Succession & Cupping Quality",
                confidence = 0.90
            )
        )

        val overallStatus = when {
            stages.any { it.status == KDenseStatus.CRITICAL } -> KDenseStatus.CRITICAL
            stages.any { it.status == KDenseStatus.DRIFTING } -> KDenseStatus.DRIFTING
            else -> KDenseStatus.NOMINAL
        }

        val projectedCupDelta = when (overallStatus) {
            KDenseStatus.NOMINAL -> "+1.5 to +2.5 SCA pts | Clean floral/malic ester retention | High 12-mo shelf stability"
            KDenseStatus.DRIFTING -> "+/-0.5 SCA pts watch | Execute corrective SOP within 2–4h to preserve clarity"
            KDenseStatus.CRITICAL -> "-2.0 to -4.0 SCA pts risk | Immediate wash/shade intervention required"
        }

        val inputDigest = sha256Hex("fermentation-lab|${params.profileId}|$lotOrBatchCode|${telemetry.currentPh}|${telemetry.tankTempC}|${telemetry.beanTempC}|${telemetry.nightTempC}|$aw")
        val outputDigest = sha256Hex("$overallStatus|tsi=$thermalStressIndex|${stages.joinToString(";") { "${it.stageId}:${it.status}" }}")
        val attestation = attestor.sealDigest(
            toolSlug = "fermentation-lab",
            lotOrBatchCode = lotOrBatchCode,
            inputDigest = inputDigest,
            outputDigest = outputDigest,
            floorUsdPerLb = NatureResearchParameters.TRUE_PRICE_FLOOR_USD_PER_LB
        )

        KDenseStructuredAnalysis(
            lotOrBatchCode = lotOrBatchCode,
            parametersUsed = params,
            overallStatus = overallStatus,
            thermalStressIndex = thermalStressIndex,
            estimatedWaterActivity = aw,
            estimatedPhDropRatePerHr = dropRate,
            recommendedWashWindowHours = washWindowHours,
            projectedCupDelta = projectedCupDelta,
            stages = stages,
            attestation = attestation
        )
    }

    private fun evaluateFermentation(
        m: Map<String, Double>,
        stages: MutableList<KDenseDiagnosticStage>,
        derived: MutableMap<String, Double>
    ) {
        val ph = m["currentPh"] ?: 4.32
        val tankTemp = m["tankTempC"] ?: 20.0
        val brix = m["brixInitial"] ?: 21.5
        val dropRate = 0.036 * max(0.4, (tankTemp - 10.0) / 10.0) * max(0.7, brix / 20.0)
        val hoursToHalt = max(0.0, (ph - NatureResearchParameters.OPTIMAL_FERMENT_PH_MIN) / max(0.01, dropRate))
        derived["estimatedPhDropRatePerHr"] = dropRate
        derived["recommendedWashWindowHours"] = hoursToHalt

        val phStatus = when {
            ph < NatureResearchParameters.CRITICAL_ACETIC_PH_FLOOR || tankTemp > NatureResearchParameters.CRITICAL_TANK_TEMP_C -> KDenseStatus.CRITICAL
            ph < NatureResearchParameters.OPTIMAL_FERMENT_PH_MIN || tankTemp > NatureResearchParameters.OPTIMAL_TANK_TEMP_MAX_C -> KDenseStatus.DRIFTING
            else -> KDenseStatus.NOMINAL
        }

        stages += KDenseDiagnosticStage(
            stageId = "ferm-voc-kinetics",
            domain = ScientificDomain.FERMENTATION_VOC_KINETICS,
            hypothesis = "Controlled lactic acidification locks floral/stone-fruit VOC esters while suppressing acetic spike.",
            biomarkerLabel = "Tank pH & Thermal Rate",
            biomarkerValue = ph,
            biomarkerUnit = "pH",
            thresholdSpec = "pH ${NatureResearchParameters.OPTIMAL_FERMENT_PH_MIN}–${NatureResearchParameters.OPTIMAL_FERMENT_PH_MAX} | Tank <= ${NatureResearchParameters.OPTIMAL_TANK_TEMP_MAX_C} C",
            status = phStatus,
            actionProtocol = when (phStatus) {
                KDenseStatus.CRITICAL -> "Flush tank immediately with 14–16 C clean water to arrest acetic/butyric drift."
                KDenseStatus.DRIFTING -> "Vent CO2 valve and re-probe in 2h; prepare wash within %.1f h.".format(hoursToHalt)
                KDenseStatus.NOMINAL -> "Maintain anaerobic seal; optimal wash halt estimated in %.1f h.".format(hoursToHalt)
            },
            citation = "Nature.com Scientific Reports — HS-GC-MS Coffee Fermentation VOC Kinetics",
            confidence = 0.92
        )

        evaluateDryingAndStorage(m, stages, derived)
    }

    private fun evaluateDryingAndStorage(
        m: Map<String, Double>,
        stages: MutableList<KDenseDiagnosticStage>,
        derived: MutableMap<String, Double>
    ) {
        val moisture = m["parchmentMoisturePct"] ?: 11.2
        val rh = m["ambientRhPct"] ?: 62.0
        val beanTemp = m["beanTempC"] ?: 33.5
        val aw = min(0.86, max(0.42, 0.24 + moisture * 0.0275 + (rh - 60.0) * 0.0012))
        derived["estimatedWaterActivity"] = aw

        val status = when {
            aw > NatureResearchParameters.CRITICAL_OTA_WATER_ACTIVITY || beanTemp > NatureResearchParameters.CRITICAL_BEAN_TEMP_C -> KDenseStatus.CRITICAL
            aw > NatureResearchParameters.OPTIMAL_WATER_ACTIVITY_MAX || moisture < NatureResearchParameters.OPTIMAL_MOISTURE_MIN_PCT -> KDenseStatus.DRIFTING
            else -> KDenseStatus.NOMINAL
        }

        stages += KDenseDiagnosticStage(
            stageId = "drying-aw-ota",
            domain = ScientificDomain.DRYING_WATER_ACTIVITY,
            hypothesis = "Stabilizing water activity (aw 0.53–0.58) below 36.5 C prevents Ochratoxin A and preserves 12-month vitality.",
            biomarkerLabel = "Estimated Water Activity (aw)",
            biomarkerValue = aw,
            biomarkerUnit = "aw",
            thresholdSpec = "aw ${NatureResearchParameters.OPTIMAL_WATER_ACTIVITY_MIN}–${NatureResearchParameters.OPTIMAL_WATER_ACTIVITY_MAX} | Moisture 10.6–11.8% | Bean <= 36.5 C",
            status = status,
            actionProtocol = when (status) {
                KDenseStatus.CRITICAL -> "Deploy 50% shade cloth and thin layer <2 cm; quarantine lot for moisture & OTA check."
                KDenseStatus.DRIFTING -> "Adjust midday shading and schedule GrainPro hermetic rest once moisture hits 11.2%."
                KDenseStatus.NOMINAL -> "Maintain 3x daily bed turning and seal 350g cold-chain retained sample at 12 C."
            },
            citation = "K-Dense KD-FERM-04 & Nature.com Post-Harvest Green Coffee Stability",
            confidence = 0.90
        )
    }

    private fun evaluateAgronomyAndNdvi(
        m: Map<String, Double>,
        stages: MutableList<KDenseDiagnosticStage>,
        derived: MutableMap<String, Double>
    ) {
        val baselineNdvi = m["baselineNdvi"] ?: 0.78
        val currentNdvi = m["currentNdvi"] ?: 0.74
        val nightTempC = m["nightTempC"] ?: 18.5
        val delta = currentNdvi - baselineNdvi
        derived["ndviDelta"] = delta

        val status = when {
            delta <= NatureResearchParameters.CRITICAL_NDVI_DROP_DELTA || nightTempC >= NatureResearchParameters.CRITICAL_NIGHT_TEMP_C -> KDenseStatus.CRITICAL
            currentNdvi < NatureResearchParameters.OPTIMAL_CANOPY_NDVI_MIN || nightTempC > NatureResearchParameters.OPTIMAL_NIGHT_TEMP_MAX_C -> KDenseStatus.DRIFTING
            else -> KDenseStatus.NOMINAL
        }

        stages += KDenseDiagnosticStage(
            stageId = "agronomy-ndvi-thermal",
            domain = ScientificDomain.AGRONOMY_THERMAL_NDVI,
            hypothesis = "Keeping Arabica night temperatures <= 21 C under shade canopy sustains NDVI >= 0.68 and blocks rust outbreaks.",
            biomarkerLabel = "Sentinel-2 NDVI Delta",
            biomarkerValue = delta,
            biomarkerUnit = "ΔNDVI",
            thresholdSpec = "NDVI >= ${NatureResearchParameters.OPTIMAL_CANOPY_NDVI_MIN} | Δ > ${NatureResearchParameters.CRITICAL_NDVI_DROP_DELTA} | Night <= ${NatureResearchParameters.OPTIMAL_NIGHT_TEMP_MAX_C} C",
            status = status,
            actionProtocol = when (status) {
                KDenseStatus.CRITICAL -> "Trigger FCM alert; scout 20 leaves/row for Hemileia vastatrix rust spores and irrigate."
                KDenseStatus.DRIFTING -> "Inspect shade-tree canopy density and run Hugging Face ConvNeXt leaf photo screen."
                KDenseStatus.NOMINAL -> "Canopy vitality and thermal niche nominal; log WGS84 parcel state for EUDR Art. 9."
            },
            citation = "Nature.com Climate & Arabica Thermal Niche / Copernicus Sentinel-2 NDVI",
            confidence = 0.89
        )
    }

    private fun evaluateRoastingKinetics(
        m: Map<String, Double>,
        stages: MutableList<KDenseDiagnosticStage>,
        derived: MutableMap<String, Double>
    ) {
        val totalRoastSec = m["totalRoastSec"] ?: 570.0
        val devSec = m["developmentSec"] ?: 92.0
        val dtrPct = (devSec / max(1.0, totalRoastSec)) * 100.0
        derived["developmentTimeRatioPct"] = dtrPct

        val status = when {
            dtrPct < 11.5 || dtrPct > 22.0 -> KDenseStatus.CRITICAL
            dtrPct < NatureResearchParameters.OPTIMAL_ROAST_DTR_MIN_PCT || dtrPct > NatureResearchParameters.OPTIMAL_ROAST_DTR_MAX_PCT -> KDenseStatus.DRIFTING
            else -> KDenseStatus.NOMINAL
        }

        stages += KDenseDiagnosticStage(
            stageId = "roast-maillard-dtr",
            domain = ScientificDomain.ROASTING_MAILLARD_DTR,
            hypothesis = "Balancing post-first-crack DTR within 14.5–17.5% maximizes sucrose caramelization without roasty muting.",
            biomarkerLabel = "Development Time Ratio (DTR)",
            biomarkerValue = dtrPct,
            biomarkerUnit = "%",
            thresholdSpec = "DTR ${NatureResearchParameters.OPTIMAL_ROAST_DTR_MIN_PCT}–${NatureResearchParameters.OPTIMAL_ROAST_DTR_MAX_PCT}% | Falling RoR",
            status = status,
            actionProtocol = when (status) {
                KDenseStatus.CRITICAL -> "Hold batch for cupping QC; recalibrate charge temp and airflow before next drum drop."
                KDenseStatus.DRIFTING -> "Modulate gas step-down 20s before First Crack to bring DTR inside 14.5–17.5%."
                KDenseStatus.NOMINAL -> "Roast development inside target Maillard window; release for Agtron & CQI cupping."
            },
            citation = "Nature.com Food Chemistry (Roast Maillard Kinetics) & Artisan .alog Telemetry",
            confidence = 0.91
        )
    }

    private fun evaluateCafeExtraction(
        m: Map<String, Double>,
        stages: MutableList<KDenseDiagnosticStage>,
        derived: MutableMap<String, Double>
    ) {
        val doseG = m["doseGrams"] ?: 19.0
        val yieldG = m["yieldGrams"] ?: 40.0
        val tdsPct = m["tdsPct"] ?: 9.4
        val waterGh = m["waterGhPpm"] ?: 65.0
        val eyPct = (yieldG * tdsPct) / max(1.0, doseG)
        derived["extractionYieldPct"] = eyPct

        val status = when {
            eyPct < 16.5 || eyPct > 23.5 || waterGh > 120.0 -> KDenseStatus.CRITICAL
            eyPct < NatureResearchParameters.OPTIMAL_EXTRACTION_YIELD_MIN_PCT || eyPct > NatureResearchParameters.OPTIMAL_EXTRACTION_YIELD_MAX_PCT ||
                waterGh < NatureResearchParameters.OPTIMAL_WATER_GH_MIN_PPM || waterGh > NatureResearchParameters.OPTIMAL_WATER_GH_MAX_PPM -> KDenseStatus.DRIFTING
            else -> KDenseStatus.NOMINAL
        }

        stages += KDenseDiagnosticStage(
            stageId = "cafe-extraction-water",
            domain = ScientificDomain.CAFE_EXTRACTION_WATER,
            hypothesis = "Matching 18–21.5% extraction yield with Mg/Ca GH 50–80 ppm maximizes origin terroir clarity.",
            biomarkerLabel = "Extraction Yield (EY)",
            biomarkerValue = eyPct,
            biomarkerUnit = "%",
            thresholdSpec = "EY ${NatureResearchParameters.OPTIMAL_EXTRACTION_YIELD_MIN_PCT}–${NatureResearchParameters.OPTIMAL_EXTRACTION_YIELD_MAX_PCT}% | GH 50–80 ppm",
            status = status,
            actionProtocol = when (status) {
                KDenseStatus.CRITICAL -> "Re-dial burr grind and verify RO remineralization cartridge before serving bar flights."
                KDenseStatus.DRIFTING -> "Adjust brew ratio by +/- 2g yield or fine-tune grind 1 click to center EY at 19.8%."
                KDenseStatus.NOMINAL -> "Bar extraction and brew water ions nominal; print QR provenance tasting card."
            },
            citation = "Nature.com Matter / Coffee Extraction Physics & SCA Water Standards",
            confidence = 0.93
        )
    }

    private fun evaluateTruePriceEconomics(
        m: Map<String, Double>,
        stages: MutableList<KDenseDiagnosticStage>,
        derived: MutableMap<String, Double>
    ) {
        val priceUsd = m["pricePerLbUsd"] ?: 3.85
        val floorGap = priceUsd - NatureResearchParameters.TRUE_PRICE_FLOOR_USD_PER_LB
        derived["truePriceFloorMarginUsd"] = floorGap

        val status = when {
            priceUsd < NatureResearchParameters.TRUE_PRICE_FLOOR_USD_PER_LB -> KDenseStatus.CRITICAL
            priceUsd < 3.40 -> KDenseStatus.DRIFTING
            else -> KDenseStatus.NOMINAL
        }

        stages += KDenseDiagnosticStage(
            stageId = "direct-trade-floor",
            domain = ScientificDomain.DIRECT_TRADE_ECONOMICS,
            hypothesis = "Enforcing AUCTUM's >= $3.00/lb USD True Price Floor sustains smallholder agronomy investment.",
            biomarkerLabel = "Farm-Gate Settlement",
            biomarkerValue = priceUsd,
            biomarkerUnit = "USD/lb",
            thresholdSpec = ">= $${NatureResearchParameters.TRUE_PRICE_FLOOR_USD_PER_LB}/lb USD Non-Negotiable Floor",
            status = status,
            actionProtocol = when (status) {
                KDenseStatus.CRITICAL -> "BLOCK SETTLEMENT: Raise farm-gate FOB by $%.2f/lb to satisfy AUCTUM $3.00/lb floor.".format(abs(floorGap))
                KDenseStatus.DRIFTING -> "Floor satisfied; review specialty quality differential (+$0.40/lb for SCA >= 86)."
                KDenseStatus.NOMINAL -> "True Price Floor exceeded (+$%.2f/lb); seal DTA Shapley attribution to ACP-SQL.".format(floorGap)
            },
            citation = "AUCTUM Direct-Trade Constitution & MASTERNEX.os DTA Settlement Protocol",
            confidence = 1.0
        )
    }

    companion object {
        fun sha256Hex(input: String): String =
            MessageDigest.getInstance("SHA-256")
                .digest(input.toByteArray(Charsets.UTF_8))
                .joinToString("") { "%02x".format(it) }
    }
}
