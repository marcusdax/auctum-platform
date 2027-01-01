import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { supabase } from "@/lib/supabase";

interface Result { verdict: "VALID" | "EXPIRED" | "NOT_FOUND"; subject: string | null; warehouse: string | null; issued_at: string | null; expires_at: string | null }

/** Public page behind a printed warehouse label. It says who issued the label and nothing about the trade. */
export default function LabelCheck() {
  const { token = "" } = useParams();
  const [result, setResult] = useState<Result | "loading" | "failed">("loading");

  useEffect(() => {
    let on = true;
    setResult("loading");
    void (async () => {
      const { data, error } = await supabase.rpc("check_warehouse_proof_link", { p_token: token });
      const row = (data as Result[] | null)?.[0];
      if (on) setResult(error || !row ? "failed" : row);
    })().catch(() => on && setResult("failed"));
    return () => { on = false; };
  }, [token]);

  const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : "");
  const verdict = typeof result === "string" ? result : result.verdict;
  const [title, body] = {
    loading: ["Checking this label", "This takes a moment."],
    failed: ["The label could not be checked", "This says nothing about the label itself. Check your connection and reload the page."],
    NOT_FOUND: ["No warehouse issued this label", "Treat the box or release as unconfirmed, and ask the warehouse before you accept it."],
    EXPIRED: ["This label has expired", "Ask the warehouse for a fresh label before you accept the box or release."],
    VALID: ["A warehouse issued this label", "Labels can be copied, so check that the code below matches the one printed on the box or release."],
  }[verdict];

  return (
    <main className="mx-auto max-w-[640px] px-4 py-16 md:px-8">
      <div aria-live="polite">
        <h1 className={`font-display text-4xl ${verdict === "NOT_FOUND" || verdict === "EXPIRED" ? "text-oxblood" : "text-ink"}`}>{title}</h1>
        <p className="mt-3 text-base text-slate">{body}</p>
        {typeof result !== "string" && result.verdict === "VALID" && (
          <dl className="mt-8 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)] text-base">
            {([["Code", result.subject], ["Issued by", result.warehouse], ["Issued", when(result.issued_at)], ["Expires", when(result.expires_at)]] as const).map(([k, v]) => (
              <div key={k} className="flex flex-wrap justify-between gap-x-6 py-3"><dt className="text-slate">{k}</dt><dd className="font-semibold text-ink">{v}</dd></div>
            ))}
          </dl>
        )}
        {typeof result !== "string" && result.verdict === "EXPIRED" && <p className="mt-3 text-base text-slate">It stopped working {when(result.expires_at)}.</p>}
      </div>
      <p className="mt-8 text-sm text-slate">This page confirms who issued the label. It doesn't confirm the coffee's weight, quality or ownership. <Link to="/" className="underline">About AUCTUM</Link></p>
    </main>
  );
}
