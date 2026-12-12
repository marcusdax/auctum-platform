import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Bell,
  BookOpen,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileText,
  FlaskConical,
  GitBranch,
  GraduationCap,
  Image as ImageIcon,
  MessageSquare,
  Mic,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import LiveAudioStudio from "@/components/cloud/LiveAudioStudio";
import BrandConformanceAudit from "@/components/cloud/BrandConformanceAudit";
import MasterNexAttributionConsole from "@/components/cloud/MasterNexAttributionConsole";
import NdviAlertCenter from "@/components/cloud/NdviAlertCenter";
import ToolAuditWorkbench from "@/components/cloud/ToolAuditWorkbench";
import KDenseFermentationWorkbench from "@/components/foundry/KDenseFermentationWorkbench";
import ScientificToolsPanel from "@/components/cloud/ScientificToolsPanel";
import OmniExpertStudio from "@/components/cloud/OmniExpertStudio";
import { useAuth } from "@/lib/auth";
import { enqueueOutboxMutation } from "@/lib/syncOutbox";

type WorkbenchTab =
  | "chat"
  | "curriculum"
  | "fermentation"
  | "masternex"
  | "brand"
  | "ndvi"
  | "audit"
  | "decisions"
  | "search"
  | "docs"
  | "audio"
  | "images"
  | "custody"
  | "sci";

const VALID_TABS = new Set<WorkbenchTab>([
  "chat",
  "curriculum",
  "fermentation",
  "masternex",
  "brand",
  "ndvi",
  "audit",
  "decisions",
  "search",
  "docs",
  "audio",
  "images",
  "custody",
  "sci",
]);

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  model?: string;
  citations?: { title: string; uri: string }[];
}

interface DecisionAnswer {
  noul?: { answer?: string; yesProbability?: number; noProbability?: number; probability?: number };
  choice?: { answer?: string; choiceIndex?: number; probabilities?: number[]; scores?: number[] };
  score?: { score?: number; normalizedScore?: number; probability?: number };
}

interface CorpusMatch {
  id: string;
  source: string;
  category: string;
  title: string;
  citation: string;
  url: string;
  summary: string;
  metrics: string[];
  score: number;
}

interface LedgerOverview {
  plots: Array<{ id: number; plotCode: string; farmName: string; corridor: string; ndviScore: number; eudrCleared: boolean }>;
  harvests: Array<{ id: number; lotCode: string; weightKg: number; pricePerLbUsd: number; leafHash: string; createdAt: string }>;
  custody: Array<{ id: number; lotCode: string; domain: string; eventType: string; severityTier: number; corridor: string; notes: string; leafHash: string; createdAt: string }>;
  auditLogs: Array<{ id: number; feature: string; modelId: string; promptSummary: string; createdAt: string }>;
}

const CHAT_MODELS = [
  { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen — Balanced Everyday" },
  { id: "gemini-4-carbon", label: "Gemini 4 Carbon — Deep Scientific Reasoning" },
  { id: "gemini-4-neon", label: "Gemini 4 Neon — Complex Interactive Workflows" },
  { id: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash-Lite — Fast Low-Latency" },
] as const;

const CHAT_STARTERS = [
  "Compare HS-GC-MS anaerobic fermentation VOC thresholds (Nature.com) for Pink Bourbon at 1,820 masl.",
  "How do I distinguish Hemileia vastatrix leaf rust from Cercospora leaf spot under Hugging Face ConvNeXt pathology markers?",
  "Build an Artisan .alog roast development plan (15.5% DTR) for a 0.74 g/mL washed Ethiopian heirloom.",
  "Prepare EUDR Art. 9 geolocation dossier requirements and $3.00/lb True Price Floor settlement for a 3.2 ha Huila lot.",
];

const DECISION_PRESETS = [
  {
    id: "eudr-floor",
    label: "EUDR Art. 9 Dossier & $3.00/lb Floor Gate",
    subject:
      "SAMPLE LOT COL-HUI-2601 (Finca El Mirador, Huila, Colombia). Parcel area: 2.8 ha WGS84 field-captured centroid + polygon (6-decimal precision). Copernicus Sentinel-2 baseline confirms uninterrupted agroforestry canopy (NDVI 0.79) since Dec 31, 2020. Direct-trade contract settles at $4.85/lb FOB USD (payment-verified). Moisture 11.1%, water activity 0.55. Retained cold-chain sample sealed at 12°C / 50% RH.",
    questions: [
      { type: "noul" as const, question: "Does this lot dossier contain complete EUDR Art. 9 geolocation & deforestation-free evidence for importer filing?" },
      { type: "noul" as const, question: "Does the farm-gate settlement honor AUCTUM's non-negotiable $3.00/lb USD True Price Floor?" },
      {
        type: "choice" as const,
        question: "Assign the appropriate AUCTUM Chain-of-Custody Exception Tier:",
        choices: [
          "Tier 0 — Clear for Direct Release",
          "Tier 1 — Minor Documentation Cure (48h)",
          "Tier 2 — Moisture/Seal Quarantine & Re-Cup",
          "Tier 3 — Critical Compliance / Floor Freeze",
        ],
      },
      {
        type: "score" as const,
        question: "Rate overall export & buyer audit readiness on a 1–10 scale.",
        rubric: {
          description: "10 = Full EUDR Art. 9 polygon dossier, aw 0.53–0.58, moisture 10.5–11.8%, cold-chain seal, FOB >= $3.00/lb. 1 = Major missing provenance evidence or floor breach.",
          minScore: 1,
          maxScore: 10,
        },
      },
    ],
  },
  {
    id: "exception-triage",
    label: "Tier 1–3 Port Custody Exception Triage",
    subject:
      "SAMPLE INSPECTION at Hamburg Customs Hub for Lot VNM-DLT-2604: Container humidity logger recorded 68% RH for 4 days in transit; two GrainPro liners show condensation; green moisture spot check reads 12.6% (above 12.2% threshold). FOB price payment-verified at $3.45/lb USD. Original EUDR DDS file intact.",
    questions: [
      { type: "noul" as const, question: "Should this lot be quarantined for sensory re-cupping before roastery release?" },
      {
        type: "choice" as const,
        question: "Classify the operational exception SOP tier:",
        choices: [
          "Tier 0 — Clear for Release",
          "Tier 1 — Documentation Variance (48h Cure)",
          "Tier 2 — Moisture / Cold-Chain Quarantine & Re-Cup",
          "Tier 3 — Immediate Lot Freeze & Escalation",
        ],
      },
      {
        type: "score" as const,
        question: "Rate sensory degradation / mold risk urgency (1 = minimal, 10 = immediate quarantine).",
        rubric: { description: "Higher score indicates urgent moisture/aw intervention.", minScore: 1, maxScore: 10 },
      },
    ],
  },
];

const CUSTODY_DOMAINS = [
  "FARM_HARVEST",
  "WET_MILL",
  "DRY_MILL_EXPORT",
  "PORT_CUSTOMS",
  "ROASTERY_INTAKE",
  "RETAIL_CUP",
] as const;

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const s = String(reader.result || "");
      const idx = s.indexOf(",");
      resolve(idx >= 0 ? s.slice(idx + 1) : s);
    };
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}

