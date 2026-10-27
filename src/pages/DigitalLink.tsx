/**
 * GS1 Digital Link resolver: /01/<GTIN>[/10/<lot>] (what a GS1 QR on a bag encodes).
 *   with a lot → that lot's scan page (origin, badges, story)
 *   GTIN only  → the product on the network (Market → Shop the network, filtered to that GTIN)
 */
import { useEffect } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { parseDigitalLink } from "@/lib/gs1";

export default function DigitalLink() {
  const { pathname } = useLocation();
  const link = parseDigitalLink(pathname);
  useEffect(() => { document.title = "AUCTUM.COFFEE — product"; }, []);
  if (!link) return <Navigate to="/app/market?tab=products" replace />;
  const lot = link.lot?.replace(/^LOT[-\s]?/i, "");
  return <Navigate to={lot ? `/scan/${encodeURIComponent(lot)}?gtin=${link.gtin}` : `/app/market?tab=products&gtin=${link.gtin}`} replace />;
}
