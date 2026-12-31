import React, { useState, useEffect, lazy, Suspense } from 'react';
const CotReportModule=lazy(()=>import('./cot/CotReportModule').then(m=>({default:m.CotReportModule})));
const SentimentBoard=lazy(()=>import('./fundamentalAnalysis/SentimentBoard').then(m=>({default:m.SentimentBoard})));
import { ShieldAlert, Activity, Layers, Gauge, Orbit, FlaskConical, Radar } from 'lucide-react';
const ScenarioLab=lazy(()=>import('./ScenarioLab'));
const FinancialUniverse=lazy(()=>import('./FinancialUniverse').then(m=>({default:m.FinancialUniverse})));
import { CategoryBriefButton } from './shell/CategoryBrief';
import { onTool, takeTool } from '../utils/openTool';
import { FundamentalAnalysisView } from './fundamentalAnalysis/FundamentalAnalysisView';

export type FundamentalDashboardTab = 'EXPLORER' | 'ANALYSIS' | 'SEVERITY_REPORT' | 'SENTIMENT' | 'GEX' | 'UNIVERSE' | 'SCENARIO' | 'INDIA' | 'GUIDE' | 'JOBS';
type FiTab = FundamentalDashboardTab;
const GeneratedMarkets=lazy(()=>import('./fundamentalAnalysis/GeneratedMarkets'));
const GexRadar = lazy(() => import('./gex/GexRadar'));
export const FI_TAB_KEY = 'ppfx:fi-tab';

const SECTIONS: Array<{ id: FiTab; title: string; caption: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'ANALYSIS', title: 'Fundamentals', caption: 'Bullish / bearish scores for every market', icon: Gauge },
  { id: 'SEVERITY_REPORT', title: 'CFTC COT Report', caption: 'COT positioning only — not the full picture', icon: ShieldAlert },
  { id: 'SENTIMENT', title: 'Sentiment', caption: 'Where the retail crowd is positioned', icon: Activity },
  { id: 'GEX', title: 'GEX Radar', caption: 'Options dealer gamma: flip, walls, regime', icon: Radar },
  { id: 'UNIVERSE', title: 'Financial Universe', caption: 'Explore assets by market', icon: Orbit },
  { id: 'SCENARIO', title: 'Scenario Lab', caption: '8 currencies · Rates & yields', icon: FlaskConical },
  { id:'EXPLORER', title:'Market Explorer', caption:'Automatic groups by sector, region and driver', icon: Layers },
];
const VIEWS = SECTIONS.map((x) => x.id);
/** Tabs inside "Fundamentals" that search and the Brief can open directly. */
const INSIDE = ['RANKINGS', 'PAIRS', 'PICKS', 'INDIA', 'PKNEWS', 'CORRELATIONS', 'JOBS'];
const openInside = (tab: string) => { try { sessionStorage.setItem('ppfx:fa-subtab', tab); } catch { /* storage blocked */ } window.dispatchEvent(new CustomEvent('ppfx:fa-subtab', { detail: { tab } })); };
const readStart = (): FiTab => { const asked = takeTool('FUNDAMENTAL_INDICATORS', [...VIEWS, ...INSIDE]); if (asked && INSIDE.includes(asked)) { openInside(asked); return 'ANALYSIS'; } if (asked) return asked as FiTab; try { const v = sessionStorage.getItem(FI_TAB_KEY); if (v) { sessionStorage.removeItem(FI_TAB_KEY); if (SECTIONS.some((x) => x.id === v)) return v as FiTab; } } catch { /* ignore */ } return 'ANALYSIS'; };

export interface FundamentalIndicatorsProps {
  currentUser?: any;
  isDemoMode?: boolean;
  onOpenSubscription?: () => void;
}

