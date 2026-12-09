import React, { useState, useEffect } from 'react';
import {
  FlaskConical,
  Plus,
  TrendingUp,
  Target,
  BarChart3,
  Calendar,
  CheckCircle2,
  Trash2,
  Edit2,
  HelpCircle,
  Clock,
  ShieldCheck,
  Percent,
  Layers,
  Sparkles,
  Zap,
  BookOpen,
  ExternalLink,
  Download,
  FileText,
  Image as ImageIcon,
} from 'lucide-react';
import jsPDF from 'jspdf';
import { BacktestSession, AccountSettings } from '../types';
import { getKarachiDate, getKarachiTime, getKarachiTime12 } from '../utils/time';
import { formatCurrency } from '../utils/currencyFormatter';
import { SBT_MODELS, SbtModel } from '../data/sbtModelsData';
import { SbtModelDetailModal } from './sbt/SbtModelDetailModal';
import { getSbtThumbPath } from './sbt/SbtModelsHub';

interface BacktestingTrackerProps {
  account: AccountSettings | null;
  onBacktestTaskCompleted?: (count: number) => void;
  onAutoSaveNotify?: (timeStr: string) => void;
}

export const SBT_MODEL_CONCEPTS = [
  { number: 1, name: 'SBT Model 1 · D&S Lvl 2 (Lowest Bearish OB)', concept: 'Lowest Bearish OB', category: 'CONTINUATION' },
  { number: 2, name: 'SBT Model 2 · D&S Lvl 1 (Mitigation Block / Demand)', concept: 'Mitigation Block / Demand', category: 'CONTINUATION' },
  { number: 3, name: 'SBT Model 3 · FVG Lvl 1 (FVG)', concept: 'FVG', category: 'CONTINUATION' },
  { number: 4, name: 'SBT Model 4 · OB Lvl 2 (Order Block)', concept: 'Order Block', category: 'CONTINUATION' },
  { number: 5, name: 'SBT Model 5 · OB Lvl 1 (Order Block)', concept: 'Order Block at Level 1', category: 'CONTINUATION' },
  { number: 6, name: 'SBT Model 6 (Reversal Model)', concept: 'Reversal Model', category: 'REVERSAL' },
  { number: 7, name: 'SBT Model 7 · Lvl 2 (Engineered Liquidity / IDM)', concept: 'Engineered Liquidity / IDM', category: 'LIQUIDITY_ENGINEERING' },
  { number: 8, name: 'SBT Model 8 · Lvl 1 (IDM Sweep to BOS)', concept: 'IDM Sweep to BOS', category: 'LIQUIDITY_ENGINEERING' },
  { number: 9, name: 'SBT Model 9 · Lvl 2 (Turtle Soup - No IDM)', concept: 'Turtle Soup - No IDM', category: 'TURTLE_SOUP' },
  { number: 10, name: 'SBT Model 10 · Lvl 1 (Sweep below MB)', concept: 'Sweep below MB', category: 'TURTLE_SOUP' },
  { number: 11, name: 'SBT Model 11 · Deeper Model', concept: 'Deeper Model (Level 1 / Level 2, 8A / 8B)', category: 'LIQUIDITY_ENGINEERING' },
];

export const SPT_MODEL_CONCEPTS = SBT_MODEL_CONCEPTS;

const DEFAULT_STRATEGIES = [
  ...SBT_MODEL_CONCEPTS.map((m) => m.name),
  'Break & Retest Momentum',
  'Supply & Demand Imbalance',
];

const DEFAULT_PAIRS = ['XAUUSD', 'EURUSD', 'GBPUSD', 'NAS100', 'US30', 'BTCUSD', 'USOIL'];

const TIMEFRAMES = [
  'M1',
  'M5',
  'M15',
  'M30',
  'H1',
  'H4',
  'Daily',
  'Weekly',
  'Monthly',
  '3-Month',
  '6-Month',
  '12-Month',
];

const TIMEFRAME_LABELS: Record<string, string> = {
  M1: '1-Minute (M1)',
  M5: '5-Minute (M5)',
  M15: '15-Minute (M15)',
  M30: '30-Minute (M30)',
  H1: '1-Hour (H1)',
  H4: '4-Hour (H4)',
  D1: 'Daily',
  Daily: 'Daily (D1)',
  W1: 'Weekly',
  Weekly: 'Weekly',
  MN1: 'Monthly',
  Monthly: 'Monthly',
  '3M': '3-Month',
  '3-Month': '3-Month',
  '6M': '6-Month',
  '6-Month': '6-Month',
  '12M': '12-Month',
  '12-Month': '12-Month',
};

