/**
 * Desk tools of the business suite (one per slug, persona-coloured). Sub-tabs live in
 * src/components/oss/extensions.tsx like every other tool.
 */
import type { FC } from "react";
import { TIER_COLOR } from "@/components/primitives/data";
import { SHOP_TOOLS } from "@/components/primitives/shoptools";
import { Crm } from "@/components/oss/ShopMarketing";
import { ProductsManager, SalesOrders, VendorsTool } from "@/components/business/BusinessSuite";

const F = TIER_COLOR.farmer;
const R = TIER_COLOR.roaster;
const S = TIER_COLOR.shop;

export const BUSINESS_TOOLS: Record<string, FC> = {
  "farm-products": () => <ProductsManager persona="farmer" accent={F} />,
  "farm-orders": () => <SalesOrders accent={F} />,
  "buyers-crm": () => <Crm />,
  "roaster-customer-feed": SHOP_TOOLS["customer-feed"],
  "sales-orders": () => <SalesOrders accent={R} />,
  "roaster-products": () => <ProductsManager persona="roaster" accent={R} />,
  "online-store": () => <ProductsManager persona="shop" accent={S} />,
  vendors: () => <VendorsTool accent={S} />,
};