export const FundamentalIndicators: React.FC<FundamentalIndicatorsProps> = () => {
  const [activeTab, setActiveTab] = useState<FiTab>(readStart);

  useEffect(() => onTool('FUNDAMENTAL_INDICATORS', [...VIEWS, ...INSIDE], (v) => { if (INSIDE.includes(v)) { openInside(v); setActiveTab('ANALYSIS'); } else setActiveTab(v as FiTab); }), []);
  // External tab navigation listener (e.g. from PreTradePlan or Dashboard shortcuts)
  useEffect(() => {
    const handleOpenTabEvent = (e: any) => {
      const targetTab = e?.detail?.tab;
      if (targetTab === 'ANALYSIS' || targetTab === 'FUNDAMENTAL_ANALYSIS') {
        setActiveTab('ANALYSIS');
      } else if (targetTab === 'COT_REPORT' || targetTab === 'SEVERITY_REPORT') {
        setActiveTab('SEVERITY_REPORT');
      } else if (targetTab === 'MARKET_SENTIMENT' || targetTab === 'SENTIMENT') {
        setActiveTab('SENTIMENT');
      } else if (targetTab === 'GEX') {
        setActiveTab('GEX');
      } else if (targetTab === 'UNIVERSE') {
        setActiveTab('UNIVERSE');
      } else if (targetTab === 'SCENARIO') {
        setActiveTab('SCENARIO');
      } else if (targetTab === 'INDIA' || targetTab === 'JOBS') {
        setActiveTab('ANALYSIS'); setTimeout(() => window.dispatchEvent(new CustomEvent('ppfx:fa-subtab', { detail: { tab: targetTab } })), 50);
      } else if (targetTab === 'GUIDE') {
        setActiveTab('GEX');
      }
    };

    window.addEventListener('primepipfx_open_fundamental_tab', handleOpenTabEvent);
    return () => {
      window.removeEventListener('primepipfx_open_fundamental_tab', handleOpenTabEvent);
    };
  }, []);

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 pb-12 animate-in fade-in duration-200">
      {/* The title and the Brief of the whole category stand in the top bar; here are its views. */}
      <div className="space-y-3">
        <div role="tablist" aria-label="Fundamentals sections" className="pp-tabs">
          {SECTIONS.map((t) => { const Icon = t.icon; return (
            <button key={t.id} type="button" role="tab" aria-selected={activeTab === t.id} data-testid={`fi-tab-${t.id}`} title={t.caption} onClick={() => setActiveTab(t.id)}><Icon className="h-4 w-4" />{t.title}</button>
          ); })}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5"><p className="text-sm text-slate-300">{SECTIONS.find((x) => x.id === activeTab)?.caption}</p><CategoryBriefButton id={`FUNDAMENTAL_INDICATORS/${activeTab}`} label={`Brief: ${SECTIONS.find((x) => x.id === activeTab)?.title}`} /></div>
      </div>

      <Suspense fallback={<p role="status">Opening market view…</p>}>
      {activeTab==='EXPLORER'&&<GeneratedMarkets/>}
      <div>
        {activeTab === 'ANALYSIS' && (
          <div className="animate-in fade-in duration-200">
            <FundamentalAnalysisView />
          </div>
        )}

        {activeTab === 'SEVERITY_REPORT' && (
          <div className="animate-in fade-in duration-200">
            <CotReportModule onOpenAnalysis={() => setActiveTab('ANALYSIS')} />
          </div>
        )}

        {activeTab === 'SENTIMENT' && (
          <div className="animate-in fade-in duration-200">
            <SentimentBoard />
          </div>
        )}

        {activeTab === 'GEX' && (
          <div className="animate-in fade-in duration-200">
            <Suspense fallback={<div className="h-64 rounded-3xl border border-slate-800 bg-slate-900/40 animate-pulse" />}><GexRadar /></Suspense>
          </div>
        )}

        {activeTab === 'UNIVERSE' && (
          <div className="animate-in fade-in duration-200">
            <FinancialUniverse onNavigate={() => setActiveTab('ANALYSIS')} />
          </div>
        )}

        {activeTab === 'SCENARIO' && (
          <div className="animate-in fade-in duration-200">
            <Suspense fallback={<p role="status">Opening Scenario Lab…</p>}><ScenarioLab /></Suspense>
          </div>
        )}

      </div>
      </Suspense>
    </div>
  );
};
