/**
 * "Ask AUCTUM" — the simple, voice-first assistant (free, open-source models, no sign-in).
 * Built for members who read little: one big microphone, picture buttons, large text, answers
 * read aloud, and one big button to open the right page. Works offline on phones that can run
 * a small on-device model.
 */
import { useEffect, useRef, useState } from "react";
import { Download, Mic, Send, Square, Volume2, VolumeX, WifiOff } from "lucide-react";
import {
  LANGS, askOnline, canRecord, canSpeak, defaultLang, parseReply, record, speak, stopSpeaking, transcribe, type Recorder, type SimpleMsg,
} from "@/lib/assist/simple";
import { OFFLINE_MODELS, askOffline, chosenModel, loadOffline, offlineReady, offlineSupported, type OfflineModelId } from "@/lib/assist/offline";

type Tile = { icon: string; label: string; q: string };
const TILES: Record<string, Record<"vi" | "en", Tile[]>> = {
  farmer: {
    vi: [
      { icon: "🌱", label: "Chăm cây", q: "Mùa này tôi nên chăm sóc cây cà phê thế nào?" },
      { icon: "🍒", label: "Thu hoạch", q: "Làm sao biết quả cà phê đã chín để hái?" },
      { icon: "☀️", label: "Phơi khô", q: "Phơi cà phê thế nào cho khô đều và không bị mốc?" },
      { icon: "🫙", label: "Lên men", q: "Lên men cà phê đơn giản tại nhà thế nào để ngon hơn?" },
      { icon: "💰", label: "Bán giá tốt", q: "Làm sao để bán cà phê được giá tốt hơn trên AUCTUM?" },
      { icon: "📒", label: "Ghi sổ", q: "Làm sao ghi lại vụ thu hoạch của tôi trong ứng dụng?" },
    ],
    en: [
      { icon: "🌱", label: "Care for trees", q: "How should I care for my coffee trees this season?" },
      { icon: "🍒", label: "Harvest", q: "How do I know the coffee cherries are ripe to pick?" },
      { icon: "☀️", label: "Drying", q: "How do I dry coffee evenly without mold?" },
      { icon: "🫙", label: "Fermenting", q: "How can I ferment coffee simply at home for better taste?" },
      { icon: "💰", label: "Better price", q: "How can I get a better price for my coffee on AUCTUM?" },
      { icon: "📒", label: "Record harvest", q: "How do I record my harvest in the app?" },
    ],
  },
  roaster: {
    vi: [{ icon: "🔥", label: "Rang", q: "Mẹo rang cà phê Robusta cho vị ngọt hơn?" }, { icon: "🧾", label: "Mua nhân", q: "Làm sao mua cà phê nhân đã xác minh trên AUCTUM?" }, { icon: "☕", label: "Thử nếm", q: "Thử nếm (cupping) cơ bản gồm những bước nào?" }, { icon: "📈", label: "Bán hàng", q: "Làm sao tìm thêm khách sỉ cho cà phê rang?" }],
    en: [{ icon: "🔥", label: "Roasting", q: "Tips to roast Robusta for more sweetness?" }, { icon: "🧾", label: "Buy green", q: "How do I buy verified green coffee on AUCTUM?" }, { icon: "☕", label: "Cupping", q: "What are the basic steps of cupping?" }, { icon: "📈", label: "Sell more", q: "How do I find more wholesale customers?" }],
  },
  shop: {
    vi: [{ icon: "☕", label: "Pha chế", q: "Công thức cà phê sữa đá ngon và ổn định?" }, { icon: "💵", label: "Giá menu", q: "Đặt giá món trong menu thế nào để có lãi?" }, { icon: "🙋", label: "Khách quen", q: "Làm sao giữ chân khách quen?" }, { icon: "📦", label: "Nhập hàng", q: "Nên nhập bao nhiêu cà phê mỗi tuần?" }],
    en: [{ icon: "☕", label: "Recipes", q: "A reliable iced coffee recipe?" }, { icon: "💵", label: "Menu prices", q: "How should I price my menu to make a profit?" }, { icon: "🙋", label: "Regulars", q: "How do I keep regular customers coming back?" }, { icon: "📦", label: "Ordering", q: "How much coffee should I order each week?" }],
  },
  consumer: {
    vi: [{ icon: "🔍", label: "Nguồn gốc", q: "Làm sao biết cà phê của tôi đến từ đâu?" }, { icon: "🏅", label: "Huy hiệu", q: "Các huy hiệu tin cậy trên AUCTUM nghĩa là gì?" }, { icon: "☕", label: "Pha ngon", q: "Pha cà phê phin ngon tại nhà thế nào?" }, { icon: "🤝", label: "Giá công bằng", q: "Bao nhiêu tiền đến được tay người nông dân?" }],
    en: [{ icon: "🔍", label: "Origin", q: "How can I see where my coffee came from?" }, { icon: "🏅", label: "Badges", q: "What do AUCTUM's trust badges mean?" }, { icon: "☕", label: "Brew better", q: "How do I brew great coffee at home?" }, { icon: "🤝", label: "Fair price", q: "How much of my coffee's price reaches the farmer?" }],
  },
  collector: {
    vi: [{ icon: "🧾", label: "Chia 80/20", q: "Biên nhận chia 80/20 cho nông dân hoạt động thế nào?" }, { icon: "📸", label: "Phân loại", q: "Chụp ảnh hạt cà phê xanh và quả chín trên bàn thu mua thế nào?" }],
    en: [{ icon: "🧾", label: "80/20 split", q: "How does the 80/20 collector pass-through receipt work?" }, { icon: "📸", label: "Station grading", q: "How do I log RF-DETR green defects and cherry ripeness at the station?" }],
  },
  steward: {
    vi: [{ icon: "🛡️", label: "EUDR DDS", q: "Cách xuất hồ sơ EUDR TRACES-NT không lộ giá nông trại?" }, { icon: "📦", label: "Cân bằng khối", q: "Quy tắc 2.6:1 cho cà phê hòa tan theo EUDR là gì?" }],
    en: [{ icon: "🛡️", label: "EUDR & 4 rings", q: "How do I issue an EUDR TRACES-NT DDS without exposing Ring 4 farm prices?" }, { icon: "📦", label: "Soluble 2.6:1", q: "Explain the Dec 2027 2.6:1 soluble coffee mass-balance rule." }],
  },
};

