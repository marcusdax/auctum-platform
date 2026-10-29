/**
 * Structured cupping posts for the feed and spaces.
 * Any persona can post a scored cup; it appears in the global feed and linked spaces.
 */
import { useState } from "react";
import { Cap, Btn, In, Lbl } from "@/components/oss/kit";

export function FeedCuppingPost() {
  const [sample, setSample] = useState("");
  const [score, setScore] = useState("");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const post = () => {
    const entry = { sample, score: Number(score), note, at: new Date().toISOString(), type: "cupping" };
    const key = "feed-cuppings";
    const prev = JSON.parse(localStorage.getItem(key) || "[]");
    localStorage.setItem(key, JSON.stringify([entry, ...prev].slice(0, 30)));
    setMsg(`Posted to feed · ${sample} · ${score}`);
    setSample("");
    setScore("");
    setNote("");
  };

  return (
    <div className="mt-4 border border-[var(--hairline)] p-3">
      <Cap>POST A CUPPING TO THE FEED</Cap>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <Lbl label="SAMPLE">
          <In value={sample} onChange={(e) => setSample(e.target.value)} />
        </Lbl>
        <Lbl label="SCORE">
          <In type="number" step="0.25" value={score} onChange={(e) => setScore(e.target.value)} />
        </Lbl>
        <Lbl label="NOTE">
          <In value={note} onChange={(e) => setNote(e.target.value)} />
        </Lbl>
      </div>
      <div className="mt-3">
        <Btn accent="var(--c-shop)" onClick={post} disabled={!sample || !score}>POST TO FEED</Btn>
        {msg && <span className="ml-3 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{msg}</span>}
      </div>
    </div>
  );
}
