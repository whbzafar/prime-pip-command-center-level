import React, { useState } from 'react';
import {
  AUTHORITATIVE_SBT_MODELS,
  SbtModelSourceRecord,
  SBT_SOURCE_COLORS,
} from '../../data/sbtModelsSourceData';
import { SbtDeterministicChart } from './SbtDeterministicChart';
import { SbtQuizEngine } from './SbtQuizEngine';
import { FullscreenViewer } from '../common/FullscreenViewer';
import {
  Layers,
  BookOpen,
  HelpCircle,
  Award,
  Search,
  CheckCircle2,
  ChevronRight,
  ShieldCheck,
  Target,
  AlertTriangle,
  Flame,
  FileText,
  RotateCcw,
  Sparkles,
  Maximize2,
  Minimize2,
  Download,
  Image as ImageIcon,
  Cpu,
  X,
  ExternalLink,
  QrCode,
  Bot,
} from 'lucide-react';
import { SbtBotShowcaseModal } from './SbtBotShowcaseModal';

const SBT_SOURCE_TIMEFRAMES: Record<number, string> = {
  6: 'Daily / Weekly HTF → H1 execution',
};

const SBT_KEY_CONCEPTS: Record<number, string> = {
  1: 'Demand & Supply (D&S) · Lvl 2',
  2: 'Demand & Supply (D&S) · Lvl 1',
  3: 'Fair Value Gap (FVG) · Lvl 1',
  4: 'Order Block (OB) · Lvl 2',
  5: 'Order Block (OB) · Lvl 1',
  6: 'Reversal Model',
  7: 'Liquidity Engineering',
  8: 'BOS Level Inducement',
  9: 'Turtle Soup',
  10: 'Close Back',
};

export const getSbtAssetPath = (modelNumber: number, variationId?: string): string => {
  switch (modelNumber) {
    case 1:
      return variationId === '1-BEARISH' ? '/SBT/model-01/bearish.png' : '/SBT/model-01/bullish.png';
    case 2:
      return variationId === '2-BEARISH' ? '/SBT/model-02/bearish.png' : '/SBT/model-02/bullish.png';
    case 3:
      return variationId === '3-BEARISH' ? '/SBT/model-03/bearish.png' : '/SBT/model-03/bullish.png';
    case 4:
      return variationId === '4-BEARISH' ? '/SBT/model-04/bearish.png' : '/SBT/model-04/bullish.png';
    case 5: {
      const m5 = /^5-([123])-(BULLISH|BEARISH)$/.exec(variationId || '');
      return m5 ? `/SBT/model-05/${m5[2].toLowerCase()}-${m5[1]}.png` : '/SBT/model-05/bullish-1.png';
    }
    case 6:
      return '/SBT/pdf-exact/model-06.png';
    case 7: {
      const f7: Record<string, string> = {
        '7-A-BULLISH': '7a-bullish', '7-A-BEARISH': '7a-bearish', '7-B-BULLISH': '7b-bullish',
        '7-B-BEARISH': '7b-bearish', '7-B-VAR2': '7b-variation-2', '7-B-WRONG': '7b-wrong',
      };
      return `/SBT/model-07/${f7[variationId || ''] || '7a-bullish'}.png`;
    }
    case 8: {
      const f8: Record<string, string> = { '8-A-BULLISH': '8a-bullish', '8-A-BEARISH': '8a-bearish', '8-B-BULLISH': '8b-bullish', '8-B-BEARISH': '8b-bearish' };
      return `/SBT/model-08/${f8[variationId || ''] || '8a-bullish'}.png`;
    }
    case 9:
      return variationId === '9-TWO_CANDLE' || variationId === '9-TWO-CANDLE' || variationId === '9-B'
        ? '/SBT/pdf-exact/model-09-twocandle.png'
        : '/SBT/pdf-exact/model-09-wick.png';
    case 10:
      return variationId === '10-VAR2' || variationId === '10-2' || variationId === '10-B'
        ? '/SBT/pdf-exact/model-10-var2.png'
        : '/SBT/pdf-exact/model-10-var1.png';
    default:
      return `/SBT/pdf-exact/model-${String(modelNumber).padStart(2, '0')}.png`;
  }
};