const UI = {
  vi: { title: "Hỏi AUCTUM", sub: "Miễn phí · nói hoặc chạm vào hình", tap: "Chạm để nói", listening: "Đang nghe… chạm để gửi", hearing: "Đang nghe bạn nói…", thinking: "Đang nghĩ…", type: "Hoặc gõ câu hỏi…", listen: "Nghe lại", stop: "Dừng", open: "Mở", offline: "Dùng không cần mạng", offlineOn: "Đang dùng không cần mạng", expert: "Chuyên gia (đăng nhập)", noMic: "Điện thoại không cho dùng micro — hãy gõ câu hỏi.", again: "Hỏi câu khác" },
  en: { title: "Ask AUCTUM", sub: "Free · speak or tap a picture", tap: "Tap to talk", listening: "Listening… tap to send", hearing: "Hearing you…", thinking: "Thinking…", type: "Or type a question…", listen: "Listen again", stop: "Stop", open: "Open", offline: "Use without internet", offlineOn: "Working offline", expert: "Expert (sign in)", noMic: "This phone won't share the microphone — type your question instead.", again: "Ask something else" },
} as const;

export default function SimpleAssistant({ persona, accent, onOpen, onExpert }: { persona: string; accent: string; onOpen: (path: string) => void; onExpert: () => void }) {
  const [lang, setLang] = useState(() => {
    try {
      return localStorage.getItem("auctum:assist:lang") ?? defaultLang(persona);
    } catch {
      return defaultLang(persona);
    }
  });
  const ui = lang === "vi" ? UI.vi : UI.en;
  const tiles = (TILES[persona] ?? TILES.farmer)[lang === "vi" ? "vi" : "en"];
  const [msgs, setMsgs] = useState<SimpleMsg[]>([]);
  const [draft, setDraft] = useState("");
  const [input, setInput] = useState("");
  const [state, setState] = useState<"idle" | "recording" | "transcribing" | "thinking" | "writing">("idle");
  const [level, setLevel] = useState(0);
  const [voiceOn, setVoiceOn] = useState(() => {
    try {
      return localStorage.getItem("auctum:assist:voice") !== "0";
    } catch {
      return true;
    }
  });
  const [err, setErr] = useState<string | null>(null);
  const [offlineOk, setOfflineOk] = useState(false);
  const [useOffline, setUseOffline] = useState(false);
  const [dl, setDl] = useState<{ p: number; text: string } | null>(null);
  const [pick, setPick] = useState(false);
  const rec = useRef<Recorder | null>(null);
  const abort = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const langName = LANGS.find((l) => l.code === lang)?.name ?? "English";

  useEffect(() => { try { localStorage.setItem("auctum:assist:lang", lang); } catch { /* ignore */ } }, [lang]);
  useEffect(() => { try { localStorage.setItem("auctum:assist:voice", voiceOn ? "1" : "0"); } catch { /* ignore */ } }, [voiceOn]);
  useEffect(() => { void offlineSupported().then(setOfflineOk); }, []);
  useEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" }); }, [msgs, draft, state]);
  useEffect(() => () => { stopSpeaking(); rec.current?.cancel(); abort.current?.abort(); }, []);
  // a member who downloaded the model before gets it back automatically when the network drops
  useEffect(() => {
    const off = () => { const id = chosenModel(); if (id) void startOffline(id); };
    window.addEventListener("offline", off);
    if (!navigator.onLine) off();
    return () => window.removeEventListener("offline", off);
  }, []);  

  const ask = async (q: string) => {
    const text = q.trim();
    if (!text || state !== "idle") return;
    setErr(null);
    stopSpeaking();
    const next: SimpleMsg[] = [...msgs, { role: "user", content: text }];
    setMsgs(next);
    setState("thinking");
    setDraft("");
    abort.current = new AbortController();
    const show = (t: string) => { setState("writing"); setDraft(t); };
    try {
      const offline = (useOffline || !navigator.onLine) && offlineReady();
      const answer = offline ? await askOffline(next, langName, show) : await askOnline(next, lang, persona, show, abort.current.signal);
      const final = answer.trim() || "…";
      setMsgs([...next, { role: "assistant", content: final }]);
      if (voiceOn) speak(parseReply(final).text, lang);
    } catch (e) {
      if ((e as Error).name !== "AbortError") setErr((e as Error).message);
    } finally {
      setDraft("");
      setState("idle");
    }
  };

  const mic = async () => {
    setErr(null);
    if (state === "recording" && rec.current) {
      const r = rec.current;
      rec.current = null;
      setState("transcribing");
      try {
        const blob = await r.stop();
        const text = await transcribe(blob, lang);
        setState("idle");
        if (text) await ask(text);
      } catch (e) {
        setErr((e as Error).message);
        setState("idle");
      }
      return;
    }
    if (state !== "idle") return;
    if (!canRecord()) return setErr(ui.noMic);
    try {
      stopSpeaking();
      rec.current = await record(setLevel);
      setState("recording");
    } catch {
      setErr(ui.noMic);
    }
  };

  async function startOffline(id: OfflineModelId) {
    setPick(false);
    setErr(null);
    setDl({ p: 0, text: "" });
    try {
      await loadOffline(id, (p, text) => setDl({ p, text }));
      setUseOffline(true);
      setDl(null);
    } catch (e) {
      setErr((e as Error).message);
      setDl(null);
    }
  }

  const last = msgs[msgs.length - 1];
  const busy = state !== "idle";

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 px-4 pt-3">
        <div>
          <p className="font-display text-2xl leading-tight text-ink">{ui.title}</p>
          <p className="text-[13px] text-slate">{ui.sub}{useOffline ? ` · ${ui.offlineOn}` : ""}</p>
        </div>
        <div className="flex items-center gap-1">
          {canSpeak() && (
            <button type="button" onClick={() => { if (voiceOn) stopSpeaking(); setVoiceOn(!voiceOn); }} className="rounded-full p-2.5 text-ink hover:bg-[var(--hairline)]" aria-label={voiceOn ? "Turn reading aloud off" : "Turn reading aloud on"} aria-pressed={voiceOn}>
              {voiceOn ? <Volume2 size={22} /> : <VolumeX size={22} />}
            </button>
          )}
          <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Language" className="bg-burlap-input max-w-[120px] border border-[var(--hairline)] px-2 py-1.5 text-[14px] text-ink">
            {LANGS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
          </select>
        </div>
      </div>

      <div ref={scroller} data-lenis-prevent className="flex-1 overflow-y-auto overscroll-contain px-4 py-3">
        {msgs.length === 0 && (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {tiles.map((t) => (
              <button key={t.label} type="button" onClick={() => void ask(t.q)} disabled={busy}
                className="bg-burlap-card flex min-h-[96px] flex-col items-center justify-center gap-1.5 rounded-[4px] border-2 border-[var(--hairline)] p-2 text-center transition-transform active:scale-95 disabled:opacity-50"
                style={{ borderColor: `color-mix(in srgb, ${accent} 35%, var(--hairline))` }}>
                <span className="text-4xl leading-none" aria-hidden="true">{t.icon}</span>
                <span className="text-[15px] font-semibold leading-tight text-ink">{t.label}</span>
              </button>
            ))}
          </div>
        )}

        {msgs.map((m, i) => {
          if (m.role === "user") return <p key={i} className="bg-fabric-deep my-3 ml-auto max-w-[85%] rounded-[4px] border border-[var(--hairline)] px-4 py-2.5 text-[17px] text-ink">{m.content}</p>;
          const r = parseReply(m.content);
          return (
            <div key={i} className="my-3">
              <p className="whitespace-pre-wrap text-[18px] leading-relaxed text-ink">{r.text}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {canSpeak() && (
                  <button type="button" onClick={() => speak(r.text, lang)} className="inline-flex min-h-[44px] items-center gap-2 rounded-full border-2 px-4 text-[15px] font-semibold" style={{ borderColor: accent, color: accent }}>
                    <Volume2 size={18} /> {ui.listen}
                  </button>
                )}
                {r.open && (
                  <button type="button" onClick={() => onOpen(r.open!.path)} className="inline-flex min-h-[48px] items-center gap-2 rounded-full px-5 text-[16px] font-semibold text-[var(--parchment)]" style={{ background: accent }}>
                    ➜ {r.open.label}
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {draft && <p className="my-3 whitespace-pre-wrap text-[18px] leading-relaxed text-ink">{parseReply(draft).text}</p>}
        {(state === "thinking" || state === "transcribing") && (
          <p className="my-3 flex items-center gap-2 text-[16px] text-slate">
            <span className="flex gap-1">{[0, 1, 2].map((d) => <span key={d} className="h-2 w-2 animate-bounce rounded-full" style={{ background: accent, animationDelay: `${d * 120}ms` }} />)}</span>
            {state === "transcribing" ? ui.hearing : ui.thinking}
          </p>
        )}
        {err && <p className="my-2 rounded-[10px] border-l-4 border-[var(--oxblood)] bg-[color-mix(in_srgb,var(--oxblood)_6%,transparent)] px-3 py-2 text-[15px] text-ink">{err}</p>}
        {last?.role === "assistant" && !busy && (
          <button type="button" onClick={() => setMsgs([])} className="mt-2 text-[14px] text-slate underline">{ui.again}</button>
        )}
      </div>

      {/* offline download */}
      {(dl || pick) && (
        <div className="border-t border-[var(--hairline)] px-4 py-3">
          {dl ? (
            <>
              <div className="h-2 overflow-hidden rounded-full bg-[var(--hairline)]"><div className="h-2 transition-all" style={{ width: `${Math.round(dl.p * 100)}%`, background: accent }} /></div>
              <p className="mt-1 text-[13px] text-slate">{Math.round(dl.p * 100)}% · {dl.text.slice(0, 80)}</p>
            </>
          ) : (
            <div className="space-y-2">
              <p className="text-[14px] text-ink">Download once over Wi-Fi; then it works with no signal.</p>
              {OFFLINE_MODELS.map((m) => (
                <button key={m.id} type="button" onClick={() => void startOffline(m.id)} className="flex w-full items-center justify-between rounded-[10px] border border-[var(--hairline)] px-3 py-2 text-left">
                  <span><b className="text-ink">{m.label}</b> <span className="text-[13px] text-slate">— {m.note}</span></span>
                  <span className="font-mono text-[11px] text-slate">{m.size}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* the big microphone */}
      <div className="border-t border-[var(--hairline)] px-4 pb-4 pt-3">
        <div className="flex flex-col items-center">
          <button type="button" onClick={() => void mic()} disabled={state === "thinking" || state === "writing" || state === "transcribing"}
            className="relative flex h-24 w-24 items-center justify-center rounded-full text-[var(--parchment)] shadow-lg transition-transform active:scale-95 disabled:opacity-50"
            style={{ background: state === "recording" ? "#c0392b" : accent }} aria-label={state === "recording" ? ui.listening : ui.tap}>
            {state === "recording" && <span className="absolute inset-0 rounded-full" style={{ boxShadow: `0 0 0 ${6 + level * 22}px color-mix(in srgb, #c0392b 25%, transparent)` }} />}
            {state === "recording" ? <Square size={34} fill="currentColor" /> : <Mic size={42} />}
          </button>
          <p className="mt-2 text-[16px] font-semibold text-ink">{state === "recording" ? ui.listening : ui.tap}</p>
        </div>
        <form className="mt-3 flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); void ask(input); setInput(""); }}>
          <input value={input} onChange={(e) => setInput(e.target.value)} maxLength={1000} placeholder={ui.type} aria-label={ui.type}
            className="min-h-[44px] min-w-0 flex-1 rounded-full border border-[var(--hairline)] bg-transparent px-4 text-[16px] text-ink outline-none focus:border-[var(--ink)]" />
          <button type="submit" disabled={!input.trim() || busy} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--parchment)] disabled:opacity-40" style={{ background: accent }} aria-label="Send">
            <Send size={18} />
          </button>
          {busy && state !== "recording" && <button type="button" onClick={() => { abort.current?.abort(); stopSpeaking(); }} className="text-[13px] text-slate underline">{ui.stop}</button>}
        </form>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[13px]">
          {offlineOk ? (
            offlineReady() ? (
              <button type="button" onClick={() => setUseOffline((v) => !v)} className="inline-flex items-center gap-1 text-slate underline"><WifiOff size={14} /> {useOffline ? ui.offlineOn : ui.offline}</button>
            ) : (
              <button type="button" onClick={() => setPick((v) => !v)} className="inline-flex items-center gap-1 text-slate underline"><Download size={14} /> {ui.offline}</button>
            )
          ) : <span />}
          <button type="button" onClick={onExpert} className="text-slate underline">{ui.expert} →</button>
        </div>
      </div>
    </div>
  );
}