export default function CloudWorkbench() {
  const { firebaseUser, getIdToken, signInWithGoogle } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get("tab") as WorkbenchTab | null;
  const tab: WorkbenchTab = rawTab && VALID_TABS.has(rawTab) ? rawTab : "chat";
  const setTab = (next: WorkbenchTab) => {
    setSearchParams(
      (prev) => {
        const n = new URLSearchParams(prev);
        if (next === "chat") n.delete("tab");
        else n.set("tab", next);
        return n;
      },
      { replace: true }
    );
  };

  // --- 1. Multi-Turn Chat State ---
  const [chatModel, setChatModel] = useState<string>("gemini-4-hydrogen");
  const [thinkingLevel, setThinkingLevel] = useState<"LOW" | "MEDIUM" | "HIGH">("MEDIUM");
  const [useSearch, setUseSearch] = useState(true);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatStreaming, setChatStreaming] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // --- 2. Decisions Gate State ---
  const [presetIdx, setPresetIdx] = useState(0);
  const [decisionSubject, setDecisionSubject] = useState(DECISION_PRESETS[0].subject);
  const [decisionFile, setDecisionFile] = useState<File | null>(null);
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [decisionAnswers, setDecisionAnswers] = useState<DecisionAnswer[] | null>(null);
  const [decisionError, setDecisionError] = useState<string | null>(null);

  // --- 3. Smart Search & Match (gemini-embedding-2) ---
  const [searchQuery, setSearchQuery] = useState(
    "orange spores on coffee leaf underside with yellow chlorotic halo"
  );
  const [searchCategory, setSearchCategory] = useState("all");
  const [searchMedia, setSearchMedia] = useState<File | null>(null);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchMatches, setSearchMatches] = useState<CorpusMatch[]>([]);
  const [searchDims, setSearchDims] = useState<number | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  // --- 4. Document & File Analyzer (.pdf, .docx, .xlsx, .pptx) ---
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docMode, setDocMode] = useState<"summary" | "extract" | "qa">("summary");
  const [docQuestion, setDocQuestion] = useState("");
  const [docBusy, setDocBusy] = useState(false);
  const [docResult, setDocResult] = useState<string | null>(null);
  const [docError, setDocError] = useState<string | null>(null);

  // --- 6. Visual Studio (gemini-nano-banana-2.1) ---
  const [imgPrompt, setImgPrompt] = useState(
    "Editorial archival coffee bag label for Finca El Mirador Pink Bourbon, Huila Colombia, botanical engraving on warm linen parchment, minimalist ink typography"
  );
  const [imgAspect, setImgAspect] = useState("4:3");
  const [imgSize, setImgSize] = useState<"1K" | "2K" | "4K">("1K");
  const [imgGrounding, setImgGrounding] = useState(false);
  const [imgEditSource, setImgEditSource] = useState<File | null>(null);
  const [imgBusy, setImgBusy] = useState(false);
  const [imgOutput, setImgOutput] = useState<{ dataUrl: string; caption: string } | null>(null);
  const [imgError, setImgError] = useState<string | null>(null);

  // --- 7. 6-Domain Custody & Cloud SQL Ledger ---
  const [ledger, setLedger] = useState<LedgerOverview | null>(null);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerMsg, setLedgerMsg] = useState<string | null>(null);
  const [custodyForm, setCustodyForm] = useState({
    lotCode: "COL-HUI-2601",
    domain: "ROASTERY_INTAKE",
    eventType: "COLD_CHAIN_SAMPLE",
    severityTier: 0,
    sealCode: "SEAL-2026-884",
    tempC: "12.0",
    corridor: "COL -> EU/CH",
    notes: "Retained 350g green sample sealed in GrainPro vault at 12.0°C / 51% RH; zero defects observed.",
  });

  const refreshLedger = useCallback(async () => {
    if (!firebaseUser) {
      setLedger(null);
      return;
    }
    setLedgerLoading(true);
    try {
      const token = await getIdToken();
      if (!token) return;
      const res = await fetch("/api/ledger/overview", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setLedger((await res.json()) as LedgerOverview);
      }
    } finally {
      setLedgerLoading(false);
    }
  }, [firebaseUser, getIdToken]);

  useEffect(() => {
    if (tab !== "custody" || !firebaseUser) return;
    let active = true;
    void (async () => {
      const token = await getIdToken();
      if (!token || !active) return;
      const res = await fetch("/api/ledger/overview", {
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => null);
      if (res?.ok && active) {
        setLedger((await res.json()) as LedgerOverview);
      }
    })();
    return () => {
      active = false;
    };
  }, [tab, firebaseUser, getIdToken]);

  // --- Handlers ---
  const sendChat = async (overrideText?: string) => {
    const content = (overrideText ?? chatInput).trim();
    if (!content || chatStreaming) return;
    setChatError(null);
    const nextHistory: ChatMessage[] = [...chatMessages, { role: "user", content }];
    setChatMessages([...nextHistory, { role: "assistant", content: "", model: chatModel }]);
    setChatInput("");
    setChatStreaming(true);

    try {
      const token = await getIdToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: chatModel,
          thinkingLevel,
          useSearch,
          persona: "AUCTUM GCP Scientific & Direct-Trade Workbench",
          messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      if (!res.ok || !res.body) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(j.error || `Chat failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let acc = "";
      let cites: { title: string; uri: string }[] = [];

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const raw = line.slice(6).trim();
          if (!raw) continue;
          const ev = JSON.parse(raw) as {
            type: string;
            text?: string;
            citations?: { title: string; uri: string }[];
            message?: string;
          };
          if (ev.type === "delta" && ev.text) {
            acc += ev.text;
            const nextContent = acc;
            const nextCites = cites;
            setChatMessages((prev) => [
              ...prev.slice(0, -1),
              { role: "assistant", content: nextContent, model: chatModel, citations: nextCites },
            ]);
          } else if (ev.type === "done" && Array.isArray(ev.citations)) {
            cites = ev.citations;
            const nextContent = acc;
            const nextCites = cites;
            setChatMessages((prev) => [
              ...prev.slice(0, -1),
              { role: "assistant", content: nextContent, model: chatModel, citations: nextCites },
            ]);
          } else if (ev.type === "error") {
            throw new Error(ev.message || "Stream error");
          }
        }
      }
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Chat request failed.");
    } finally {
      setChatStreaming(false);
    }
  };

  const runDecisions = async () => {
    setDecisionBusy(true);
    setDecisionError(null);
    setDecisionAnswers(null);
    try {
      const preset = DECISION_PRESETS[presetIdx];
      let attachment: { data: string; mimeType: string } | undefined;
      if (decisionFile) {
        attachment = {
          data: await fileToBase64(decisionFile),
          mimeType: decisionFile.type || "application/octet-stream",
        };
      }
      const res = await fetch("/api/ai/decide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subjectText: decisionSubject,
          attachment,
          questions: preset.questions,
        }),
      });
      const json = (await res.json()) as { answers?: DecisionAnswer[]; error?: string };
      if (!res.ok) throw new Error(json.error || "Decision evaluation failed.");
      setDecisionAnswers(json.answers ?? []);
    } catch (err) {
      setDecisionError(err instanceof Error ? err.message : "Decisions API failed.");
    } finally {
      setDecisionBusy(false);
    }
  };

  const runSmartSearch = async () => {
    if (!searchQuery.trim() && !searchMedia) return;
    setSearchBusy(true);
    setSearchError(null);
    try {
      let media: { data: string; mimeType: string } | undefined;
      if (searchMedia) {
        media = {
          data: await fileToBase64(searchMedia),
          mimeType: searchMedia.type || "image/jpeg",
        };
      }
      const res = await fetch("/api/ai/embed-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          queryText: searchQuery,
          media,
          category: searchCategory,
          topK: 6,
        }),
      });
      const json = (await res.json()) as {
        matches?: CorpusMatch[];
        dimensions?: number;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Smart search failed.");
      setSearchMatches(json.matches ?? []);
      setSearchDims(json.dimensions ?? null);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : "Smart search failed.");
    } finally {
      setSearchBusy(false);
    }
  };

  const runDocAnalysis = async () => {
    if (!docFile) return;
    setDocBusy(true);
    setDocError(null);
    setDocResult(null);
    try {
      const base64Data = await fileToBase64(docFile);
      const res = await fetch("/api/ai/analyze-doc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: docFile.name,
          mimeType: docFile.type || "application/pdf",
          base64Data,
          mode: docMode,
          question: docQuestion,
        }),
      });
      const json = (await res.json()) as { analysis?: string; error?: string };
      if (!res.ok) throw new Error(json.error || "Document analysis failed.");
      setDocResult(json.analysis ?? "");
    } catch (err) {
      setDocError(err instanceof Error ? err.message : "Document analysis failed.");
    } finally {
      setDocBusy(false);
    }
  };

  const runImageStudio = async () => {
    if (imgPrompt.trim().length < 3) return;
    setImgBusy(true);
    setImgError(null);
    try {
      let sourceImage: { data: string; mimeType: string } | undefined;
      if (imgEditSource) {
        sourceImage = {
          data: await fileToBase64(imgEditSource),
          mimeType: imgEditSource.type || "image/png",
        };
      }
      const res = await fetch("/api/ai/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: imgPrompt.trim(),
          aspectRatio: imgAspect,
          imageSize: imgSize,
          useGrounding: imgGrounding,
          sourceImage,
        }),
      });
      const json = (await res.json()) as { dataUrl?: string; caption?: string; error?: string };
      if (!res.ok || !json.dataUrl) throw new Error(json.error || "Image generation failed.");
      setImgOutput({ dataUrl: json.dataUrl, caption: json.caption || "" });
    } catch (err) {
      setImgError(err instanceof Error ? err.message : "Image Studio failed.");
    } finally {
      setImgBusy(false);
    }
  };

  const submitCustodyEvent = async (saveOfflineOnly: boolean) => {
    setLedgerMsg(null);
    const payload = {
      lotCode: custodyForm.lotCode,
      domain: custodyForm.domain,
      eventType: custodyForm.eventType,
      severityTier: Number(custodyForm.severityTier),
      sealCode: custodyForm.sealCode || null,
      tempC: custodyForm.tempC ? Number(custodyForm.tempC) : null,
      corridor: custodyForm.corridor,
      notes: custodyForm.notes,
    };

    if (saveOfflineOnly || !firebaseUser) {
      enqueueOutboxMutation({
        entityType: "custody_event",
        lotCode: custodyForm.lotCode,
        summary: `[${custodyForm.domain}] ${custodyForm.eventType} (Tier ${custodyForm.severityTier}) · ${custodyForm.notes.slice(0, 120)}`,
        payload,
      });
      setLedgerMsg("Queued in Offline Outbox (top bar). Click FORCE SYNC when ready to commit to Cloud SQL & Firestore.");
      return;
    }

    try {
      const token = await getIdToken();
      const res = await fetch("/api/ledger/custody", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { event?: { leafHash: string }; error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to save custody event.");
      setLedgerMsg(`Committed WORM custody event to Cloud SQL · SHA-256 ${json.event?.leafHash.slice(0, 16)}…`);
      void refreshLedger();
    } catch (err) {
      setLedgerMsg(err instanceof Error ? err.message : "Custody write failed.");
    }
  };

  const TABS: { id: WorkbenchTab; label: string; icon: typeof MessageSquare }[] = [
    { id: "chat", label: "SCIENTIFIC COPARTNER", icon: MessageSquare },
    { id: "curriculum", label: "OMNI-EXPERT LAB", icon: GraduationCap },
    { id: "fermentation", label: "K-DENSE FERMENTATION LAB", icon: FlaskConical },
    { id: "masternex", label: "MASTERNEX.OS ATTRIBUTION", icon: GitBranch },
    { id: "brand", label: "BRAND & TRUST AUDIT", icon: ShieldCheck },
    { id: "ndvi", label: "NDVI FCM ALERTS", icon: Bell },
    { id: "audit", label: "56-TOOL AUDIT & INNOVATIONS", icon: ClipboardCheck },
    { id: "decisions", label: "DECISIONS GATE", icon: Scale },
    { id: "search", label: "SMART SEARCH", icon: Search },
    { id: "docs", label: "DOC & COA ANALYZER", icon: FileText },
    { id: "audio", label: "VOICE · TRANSLATE · TRANSCRIBE", icon: Mic },
    { id: "images", label: "VISUAL STUDIO", icon: ImageIcon },
    { id: "custody", label: "6-DOMAIN CUSTODY & SQL", icon: ShieldCheck },
    { id: "sci", label: "SCIENTIFIC 8 LABS", icon: FlaskConical },
  ];

  return (
    <div className="mx-auto max-w-[1296px] px-4 py-10 md:px-8">
      {/* Header */}
      <header className="border-b border-[var(--hairline)] pb-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-3xl">
            <p className="kicker text-oxblood">GOOGLE CLOUD · GEMINI SCIENTIFIC &amp; PROVENANCE SUITE</p>
            <h1 className="statement mt-3 text-3xl text-ink md:text-5xl">
              AUCTUM Cloud Intelligence Workbench
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate">
              Peer-reviewed agronomy (Nature.com, Hugging Face ConvNeXt pathology, K-Dense protocols, GitHub OSS &amp; masternex.os WORM custody) wired directly into Cloud SQL PostgreSQL, Firestore, Google Maps Platform, and Gemini multimodal APIs.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/steward"
              className="border border-[var(--c-steward)] bg-burlap-card px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--c-steward)] whitespace-nowrap shrink-0 hover:bg-fabric-deep"
            >
              DOOR 06 STEWARD DESK →
            </Link>
            <Link
              to="/collector"
              className="border border-[var(--c-farmer)] bg-burlap-card px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--c-farmer)] whitespace-nowrap shrink-0 hover:bg-fabric-deep"
            >
              COLLECTOR DESK →
            </Link>
            <Link
              to="/map"
              className="border border-[var(--hairline)] bg-burlap-card px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-ink whitespace-nowrap shrink-0 hover:border-[var(--ink)]"
            >
              OPEN SENTINEL MAP →
            </Link>
            <Link
              to="/app/biz"
              className="border border-[var(--ink)] bg-burlap-card px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-ink whitespace-nowrap shrink-0 hover:bg-fabric-ink hover:text-[var(--parchment)]"
            >
              56 PERSONA TOOLS DESK →
            </Link>
          </div>
        </div>

        {/* Tabs */}
        <div className="mt-6 flex flex-wrap gap-1.5" role="tablist">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 border px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? "border-[var(--ink)] bg-fabric-ink text-[var(--parchment)]"
                    : "border-[var(--hairline)] bg-burlap-card text-ink hover:border-[var(--ink)]"
                }`}
              >
                <Icon size={12} />
                {t.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* TAB 1: MULTI-TURN GEMINI CHATBOT */}
      {tab === "chat" && (
        <section className="mt-6 grid gap-6 lg:grid-cols-[1fr_300px]">
          <div className="flex flex-col border border-[var(--hairline)] bg-burlap-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] bg-fabric-deep px-4 py-2.5">
              <select
                aria-label="Select Gemini model"
                value={chatModel}
                onChange={(e) => setChatModel(e.target.value)}
                className="border border-[var(--hairline)] bg-burlap-input px-2.5 py-1 font-mono text-[10px] text-ink"
              >
                {CHAT_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>

              <div className="flex flex-wrap items-center gap-3">
                {chatModel.startsWith("gemini-4-") && (
                  <select
                    aria-label="Thinking depth"
                    value={thinkingLevel}
                    onChange={(e) => setThinkingLevel(e.target.value as "LOW" | "MEDIUM" | "HIGH")}
                    className="border border-[var(--hairline)] bg-burlap-input px-2 py-1 font-mono text-[10px] uppercase text-ink"
                  >
                    <option value="LOW">THINKING: LOW</option>
                    <option value="MEDIUM">THINKING: MEDIUM</option>
                    <option value="HIGH">THINKING: HIGH</option>
                  </select>
                )}
                <label className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink">
                  <input type="checkbox" checked={useSearch} onChange={(e) => setUseSearch(e.target.checked)} />
                  GOOGLE SEARCH
                </label>
                {chatMessages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setChatMessages([])}
                    className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate underline"
                  >
                    CLEAR
                  </button>
                )}
              </div>
            </div>

            {/* Messages */}
            <div className="min-h-[360px] max-h-[520px] space-y-4 overflow-y-auto p-4">
              {chatMessages.length === 0 ? (
                <div className="space-y-3 py-6">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                    START A MULTI-TURN SCIENTIFIC OR DIRECT-TRADE THREAD
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {CHAT_STARTERS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => void sendChat(s)}
                        className="border border-[var(--hairline)] bg-fabric-deep p-3 text-left text-xs leading-relaxed text-ink hover:border-[var(--oxblood)]"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                chatMessages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`border p-3.5 text-sm leading-relaxed ${
                      m.role === "user"
                        ? "ml-8 border-[var(--ink)]/30 bg-fabric-deep"
                        : "mr-4 border-[var(--hairline)] bg-burlap-card"
                    }`}
                  >
                    <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-oxblood">
                      {m.role === "user" ? "OPERATOR" : `COPARTNER · ${m.model ?? chatModel}`}
                    </p>
                    <div className="mt-1.5 whitespace-pre-wrap text-ink">
                      {m.content || (chatStreaming && idx === chatMessages.length - 1 ? "Reasoning…" : "")}
                    </div>
                    {m.citations && m.citations.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[var(--hairline)] pt-2">
                        {m.citations.slice(0, 6).map((c, ci) => (
                          <a
                            key={ci}
                            href={c.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 border border-[var(--hairline)] bg-burlap-card px-2 py-0.5 font-mono text-[9px] text-oxblood hover:underline"
                          >
                            {c.title} <ExternalLink size={9} />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {chatError && <p className="px-4 pb-2 font-mono text-[11px] text-oxblood">{chatError}</p>}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendChat();
              }}
              className="flex gap-2 border-t border-[var(--hairline)] p-3"
            >
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask about fermentation VOCs, leaf pathology, roast DTR, EUDR compliance, or direct-trade pricing…"
                className="flex-1 border border-[var(--hairline)] bg-burlap-input px-3 py-2 text-sm text-ink focus:border-[var(--ink)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={chatStreaming || !chatInput.trim()}
                className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-fabric-ink px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--parchment)] whitespace-nowrap shrink-0 disabled:opacity-45"
              >
                <Sparkles size={12} /> {chatStreaming ? "STREAMING…" : "SEND"}
              </button>
            </form>
          </div>

          {/* Grounding Context Sidebar */}
          <aside className="space-y-4 border border-[var(--hairline)] bg-fabric-deep p-4">
            <div className="flex items-center gap-2">
              <BookOpen size={14} className="text-oxblood" />
              <h2 className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
                ACTIVE SCIENTIFIC GROUNDING
              </h2>
            </div>
            <ul className="space-y-2.5 text-xs text-slate">
              <li>
                <strong className="text-ink">Nature.com</strong> — Thermal niches (≤21°C night respiration), HS-GC-MS VOC fermentation halts, shade carbon NDVI.
              </li>
              <li>
                <strong className="text-ink">Hugging Face</strong> — <span className="font-mono">ixrbhii/coffee-disease-convnext</span> 7-class leaf pathology taxonomy &amp; field capture rubric.
              </li>
              <li>
                <strong className="text-ink">K-Dense &amp; GitHub OSS</strong> — Raised-bed <span className="font-mono">aw</span> 0.53–0.58 curves, Artisan <span className="font-mono">.alog</span> DTR telemetry, farmOS EUDR GeoJSON.
              </li>
              <li>
                <strong className="text-ink">masternex.os</strong> — 6-domain SHA-256 WORM custody chain &amp; non-negotiable $3.00/lb USD True Price Floor.
              </li>
            </ul>
          </aside>
        </section>
      )}

      {/* TAB: COFFEE OMNI-EXPERT CURRICULUM STUDIO */}
      {tab === "curriculum" && (
        <section className="mt-6">
          <OmniExpertStudio />
        </section>
      )}

      {/* TAB: K-DENSE FERMENTATION LAB */}
      {tab === "fermentation" && (
        <section className="mt-6">
          <KDenseFermentationWorkbench />
        </section>
      )}

      {/* TAB: MASTERNEX.OS ATTRIBUTION & KDENSEANALYTICALSERVICE.KT */}
      {tab === "masternex" && (
        <section className="mt-6">
          <MasterNexAttributionConsole />
        </section>
      )}

      {/* TAB: BRAND IDENTITY, VOICE & AESTHETICS CONFORMANCE AUDIT */}
      {tab === "brand" && (
        <section className="mt-6">
          <BrandConformanceAudit />
        </section>
      )}

      {/* TAB: SENTINEL-2 NDVI FCM ALERT CENTER */}
      {tab === "ndvi" && (
        <section className="mt-6">
          <NdviAlertCenter />
        </section>
      )}

      {/* TAB: 56-TOOL PLATFORM AUDIT & CROSS-SOURCE INNOVATIONS */}
      {tab === "audit" && (
        <section className="mt-6">
          <ToolAuditWorkbench />
        </section>
      )}

      {/* TAB 2: GEMINI DECISIONS API (gemini-decision-1) */}
      {tab === "decisions" && (
        <section className="mt-6 grid gap-6 lg:grid-cols-[1.1fr_1fr]">
          <div className="border border-[var(--hairline)] bg-burlap-card p-5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
              CALIBRATED SORT, SCORE &amp; DECIDE · GEMINI-DECISION-1 (V1BETA)
            </p>
            <p className="mt-1 text-xs text-slate">
              Evaluates yes/no compliance gates (<span className="font-mono">noul</span>), multi-class exception triage (<span className="font-mono">choice</span>), and rubric scoring (<span className="font-mono">score</span>) in a single deterministic batch with calibrated probabilities.
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              {DECISION_PRESETS.map((p, idx) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPresetIdx(idx);
                    setDecisionSubject(p.subject);
                    setDecisionAnswers(null);
                  }}
                  className={`border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] ${
                    presetIdx === idx
                      ? "border-[var(--ink)] bg-fabric-ink text-[var(--parchment)]"
                      : "border-[var(--hairline)] bg-burlap-card text-ink"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <label className="mt-4 block">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                LOT DOSSIER / INSPECTION RECORD TO EVALUATE
              </span>
              <textarea
                rows={6}
                value={decisionSubject}
                onChange={(e) => setDecisionSubject(e.target.value)}
                className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input p-3 text-xs leading-relaxed text-ink focus:border-[var(--ink)] focus:outline-none"
              />
            </label>

            <label className="mt-3 block">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                OPTIONAL ATTACHMENT (LEAF PHOTO, MOISTURE REPORT, OR PDF COA)
              </span>
              <input
                type="file"
                accept="image/*,.pdf"
                onChange={(e) => setDecisionFile(e.target.files?.[0] ?? null)}
                className="mt-1 block text-xs"
              />
            </label>

            <button
              type="button"
              disabled={decisionBusy}
              onClick={() => void runDecisions()}
              className="mt-4 border border-[var(--ink)] bg-fabric-ink px-5 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--parchment)] disabled:opacity-50"
            >
              {decisionBusy ? "EVALUATING BATCH…" : "RUN GEMINI-DECISION-1 GATE →"}
            </button>
            {decisionError && <p className="mt-3 font-mono text-[11px] text-oxblood">{decisionError}</p>}
          </div>

          <div className="border border-[var(--hairline)] bg-fabric-deep p-5">
            <h2 className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
              CALIBRATED VERDICT BREAKDOWN
            </h2>
            {!decisionAnswers ? (
              <p className="mt-3 text-xs text-slate">
                Run the decision gate to see calibrated Yes/No probabilities, exception-tier classification, and 1–10 rubric score from <span className="font-mono">gemini-decision-1</span>.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {DECISION_PRESETS[presetIdx].questions.map((q, idx) => {
                  const ans = decisionAnswers[idx];
                  return (
                    <div key={idx} className="border border-[var(--hairline)] bg-burlap-card p-3.5">
                      <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
                        {q.type.toUpperCase()} GATE #{idx + 1}
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-ink">{q.question}</p>

                      {q.type === "noul" && ans?.noul && (
                        <div className="mt-2 flex items-center justify-between border-t border-[var(--hairline)] pt-2 font-mono text-xs">
                          <span
                            className="font-semibold"
                            style={{
                              color:
                                String(ans.noul.answer || "").toUpperCase() === "YES" ? "var(--status-verified)" : "var(--oxblood)",
                            }}
                          >
                            VERDICT: {String(ans.noul.answer ?? "EVALUATED").toUpperCase()}
                          </span>
                          <span className="text-slate">
                            CONFIDENCE:{" "}
                            {Math.round(
                              Number(ans.noul.yesProbability ?? ans.noul.probability ?? 0.5) * 100
                            )}
                            %
                          </span>
                        </div>
                      )}

                      {q.type === "choice" && ans?.choice && (
                        <div className="mt-2 border-t border-[var(--hairline)] pt-2 font-mono text-xs text-ink">
                          <p className="font-semibold text-oxblood">
                            SELECTED:{" "}
                            {typeof ans.choice.choiceIndex === "number" && q.choices
                              ? q.choices[ans.choice.choiceIndex]
                              : ans.choice.answer ?? JSON.stringify(ans.choice)}
                          </p>
                        </div>
                      )}

                      {q.type === "score" && ans?.score && (
                        <div className="mt-2 border-t border-[var(--hairline)] pt-2 font-mono text-xs text-ink">
                          <p className="font-semibold" style={{ color: "var(--status-verified)" }}>
                            SCORE: {Number(ans.score.score ?? 0).toFixed(2)} / {q.rubric?.maxScore ?? 10}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 3: SMART SEARCH & MULTIMODAL MATCH (gemini-embedding-2) */}
      {tab === "search" && (
        <section className="mt-6 space-y-5">
          <div className="border border-[var(--hairline)] bg-burlap-card p-5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
              MULTIMODAL SEMANTIC SEARCH &amp; SIMILARITY · GEMINI-EMBEDDING-2
            </p>
            <p className="mt-1 text-xs text-slate">
              Embeds your text query — and/or an uploaded coffee leaf photo, green bean photo, or audio note — into the same vector space as our Nature.com, Hugging Face pathology, K-Dense, GitHub OSS, and AUCTUM lot dossiers.
            </p>

            <div className="mt-4 grid gap-3 md:grid-cols-[1fr_180px_auto]">
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && void runSmartSearch()}
                placeholder="Describe symptoms, sensory notes, fermentation curve, or compliance requirement…"
                className="border border-[var(--hairline)] bg-burlap-input px-3 py-2 text-xs text-ink focus:border-[var(--ink)] focus:outline-none"
              />
              <select
                value={searchCategory}
                onChange={(e) => setSearchCategory(e.target.value)}
                className="border border-[var(--hairline)] bg-burlap-input px-2.5 py-2 font-mono text-[10px] uppercase text-ink"
              >
                <option value="all">ALL SOURCES</option>
                <option value="pathology">LEAF PATHOLOGY (HF)</option>
                <option value="agronomy">AGRONOMY (NATURE)</option>
                <option value="fermentation">FERMENTATION / DRYING</option>
                <option value="roasting">ROASTING / ARTISAN</option>
                <option value="compliance">EUDR / CUSTODY</option>
                <option value="lot">AUCTUM LOTS</option>
              </select>
              <button
                type="button"
                disabled={searchBusy}
                onClick={() => void runSmartSearch()}
                className="border border-[var(--ink)] bg-fabric-ink px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--parchment)] disabled:opacity-50"
              >
                {searchBusy ? "EMBEDDING…" : "MATCH CORPUS →"}
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3">
              <label className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                OPTIONAL MULTIMODAL QUERY (LEAF PHOTO / AUDIO / PDF):
                <input
                  type="file"
                  accept="image/*,audio/*,.pdf"
                  onChange={(e) => setSearchMedia(e.target.files?.[0] ?? null)}
                  className="ml-2 text-xs text-ink"
                />
              </label>
              {searchDims && (
                <span className="font-mono text-[10px]" style={{ color: "var(--status-verified)" }}>
                  VECTOR SPACE: {searchDims} DIMENSIONS
                </span>
              )}
            </div>
            {searchError && <p className="mt-2 font-mono text-[11px] text-oxblood">{searchError}</p>}
          </div>

          {searchMatches.length > 0 && (
            <div className="grid gap-4 md:grid-cols-2">
              {searchMatches.map((m) => (
                <article key={m.id} className="border border-[var(--hairline)] bg-burlap-card p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
                      {m.source} · {m.category.toUpperCase()}
                    </span>
                    <span className="border border-[var(--status-verified)] bg-fabric-deep px-2 py-0.5 font-mono text-[10px] font-semibold" style={{ color: "var(--status-verified)" }}>
                      COSINE {(m.score * 100).toFixed(1)}%
                    </span>
                  </div>
                  <h3 className="mt-2 font-display text-lg text-ink">{m.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate">{m.summary}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {m.metrics.map((met) => (
                      <span
                        key={met}
                        className="border border-[var(--hairline)] bg-fabric-deep px-2 py-0.5 font-mono text-[9px] text-ink"
                      >
                        {met}
                      </span>
                    ))}
                  </div>
                  <p className="mt-2 font-mono text-[9px] text-slate">{m.citation}</p>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: DOCUMENT & FILE ANALYZER */}
      {tab === "docs" && (
        <section className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.3fr]">
          <div className="border border-[var(--hairline)] bg-burlap-card p-5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
              DOCUMENT &amp; COA ANALYZER · GEMINI-4-HYDROGEN
            </p>
            <p className="mt-1 text-xs text-slate">
              Upload green coffee COAs, TRACES-NT DDS filings, cupping sheets, contracts, or slide decks (<span className="font-mono">.pdf, .docx, .xlsx, .pptx</span>) for summary, structured extraction, or grounded Q&amp;A.
            </p>

            <label className="mt-4 block">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">UPLOAD DOCUMENT</span>
              <input
                type="file"
                accept=".pdf,.docx,.xlsx,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
                className="mt-1 block w-full border border-[var(--hairline)] bg-burlap-input p-2 text-xs"
              />
            </label>

            <div className="mt-4 flex flex-wrap gap-2">
              {(
                [
                  ["summary", "EXECUTIVE SUMMARY"],
                  ["extract", "STRUCTURED EXTRACTION"],
                  ["qa", "GROUNDED Q&A"],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setDocMode(m)}
                  className={`border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] ${
                    docMode === m
                      ? "border-[var(--ink)] bg-fabric-ink text-[var(--parchment)]"
                      : "border-[var(--hairline)] bg-burlap-card text-ink"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {docMode === "qa" && (
              <label className="mt-4 block">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                  QUESTION ABOUT THIS DOCUMENT
                </span>
                <input
                  value={docQuestion}
                  onChange={(e) => setDocQuestion(e.target.value)}
                  placeholder="e.g., Does the FOB price satisfy the $3.00/lb floor and are EUDR coordinates included?"
                  className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-3 py-2 text-xs text-ink"
                />
              </label>
            )}

            <button
              type="button"
              disabled={!docFile || docBusy}
              onClick={() => void runDocAnalysis()}
              className="mt-5 border border-[var(--ink)] bg-fabric-ink px-5 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--parchment)] disabled:opacity-45"
            >
              {docBusy ? "ANALYZING FILE…" : "ANALYZE DOCUMENT →"}
            </button>
            {docError && <p className="mt-3 font-mono text-[11px] text-oxblood">{docError}</p>}
          </div>

          <div className="border border-[var(--hairline)] bg-fabric-deep p-5">
            <h2 className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
              EXTRACTION &amp; COMPLIANCE REPORT
            </h2>
            {docResult ? (
              <div className="mt-3 max-h-[500px] overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-ink">
                {docResult}
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate">
                Select a PDF, Word, Excel, or PowerPoint file on the left to inspect its provenance clauses, lab metrics, and trade terms.
              </p>
            )}
          </div>
        </section>
      )}

      {/* TAB 5: VOICE, LIVE TRANSLATE & TRANSCRIBE */}
      {tab === "audio" && (
        <section className="mt-6">
          <LiveAudioStudio />
        </section>
      )}

      {/* TAB 6: CREATE & EDIT IMAGES (gemini-nano-banana-2.1) */}
      {tab === "images" && (
        <section className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.15fr]">
          <div className="border border-[var(--hairline)] bg-burlap-card p-5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
              CREATE &amp; EDIT VISUALS · GEMINI-NANO-BANANA-2.1
            </p>
            <p className="mt-1 text-xs text-slate">
              Generate high-resolution coffee bag labels, origin editorial artwork, or edit an existing photo via natural language.
            </p>
            <p className="mt-2 border border-[var(--oxblood)]/40 bg-fabric-deep px-3 py-1.5 font-mono text-[10px] text-oxblood">
              TRUST ENGINE RULE E-6 / I-7 · AI-GENERATED VISUALS ARE EDITORIAL ARTWORK ONLY AND ARE NEVER ADMISSIBLE AS PROVENANCE EVIDENCE.
            </p>

            <label className="mt-4 block">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                PROMPT OR EDIT INSTRUCTION
              </span>
              <textarea
                rows={4}
                value={imgPrompt}
                onChange={(e) => setImgPrompt(e.target.value)}
                className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input p-3 text-xs leading-relaxed text-ink focus:border-[var(--ink)] focus:outline-none"
              />
            </label>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <label className="block">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">ASPECT RATIO</span>
                <select
                  value={imgAspect}
                  onChange={(e) => setImgAspect(e.target.value)}
                  className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2.5 py-1.5 font-mono text-xs text-ink"
                >
                  {["1:1", "4:3", "3:4", "16:9", "9:16"].map((ar) => (
                    <option key={ar} value={ar}>
                      {ar}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">RESOLUTION</span>
                <select
                  value={imgSize}
                  onChange={(e) => setImgSize(e.target.value as "1K" | "2K" | "4K")}
                  className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2.5 py-1.5 font-mono text-xs text-ink"
                >
                  <option value="1K">1K STUDIO</option>
                  <option value="2K">2K PRINT</option>
                  <option value="4K">4K MASTER</option>
                </select>
              </label>
            </div>

            <label className="mt-4 block">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                OPTIONAL SOURCE IMAGE (UPLOAD TO EDIT AN EXISTING PHOTO)
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setImgEditSource(e.target.files?.[0] ?? null)}
                className="mt-1 block text-xs"
              />
            </label>

            <label className="mt-3 inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink">
              <input
                type="checkbox"
                checked={imgGrounding}
                onChange={(e) => setImgGrounding(e.target.checked)}
              />
              ENABLE GOOGLE SEARCH &amp; IMAGE GROUNDING
            </label>

            <div className="mt-5">
              <button
                type="button"
                disabled={imgBusy}
                onClick={() => void runImageStudio()}
                className="border border-[var(--ink)] bg-fabric-ink px-5 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--parchment)] disabled:opacity-45"
              >
                {imgBusy ? "GENERATING ARTWORK…" : imgEditSource ? "EDIT IMAGE →" : "GENERATE IMAGE →"}
              </button>
            </div>
            {imgError && <p className="mt-3 font-mono text-[11px] text-oxblood">{imgError}</p>}
          </div>

          <div className="bg-fabric-deep flex flex-col items-center justify-center border border-[var(--hairline)] p-5">
            {imgOutput ? (
              <div className="w-full space-y-3">
                <p className="border border-[var(--oxblood)]/40 bg-burlap-card px-2.5 py-1 font-mono text-[9px] font-semibold uppercase tracking-[0.12em] text-oxblood">
                  AI-GENERATED EDITORIAL ASSET · NON-EVIDENTIARY (RULE E-6 / I-7)
                </p>
                <img
                  src={imgOutput.dataUrl}
                  alt="AI-generated AUCTUM editorial visual"
                  className="max-h-[460px] w-full border border-[var(--hairline)] object-contain"
                />
                {imgOutput.caption && <p className="text-xs text-slate">{imgOutput.caption}</p>}
                <a
                  href={imgOutput.dataUrl}
                  download="auctum-editorial-visual.png"
                  className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-burlap-card px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink hover:bg-fabric-ink hover:text-[var(--parchment)]"
                >
                  <Download size={12} /> DOWNLOAD PNG
                </a>
              </div>
            ) : (
              <p className="font-mono text-xs uppercase tracking-[0.14em] text-slate">
                AI-GENERATED EDITORIAL ARTWORK APPEARS HERE
              </p>
            )}
          </div>
        </section>
      )}

      {/* TAB 7: 6-DOMAIN CHAIN OF CUSTODY & CLOUD SQL LEDGER */}
      {tab === "custody" && (
        <section className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.2fr]">
          <div className="border border-[var(--hairline)] bg-burlap-card p-5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
              6-DOMAIN WORM CUSTODY · COLD-CHAIN SAMPLES · TIER 1–3 EXCEPTIONS
            </p>
            <p className="mt-1 text-xs text-slate">
              Every record appends a SHA-256 hash chain in Cloud SQL PostgreSQL (or queues in your Offline Outbox above when working offline).
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">LOT CODE</span>
                <input
                  value={custodyForm.lotCode}
                  onChange={(e) => setCustodyForm({ ...custodyForm, lotCode: e.target.value })}
                  className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2.5 py-1.5 text-xs text-ink"
                />
              </label>
              <label className="block">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">CUSTODY DOMAIN</span>
                <select
                  value={custodyForm.domain}
                  onChange={(e) => setCustodyForm({ ...custodyForm, domain: e.target.value })}
                  className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2.5 py-1.5 font-mono text-[10px] text-ink"
                >
                  {CUSTODY_DOMAINS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">EVENT / SOP TYPE</span>
                <select
                  value={custodyForm.eventType}
                  onChange={(e) => setCustodyForm({ ...custodyForm, eventType: e.target.value })}
                  className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2.5 py-1.5 font-mono text-[10px] text-ink"
                >
                  <option value="HANDOFF">PHYSICAL HANDOFF</option>
                  <option value="COLD_CHAIN_SAMPLE">COLD-CHAIN RETAINED SAMPLE</option>
                  <option value="CUPPING_QA">CQI / SCA CUPPING QA</option>
                  <option value="EXCEPTION_TIER_1">EXCEPTION TIER 1 (48H CURE)</option>
                  <option value="EXCEPTION_TIER_2">EXCEPTION TIER 2 (QUARANTINE)</option>
                  <option value="EXCEPTION_TIER_3">EXCEPTION TIER 3 (LOT FREEZE)</option>
                </select>
              </label>
              <label className="block">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">SEVERITY TIER (0–3)</span>
                <input
                  type="number"
                  min={0}
                  max={3}
                  value={custodyForm.severityTier}
                  onChange={(e) => setCustodyForm({ ...custodyForm, severityTier: Number(e.target.value) })}
                  className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2.5 py-1.5 text-xs text-ink"
                />
              </label>
              <label className="block">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">SAMPLE SEAL CODE</span>
                <input
                  value={custodyForm.sealCode}
                  onChange={(e) => setCustodyForm({ ...custodyForm, sealCode: e.target.value })}
                  className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2.5 py-1.5 text-xs text-ink"
                />
              </label>
              <label className="block">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">VAULT TEMP (°C)</span>
                <input
                  value={custodyForm.tempC}
                  onChange={(e) => setCustodyForm({ ...custodyForm, tempC: e.target.value })}
                  className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2.5 py-1.5 text-xs text-ink"
                />
              </label>
            </div>

            <label className="mt-3 block">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">INSPECTION NOTES</span>
              <textarea
                rows={3}
                value={custodyForm.notes}
                onChange={(e) => setCustodyForm({ ...custodyForm, notes: e.target.value })}
                className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input p-2.5 text-xs text-ink"
              />
            </label>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void submitCustodyEvent(false)}
                className="border border-[var(--ink)] bg-fabric-ink px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--parchment)]"
              >
                {firebaseUser ? "COMMIT TO CLOUD SQL →" : "QUEUE IN OUTBOX →"}
              </button>
              <button
                type="button"
                onClick={() => void submitCustodyEvent(true)}
                className="border border-[var(--ink)] bg-burlap-card px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink"
              >
                QUEUE OFFLINE (TEST OUTBOX)
              </button>
            </div>
            {ledgerMsg && <p className="mt-3 font-mono text-[10px]" style={{ color: "var(--status-verified)" }}>{ledgerMsg}</p>}
          </div>

          {/* Persisted Cloud SQL Ledger */}
          <div className="border border-[var(--hairline)] bg-fabric-deep p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
                CLOUD SQL PERSISTED WORM LEDGER
              </h2>
              {firebaseUser ? (
                <button
                  type="button"
                  onClick={() => void refreshLedger()}
                  className="font-mono text-[10px] uppercase tracking-[0.12em] text-oxblood underline"
                >
                  {ledgerLoading ? "LOADING…" : "REFRESH"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  className="border border-[var(--oxblood)] bg-burlap-card px-3 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-oxblood"
                >
                  SIGN IN WITH GOOGLE
                </button>
              )}
            </div>

            {!firebaseUser ? (
              <p className="mt-4 text-xs text-slate">
                Sign in with Google to view your private Cloud SQL PostgreSQL custody chain, farm plots, harvest logs, and AI audit receipts. Offline records queued before sign-in remain safely stored in the top-bar Outbox.
              </p>
            ) : !ledger ? (
              <p className="mt-4 text-xs text-slate">Loading Cloud SQL ledger…</p>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-3 gap-2 font-mono text-xs">
                  <div className="border border-[var(--hairline)] bg-burlap-card p-2.5">
                    <span className="block text-[9px] text-slate">CUSTODY EVENTS</span>
                    <strong>{ledger.custody.length}</strong>
                  </div>
                  <div className="border border-[var(--hairline)] bg-burlap-card p-2.5">
                    <span className="block text-[9px] text-slate">HARVEST LOGS</span>
                    <strong>{ledger.harvests.length}</strong>
                  </div>
                  <div className="border border-[var(--hairline)] bg-burlap-card p-2.5">
                    <span className="block text-[9px] text-slate">SAVED PLOTS</span>
                    <strong>{ledger.plots.length}</strong>
                  </div>
                </div>

                <ul className="max-h-72 space-y-2 overflow-y-auto">
                  {ledger.custody.map((c) => (
                    <li key={c.id} className="border border-[var(--hairline)] bg-burlap-card p-3 text-xs">
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                        <span className="font-semibold text-oxblood">
                          {c.lotCode} · {c.domain} · {c.eventType}
                        </span>
                        <span className="text-slate">SHA {c.leafHash.slice(0, 10)}</span>
                      </div>
                      <p className="mt-1 text-slate">{c.notes}</p>
                    </li>
                  ))}
                  {ledger.harvests.map((h) => (
                    <li key={`h-${h.id}`} className="border border-[var(--hairline)] bg-burlap-card p-3 text-xs">
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                        <span className="font-semibold" style={{ color: "var(--status-verified)" }}>
                          HARVEST {h.lotCode} · {h.weightKg} kg · ${h.pricePerLbUsd.toFixed(2)}/lb
                        </span>
                        <span className="text-slate">SHA {h.leafHash.slice(0, 10)}</span>
                      </div>
                    </li>
                  ))}
                  {ledger.custody.length === 0 && ledger.harvests.length === 0 && (
                    <li className="text-xs text-slate">
                      No Cloud SQL entries recorded yet. Commit an event on the left or Force Sync your Outbox above.
                    </li>
                  )}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      {tab === "sci" && <ScientificToolsPanel initialTool={searchParams.get("tool")} />}
    </div>
  );
}