export const getSbtDownloadName = (modelNumber: number, variationId?: string): string => {
  const suffix = variationId ? `-${variationId.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : '';
  return `SBT-Model-${modelNumber}${suffix}.png`;
};


const SBT_MIRROR_NOTE: Record<number, string> = {
  5: 'Each direction has three multi-candle OB variations (Bullish 1-3 and Bearish 1-3); the rules are the same for all six.',
  4: 'For a bearish setup, mirror them: the BoS breaks downward, the CISD/OB at area 2 is the opposite-colour block (marked from open to high), the testing candle must not close above it, and you Sell at the opening of the next candle.',
  3: 'For a bearish setup, mirror them: the BoS breaks downward, a Fair Value Gap overlapping the Mitigation Block forms, the market tests the MB from below and must not close above it, and you Sell at the opening of the next candle.',
  1: 'For a bearish setup, mirror them: the BOS breaks downward, area 2 is the highest bullish close, the testing candle must not close above it, and you Sell at the next open.',
  2: 'For a bearish setup, mirror them: the BoS breaks downward, a bullish candle overlapping the Mitigation Block forms before it, the market tests the MB from below, and you Sell at the opening of the very next candle.',
};

/** Variation switch. Bullish / Bearish get their own colours and arrows; other models keep the generic style. */
const VariationSwitch: React.FC<{
  variations: Array<{ id: string; name: string }>;
  activeId: string;
  onSelect: (id: string) => void;
}> = ({ variations, activeId, onSelect }) => (
  <>
    <span className="text-[11px] font-mono-code text-slate-400 px-1 font-semibold">
      {variations.every((v) => /BULLISH|BEARISH/.test(v.id)) ? 'Direction:' : 'Variation:'}
    </span>
    {variations.map((v) => {
      const on = activeId === v.id;
      const bull = v.id.endsWith('BULLISH');
      const bear = v.id.endsWith('BEARISH');
      const wrong = v.id.endsWith('WRONG');
      const cls = bull
        ? on ? 'bg-emerald-500 text-slate-950 border-emerald-300 shadow-[0_0_14px_rgba(16,185,129,0.45)]' : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20'
        : bear
        ? on ? 'bg-rose-500 text-white border-rose-300 shadow-[0_0_14px_rgba(244,63,94,0.45)]' : 'bg-rose-500/10 text-rose-300 border-rose-500/30 hover:bg-rose-500/20'
        : wrong
        ? on ? 'bg-amber-500 text-slate-950 border-amber-300 shadow-[0_0_14px_rgba(245,158,11,0.45)]' : 'bg-amber-500/10 text-amber-300 border-amber-500/30 hover:bg-amber-500/20'
        : on ? 'bg-teal-500/20 text-teal-300 border-teal-500/40' : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700';
      return (
        <button
          key={v.id}
          type="button"
          data-testid={`sbt-variation-${v.id}`}
          aria-pressed={on}
          onClick={() => onSelect(v.id)}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-mono-code font-extrabold transition cursor-pointer border ${cls}`}
        >
          {bull ? '▲ ' : bear ? '▼ ' : wrong ? '✕ ' : ''}{v.name}
        </button>
      );
    })}
  </>
);

export type SbtHubView =
  | 'ALL_MODELS'
  | 'SBT-01'
  | 'SBT-02'
  | 'SBT-03'
  | 'SBT-04'
  | 'SBT-05'
  | 'SBT-06'
  | 'SBT-07'
  | 'SBT-08'
  | 'SBT-09'
  | 'SBT-10'
  | 'SBT_QA'
  | 'SBT_PROGRESS';