function getModelNumberFromStrategy(strategy: string): number | null {
  const match = strategy.match(/(?:S[PB]T\s*Model\s*\(?|Model\s+)(\d+)/i);
  if (match && match[1]) {
    const num = parseInt(match[1], 10);
    if (num >= 1 && num <= 10) return num;
  }
  return null;
}

function findSbtModel(strategyOrNumber: string | number): SbtModel | undefined {
  if (typeof strategyOrNumber === 'number') {
    return SBT_MODELS.find((m) => m.number === strategyOrNumber);
  }
  const num = getModelNumberFromStrategy(strategyOrNumber);
  if (num !== null) {
    return SBT_MODELS.find((m) => m.number === num);
  }
  return undefined;
}

export const BacktestingTracker: React.FC<BacktestingTrackerProps> = ({
  account,
  onBacktestTaskCompleted,
  onAutoSaveNotify,
}) => {
  const accountId = account?.id || 'default';
  const storageKey = `primepipfx_backtest_${accountId}`;

  const [sessions, setSessions] = useState<BacktestSession[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Error reading backtest sessions', e);
    }
    // Initial sample backtest session for realistic preview
    return [
      {
        id: 'bts-demo-1',
        accountId,
        date: getKarachiDate(),
        strategy: 'SBT Model 1 (Liquidity Sweep + MSS)',
        pair: 'XAUUSD',
        timeframe: 'M15',
        historicalPeriod: 'Jan 2024 - Mar 2024',
        tradesTested: 40,
        wins: 27,
        losses: 13,
        winRate: 67.5,
        averageRiskReward: 2.6,
        profitFactor: 2.1,
        notes: 'High win rate during London & NY overlaps. Avoid Asian session ranges.',
        timestamp: Date.now() - 86400000,
      },
    ];
  });

  const [selectedStrategyFilter, setSelectedStrategyFilter] = useState<string>('ALL');
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [inspectingModel, setInspectingModel] = useState<SbtModel | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form states
  const [formStrategy, setFormStrategy] = useState<string>(DEFAULT_STRATEGIES[0]);
  const [formCustomStrategy, setFormCustomStrategy] = useState<string>('');
  const [formPair, setFormPair] = useState<string>('XAUUSD');
  const [formCustomPair, setFormCustomPair] = useState<string>('');
  const [formTimeframe, setFormTimeframe] = useState<string>('M15');
  const [formTestType, setFormTestType] = useState<'BACKTEST' | 'FORWARD_TEST'>('BACKTEST');
  const [formHistoricalPeriod, setFormHistoricalPeriod] = useState<string>('Jan 2024 - Mar 2024');
  const [formTradesTested, setFormTradesTested] = useState<number>(20);
  const [formWins, setFormWins] = useState<number>(13);
  const [formLosses, setFormLosses] = useState<number>(7);
  const [formAvgRR, setFormAvgRR] = useState<number>(2.5);
  const [formNotes, setFormNotes] = useState<string>('');

  // Persist backtest data locally
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(sessions));
      const savedTime = getKarachiTime12();
      onAutoSaveNotify?.(`${savedTime} PKT`);
    } catch (e) {
      console.warn('Failed saving backtest sessions', e);
    }
  }, [sessions, storageKey, onAutoSaveNotify]);

  // Derived metrics
  const totalTradesTested = sessions.reduce((acc, s) => acc + (s.tradesTested || 0), 0);
  const totalWins = sessions.reduce((acc, s) => acc + (s.wins || 0), 0);
  const totalLosses = sessions.reduce((acc, s) => acc + (s.losses || 0), 0);
  const overallWinRate = totalTradesTested > 0 ? Number(((totalWins / totalTradesTested) * 100).toFixed(1)) : 0;
  const overallAvgRR = sessions.length > 0
    ? Number((sessions.reduce((acc, s) => acc + (s.averageRiskReward || 0), 0) / sessions.length).toFixed(2))
    : 0;

  // Filtered sessions
  const filteredSessions = sessions.filter((s) => {
    if (selectedStrategyFilter === 'ALL') return true;
    return s.strategy.toLowerCase().includes(selectedStrategyFilter.toLowerCase());
  });

  const handleOpenAddModal = () => {
    setEditingSessionId(null);
    setFormStrategy(DEFAULT_STRATEGIES[0]);
    setFormCustomStrategy('');
    setFormPair('XAUUSD');
    setFormCustomPair('');
    setFormTimeframe('M15');
    setFormTestType('BACKTEST');
    setFormHistoricalPeriod('Last 3 Months');
    setFormTradesTested(20);
    setFormWins(13);
    setFormLosses(7);
    setFormAvgRR(2.5);
    setFormNotes('');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (session: BacktestSession) => {
    setEditingSessionId(session.id);
    if (DEFAULT_STRATEGIES.includes(session.strategy)) {
      setFormStrategy(session.strategy);
      setFormCustomStrategy('');
    } else {
      setFormStrategy('CUSTOM');
      setFormCustomStrategy(session.strategy);
    }

    if (DEFAULT_PAIRS.includes(session.pair)) {
      setFormPair(session.pair);
      setFormCustomPair('');
    } else {
      setFormPair('CUSTOM');
      setFormCustomPair(session.pair);
    }

    setFormTimeframe(session.timeframe);
    setFormTestType(session.testType || 'BACKTEST');
    setFormHistoricalPeriod(session.historicalPeriod);
    setFormTradesTested(session.tradesTested);
    setFormWins(session.wins);
    setFormLosses(session.losses);
    setFormAvgRR(session.averageRiskReward);
    setFormNotes(session.notes || '');
    setIsModalOpen(true);
  };

  const handleSaveSession = (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveStrategy = formStrategy === 'CUSTOM' ? formCustomStrategy.trim() || 'Custom Strategy' : formStrategy;
    const effectivePair = formPair === 'CUSTOM' ? formCustomPair.trim().toUpperCase() || 'XAUUSD' : formPair;
    const totalTested = Math.max(1, formTradesTested);
    const winsCount = Math.max(0, formWins);
    const lossesCount = Math.max(0, formLosses);
    const computedWinRate = totalTested > 0 ? Number(((winsCount / totalTested) * 100).toFixed(1)) : 0;

    if (editingSessionId) {
      setSessions((prev) =>
        prev.map((s) =>
          s.id === editingSessionId
            ? {
                ...s,
                strategy: effectiveStrategy,
                pair: effectivePair,
                timeframe: formTimeframe,
                testType: formTestType,
                historicalPeriod: formHistoricalPeriod.trim() || 'Historical',
                tradesTested: totalTested,
                wins: winsCount,
                losses: lossesCount,
                winRate: computedWinRate,
                averageRiskReward: Number(formAvgRR.toFixed(2)),
                notes: formNotes.trim() || undefined,
              }
            : s
        )
      );
    } else {
      const newSession: BacktestSession = {
        id: `bts-${Date.now()}`,
        accountId,
        date: getKarachiDate(),
        strategy: effectiveStrategy,
        pair: effectivePair,
        timeframe: formTimeframe,
        testType: formTestType,
        historicalPeriod: formHistoricalPeriod.trim() || 'Historical',
        tradesTested: totalTested,
        wins: winsCount,
        losses: lossesCount,
        winRate: computedWinRate,
        averageRiskReward: Number(formAvgRR.toFixed(2)),
        notes: formNotes.trim() || undefined,
        timestamp: Date.now(),
      };
      setSessions((prev) => [newSession, ...prev]);
    }

    // Trigger daily task progress
    onBacktestTaskCompleted?.(totalTested);

    setIsModalOpen(false);
  };

  const handleDeleteSession = (id: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== id));
    setConfirmDeleteId(null);
    onAutoSaveNotify?.('Session deleted');
  };

  // Quick action: log today's 10 backtesting trades
  const handleQuickLog10 = () => {
    const newSession: BacktestSession = {
      id: `bts-${Date.now()}`,
      accountId,
      date: getKarachiDate(),
      strategy: 'SBT Model 1 (Liquidity Sweep + MSS)',
      pair: 'XAUUSD',
      timeframe: 'M15',
      historicalPeriod: 'Recent Historical Data',
      tradesTested: 10,
      wins: 7,
      losses: 3,
      winRate: 70.0,
      averageRiskReward: 2.5,
      notes: "Daily Habit Task: 10 SBT Model 1 backtest trades logged.",
      timestamp: Date.now(),
    };
    setSessions((prev) => [newSession, ...prev]);
    onBacktestTaskCompleted?.(10);
  };

  const handleDownloadPdf = (session: BacktestSession) => {
    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      // Background
      doc.setFillColor(11, 15, 25);
      doc.rect(0, 0, 210, 297, 'F');

      // Header band
      doc.setFillColor(15, 23, 42);
      doc.rect(10, 10, 190, 32, 'F');
      doc.setDrawColor(56, 189, 248);
      doc.setLineWidth(0.5);
      doc.rect(10, 10, 190, 32, 'D');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(0, 240, 255);
      doc.text('PRIME PIP FX — BACKTEST RECORD AUDIT', 15, 22);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(148, 163, 184);
      doc.text(`Official Backtest Session Audit Record • Generated: ${getKarachiDate()} ${getKarachiTime()} PKT`, 15, 30);
      doc.text(`Model: ${session.strategy} | Instrument: ${session.pair} | Test Type: ${session.testType}`, 15, 36);

      // Performance Summary Card
      doc.setFillColor(15, 23, 42);
      doc.rect(10, 48, 190, 48, 'F');
      doc.setDrawColor(51, 65, 85);
      doc.rect(10, 48, 190, 48, 'D');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(245, 158, 11);
      doc.text('EXECUTION METRICS & OUTCOME SUMMARY', 15, 57);

      doc.setFontSize(10);
      doc.setTextColor(226, 232, 240);
      doc.text(`Total Sample Size: ${session.tradesTested} Trades Tested`, 15, 68);
      doc.text(`Total Wins (TP Hit): ${session.wins}`, 15, 76);
      doc.text(`Total Losses (SL Hit): ${session.losses}`, 15, 84);

      doc.setTextColor(56, 189, 248);
      doc.text(`Calculated Win Rate: ${session.winRate}%`, 110, 68);
      doc.text(`Average Risk-Reward: 1:${session.averageRiskReward} RR`, 110, 76);
      doc.text(`Timeframe: ${TIMEFRAME_LABELS[session.timeframe] || session.timeframe}`, 110, 84);

      // Historical Period & Setup Details
      doc.setFillColor(15, 23, 42);
      doc.rect(10, 102, 190, 60, 'F');
      doc.setDrawColor(51, 65, 85);
      doc.rect(10, 102, 190, 60, 'D');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(16, 185, 129);
      doc.text('SESSION PARAMETERS & HISTORICAL CONTEXT', 15, 111);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(203, 213, 225);
      doc.text(`Strategy Playbook: ${session.strategy}`, 15, 122);
      doc.text(`Historical Period Tested: ${session.historicalPeriod}`, 15, 130);
      doc.text(`Execution Date & Time: ${session.date}`, 15, 138);

      const notesText = session.notes || 'Standard protocol verification completed with zero emotional intervention.';
      const splitNotes = doc.splitTextToSize(`Trader Notes / Key Learnings: ${notesText}`, 180);
      doc.text(splitNotes, 15, 148);

      // Institutional Compliance Disclaimer
      doc.setFillColor(15, 23, 42);
      doc.rect(10, 168, 190, 24, 'F');
      doc.setDrawColor(245, 158, 11);
      doc.setLineWidth(0.3);
      doc.rect(10, 168, 190, 24, 'D');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(245, 158, 11);
      doc.text('DISCLAIMER & MATHEMATICAL NOTICE', 15, 175);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text(
        'Backtesting is a retrospective testing simulation. Past performance and simulated win rates do not guarantee future live execution success. Strictly adhere to risk parameters.',
        15,
        182,
        { maxWidth: 180 }
      );

      doc.save(`PrimePipFX_Backtest_${session.pair}_${session.id}.pdf`);
    } catch (e) {
      console.error('Failed to export PDF:', e);
    }
  };

  const handleDownloadImage = (session: BacktestSession) => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 680;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Background
      const gradient = ctx.createLinearGradient(0, 0, 1200, 680);
      gradient.addColorStop(0, '#080C15');
      gradient.addColorStop(1, '#0F172A');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 1200, 680);

      // Border
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 4;
      ctx.strokeRect(16, 16, 1168, 648);

      // Header Title
      ctx.fillStyle = '#00F0FF';
      ctx.font = 'bold 36px monospace';
      ctx.fillText('PRIME PIP FX // BACKTEST SESSION AUDIT', 48, 76);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '18px monospace';
      ctx.fillText(`${session.strategy} • ${session.pair} • ${session.testType === 'FORWARD_TEST' ? 'FORWARD TEST' : 'BACKTEST'}`, 48, 116);
      ctx.fillText(`Recorded: ${session.date} | TF: ${TIMEFRAME_LABELS[session.timeframe] || session.timeframe}`, 48, 146);

      // Metrics Box
      ctx.fillStyle = '#111827';
      ctx.fillRect(48, 180, 1104, 210);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.strokeRect(48, 180, 1104, 210);

      // Win Rate
      ctx.fillStyle = '#38BDF8';
      ctx.font = 'bold 22px monospace';
      ctx.fillText('WIN RATE', 80, 230);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 54px monospace';
      ctx.fillText(`${session.winRate}%`, 80, 290);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '16px monospace';
      ctx.fillText(`1:${session.averageRiskReward} Risk:Reward`, 80, 330);

      // Sample Size & Breakdown
      ctx.fillStyle = '#38BDF8';
      ctx.font = 'bold 22px monospace';
      ctx.fillText('SAMPLE BREAKDOWN', 460, 230);
      ctx.fillStyle = '#10B981';
      ctx.font = 'bold 42px monospace';
      ctx.fillText(`${session.wins} WINS`, 460, 290);
      ctx.fillStyle = '#F43F5E';
      ctx.fillText(`${session.losses} LOSSES`, 700, 290);
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '18px monospace';
      ctx.fillText(`Total Tested: ${session.tradesTested} Trades (${session.historicalPeriod})`, 460, 340);

      // Notes Box
      ctx.fillStyle = '#0B0F19';
      ctx.fillRect(48, 410, 1104, 180);
      ctx.strokeStyle = '#1E293B';
      ctx.strokeRect(48, 410, 1104, 180);

      ctx.fillStyle = '#F59E0B';
      ctx.font = 'bold 20px monospace';
      ctx.fillText('TRADER NOTES & KEY LEARNINGS:', 80, 450);

      ctx.fillStyle = '#E2E8F0';
      ctx.font = '18px monospace';
      const notes = session.notes || 'Standard protocol verification completed with zero emotional intervention.';
      ctx.fillText(notes.slice(0, 95), 80, 495);
      if (notes.length > 95) {
        ctx.fillText(notes.slice(95, 190), 80, 530);
      }

      // Footer
      ctx.fillStyle = '#64748B';
      ctx.font = '14px monospace';
      ctx.fillText('Prime Pip FX Macro Terminal • Pure Structure-Based Trading Verification • Not Financial Advice', 48, 635);

      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `PrimePipFX_Backtest_${session.pair}_${session.id}.png`;
      a.click();
    } catch (e) {
      console.error('Failed to export Image:', e);
    }
  };

  const handleDownloadAllPdf = () => {
    try {
      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
      });

      doc.setFillColor(11, 15, 25);
      doc.rect(0, 0, 297, 210, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(0, 240, 255);
      doc.text('PRIME PIP FX — COMPLETE BACKTEST VAULT REPORT', 15, 20);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(148, 163, 184);
      doc.text(`Generated: ${getKarachiDate()} ${getKarachiTime()} PKT | Total Sessions: ${sessions.length} | Total Trades: ${totalTradesTested} | Win Rate: ${overallWinRate}%`, 15, 28);

      let y = 40;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(56, 189, 248);
      doc.text('DATE', 15, y);
      doc.text('STRATEGY / MODEL', 50, y);
      doc.text('PAIR', 130, y);
      doc.text('TF', 155, y);
      doc.text('TRADES', 175, y);
      doc.text('W / L', 200, y);
      doc.text('WIN RATE', 225, y);
      doc.text('RR', 255, y);
      doc.text('TYPE', 270, y);

      doc.setDrawColor(51, 65, 85);
      doc.line(15, y + 2, 285, y + 2);
      y += 8;

      doc.setFont('helvetica', 'normal');
      sessions.slice(0, 20).forEach((s) => {
        doc.setTextColor(203, 213, 225);
        doc.text(s.date, 15, y);
        doc.text(s.strategy.slice(0, 40), 50, y);
        doc.text(s.pair, 130, y);
        doc.text(s.timeframe, 155, y);
        doc.text(String(s.tradesTested), 175, y);
        doc.text(`${s.wins}/${s.losses}`, 200, y);
        doc.setTextColor(s.winRate >= 50 ? 52 : 244, s.winRate >= 50 ? 211 : 63, s.winRate >= 50 ? 153 : 94);
        doc.text(`${s.winRate}%`, 225, y);
        doc.setTextColor(203, 213, 225);
        doc.text(`1:${s.averageRiskReward}`, 255, y);
        doc.text(s.testType === 'FORWARD_TEST' ? 'FWD' : 'BACK', 270, y);
        y += 7;
      });

      doc.save(`PrimePipFX_All_Backtest_Sessions_${Date.now()}.pdf`);
    } catch (e) {
      console.error('Failed to export all PDF:', e);
    }
  };

  return (
    <div className="space-y-6">
      {/* Separation of Concerns Banner (Requirement 25) */}
      <div className="bg-slate-950/90 border border-sky-500/30 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400">
            <FlaskConical className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono-code font-bold px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/30 uppercase tracking-wider">
                DEVELOPMENT ENVIRONMENT • OFFLINE
              </span>
              <span className="text-xs font-mono-code text-slate-400">
                STRICTLY ISOLATED FROM REAL CAPITAL
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-military font-bold text-slate-100 tracking-wide mt-0.5">
              BACKTESTING DEVELOPMENT SYSTEM
            </h2>
            <p className="text-xs text-slate-400">
              Record, verify, and build statistical confidence in your models without risking capital.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <a
            href="https://www.tradingview.com/chart/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 text-xs font-military font-bold tracking-wider transition shadow-lg shadow-emerald-500/10 cursor-pointer"
            title="Open live TradingView chart for backtesting and forward testing"
          >
            <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
            <span>OPEN TRADINGVIEW</span>
          </a>
          <button
            id="quick-log-10-btn"
            onClick={handleQuickLog10}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-400 border border-sky-500/30 text-xs font-military font-bold tracking-wider transition"
            title="Automatically logs 10 backtested trades and marks daily habit complete"
          >
            <Zap className="w-3.5 h-3.5 text-sky-400" />
            <span>LOG 10 TRADES TODAY</span>
          </button>
          {sessions.length > 0 && (
            <button
              onClick={handleDownloadAllPdf}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-cyan-300 border border-cyan-500/40 text-xs font-military font-bold tracking-wider transition cursor-pointer shadow-md"
              title="Download complete backtesting vault report as PDF"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" />
              <span>EXPORT SESSIONS PDF</span>
            </button>
          )}
          <button
            id="add-backtest-session-btn"
            onClick={handleOpenAddModal}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-military font-bold tracking-wider transition shadow-lg shadow-sky-500/20"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>RECORD BACKTEST BATCH</span>
          </button>
        </div>
      </div>

      {/* SBT Models Direct Reference Bar (Models 1–10 from Uploaded PDF) */}
      <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 shadow-lg space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-military font-bold text-slate-100 tracking-wider uppercase">
              SBT MODEL PLAYBOOK (MODELS 1–10) • SOURCE-EXACT CANDLE ASSETS
            </h3>
          </div>
          <span className="text-[11px] font-mono-code text-slate-400">
            Click any SBT model below to inspect the identical official PDF diagrams and verified setup rules
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {SBT_MODEL_CONCEPTS.map((item) => {
            const modelData = findSbtModel(item.number);
            return (
              <button
                key={item.number}
                type="button"
                onClick={() => modelData && setInspectingModel(modelData)}
                className="p-2.5 rounded-lg bg-slate-900/80 hover:bg-slate-850 border border-slate-800 hover:border-cyan-500/50 text-left transition group cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono-code font-bold text-cyan-400">
                      SBT MODEL {item.number}
                    </span>
                    <ExternalLink className="w-3 h-3 text-slate-500 group-hover:text-cyan-400 transition" />
                  </div>

                  {/* Thumbnail of official PDF model diagram */}
                  <div className="w-full h-14 bg-white rounded my-1.5 overflow-hidden flex items-center justify-center p-0.5 border border-slate-700/60 group-hover:border-cyan-500/50 transition">
                    <img
                      src={getSbtThumbPath(item.number)}
                      loading="lazy"
                      decoding="async"
                      alt={`SBT Model ${item.number} PDF graphic`}
                      className="max-h-full max-w-full object-contain select-none pointer-events-none"
                    />
                  </div>

                  <div className="text-xs font-bold text-slate-200 truncate group-hover:text-white" title={item.concept}>
                    {item.concept}
                  </div>
                </div>

                <div className="text-[10px] font-mono-code text-slate-400 truncate mt-1">
                  {item.category.replace('_', ' ')}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-mono-code text-slate-400 uppercase">Total Tested Trades</div>
          <div className="text-2xl font-bold font-military text-slate-100 mt-1">
            {totalTradesTested.toLocaleString()}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            {sessions.length} recorded session{sessions.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-mono-code text-slate-400 uppercase">Backtest Win Rate</div>
          <div className={`text-2xl font-bold font-military mt-1 ${
            overallWinRate >= 60 ? 'text-emerald-400' : overallWinRate >= 45 ? 'text-cyan-400' : 'text-slate-300'
          }`}>
            {overallWinRate}%
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            {totalWins} Wins / {totalLosses} Losses
          </div>
        </div>

        <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-mono-code text-slate-400 uppercase">Avg Risk : Reward</div>
          <div className="text-2xl font-bold font-military text-cyan-400 mt-1">
            1 : {overallAvgRR}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">Statistical Edge Ratio</div>
        </div>

        <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-mono-code text-slate-400 uppercase">Daily Habit Link</div>
          <div className="text-sm font-bold font-military text-emerald-400 mt-2 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>HABIT ACTIVE</span>
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">Syncs with Daily Plan</div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950/40 border border-slate-800 p-3 rounded-lg">
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono-code text-slate-400">STRATEGY FILTER:</span>
          <select
            value={selectedStrategyFilter}
            onChange={(e) => setSelectedStrategyFilter(e.target.value)}
            className="bg-slate-950 border border-slate-800 text-xs text-slate-200 px-3 py-1.5 rounded outline-none focus:border-sky-400 font-mono-code"
          >
            <option value="ALL">ALL STRATEGIES ({sessions.length})</option>
            {DEFAULT_STRATEGIES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div className="text-xs font-mono-code text-slate-400">
          SHOWING {filteredSessions.length} OF {sessions.length} SESSIONS
        </div>
      </div>

      {/* Backtest Sessions List */}
      <div className="space-y-3">
        {filteredSessions.length === 0 ? (
          <div className="bg-slate-950/40 border border-dashed border-slate-800 rounded-xl p-8 text-center text-slate-400">
            <FlaskConical className="w-8 h-8 mx-auto mb-2 text-slate-500" />
            <p className="text-sm font-military">NO BACKTEST SESSIONS RECORDED YET</p>
            <p className="text-xs text-slate-500 mt-1">
              Click &quot;RECORD BACKTEST BATCH&quot; or &quot;LOG 10 TRADES TODAY&quot; to begin building your model verification history.
            </p>
          </div>
        ) : (
          filteredSessions.map((session) => (
            <div
              key={session.id}
              className="bg-slate-950/70 border border-slate-800 hover:border-slate-700 rounded-xl p-4 transition shadow-md"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {(() => {
                      const model = findSbtModel(session.strategy);
                      return (
                        <button
                          type="button"
                          onClick={() => model && setInspectingModel(model)}
                          className={`px-2.5 py-0.5 rounded text-xs font-bold font-mono-code flex items-center gap-1.5 transition ${
                            model
                              ? 'bg-sky-500/15 text-sky-300 border border-sky-500/40 hover:bg-sky-500/25 cursor-pointer shadow-sm'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                          title={model ? 'Click to inspect model specification and chart directly from PDF' : undefined}
                        >
                          {model && <BookOpen className="w-3 h-3 text-cyan-400 shrink-0" />}
                          <span>{session.strategy}</span>
                        </button>
                      );
                    })()}
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-cyan-400 text-xs font-mono-code font-bold">
                      {session.pair}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-blue-500/10 text-blue-300 border border-blue-500/20 text-[10px] font-mono-code font-bold">
                      {session.testType === 'FORWARD_TEST' ? 'FORWARD TEST' : 'BACKTEST'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-xs font-mono-code">
                      TF: {TIMEFRAME_LABELS[session.timeframe] || session.timeframe}
                    </span>
                    <span className="text-xs font-mono-code text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {session.date}
                    </span>
                  </div>

                  <div className="text-xs font-mono-code text-slate-400 mt-1">
                    Historical Period: <span className="text-slate-300">{session.historicalPeriod}</span>
                  </div>

                  {session.notes && (
                    <p className="text-xs text-slate-300 mt-2 bg-slate-950/60 p-2.5 rounded border border-slate-800/80 font-mono-code">
                      {session.notes}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right font-mono-code">
                    <div className="text-xs text-slate-400">
                      Sample Size: <strong className="text-slate-100">{session.tradesTested} Trades</strong>
                    </div>
                    <div className="text-xs mt-0.5">
                      Wins: <span className="text-emerald-400 font-bold">{session.wins}</span> | Losses:{' '}
                      <span className="text-rose-400 font-bold">{session.losses}</span>
                    </div>
                    <div className="text-sm font-bold text-sky-400 mt-0.5">
                      Win Rate: {session.winRate}% (1:{session.averageRiskReward} RR)
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleDownloadPdf(session)}
                      className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-cyan-400 transition cursor-pointer"
                      title="Download Session PDF Audit"
                    >
                      <FileText className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadImage(session)}
                      className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-emerald-400 transition cursor-pointer"
                      title="Download Session Card Image (PNG)"
                    >
                      <ImageIcon className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleOpenEditModal(session)}
                      className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-cyan-400 transition cursor-pointer"
                      title="Edit"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    {confirmDeleteId === session.id ? (
                      <div className="flex items-center gap-1 bg-slate-900 border border-rose-500/40 rounded-lg p-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteSession(session.id)}
                          className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-military font-bold text-[10px] tracking-wider transition cursor-pointer"
                        >
                          DELETE
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-mono-code text-[10px] transition cursor-pointer"
                        >
                          CANCEL
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(session.id)}
                        className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-rose-400 transition cursor-pointer"
                        title="Delete Session"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Record/Edit Backtest Session Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-5 w-full max-w-lg shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-military font-bold text-slate-100 flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-sky-400" />
                <span>{editingSessionId ? 'EDIT BACKTEST SESSION' : 'RECORD BACKTEST BATCH'}</span>
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-200 text-xs"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveSession} className="space-y-3">
              <div>
                <label className="text-xs font-mono-code text-slate-400 block mb-1">
                  Strategy / Model
                </label>
                <select
                  value={formStrategy}
                  onChange={(e) => setFormStrategy(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200 outline-none focus:border-sky-400 font-mono-code"
                >
                  {DEFAULT_STRATEGIES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                  <option value="CUSTOM">+ Enter Custom Strategy</option>
                </select>
                {(() => {
                  const currentModel = findSbtModel(formStrategy);
                  if (!currentModel) return null;
                  return (
                    <div className="mt-2 flex items-center justify-between p-2.5 rounded-lg bg-sky-950/40 border border-sky-500/30">
                      <div className="flex items-center gap-2">
                        <BookOpen className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        <span className="text-[11px] font-mono-code text-cyan-200">
                          SBT Model {currentModel.number}: {currentModel.title}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setInspectingModel(currentModel)}
                        className="flex items-center gap-1 px-2 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 text-cyan-300 border border-sky-500/40 text-[10px] font-military font-bold tracking-wider transition cursor-pointer"
                      >
                        <span>VIEW MODEL RULES (PDF)</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })()}
                {formStrategy === 'CUSTOM' && (
                  <input
                    type="text"
                    placeholder="Enter strategy name"
                    value={formCustomStrategy}
                    onChange={(e) => setFormCustomStrategy(e.target.value)}
                    className="w-full mt-2 bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200 outline-none focus:border-sky-400"
                    required
                  />
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-mono-code text-slate-400 block mb-1">Test Type</label>
                  <select
                    value={formTestType}
                    onChange={(e) => setFormTestType(e.target.value as 'BACKTEST' | 'FORWARD_TEST')}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200 outline-none focus:border-sky-400 font-mono-code"
                  >
                    <option value="BACKTEST">Backtesting</option>
                    <option value="FORWARD_TEST">Forward Testing</option>
                  </select>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-mono-code text-slate-400">Instrument / Pair</label>
                    <a
                      href="https://www.tradingview.com/chart/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10px] text-emerald-400 hover:text-emerald-300 font-mono-code flex items-center gap-1 cursor-pointer"
                      title="Open TradingView Chart in new window"
                    >
                      <span>TradingView</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  </div>
                  <select
                    value={formPair}
                    onChange={(e) => setFormPair(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200 outline-none focus:border-sky-400 font-mono-code"
                  >
                    {DEFAULT_PAIRS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                    <option value="CUSTOM">+ Other Pair</option>
                  </select>
                  {formPair === 'CUSTOM' && (
                    <input
                      type="text"
                      placeholder="e.g. AUDUSD"
                      value={formCustomPair}
                      onChange={(e) => setFormCustomPair(e.target.value)}
                      className="w-full mt-1 bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200 outline-none focus:border-sky-400 uppercase"
                      required
                    />
                  )}
                </div>

                <div>
                  <label className="text-xs font-mono-code text-slate-400 block mb-1">Timeframe</label>
                  <select
                    value={formTimeframe}
                    onChange={(e) => setFormTimeframe(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200 outline-none focus:border-sky-400 font-mono-code"
                  >
                    {TIMEFRAMES.map((tf) => (
                      <option key={tf} value={tf}>
                        {TIMEFRAME_LABELS[tf] || tf}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-mono-code text-slate-400 block mb-1">
                  Historical Period Tested
                </label>
                <input
                  type="text"
                  placeholder="e.g. Jan 2024 - Mar 2024 or Q4 2023"
                  value={formHistoricalPeriod}
                  onChange={(e) => setFormHistoricalPeriod(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200 outline-none focus:border-sky-400 font-mono-code"
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-xs font-mono-code text-slate-400 block mb-1">Trades Tested</label>
                  <input
                    type="number"
                    min="1"
                    value={formTradesTested}
                    onChange={(e) => {
                      const total = parseInt(e.target.value, 10) || 1;
                      setFormTradesTested(total);
                      if (formWins > total) setFormWins(total);
                      setFormLosses(Math.max(0, total - formWins));
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200 outline-none focus:border-sky-400 font-mono-code"
                    required
                  />
                </div>

                <div>
                  <label className="text-xs font-mono-code text-slate-400 block mb-1">Wins</label>
                  <input
                    type="number"
                    min="0"
                    max={formTradesTested}
                    value={formWins}
                    onChange={(e) => {
                      const wins = parseInt(e.target.value, 10) || 0;
                      setFormWins(wins);
                      setFormLosses(Math.max(0, formTradesTested - wins));
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-emerald-400 outline-none focus:border-sky-400 font-mono-code font-bold"
                    required
                  />
                </div>

                <div>
                  <label className="text-xs font-mono-code text-slate-400 block mb-1">Losses</label>
                  <input
                    type="number"
                    min="0"
                    value={formLosses}
                    onChange={(e) => {
                      const losses = parseInt(e.target.value, 10) || 0;
                      setFormLosses(losses);
                      setFormWins(Math.max(0, formTradesTested - losses));
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-rose-400 outline-none focus:border-sky-400 font-mono-code font-bold"
                    required
                  />
                </div>
              </div>

              {/* Automatic Win Rate & Calculated Edge Preview */}
              <div className="p-2.5 rounded bg-slate-950 border border-slate-800/90 flex items-center justify-between text-xs font-mono-code">
                <span className="text-slate-400">Calculated Win Rate:</span>
                <span className="font-bold text-sky-400">
                  {formTradesTested > 0 ? ((formWins / formTradesTested) * 100).toFixed(1) : 0}%
                </span>
              </div>

              <div>
                <label className="text-xs font-mono-code text-slate-400 block mb-1">
                  Average Risk : Reward Ratio (1 : X)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.5"
                  value={formAvgRR}
                  onChange={(e) => setFormAvgRR(parseFloat(e.target.value) || 1.0)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-amber-300 outline-none focus:border-sky-400 font-mono-code"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-mono-code text-slate-400 block mb-1">
                  Notes / Edge Observations
                </label>
                <textarea
                  rows={3}
                  placeholder="Notes on session times, confluence, fakeouts, win rate during news, etc."
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200 outline-none focus:border-sky-400 font-mono-code"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-mono-code"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-military font-bold tracking-wider"
                >
                  SAVE BACKTEST DATA
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {inspectingModel && (
        <SbtModelDetailModal
          model={inspectingModel}
          onClose={() => setInspectingModel(null)}
        />
      )}
    </div>
  );
};
