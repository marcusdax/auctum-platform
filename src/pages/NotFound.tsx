/**
 * The catch-all page. The Worker serves the SPA shell for unknown paths (status 200), so this page
 * tells search engines not to index it and gives the reader a way back.
 */
import { useEffect } from "react";
import { Link, useLocation } from "react-router";

export default function NotFound() {
  const { pathname } = useLocation();
  useEffect(() => {
    const prevTitle = document.title;
    document.title = "Page not found · AUCTUM.COFFEE";
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex";
    meta.setAttribute("data-not-found", "");
    document.head.appendChild(meta);
    return () => { document.title = prevTitle; meta.remove(); };
  }, []);
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 px-4 py-24 text-center">
      <p className="kicker">404 · PAGE NOT FOUND</p>
      <hr className="rule w-24" />
      <h1 className="statement text-4xl md:text-6xl text-ink">This page does not exist.</h1>
      <p className="max-w-md text-slate">
        Nothing lives at <span className="font-mono text-[13px] break-all">{pathname}</span>. The link may be old or mistyped.
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-3 font-mono text-[11px] uppercase tracking-[0.14em]">
        <Link to="/" className="border border-ink px-4 py-2 text-ink hover:bg-ink hover:text-parchment">Home</Link>
        <Link to="/doors" className="border border-[var(--hairline)] px-4 py-2 text-ink">Find your door</Link>
        <Link to="/app" className="border border-[var(--hairline)] px-4 py-2 text-ink">Open the app</Link>
      </div>
    </div>
  );
}
