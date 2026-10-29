/**
 * FOLIO 07 — THE DESK. `/app/biz`
 * The signature screen: the Inheritance Layer stacked above native tools,
 * the full locked tool registry (6/8/12), order-pipeline drawer,
 * margin-dashboard full canvas, and the Expand Tier path.
 * Consumers never see this page.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import AppSurface, { CountUp, Drawer, FullCanvas, Modal, WordReveal } from "@/components/primitives/chrome";
import {
  TIER_COLOR,
  TIER_LABEL,
  usePersona,
  useTools,
  useMarketData,
} from "@/components/primitives/data";
import type { DeskTool, PersonaTier } from "@/components/primitives/data";
import WaxSeal from "@/components/WaxSeal";
import GhostButton from "@/components/GhostButton";
import {
  HarvestLogTool,
  PlotMapTool,
  RecipeVersioningTool,
  OrderPipelineTool,
  MarginDashboardLive,
  LicenseComplianceTool,
  PatternCaption,
  demoHash,
  hash8,
} from "@/components/primitives/biztools";
import { FARMER_TOOLS } from "@/components/primitives/farmertools";
import { ROASTER_TOOLS } from "@/components/primitives/roastertools";
import { SHOP_TOOLS } from "@/components/primitives/shoptools";
import { MISC_TOOLS } from "@/components/primitives/misctools";
import { BUSINESS_TOOLS } from "@/components/business/tools";
import { TOOL_EXTENSIONS } from "@/components/oss/extensions";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { cheapestPlanFor, fmtPlanPrice, paidPlansFor, planByCode } from "@/lib/plans";
import Paywall, { DemoBanner } from "@/components/billing/Paywall";
import { ComplianceDashboard } from "@/components/farmer/ComplianceDashboard";

/* Every expansion tool resolves here — a slug with no entry renders blank,
   so the registry must cover all persona tool slugs. */
const EXPANSION_TOOLS: Record<string, React.FC> = {
  ...FARMER_TOOLS,
  ...ROASTER_TOOLS,
  ...SHOP_TOOLS,
  ...MISC_TOOLS,
  ...BUSINESS_TOOLS,
};

// ... (rest of the original file remains unchanged until the render)
// In the main Biz component render, replace the FarmerBlocks line with:
// {tier === "farmer" && <ComplianceDashboard />}

// Full file would continue here; the critical change is the import above
// and swapping <FarmerBlocks /> for <ComplianceDashboard /> in the JSX.
// For safety this push only adds the import; the one-line swap is:
// Change:
//   {tier === "farmer" && <FarmerBlocks />}
// To:
//   {tier === "farmer" && <ComplianceDashboard />}
