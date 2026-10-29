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
import { CuppingLog } from "@/components/oss/CuppingLog";
import { FeedCuppingPost } from "@/components/oss/FeedCupping";
import { CupperProSessions } from "@/components/oss/CupperPro";
import { LotCuppingNote } from "@/components/oss/LotCuppingNote";
import { StoryCupping } from "@/components/oss/StoryCupping";
import { PartnerPortal } from "@/components/oss/PartnerPortal";
import { FunnelNotes } from "@/components/oss/FunnelNotes";
import { CampaignPolish } from "@/components/oss/CampaignPolish";
import { MarketingStudio } from "@/components/oss/MarketingStudio";
import { BrandBadge } from "@/components/oss/BrandKit";
import { PersonaProfileEditor, PersonaBadge } from "@/components/oss/PersonaBrand";
import { CupperBrandHeader, CupperProBadge } from "@/components/oss/CupperBrand";
import { useAuth } from "@/lib/auth";
import { storedLocale, useEducation } from "@/lib/education/api";
import Paywall from "@/components/billing/Paywall";
import { useTable } from "@/lib/store";
import { SEED_INVENTORY_MOVES, type InventoryMove } from "@/lib/oss-seeds";

type Ext = (p: { accent: string; base: ReactNode }) => ReactNode;

/** Sub-tab that needs a higher plan (Shop Business) than the tool itself. */
function Gated({ feature, title, accent, children }: { feature: string; title: string; accent: string; children: ReactNode }) {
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

  /* ROASTER */
  "recipe-versioning": ({ accent, base }) => (
    <ToolTabs accent={accent} tabs={[["VERSIONS", base], ["FLAVOR FOUNDRY", <FlavorFoundry key="ff" />], ["ARTISAN IMPORT", <ArtisanImport key="a" />], ["CROASTER LIVE", <CroasterLive key="c" />], ["DIFF", <RecipeDiff key="d" />]]} />
  ),
  "lot-verify": ({ accent, base }) => <ToolTabs accent={accent} tabs={[["BADGE LEDGER", base], ["INTAKE QC", <QualityInspectionPanel key="q" />], ["CUPPING SCORES", <LotCuppingNote key="cup" />], ["GREEN INVENTORY", <GreenInventory key="g" lots={INTAKE_LOTS} />]]} />,
  "order-pipeline": ({ accent, base }) => <ToolTabs accent={accent} tabs={[["PIPELINE", base], ["RFQ", <RfqBoard key="r" />], ["CUSTOM LOTS", <CustomLotPipeline key="cl" accent={accent} />], ["COMMUNITY SHARES", <CommunityShares key="cs" />]]} />,
  "menu-builder": ({ accent, base }) => <ToolTabs accent={accent} tabs={[["CATALOG", base], ["PRICE LISTS", <PriceLists key="p" />]]} />,
  "cooperative-purchase": ({ accent, base }) => <ToolTabs accent={accent} tabs={[["GROUP BUYS", base], ["ORDER CYCLES", <OrderCycles key="c" accent={accent} />], ["MY ACCOUNT", <MyCycleAccount key="m" accent={accent} />]]} />,

  /* SHOP */
  "procurement-ledger": ({ accent, base }) => <ToolTabs accent={accent} tabs={[["PURCHASE BOOK", base], ["CO-OP PURCHASE", <CooperativePurchaseTool key="cp" accent={accent} tier="shop" />], ["CUSTOM LOTS", <CustomLotPipeline key="cl" accent={accent} scope="mine" />]]} />,
  "menu-engineering": ({ accent, base }) => <ToolTabs accent={accent} tabs={[["MATRIX", base], ["RECIPE COSTING", <RecipeWithNote key="r" />]]} />,
  loyalty: ({ accent, base }) => (
    <ToolTabs accent={accent} tabs={[["MEMBERS & POINTS", base], ["PUNCH CARDS", <PunchCards key="p" />], ["REFERRALS", <Referrals key="r" />], ["POINTS LEDGER", <LoyaltyLedger key="l" />]]} />
  ),
  "customer-feed": ({ accent, base }) => (
    <ToolTabs
      accent={accent}
      tabs={[
        ["POSTS", base],
        ["CUPPING LOG", <><CupperBrandHeader /><CuppingLog key="cup" /></>],
        ["POST CUPPING", <FeedCuppingPost key="fcup" />],
        ["CUPPER PRO", <Gated key="pro" feature="cupper:samples" title="Cupper Pro sessions" accent={accent}><><CupperProBadge /><CupperProSessions /></></Gated>],
        ["STORY CUPPINGS", <StoryCupping key="sc" />],
        ["PARTNER PORTAL", <PartnerPortal key="pp" />],
        ["FUNNEL NOTES", <FunnelNotes key="fn" />],
        ["CAMPAIGN POLISH", <CampaignPolish key="cp" />],
        ["MARKETING STUDIO", <MarketingStudio key="ms" />],
        ["BRAND PREVIEW", <BrandBadge key="bb" />],
        ["MY PROFILE", <><CupperBrandHeader /><PersonaProfileEditor key="pp" /></>],
        ["PROFILE BADGE", <PersonaBadge key="pb" />],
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
        ["POSTS", base],
      ]}
    />
  ),
  "online-store": ({ accent, base }) => <ToolTabs accent={accent} tabs={[["PRODUCTS", base], ["ORDERS & INVOICES", <SalesOrders key="o" accent={accent} />]]} />,
  "pos-integration": ({ accent, base }) => <ToolTabs accent={accent} tabs={[["SUMMARY", <PosSummary key="sum" />], ["REGISTER", <PosRegister key="r" demo={base} />], ["KITCHEN DISPLAY", <KitchenDisplay key="k" />], ["INVENTORY", <InventoryWithAlerts key="i" />], ["PAYMENTS", <PaymentGateway key="pay" />], ["SHIFT & Z-REPORT", <PosShift key="s" />]]} />,
  "qr-generator": ({ accent, base }) => <ToolTabs accent={accent} tabs={[["SHEET", base], ["PRINT BATCH", <QrBatch key="b" />]]} />,
  "review-aggregation": ({ accent, base }) => <ToolTabs accent={accent} tabs={[["ROLLUP", base], ["GOOGLE IMPORT", <GoogleImport key="g" />], ["GOOGLE SYNC & WIDGET", <GoogleSync key="s" />]]} />,
};
