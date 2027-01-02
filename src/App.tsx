import NotFound from "@/pages/NotFound";
import PersonaStudio from "@/pages/PersonaStudio";
import { useEffect } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router";
import { captureRef } from "@/lib/referral";
import Lenis from "lenis";
import Layout from "@/components/Layout";
import Home from "@/pages/Home";
import Story from "@/pages/Story";
import Doors from "@/pages/Doors";
import Trust from "@/pages/Trust";
import Pricing from "@/pages/Pricing";
import Profile from "@/pages/Profile";
import Scan from "@/pages/Scan";
import AppHome from "@/pages/AppHome";
import Feed from "@/pages/Feed";
import Biz from "@/pages/Biz";
import Market from "@/pages/Market";
import Funnel from "@/pages/Funnel";
import Admin from "@/pages/Admin";
import CircleHome, { CircleLanding } from "@/pages/Circle";
import { usePartnerAttribution } from "@/lib/usePartnerAttribution";
import Learn from "@/pages/Learn";
import Account from "@/pages/Account";
import Copartner from "@/components/copartner/Copartner";
import { RequireMember } from "@/components/app/SignInGate";
import FunnelStory from "@/pages/marketing/FunnelStory";
import CirclesStory from "@/pages/marketing/CirclesStory";
import Settings from "@/pages/Settings";
import MapPage from "@/pages/MapPage";
import GlobePage from "@/pages/GlobePage";
import HarvestTimelinePage from "@/pages/HarvestTimelinePage";
import VarietalsPage from "@/pages/VarietalsPage";
import ShareLotPage from "@/pages/ShareLotPage";
import DigitalLink from "@/pages/DigitalLink";
import Download from "@/pages/Download";
import Guides from "@/pages/Guides";
import BrandKit from "@/pages/BrandKit";
import FoundryOverview from "@/pages/FoundryOverview";
import Patron from "@/pages/Patron";
import Legal from "@/pages/Legal";
import CloudWorkbench from "@/pages/CloudWorkbench";
import StewardDesk from "@/pages/StewardDesk";
import CollectorDesk from "@/pages/CollectorDesk";
import WarehouseDesk from "@/pages/WarehouseDesk";
import ProofLink from "@/pages/ProofLink";
import LabelCheck from "@/pages/LabelCheck";

/** Lenis smooth scroll — marketing pages only (design.md §4). */
function useLenis() {
  useEffect(() => {
    const lenis = new Lenis({ lerp: 0.1 });
    let raf = 0;
    const loop = (time: number) => {
      lenis.raf(time);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      lenis.destroy();
    };
  }, []);
}

/** A ?ref= share link can land on any page; keep the code until it is claimed. */
function useReferralCapture() {
  const { search, pathname } = useLocation();
  useEffect(() => {
    if (search.includes("ref=")) captureRef(search, pathname);
  }, [search, pathname]);
}

export default function App() {
  useLenis();
  useReferralCapture();
  usePartnerAttribution();
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/story" element={<Story />} />
        <Route path="/doors" element={<Doors />} />
        <Route path="/trust" element={<Trust />} />
        <Route path="/pricing" element={<Pricing />} />
        <Route path="/market" element={<Market />} />
        <Route path="/learn" element={<Learn />} />
        <Route path="/stack" element={<Navigate to="/" replace />} />
        <Route path="/download" element={<Download />} />
        <Route path="/guides" element={<Guides />} />
        <Route path="/brand" element={<BrandKit />} />
        <Route path="/press" element={<Navigate to="/brand" replace />} />
        <Route path="/account" element={<Account />} />
        <Route path="/app" element={<RequireMember><AppHome /></RequireMember>} />
        {/* In-app routes are member-gated like their siblings; the public
            marketing twins (/market, /learn, /map) stay open. */}
        <Route path="/app/feed" element={<RequireMember><Feed /></RequireMember>} />
        <Route path="/biz" element={<Biz />} />
        <Route path="/app/biz" element={<RequireMember><Biz /></RequireMember>} />
        <Route path="/app/market" element={<RequireMember><Market /></RequireMember>} />
        <Route path="/app/funnel" element={<RequireMember><Funnel /></RequireMember>} />
        <Route path="/app/admin" element={<RequireMember><Admin /></RequireMember>} />
        <Route path="/app/circle" element={<RequireMember><CircleHome /></RequireMember>} />
        <Route path="/circle" element={<Navigate to="/circles" replace />} />
        <Route path="/circles" element={<CirclesStory />} />
        <Route path="/c/:slug" element={<CircleLanding />} />
        <Route path="/foundry" element={<FoundryOverview />} />
        <Route path="/patron" element={<Patron />} />
        <Route path="/flavor-foundry" element={<Navigate to="/foundry" replace />} />
        <Route path="/funnel" element={<FunnelStory />} />
        <Route path="/sales-funnel" element={<Navigate to="/funnel" replace />} />
        <Route path="/app/learn" element={<RequireMember><Learn /></RequireMember>} />
        <Route path="/app/settings" element={<RequireMember><Settings /></RequireMember>} />
        <Route path="/app/studio" element={<RequireMember><PersonaStudio /></RequireMember>} />
        <Route path="/app/map" element={<RequireMember><MapPage /></RequireMember>} />
        <Route path="/map" element={<MapPage />} />
        <Route path="/app/globe" element={<RequireMember><GlobePage /></RequireMember>} />
        <Route path="/globe" element={<GlobePage />} />
        <Route path="/app/harvest" element={<RequireMember><HarvestTimelinePage /></RequireMember>} />
        <Route path="/harvest" element={<HarvestTimelinePage />} />
        <Route path="/app/varietals" element={<RequireMember><VarietalsPage /></RequireMember>} />
        <Route path="/varietals" element={<VarietalsPage />} />
        <Route path="/share/lot/:code" element={<ShareLotPage />} />
        <Route path="/app/cloud" element={<RequireMember><CloudWorkbench /></RequireMember>} />
        <Route path="/cloud" element={<CloudWorkbench />} />
        <Route path="/app/steward" element={<RequireMember><StewardDesk /></RequireMember>} />
        <Route path="/steward" element={<StewardDesk />} />
        <Route path="/app/collector" element={<RequireMember><CollectorDesk /></RequireMember>} />
        <Route path="/collector" element={<CollectorDesk />} />
        <Route path="/app/warehouse" element={<RequireMember><WarehouseDesk /></RequireMember>} />
        <Route path="/warehouse" element={<WarehouseDesk />} />
        <Route path="/settings" element={<Navigate to="/app/settings" replace />} />
        <Route path="/proof/:proofId" element={<ProofLink />} />
        <Route path="/label/:token" element={<LabelCheck />} />
        <Route path="/p/:handle" element={<Profile />} />
        <Route path="/legal" element={<Navigate to="/legal/terms" replace />} />
        <Route path="/legal/:doc" element={<Legal />} />
        <Route path="/scan/:lot" element={<Scan />} />
        {/* GS1 Digital Link — what the QR on a retail bag encodes */}
        <Route path="/01/*" element={<DigitalLink />} />
        <Route path="/app/*" element={<RequireMember><NotFound /></RequireMember>} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <Copartner />
    </Layout>
  );
}
