/**
 * OSS-pattern extensions, mounted as sub-tabs inside the LOCKED tool
 * registry (6 farmer · 8 roaster · 12 shop). No slugs are added — each
 * repo's functionality lives inside the tool it strengthens.
 */
import type { ReactNode } from "react";
import { ToolTabs } from "@/components/oss/kit";
import { CommunityShares } from "@/components/foundry/CommunityCompositions";
import { FarmLogs, OdkForm, PlotGeo, PlotWalk } from "@/components/oss/FarmerOps";
import { ArtisanImport, CroasterLive, RecipeDiff } from "@/components/oss/RoastProfiles";
import { CustomLotPipeline } from "@/components/foundry/CustomLots";
import { CooperativePurchaseTool } from "@/components/primitives/roastertools";
import { FlavorFoundry } from "@/components/foundry/FlavorFoundry";
import { INTAKE_LOTS, OrderCycles, PriceLists, QualityInspectionPanel, RfqBoard } from "@/components/oss/TradeOps";
import { GreenInventory } from "@/components/oss/Commerce";
import { MyCycleAccount } from "@/components/oss/CycleOps";
import { SalesOrders } from "@/components/business/BusinessSuite";
import { PosRegister, PosShift } from "@/components/oss/PosOps";
import { Automations, Campaigns, Crm } from "@/components/oss/ShopMarketing";
import { PunchCards, Referrals } from "@/components/oss/ShopLoyalty";
import { GoogleImport, Inventory, QrBatch, RecipeCosting } from "@/components/oss/ShopOps";
import { GoogleSync } from "@/components/oss/GoogleSync";
import { Channels, OfflinePacks } from "@/components/oss/LearnOps";
import { Cohorts } from "@/components/oss/LearnCohorts";
import { GroundGuide } from "@/components/oss/GroundGuide";
import { KitchenDisplay } from "@/components/oss/KitchenDisplay";
import { LoyaltyLedger } from "@/components/oss/LoyaltyLedger";
import { InventoryAlerts } from "@/components/oss/InventoryAlerts";
import { RecipeStockNote } from "@/components/oss/RecipeStockNote";
import { PosSummary } from "@/components/oss/PosSummary";
import { PaymentGateway } from "@/components/oss/PaymentGateway";
import { LotCuppingNote } from "@/components/oss/LotCuppingNote";
import { StoryCupping } from "@/components/oss/StoryCupping";
import { CampaignPolish } from "@/components/oss/CampaignPolish";
import { useAuth } from "@/lib/auth";
import { storedLocale, useEducation } from "@/lib/education/api";
import Paywall from "@/components/billing/Paywall";
import { useTable } from "@/lib/store";
import { SEED_INVENTORY_MOVES, type InventoryMove } from "@/lib/oss-seeds";
import { KDenseToolAssist } from "@/components/shared/KDenseToolAssist";
import { NadeAnomalyPanel } from "@/components/shared/NadeAnomalyPanel";
import { DtaPremiumAttribution } from "@/components/shared/DtaPremiumAttribution";
import { LotProvenanceShareTool } from "@/components/biz/LotProvenanceShare";
import { EudrSupplierCheckTool } from "@/components/biz/EudrSupplierCheck";
import { BlendEudrValidatorTool } from "@/components/biz/BlendEudrValidator";
import { EudrTransparencyBadgeTool } from "@/components/biz/EudrTransparencyBadge";
import { ProcurementEudrStatusTool } from "@/components/biz/ProcurementEudrStatus";

type Ext = (p: { accent: string; base: ReactNode }) => ReactNode;

/** Sub-tab that needs a higher plan (Shop Business) than the tool itself. Exported for reuse outside Biz (Feed's cupper-only section). */
export function Gated({ feature, title, accent, children }: { feature: string; title: string; accent: string; children: ReactNode }) {
  const { can, entitlements } = useAuth();
  const tier = entitlements.persona === "roaster" || entitlements.persona === "farmer" ? entitlements.persona : "shop";
  return can(feature) ? <>{children}</> : <Paywall feature={tier === "shop" ? feature : feature.replace(/^shop:/, "biz:")} tier={tier} title={title} accent={accent} />;
}

