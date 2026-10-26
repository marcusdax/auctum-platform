import { useEffect } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router";
import { captureRef } from "@/lib/referral";
import Lenis from "lenis";
import Layout from "@/components/Layout";
import Home from "@/pages/Home";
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
import Settings from "@/pages/Settings";
import MapPage from "@/pages/MapPage";
import DigitalLink from "@/pages/DigitalLink";
import Download from "@/pages/Download";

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

function Stub({ name }: { name: string }) {
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 px-4 py-24 text-center">
      <p className="kicker">AUCTUM PLATFORM</p>
      <hr className="rule w-24" />
      <h1 className="statement text-5xl md:text-6xl text-ink">{name}</h1>
    </div>
  );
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
        <Route path="/doors" element={<Doors />} />
        <Route path="/trust" element={<Trust />} />
        <Route path="/pricing" element={<Pricing />} />
        <Route path="/market" element={<Navigate to="/app/market" replace />} />
        <Route path="/learn" element={<Navigate to="/app/learn" replace />} />
        <Route path="/stack" element={<Navigate to="/" replace />} />
        <Route path="/download" element={<Download />} />
        <Route path="/account" element={<Account />} />
        <Route path="/app" element={<AppHome />} />
        <Route path="/app/feed" element={<Feed />} />
        <Route path="/app/biz" element={<Biz />} />
        <Route path="/app/market" element={<Market />} />
        <Route path="/app/funnel" element={<Funnel />} />
        <Route path="/app/admin" element={<Admin />} />
        <Route path="/app/circle" element={<CircleHome />} />
        <Route path="/circle" element={<Navigate to="/app/circle" replace />} />
        <Route path="/c/:slug" element={<CircleLanding />} />
        <Route path="/funnel" element={<Navigate to="/app/funnel" replace />} />
        <Route path="/app/learn" element={<Learn />} />
        <Route path="/app/settings" element={<Settings />} />
        <Route path="/app/map" element={<MapPage />} />
        <Route path="/map" element={<Navigate to="/app/map" replace />} />
        <Route path="/settings" element={<Navigate to="/app/settings" replace />} />
        <Route path="/p/:handle" element={<Profile />} />
        <Route path="/scan/:lot" element={<Scan />} />
        {/* GS1 Digital Link — what the QR on a retail bag encodes */}
        <Route path="/01/*" element={<DigitalLink />} />
        <Route path="*" element={<Stub name="Page not found." />} />
      </Routes>
      <Copartner />
    </Layout>
  );
}