export const SbtModelsHub: React.FC = () => {
  const [activeView, setActiveView] = useState<SbtHubView>('ALL_MODELS');
  const [activeVariationId, setActiveVariationId] = useState<string | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [displayMode, setDisplayMode] = useState<'SOURCE_ASSET' | 'VECTOR_STUDIO'>('SOURCE_ASSET');
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [isFullscreenModelOpen, setIsFullscreenModelOpen] = useState(false);
  const [isSbtBotModalOpen, setIsSbtBotModalOpen] = useState(false);

  // Persisted studied models tracking
  const [studiedModels, setStudiedModels] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('sbt_authoritative_studied');
      return saved ? JSON.parse(saved) : ['SBT-01', 'SBT-02'];
    } catch {
      return ['SBT-01', 'SBT-02'];
    }
  });

  const toggleModelStudied = (id: string) => {
    const updated = studiedModels.includes(id)
      ? studiedModels.filter((m) => m !== id)
      : [...studiedModels, id];
    setStudiedModels(updated);
    localStorage.setItem('sbt_authoritative_studied', JSON.stringify(updated));
  };

  // Resolve current active model if an individual model is selected
  const activeModel = AUTHORITATIVE_SBT_MODELS.find((m) => m.id === activeView);

  // Filtered models for "ALL_MODELS" grid view
  const filteredModels = AUTHORITATIVE_SBT_MODELS.filter((m) => {
    if (categoryFilter !== 'ALL' && m.category !== categoryFilter) return false;
    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      const matchName = m.title.toLowerCase().includes(q);
      const matchSub = m.subtitle.toLowerCase().includes(q);
      const matchRule = m.rules.some((r) => r.toLowerCase().includes(q));
      if (!matchName && !matchSub && !matchRule) return false;
    }
    return true;
  });

  // Calculate overall mastery percentage
  const masteryPercent = Math.round((studiedModels.length / AUTHORITATIVE_SBT_MODELS.length) * 100);

  return (
    <div className={isLightboxOpen ? "fixed inset-0 z-50 bg-slate-950 p-4 sm:p-6 overflow-y-auto space-y-6" : "max-w-7xl mx-auto space-y-6"}>
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-teal-950/30 border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-13 h-13 rounded-2xl bg-teal-500/10 border border-teal-500/30 flex items-center justify-center text-teal-400 shadow-lg shadow-teal-500/10">
            <Layers className="w-7 h-7 stroke-[2.2]" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-military font-bold text-slate-100 tracking-wider">
                SBT MODELS
              </h1>
              <span className="text-[10px] font-mono-code px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-300 border border-teal-500/30 font-bold flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-teal-400" />
                SOURCE VERIFIED (PDF PAGES 1-12)
              </span>
  
          </div>
        </div>
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <button className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-[11px] font-mono-code font-bold transition">
            <QrCode className="w-4 h-4 text-cyan-400" />
            <span>SCAN QR</span>
          </button>
            <p className="text-xs font-mono-code text-slate-400">
              Deterministic Vector Models & Verbatim Execution Rules Transcribed Directly from Official Source
            </p>
          </div>
        </div>

        {/* Action Controls & PDF Link */}
        <div className="flex flex-wrap items-center gap-3">
          {/* OFFICIAL SBT PDF LINK */}
          <a
            href="https://drive.google.com/file/d/1Ub2OI3PT572qsLaDyYu98uLA2PiYH7I4/view?usp=sharing"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 via-emerald-400 to-teal-500 text-slate-950 font-bold text-xs font-mono-code hover:brightness-110 shadow-lg shadow-teal-500/25 transition cursor-pointer border border-teal-300/40"
            title="Open the official SBT PDF on Google Drive"
          >
            <FileText className="w-4 h-4 text-slate-950" />
            <span>Open Official SBT PDF</span>
            <span className="sr-only">Official SBT PDF hosted on Google Drive</span>
            <ExternalLink className="w-3.5 h-3.5 text-slate-950" />
          </a>

          {/* Fullscreen / Minimize Toggle */}
          <button
            type="button"
            onClick={() => setIsLightboxOpen(!isLightboxOpen)}
            className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-mono-code transition cursor-pointer"
            title={isLightboxOpen ? 'Restore view' : 'Maximize hub to fullscreen'}
          >
            {isLightboxOpen ? (
              <>
                <Minimize2 className="w-4 h-4 text-cyan-400" />
                <span className="hidden sm:inline">RESTORE</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-4 h-4 text-teal-400" />
                <span className="hidden sm:inline">FULLSCREEN</span>
              </>
            )}
          </button>

          {/* Progress Tracker Pill */}
          <div className="flex items-center gap-3 bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-2">
            <div className="text-right font-mono-code">
              <div className="text-[10px] text-slate-500">AUTHORITATIVE MASTERY</div>
              <div className="text-xs font-bold text-teal-400">
                {studiedModels.length} / {AUTHORITATIVE_SBT_MODELS.length} Models Verified
              </div>
            </div>
            <div className="w-10 h-10 rounded-full border-2 border-teal-500/30 flex items-center justify-center font-mono-code text-xs font-bold text-slate-200">
              {masteryPercent}%
            </div>
          </div>
        </div>
      </div>

      {/* MANDATORY SBT REFERENCE DISCLAIMER */}
      <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/30 text-cyan-200 text-xs leading-relaxed flex items-start gap-3 shadow-md">
        <AlertTriangle className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-mono-code text-[11px] leading-relaxed">
            <strong className="text-amber-300 font-bold">SBT Reference Disclaimer: </strong>
            The graphical representation provided in the Command Center is for convenient reference. If there is any issue, difference, missing information, or display problem with the graphical representation, please click the official SBT PDF link above to open the complete reference material on Google Drive.
          </p>
        </div>
      </div>

      {/* Primary Navigation Hierarchy */}
      <div className="bg-slate-950/95 border border-slate-800 rounded-xl p-1.5 flex items-center gap-1 overflow-x-auto no-scrollbar text-xs font-mono-code">
        <button
          type="button"
          onClick={() => {
            setActiveView('ALL_MODELS');
            setActiveVariationId(undefined);
          }}
          className={`px-3 py-2 rounded-lg font-bold transition shrink-0 cursor-pointer ${
            activeView === 'ALL_MODELS'
              ? 'bg-teal-500/20 text-teal-300 border border-teal-500/40'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
          }`}
        >
          All Models
        </button>

        {AUTHORITATIVE_SBT_MODELS.map((m) => {
          const isSelected = activeView === m.id;
          const isStudied = studiedModels.includes(m.id);

          return (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setActiveView(m.id as SbtHubView);
                setActiveVariationId(m.variations ? m.variations[0].id : undefined);
              }}
              className={`px-3 py-2 rounded-lg font-bold transition shrink-0 cursor-pointer flex items-center gap-1.5 ${
                isSelected
                  ? 'bg-teal-500/20 text-teal-300 border border-teal-500/40'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <span>Model {m.modelNumber}</span>
              {isStudied && <span className="w-1.5 h-1.5 rounded-full bg-teal-400" />}
            </button>
          );
        })}

        <div className="w-px h-5 bg-slate-800 mx-1 shrink-0" />

        <button
          type="button"
          onClick={() => setActiveView('SBT_QA')}
          className={`px-3.5 py-2 rounded-lg font-bold transition shrink-0 cursor-pointer flex items-center gap-1.5 ${
            activeView === 'SBT_QA'
              ? 'bg-blue-500/20 text-amber-300 border border-blue-500/40'
              : 'text-cyan-400/80 hover:text-amber-300 hover:bg-slate-800/60'
          }`}
        >
          <HelpCircle className="w-3.5 h-3.5" />
          <span>SBT Q&A</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveView('SBT_PROGRESS')}
          className={`px-3.5 py-2 rounded-lg font-bold transition shrink-0 cursor-pointer flex items-center gap-1.5 ${
            activeView === 'SBT_PROGRESS'
              ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
              : 'text-purple-400/80 hover:text-purple-300 hover:bg-slate-800/60'
          }`}
        >
          <Award className="w-3.5 h-3.5" />
          <span>SBT Progress</span>
        </button>

        <div className="w-px h-5 bg-slate-800 mx-1 shrink-0" />

        <button
          type="button"
          onClick={() => setIsSbtBotModalOpen(true)}
          className="px-3.5 py-2 rounded-lg font-bold transition shrink-0 cursor-pointer flex items-center gap-1.5 bg-gradient-to-r from-amber-500/20 via-yellow-500/15 to-amber-500/20 text-amber-300 border border-amber-500/40 hover:border-amber-400 hover:text-white shadow-sm shadow-amber-500/20"
        >
          <Bot className="w-3.5 h-3.5 animate-pulse text-amber-400" />
          <span>SBT Bot 2027</span>
          <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-black">NEW YEAR</span>
        </button>
      </div>

      {/* VIEW 1: ALL MODELS (Catalog Overview) */}
      {activeView === 'ALL_MODELS' && (
        <div className="space-y-6">
          {/* Official New Year 2027 SBT Bot Launch Banner */}
          <div
            onClick={() => setIsSbtBotModalOpen(true)}
            className="p-[1.5px] rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-cyan-400 shadow-xl shadow-amber-500/15 hover:shadow-amber-500/30 transition-all cursor-pointer group"
          >
            <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 border border-amber-500/30 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-500/20 via-yellow-500/10 to-cyan-500/20 border border-amber-400/50 flex items-center justify-center shrink-0 text-amber-300 shadow-md shadow-amber-500/20 group-hover:scale-105 transition">
                  <Bot className="w-6 h-6 animate-pulse" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="text-[9px] font-mono-code font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-gradient-to-r from-amber-400 to-yellow-400 text-slate-950 shadow-xs">
                      SBT BOT COMING SOON
                    </span>
                    <span className="text-[10px] font-mono-code text-amber-300 font-bold uppercase tracking-wide">
                      LAUNCHING FOR NEW YEAR 2027 • WORLD'S #1
                    </span>
                  </div>
                  <h3 className="text-sm sm:text-base font-military font-bold text-white uppercase tracking-wider group-hover:text-amber-200 transition">
                    Autonomous Institutional SBT Execution Engine — All 10 Models Automated
                  </h3>
                  <p className="text-xs text-slate-400 font-mono-code mt-0.5 hidden sm:block">
                    Zero emotion • Sub-14ms latency • Prop firm drawdown armor • Pre-register for exclusive VIP beta.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-military font-bold text-xs uppercase shadow-md shadow-amber-500/25 group-hover:from-amber-400 group-hover:to-yellow-300 transition flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>PREVIEW SHOWCASE ❯</span>
                </span>
              </div>
            </div>
          </div>
          {/* Filter and Search Bar */}
          <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3 text-xs font-mono-code">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search models by name, rule, or mechanism (e.g., FVG, Turtle Soup, IDM)..."
                className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 placeholder-slate-500 focus:outline-none focus:border-teal-500 text-xs"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-slate-400 text-xs">Category:</span>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs font-mono-code text-slate-300 focus:outline-none focus:border-teal-500"
              >
                <option value="ALL">All Categories</option>
                <option value="CONTINUATION">Continuation Models</option>
                <option value="REVERSAL">Reversal Models</option>
                <option value="LIQUIDITY_ENGINEERING">Liquidity Engineering</option>
                <option value="TURTLE_SOUP">Turtle Soup</option>
              </select>
            </div>
          </div>

          {/* Model Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredModels.map((m) => {
              const isStudied = studiedModels.includes(m.id);

              return (
                <div
                  key={m.id}
                  onClick={() => {
                    setActiveView(m.id as SbtHubView);
                    setActiveVariationId(m.variations ? m.variations[0].id : undefined);
                  }}
                  className="bg-slate-950/80 hover:bg-slate-950 border border-slate-800 hover:border-teal-500/50 rounded-xl p-4 sm:p-5 transition cursor-pointer flex flex-col justify-between shadow-sm group space-y-4"
                >
                  <div className="space-y-3">
                    {/* Card Badges */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-teal-500/10 text-teal-400 border border-teal-500/30 text-[10px] font-mono-code font-bold">
                          PDF Page {m.sourcePage}
                        </span>
                        <span className="text-slate-500 font-mono-code text-[10px]">
                          {m.sourceDiagramVersion}
                        </span>
                      </div>
                      {isStudied && (
                        <span className="flex items-center gap-1 text-[10px] font-mono-code text-teal-400 font-bold bg-teal-500/10 px-2 py-0.5 rounded border border-teal-500/30">
                          <CheckCircle2 className="w-3 h-3" />
                          VERIFIED
                        </span>
                      )}
                    </div>

                    {/* Title */}
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-military font-bold text-slate-100 group-hover:text-teal-300 transition leading-snug">
                          {m.title}
                        </h3>
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-400/15 text-amber-200 border border-amber-400/40 text-[10px] font-mono-code font-extrabold tracking-wide">
                          {SBT_KEY_CONCEPTS[m.modelNumber]}
                        </span>
                      </div>
                      <p className="text-xs font-mono-code text-slate-400 line-clamp-2 mt-1">
                        {m.subtitle}
                      </p>
                    </div>

                    {/* PDF-exact model artwork thumbnail */}
                    <div className="w-full h-36 rounded-lg border border-slate-800 bg-[#070B14] overflow-hidden flex items-center justify-center p-2 relative group-hover:border-teal-500/40 transition-colors">
                      <img
                        src={getSbtAssetPath(m.modelNumber)}
                        alt={`${m.title} PDF source diagram`}
                        className="block h-full w-full object-contain pointer-events-none"
                        draggable={false}
                      />
                      <div className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded bg-slate-950/90 border border-teal-500/40 text-[9px] font-mono-code text-teal-400 font-bold flex items-center gap-1 shadow-md">
                        <ImageIcon className="w-2.5 h-2.5 text-cyan-400" />
                        <span>PDF SOURCE ARTWORK</span>
                      </div>
                    </div>

                    {/* Rules Preview count */}
                    <div className="text-[11px] font-mono-code text-slate-400">
                      <strong>{m.rules.length}</strong> verbatim rules locked from source
                    </div>
                  </div>

                  {/* Open Model CTA */}
                  <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs font-mono-code text-teal-400 font-bold group-hover:translate-x-1 transition-transform">
                    <span>Inspect Model & Rules</span>
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW 2: INDIVIDUAL MODEL INSPECTION */}
      {activeModel && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Graphic Asset & Studio Viewer */}
          <div className="lg:col-span-7 space-y-4">
            {/* View Mode & Variation Bar */}
            <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
              {/* Variation Buttons (for models with 7A/7B, 8A/8B, 5 Single/MCOB, etc.) */}
              <div className="flex flex-wrap items-center gap-2">
                {activeModel.variations && activeModel.variations.length > 1 ? (
                  <>
                    <VariationSwitch
                      variations={activeModel.variations}
                      activeId={activeVariationId || activeModel.variations![0].id}
                      onSelect={setActiveVariationId}
                    />
                  </>
                ) : (
                  <span className="text-[11px] font-mono-code text-teal-400/90 font-bold px-1">
                    PRIMARY MODEL FORMATION
                  </span>
                )}
              </div>

              {/* Action Controls: Fullscreen Inspection */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsFullscreenModelOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-500/20 hover:bg-blue-500/30 text-amber-300 border border-blue-500/40 text-xs font-mono-code font-bold transition cursor-pointer shadow-sm"
                  title="Inspect this model in Full Screen with 3D Depth"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-cyan-400" />
                  <span>FULLSCREEN VIEW</span>
                </button>
              </div>
            </div>

            {/* Authoritative 3D Graphical Vector Chart (with picture layer integrated inside vector) */}
            <SbtDeterministicChart
              model={activeModel}
              selectedVariationId={activeVariationId}
              onToggleFullscreen={() => setIsFullscreenModelOpen(true)}
            />

            {/* Execution Criteria Quick Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono-code">
              <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-teal-400 font-bold">
                  <Target className="w-3.5 h-3.5" />
                  <span>ENTRY CONDITION</span>
                </div>
                <p className="text-slate-300 text-[11px] leading-relaxed">
                  {activeModel.entryCondition}
                </p>
              </div>

              <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-red-400 font-bold">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>INVALIDATION</span>
                </div>
                <p className="text-slate-300 text-[11px] leading-relaxed">
                  {activeModel.invalidationCondition}
                </p>
              </div>

              <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-cyan-400 font-bold">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>TARGET CRITERIA</span>
                </div>
                <p className="text-slate-300 text-[11px] leading-relaxed">
                  {activeModel.targetCondition}
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Verbatim PDF Rules & Execution Actions */}
          <div className="lg:col-span-5 space-y-4">
            {/* Model Card Detail */}
            <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-teal-500/15 text-teal-300 border border-teal-500/30 text-[10px] font-mono-code font-bold">
                      MODEL {activeModel.modelNumber}
                    </span>
                    <span className="text-slate-400 font-mono-code text-[11px]">
                      PDF Page {activeModel.sourcePage}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap mt-1">
                    <h2 className="text-lg font-military font-bold text-slate-100">
                      {activeModel.title}
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-400/15 text-amber-200 border border-amber-400/40 text-[10px] font-mono-code font-extrabold tracking-wide">
                      {SBT_KEY_CONCEPTS[activeModel.modelNumber]}
                    </span>
                  </div>
                  <p className="text-xs font-mono-code text-slate-400 mt-0.5">
                    {activeModel.subtitle}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[9px] font-mono-code">
                    <span className="px-2 py-0.5 rounded border border-teal-500/20 bg-teal-500/5 text-teal-300">
                      SOURCE: PDF PAGE {activeModel.sourcePage}
                    </span>
                    {SBT_SOURCE_TIMEFRAMES[activeModel.modelNumber] && (
                      <span className="px-2 py-0.5 rounded border border-cyan-500/20 bg-cyan-500/5 text-cyan-300">
                        TF: {SBT_SOURCE_TIMEFRAMES[activeModel.modelNumber]}
                      </span>
                    )}
                  </div>
                </div>

                {/* Mark as Studied Button */}
                <button
                  type="button"
                  onClick={() => toggleModelStudied(activeModel.id)}
                  className={`p-2 rounded-lg border transition cursor-pointer shrink-0 ${
                    studiedModels.includes(activeModel.id)
                      ? 'bg-teal-500/20 text-teal-300 border-teal-500/40'
                      : 'bg-slate-950 text-slate-500 border-slate-800 hover:text-slate-300'
                  }`}
                  title={
                    studiedModels.includes(activeModel.id)
                      ? 'Model marked as verified'
                      : 'Mark model as verified'
                  }
                >
                  <CheckCircle2 className="w-5 h-5" />
                </button>
              </div>

              {/* Verbatim Rules Locked from Source */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-mono-code text-slate-400">
                  <span className="font-bold text-slate-300 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-teal-400" />
                    VERBATIM PDF RULES (RULE LOCK)
                  </span>
                  <span className="text-[10px] text-teal-400">AUTHORITATIVE</span>
                </div>

                <div className="bg-slate-950 rounded-xl p-4 border border-slate-800/80 space-y-2.5">
                  {activeModel.rules.map((rule, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-2.5 text-xs font-mono-code text-slate-200 leading-relaxed"
                    >
                      <span className="w-4 h-4 rounded-full bg-slate-800 text-teal-400 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span>{rule.replace(/^\d+\.\s*/, '')}</span>
                    </div>
                  ))}
                  {activeModel.variations && activeModel.variations.every((v) => /BULLISH|BEARISH/.test(v.id)) && (
                    <div className="mt-1 rounded-lg border border-teal-500/30 bg-teal-500/10 px-3 py-2 text-[11px] text-teal-200 leading-relaxed">
                      These rules apply to both the <b className="text-emerald-300">Bullish</b> and the <b className="text-rose-300">Bearish</b> setup. {SBT_MIRROR_NOTE[activeModel.modelNumber] || 'For the bearish setup, mirror every rule: the BOS breaks downward and you Sell at the next open.'}
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-code">
                <button
                  type="button"
                  onClick={() => setActiveView('SBT_QA')}
                  className="px-4 py-2 rounded-lg bg-blue-500/20 hover:bg-blue-500/30 border border-blue-500/40 text-amber-300 font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Test Knowledge on this Model</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleModelStudied(activeModel.id)}
                  className={`px-4 py-2 rounded-lg font-bold flex items-center gap-1.5 transition cursor-pointer border ${
                    studiedModels.includes(activeModel.id)
                      ? 'bg-teal-500/20 text-teal-300 border-teal-500/40'
                      : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {studiedModels.includes(activeModel.id) ? 'Verified' : 'Mark as Studied'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: SBT Q&A / KNOWLEDGE ENGINE */}
      {activeView === 'SBT_QA' && (
        <div className="space-y-4">
          <SbtQuizEngine />
        </div>
      )}

      {/* VIEW 4: SBT PROGRESS TRACKER */}
      {activeView === 'SBT_PROGRESS' && (
        <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <h2 className="text-xl font-military font-bold text-slate-100">
                SBT AUTHORITATIVE MASTERY RECORD
              </h2>
              <p className="text-xs font-mono-code text-slate-400 mt-0.5">
                Full-spectrum audit of your comprehension against the verified 12-page PDF
              </p>
            </div>
            <div className="text-right font-mono-code">
              <span className="text-2xl font-bold text-teal-400">{masteryPercent}%</span>
              <span className="text-xs text-slate-500 block">Overall Mastery</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {AUTHORITATIVE_SBT_MODELS.map((m) => {
              const isStudied = studiedModels.includes(m.id);
              return (
                <div
                  key={m.id}
                  onClick={() => setActiveView(m.id as SbtHubView)}
                  className={`p-4 rounded-xl border transition cursor-pointer flex flex-col justify-between space-y-2 ${
                    isStudied
                      ? 'bg-teal-500/10 border-teal-500/40 text-teal-200'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold">Model {m.modelNumber}</span>
                    {isStudied ? (
                      <CheckCircle2 className="w-4 h-4 text-teal-400" />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-slate-700" />
                    )}
                  </div>
                  <div className="text-[11px] font-mono line-clamp-2">{m.title}</div>
                  <span className="text-[10px] font-mono text-slate-500">
                    PDF Page {m.sourcePage}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* FULLSCREEN MODEL VIEWER (WITH MINIMIZE) */}
      {activeModel && (
        <FullscreenViewer
          isOpen={isFullscreenModelOpen}
          onClose={() => setIsFullscreenModelOpen(false)}
          title={`SBT MODEL 0${activeModel.modelNumber}${SBT_KEY_CONCEPTS[activeModel.modelNumber] && activeModel.modelNumber <= 5 ? ` · ${SBT_KEY_CONCEPTS[activeModel.modelNumber]}` : ''}: ${activeModel.title}`}
          categoryBadge="03. SBT MODELS"
          subtitle={`${activeModel.subtitle} • Source Diagram Page ${activeModel.sourcePage}`}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* 3D Graphical Representation Chart */}
            <div className="lg:col-span-7 bg-slate-950/60 border border-slate-800 rounded-2xl p-4 sm:p-6 shadow-2xl">
              {activeModel.variations && activeModel.variations.length > 1 && (
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <VariationSwitch
                    variations={activeModel.variations}
                    activeId={activeVariationId || activeModel.variations[0].id}
                    onSelect={setActiveVariationId}
                  />
                </div>
              )}
              <SbtDeterministicChart
                model={activeModel}
                selectedVariationId={activeVariationId}
              />
            </div>

            {/* Verbatim Rules and Execution Matrix */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-5 space-y-4">
                <div className="flex items-center gap-2 text-teal-400 font-military font-bold text-sm tracking-wide">
                  <FileText className="w-4 h-4" />
                  <span>AUTHORITATIVE SOURCE RULES (LOCKED)</span>
                </div>
                <div className="space-y-2.5">
                  {activeModel.rules.map((rule, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-slate-950/70 border border-slate-800/80 flex items-start gap-3 text-xs font-mono-code"
                    >
                      <span className="w-5 h-5 rounded-full bg-teal-500/10 text-teal-400 border border-teal-500/30 flex items-center justify-center font-bold shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <p className="text-slate-200 leading-relaxed">{rule}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center gap-2 text-emerald-400 font-military font-bold text-sm">
                    <Target className="w-4 h-4" />
                    <span>ENTRY PROTOCOL</span>
                  </div>
                  <p className="text-xs font-mono-code text-slate-300 leading-relaxed bg-slate-950/60 p-3.5 rounded-xl border border-slate-800/70">
                    {activeModel.entryCondition}
                  </p>
                </div>

                <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center gap-2 text-rose-400 font-military font-bold text-sm">
                    <AlertTriangle className="w-4 h-4" />
                    <span>INVALIDATION GATES</span>
                  </div>
                  <p className="text-xs font-mono-code text-slate-300 leading-relaxed bg-slate-950/60 p-3.5 rounded-xl border border-slate-800/70">
                    {activeModel.invalidationCondition}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </FullscreenViewer>
      )}

      {/* LIGHTBOX MODAL FOR FULL-RESOLUTION INSPECTION */}
      {isLightboxOpen && activeModel && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-4 sm:p-6 animate-fadeIn">
          {/* Top Bar */}
          <div className="w-full max-w-5xl flex items-center justify-between pb-3 text-slate-200 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-teal-500/20 text-teal-300 font-mono-code text-xs font-bold border border-teal-500/30">
                MODEL {activeModel.modelNumber}
              </span>
              <h3 className="font-military font-bold text-base sm:text-lg text-slate-100">
                {activeModel.title}
              </h3>
              <span className="text-xs font-mono-code text-slate-400 hidden sm:inline">
                (PDF Source Page {activeModel.sourcePage})
              </span>
            </div>

            <div className="flex items-center gap-2">
              <a
                href={getSbtAssetPath(activeModel.modelNumber, activeVariationId)}
                download={getSbtDownloadName(activeModel.modelNumber, activeVariationId)}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-500/20 text-teal-300 border border-teal-500/40 text-xs font-mono-code font-bold hover:bg-teal-500/30 transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>SAVE PNG</span>
              </a>
              <button
                type="button"
                onClick={() => setIsLightboxOpen(false)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition cursor-pointer"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Full size image canvas */}
          <div className="w-full max-w-5xl flex-1 flex items-center justify-center overflow-auto p-4">
            <img
              src={getSbtAssetPath(activeModel.modelNumber, activeVariationId)}
              alt={activeModel.title}
              className="max-w-full max-h-[80vh] object-contain rounded-xl border border-slate-800 shadow-2xl bg-[#090D18]"
            />
          </div>

          {/* Hint */}
          <div className="text-center text-xs font-mono-code text-slate-400 pt-2">
            Click anywhere outside or press Close to return to the model inspection workspace
          </div>
        </div>
      )}

      {/* SBT Bot New Year 2027 Worldwide Launch Showcase Modal */}
      <SbtBotShowcaseModal
        isOpen={isSbtBotModalOpen}
        onClose={() => setIsSbtBotModalOpen(false)}
      />
    </div>
  );
};
