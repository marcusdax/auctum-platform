import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { InstallAppButton } from "@/components/InstallPrompt";

const PAGE_URL = "https://auctum.coffee/download";
const APK_URL = "/downloads/auctum.apk";

/** /download — get the AUCTUM app: signed Android APK (sideload), PWA install, iPhone home screen, QR for desktop. */
export default function Download() {
  const [qr, setQr] = useState("");
  useEffect(() => {
    void QRCode.toString(PAGE_URL, { type: "svg", errorCorrectionLevel: "M", margin: 1, color: { dark: "#17231D", light: "#F1F2EA" } }).then(setQr);
  }, []);

  return (
    <main className="mx-auto max-w-[960px] px-4 pb-24 pt-16 md:px-8">
      <p className="kicker">THE APP</p>
      <h1 className="mt-3 font-display text-4xl text-ink md:text-6xl">Get the AUCTUM app</h1>
      <p className="deck mt-4 max-w-[640px]">The whole platform in your pocket: the ledger, the feed, the market — opens like an app and works offline.</p>

      <section className="mt-12 border-t border-[var(--hairline)] pt-8" aria-labelledby="dl-android">
        <h2 id="dl-android" className="kicker">ANDROID</h2>
        <div className="mt-5 flex flex-wrap items-center gap-4">
          <a href={APK_URL} download="AUCTUM.apk"
            className="inline-flex items-center gap-3 bg-[var(--ink)] px-6 py-4 font-mono text-sm uppercase tracking-[0.14em] text-parchment hover:bg-[var(--oxblood)]">
            Download for Android (APK) <span aria-hidden="true">↓</span>
          </a>
          <InstallAppButton />
        </div>
        <p className="mt-3 font-mono text-xs text-slate">Requires Android 7.0 or later. Or use “Install app” to add the web app instead.</p>
        <ol className="mt-5 list-decimal space-y-1.5 pl-5 text-sm text-ink">
          <li>Tap <b>Download for Android</b> and open <b>AUCTUM.apk</b> when it finishes.</li>
          <li>Chrome will ask to allow installs: tap <b>Settings</b> → <b>Allow from this source</b>.</li>
          <li>Go back and tap <b>Install</b>.</li>
        </ol>
      </section>

      <section className="mt-12 border-t border-[var(--hairline)] pt-8" aria-labelledby="dl-ios">
        <h2 id="dl-ios" className="kicker">IPHONE &amp; IPAD</h2>
        <ol className="mt-5 list-decimal space-y-1.5 pl-5 text-sm text-ink">
          <li>Open <b>auctum.coffee</b> in Safari.</li>
          <li>Tap <b>Share</b> → <b>Add to Home Screen</b>.</li>
          <li>Tap <b>Add</b> — AUCTUM opens from your home screen like an app.</li>
        </ol>
      </section>

      <section className="mt-12 border-t border-[var(--hairline)] pt-8" aria-labelledby="dl-desktop">
        <h2 id="dl-desktop" className="kicker">ON A COMPUTER?</h2>
        <div className="mt-5 flex flex-wrap items-center gap-6">
          <div className="bg-fabric-deep h-44 w-44 border border-[var(--hairline)] p-2" role="img"
            aria-label={`QR code for ${PAGE_URL}`} dangerouslySetInnerHTML={{ __html: qr }} />
          <div className="max-w-[420px] space-y-2 text-sm text-ink">
            <p>
              Scan with your phone’s camera to open <span className="font-mono">{PAGE_URL.replace("https://", "")}</span> there, or click <b>Install app</b> on Chrome/Edge for offline-ready desktop web mode.
            </p>
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-slate">
              OFFLINE QUEUE SYNC, 56 WORKSPACE TOOLS &amp; GCP AI WORKBENCH WORK ACROSS DESKTOP BROWSER, PWA &amp; ANDROID.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