function LearnPacks({ accent, view }: { accent: string; view: "packs" | "channels" | "cohorts" }) {
  const { user } = useAuth();
  const { catalog } = useEducation(storedLocale() ?? "vi", !!user);
  if (view === "channels") return <Channels tracks={catalog} accent={accent} />;
  if (view === "cohorts") return user ? <Cohorts tracks={catalog} accent={accent} /> : <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">SIGN IN TO JOIN OR MENTOR A COHORT.</p>;
  return <OfflinePacks tracks={catalog} accent={accent} />;
}

function InventoryWithAlerts() {
  const moves = useTable<InventoryMove>("inventory_moves", SEED_INVENTORY_MOVES, { column: "created_at" });
  return (
    <>
      <InventoryAlerts moves={moves.rows} />
      <Inventory />
    </>
  );
}

function RecipeWithNote() {
  return (
    <>
      <RecipeCosting />
      <RecipeStockNote />
    </>
  );
}

export const TOOL_EXTENSIONS: Record<string, Ext> = {
  /* FARMER */
  "harvest-log": ({ accent, base }) => (
    <ToolTabs accent={accent} tabs={[["QUICK CAPTURE", base], ["ODK FORM", <OdkForm key="o" />], ["OPEN FORIS GROUND", <GroundGuide key="g" />], ["FARM RECORDS", <FarmLogs key="f" />]]} />
  ),
  "plot-map": ({ accent, base }) => <ToolTabs accent={accent} tabs={[["MARK YOUR PLOT", <PlotWalk key="w" />], ["PLOTS & SCORES", base], ["ADVANCED / GEOJSON", <PlotGeo key="g" />]]} />,
  "learn-catalog": ({ accent, base }) => <ToolTabs accent={accent} tabs={[["CATALOG", base], ["OFFLINE PACKS", <LearnPacks key="p" accent={accent} view="packs" />], ["CHANNELS", <LearnPacks key="c" accent={accent} view="channels" />], ["COHORTS", <LearnPacks key="h" accent={accent} view="cohorts" />]]} />,
  "price-benchmark": ({ accent, base }) => (
    <ToolTabs
      accent={accent}
      tabs={[
        ["BENCHMARK", base],
        [
          "K-DENSE FORECAST",
          <KDenseToolAssist
            key="kf"
            title="PRICE BENCHMARK — K-DENSE FORECAST"
            toolSlug="price-benchmark"
            personaTier="farmer"
            defaultPrompt="Give a plain-language outlook on specialty arabica and fine robusta differentials this season and how a smallholder should time forward offers."
            accent={accent}
          />,
        ],
      ]}
    />
  ),
  "income-guarantee-tracker": ({ accent, base }) => (
    <ToolTabs
      accent={accent}
      tabs={[
        ["FLOOR TRACKER", base],
        [
          "SCENARIO MODEL",
          <KDenseToolAssist
            key="sm"
            title="INCOME GUARANTEE — SCENARIO MODELING"
            toolSlug="income-guarantee-tracker"
            personaTier="farmer"
            defaultPrompt="If green coffee benchmark prices drop 10 cents/lb, explain in plain terms how a $3.00/lb farmgate floor protects a 40-bag harvest."
            accent={accent}
          />,
        ],
        ["DTA PREMIUM SPLIT", <DtaPremiumAttribution key="dta" accent={accent} />],
      ]}
    />
  ),
  "sensor-monitor": ({ accent, base }) => (
    <ToolTabs
      accent={accent}
      tabs={[
        ["READINGS", base],
        [
          "NADE EXCURSION CHECK",
          <NadeAnomalyPanel
            key="nade"
            title="MASTERNEX NADE-2.0 — SENSOR EXCURSION CHECK"
            toolSlug="sensor-monitor"
            personaTier="farmer"
            metricLabel="DRYING BED TEMP (°C)"
            baselinePlaceholder="24.2, 24.8, 25.1, 24.5, 25.0, 24.7"
            currentPlaceholder="31.5"
            accent={accent}
          />,
        ],
      ]}
    />
  ),
  "field-intelligence": ({ accent, base }) => (
    <ToolTabs
      accent={accent}
      tabs={[
        ["FIELD DATA", base],
        [
          "NADE CROP STRESS",
          <NadeAnomalyPanel
            key="cs"
            title="MASTERNEX NADE-2.0 — VEGETATION / MOISTURE STRESS"
            toolSlug="field-intelligence"
            personaTier="farmer"
            metricLabel="NDVI READING"
            baselinePlaceholder="0.72, 0.74, 0.73, 0.71, 0.75"
            currentPlaceholder="0.54"
            accent={accent}
          />,
        ],
      ]}
    />
  ),
  "marketing-studio": ({ accent, base }) => (
    <ToolTabs
      accent={accent}
      tabs={[
        ["STUDIO", base],
        [
          "AI ORIGIN COPY",
          <KDenseToolAssist
            key="mc"
            title="MARKETING STUDIO — K-DENSE ORIGIN STORY"
            toolSlug="marketing-studio"
            personaTier="farmer"
            defaultPrompt="Draft a short, grounded farm-gate sign and lot story highlighting altitude, harvest care, and a scannable proof link."
            accent={accent}
          />,
        ],
      ]}
    />
  ),

  /* ROASTER */
  "recipe-versioning": ({ accent, base }) => (
    <ToolTabs accent={accent} tabs={[["VERSIONS", base], ["FLAVOR FOUNDRY", <FlavorFoundry key="ff" />], ["BLEND EUDR CHECK", <BlendEudrValidatorTool key="be" />], ["ARTISAN IMPORT", <ArtisanImport key="a" />], ["CROASTER LIVE", <CroasterLive key="c" />], ["DIFF", <RecipeDiff key="d" />]]} />
  ),
  "lot-verify": ({ accent, base }) => <ToolTabs accent={accent} tabs={[["BADGE LEDGER", base], ["PROVENANCE CHAIN", <LotProvenanceShareTool key="pc" />], ["INTAKE QC", <QualityInspectionPanel key="q" />], ["CUPPING SCORES", <LotCuppingNote key="cup" />], ["GREEN INVENTORY", <GreenInventory key="g" lots={INTAKE_LOTS} />]]} />,
  "counterparty-score": ({ accent, base }) => <ToolTabs accent={accent} tabs={[["REPUTATION", base], ["EUDR ATTESTATIONS", <EudrSupplierCheckTool key="es" />]]} />,
  "marketing-composer": ({ accent, base }) => (
    <ToolTabs
      accent={accent}
      tabs={[
        ["COMPOSER", base],
        [
          "K-DENSE COPY",
          <KDenseToolAssist
            key="rk"
            title="MARKETING COMPOSER — K-DENSE WHOLESALE COPY"
            toolSlug="marketing-composer"
            personaTier="roaster"
            defaultPrompt="Draft wholesale tasting notes and an origin transparency summary for a washed high-elevation single-origin coffee."
            accent={accent}
          />,
        ],
      ]}
    />
  ),
  "order-pipeline": ({ accent, base }) => <ToolTabs accent={accent} tabs={[["PIPELINE", base], ["RFQ", <RfqBoard key="r" />], ["CUSTOM LOTS", <CustomLotPipeline key="cl" accent={accent} />], ["COMMUNITY SHARES", <CommunityShares key="cs" />]]} />,
  "menu-builder": ({ accent, base }) => <ToolTabs accent={accent} tabs={[["CATALOG", base], ["PRICE LISTS", <PriceLists key="p" />]]} />,
  "cooperative-purchase": ({ accent, base }) => <ToolTabs accent={accent} tabs={[["GROUP BUYS", base], ["EUDR PRE-CHECK", <EudrSupplierCheckTool key="ep" />], ["DTA PREMIUM SPLIT", <DtaPremiumAttribution key="dta" accent={accent} />], ["ORDER CYCLES", <OrderCycles key="c" accent={accent} />], ["MY ACCOUNT", <MyCycleAccount key="m" accent={accent} />]]} />,

  /* SHOP */
  "procurement-ledger": ({ accent, base }) => <ToolTabs accent={accent} tabs={[["PURCHASE BOOK", base], ["EUDR STATUS", <ProcurementEudrStatusTool key="pe" />], ["CO-OP PURCHASE", <CooperativePurchaseTool key="cp" accent={accent} tier="shop" />], ["CUSTOM LOTS", <CustomLotPipeline key="cl" accent={accent} scope="mine" />]]} />,
  "menu-engineering": ({ accent, base }) => <ToolTabs accent={accent} tabs={[["MATRIX", base], ["RECIPE COSTING", <RecipeWithNote key="r" />]]} />,
  "margin-dashboard": ({ accent, base }) => (
    <ToolTabs
      accent={accent}
      tabs={[
        ["MARGINS", base],
        [
          "NADE MARGIN ANOMALIES",
          <NadeAnomalyPanel
            key="nm"
            title="MASTERNEX NADE-2.0 — MARGIN DIP DETECTOR"
            toolSlug="margin-dashboard"
            personaTier="shop"
            metricLabel="DAILY GROSS MARGIN (%)"
            baselinePlaceholder="68.5, 69.2, 67.8, 68.9, 69.0, 68.4"
            currentPlaceholder="61.2"
            accent={accent}
          />,
        ],
      ]}
    />
  ),
  loyalty: ({ accent, base }) => (
    <ToolTabs accent={accent} tabs={[["MEMBERS & POINTS", base], ["PUNCH CARDS", <PunchCards key="p" />], ["REFERRALS", <Referrals key="r" />], ["POINTS LEDGER", <LoyaltyLedger key="l" />]]} />
  ),
  "customer-feed": ({ accent, base }) => (
    <ToolTabs
      accent={accent}
      tabs={[
        ["POSTS", base],
        ["CAMPAIGN POLISH", <CampaignPolish key="cp" />],
        ["EMAIL CAMPAIGNS", <Gated key="c" feature="shop:campaigns" title="Email campaigns" accent={accent}><Campaigns /></Gated>],
        ["AUTOMATIONS", <Gated key="a" feature="shop:automations" title="Automations" accent={accent}><Automations /></Gated>],
        ["CRM", <Gated key="m" feature="shop:crm" title="CRM" accent={accent}><Crm /></Gated>],
      ]}
    />
  ),
  "buyers-crm": ({ accent, base }) => (
    <ToolTabs
      accent={accent}
      tabs={[
        ["BUYERS", base],
        ["BUYER UPDATES (EMAIL)", <Gated key="c" feature="shop:campaigns" title="Buyer updates" accent={accent}><Campaigns /></Gated>],
      ]}
    />
  ),
  "roaster-customer-feed": ({ accent, base }) => (
    <ToolTabs
      accent={accent}
      tabs={[
        ["CRM", <Gated key="m" feature="shop:crm" title="CRM" accent={accent}><Crm /></Gated>],
        ["EMAIL CAMPAIGNS", <Gated key="c" feature="shop:campaigns" title="Email campaigns" accent={accent}><Campaigns /></Gated>],
        ["AUTOMATIONS", <Gated key="a" feature="shop:automations" title="Automations" accent={accent}><Automations /></Gated>],
        ["CAMPAIGN POLISH", <CampaignPolish key="cp" />],
        ["POSTS", base],
      ]}
    />
  ),
  "story-ledger": ({ accent, base }) => <ToolTabs accent={accent} tabs={[["LEDGER", base], ["LOT JOURNEY", <LotProvenanceShareTool key="lj" />], ["CUPPING CONTEXT", <StoryCupping key="sc" />]]} />,
  "online-store": ({ accent, base }) => <ToolTabs accent={accent} tabs={[["PRODUCTS", base], ["ORDERS & INVOICES", <SalesOrders key="o" accent={accent} />]]} />,
  "pos-integration": ({ accent, base }) => <ToolTabs accent={accent} tabs={[["SUMMARY", <PosSummary key="sum" />], ["REGISTER", <PosRegister key="r" demo={base} />], ["KITCHEN DISPLAY", <KitchenDisplay key="k" />], ["INVENTORY", <InventoryWithAlerts key="i" />], ["PAYMENTS", <PaymentGateway key="pay" />], ["SHIFT & Z-REPORT", <PosShift key="s" />]]} />,
  "qr-generator": ({ accent, base }) => <ToolTabs accent={accent} tabs={[["SHEET", base], ["/SCAN/:LOT BADGE", <EudrTransparencyBadgeTool key="tb" />], ["PRINT BATCH", <QrBatch key="b" />]]} />,
  "review-aggregation": ({ accent, base }) => (
    <ToolTabs
      accent={accent}
      tabs={[
        ["ROLLUP", base],
        [
          "AI SENTIMENT",
          <KDenseToolAssist
            key="rs"
            title="REVIEW AGGREGATION — K-DENSE SENTIMENT"
            toolSlug="review-aggregation"
            personaTier="shop"
            defaultPrompt="Summarize recurring themes across recent customer reviews by service, coffee origin, and cup quality, and suggest 2 immediate improvements."
            accent={accent}
          />,
        ],
        ["GOOGLE IMPORT", <GoogleImport key="g" />],
        ["GOOGLE SYNC & WIDGET", <GoogleSync key="s" />],
      ]}
    />
  ),
};
