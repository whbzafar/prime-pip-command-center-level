import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Plus,
  Check,
  Building2,
  AlertTriangle,
  Trash2,
  Edit3,
  ArrowRight,
  Shield,
  Wallet,
  Settings,
  DollarSign,
} from 'lucide-react';
import { AccountSettings, AccountType, FundedAccountConfig, AccountKind } from '../types';
import { formatCurrency, safeNumber } from '../utils/currencyFormatter';
import {
  createDefaultFundedConfig,
  getEffectiveFundedConfig,
  isFundedAccount,
} from '../utils/fundedRiskEngine';
import { FundedAccountConfigPanel } from './FundedAccountConfigPanel';
import { CreateAccountWizard } from './account/CreateAccountWizard';

interface AccountManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: AccountSettings[];
  activeAccount: AccountSettings;
  onSelectAccount: (accountId: string) => void;
  onCreateAccount: (account: AccountSettings) => void;
  onUpdateAccount: (account: AccountSettings) => void;
  onDeleteAccount: (accountId: string) => void;
}

export const AccountManagerModal: React.FC<AccountManagerModalProps> = ({
  isOpen,
  onClose,
  accounts,
  activeAccount,
  onSelectAccount,
  onCreateAccount,
  onUpdateAccount,
  onDeleteAccount,
}) => {
  const [view, setView] = useState<'LIST' | 'CREATE' | 'EDIT'>('LIST');
  const [createInitialKind, setCreateInitialKind] = useState<AccountKind | undefined>(undefined);
  const [editingAccount, setEditingAccount] = useState<AccountSettings>(activeAccount);
  const [accountToDelete, setAccountToDelete] = useState<AccountSettings | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [balance, setBalance] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [customCurrency, setCustomCurrency] = useState('');
  const [accountCategory, setAccountCategory] = useState<'PERSONAL' | 'FUNDED'>('PERSONAL');
  const [accountType, setAccountType] = useState<string>('Personal Account');
  const [broker, setBroker] = useState('');
  const [fundedConfig, setFundedConfig] = useState<FundedAccountConfig>(() =>
    createDefaultFundedConfig(5000, 'My Prop Firm')
  );
  const [error, setError] = useState<string | null>(null);

  const currencyOptions = ['USD', 'USC', 'Cent', 'EUR', 'GBP', 'PKR', 'Custom'];
  const accountTypeOptions = [
    { id: 'Personal Account', label: 'Personal Account', mappedType: 'PERSONAL_LIVE' as AccountType, category: 'PERSONAL' as const },
    { id: 'Cent Account', label: 'Cent Account (USC / ¢)', mappedType: 'CENT_ACCOUNT' as AccountType, category: 'PERSONAL' as const },
    { id: 'Funded Account', label: 'Funded Account (Prop Evaluation / Live)', mappedType: 'PROP_FIRM_EVALUATION' as AccountType, category: 'FUNDED' as const },
    { id: 'Prop Firm Challenge', label: 'Prop Firm Challenge', mappedType: 'PROP_FIRM_EVALUATION' as AccountType, category: 'FUNDED' as const },
    { id: 'Live Funded Account', label: 'Live Funded Account', mappedType: 'PROP_FIRM_FUNDED' as AccountType, category: 'FUNDED' as const },
    { id: 'Demo Account', label: 'Demo Account', mappedType: 'DEMO' as AccountType, category: 'PERSONAL' as const },
  ];

  const handleStartCreate = (kind?: AccountKind) => {
    setCreateInitialKind(kind);
    setName(`Account ${accounts.length + 1}`);
    setBalance('5000');
    setCurrency('USD');
    setCustomCurrency('');
    setAccountCategory('PERSONAL');
    setAccountType('Personal Account');
    setBroker('');
    setFundedConfig(createDefaultFundedConfig(5000, 'My Prop Firm'));
    setError(null);
    setView('CREATE');
  };

  const handleStartEdit = (acc: AccountSettings) => {
    setEditingAccount({ ...acc });
    setName(acc.accountName);
    setBalance(acc.initialBalance.toString());
    setCurrency(currencyOptions.includes(acc.currency) ? acc.currency : 'Custom');
    setCustomCurrency(currencyOptions.includes(acc.currency) ? '' : acc.currency);
    const isFunded = isFundedAccount(acc);
    setAccountCategory(isFunded ? 'FUNDED' : 'PERSONAL');
    const matched =
      acc.accountType === 'CENT_ACCOUNT' || acc.isCentAccount
        ? 'Cent Account'
        : accountTypeOptions.find((o) => o.mappedType === acc.accountType)?.id ||
          (isFunded ? 'Funded Account' : 'Personal Account');
    setAccountType(matched);
    setBroker(acc.broker || '');
    setFundedConfig(getEffectiveFundedConfig(acc));
    setError(null);
    setView('EDIT');
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const isFunded = accountCategory === 'FUNDED';
    const balanceNum = isFunded
      ? safeNumber(fundedConfig.startingBalance, safeNumber(balance, -1))
      : safeNumber(balance, -1);
    if (balanceNum <= 0) {
      setError('Please enter a valid positive starting balance.');
      return;
    }
    if (!name.trim()) {
      setError('Please enter an account name.');
      return;
    }

    const isCent =
      accountType === 'Cent Account' || currency === 'USC' || currency === 'Cent';
    const selectedCurrency =
      currency === 'Custom'
        ? (customCurrency.trim().toUpperCase() || 'USD')
        : isCent && currency === 'USD'
        ? 'USC'
        : currency;

    const mappedType: AccountType = isFunded
      ? fundedConfig.phase === 'FUNDED_LIVE' || fundedConfig.phase === 'INSTANT_FUNDED'
        ? 'PROP_FIRM_FUNDED'
        : 'PROP_FIRM_EVALUATION'
      : isCent
      ? 'CENT_ACCOUNT'
      : accountTypeOptions.find((o) => o.id === accountType)?.mappedType || 'PERSONAL_LIVE';

    const finalizedFundedConfig: FundedAccountConfig | undefined = isFunded
      ? {
          ...fundedConfig,
          enabled: true,
          startingBalance: balanceNum,
          accountSize: fundedConfig.accountSize || balanceNum,
          firmName: fundedConfig.firmName || broker.trim() || 'My Prop Firm',
        }
      : undefined;

    const newAcc: AccountSettings = {
      id: `acc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      traderName: activeAccount.traderName || 'TRADER VIPER',
      accountName: name.trim(),
      accountType: mappedType,
      accountCategory: isFunded ? 'FUNDED' : mappedType==='DEMO'?'DEMO':'PERSONAL',
      accountKind: isFunded?'FUNDED':mappedType==='DEMO'?'DEMO':isCent?'CENT':'PERSONAL',
      isDemo: mappedType==='DEMO',
      isCentAccount: isCent,
      fundedConfig: finalizedFundedConfig,
      initialBalance: balanceNum,
      currentBalance: balanceNum,
      currentEquity: balanceNum,
      broker: isFunded
        ? finalizedFundedConfig?.firmName || broker.trim() || 'My Prop Firm'
        : isCent
        ? broker.trim() || 'MetaTrader 5 Cent Broker'
        : broker.trim() || 'Direct Market Access',
      currency: selectedCurrency,
      maxDailyLossPercent: isFunded ? finalizedFundedConfig?.dailyDrawdownPercent || 4.0 : 4.0,
      maxDrawdownPercent: isFunded ? finalizedFundedConfig?.overallDrawdownPercent || 10.0 : 5.0,
      maxDailyTrades: 2,
      targetRiskPerTradePercent: isFunded ? finalizedFundedConfig?.preferredRiskPercent || 1.0 : 1.0,
      maxRiskPerTradePercent: isFunded ? finalizedFundedConfig?.maxRiskPerTradePercent || 1.0 : 1.0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    onCreateAccount(newAcc);
    setView('LIST');
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const isFunded = accountCategory === 'FUNDED';
    const balanceNum = isFunded
      ? safeNumber(fundedConfig.startingBalance, safeNumber(balance, -1))
      : safeNumber(balance, -1);
    if (balanceNum <= 0) {
      setError('Please enter a valid starting balance.');
      return;
    }
    if (!name.trim()) {
      setError('Please enter an account name.');
      return;
    }

    const isCent =
      accountType === 'Cent Account' || currency === 'USC' || currency === 'Cent';
    const selectedCurrency =
      currency === 'Custom'
        ? (customCurrency.trim().toUpperCase() || 'USD')
        : isCent && currency === 'USD'
        ? 'USC'
        : currency;

    const mappedType: AccountType = isFunded
      ? fundedConfig.phase === 'FUNDED_LIVE' || fundedConfig.phase === 'INSTANT_FUNDED'
        ? 'PROP_FIRM_FUNDED'
        : 'PROP_FIRM_EVALUATION'
      : isCent
      ? 'CENT_ACCOUNT'
      : accountTypeOptions.find((o) => o.id === accountType)?.mappedType || 'PERSONAL_LIVE';

    const finalizedFundedConfig: FundedAccountConfig | undefined = isFunded
      ? {
          ...fundedConfig,
          enabled: true,
          startingBalance: balanceNum,
          accountSize: fundedConfig.accountSize || balanceNum,
          firmName: fundedConfig.firmName || broker.trim() || 'My Prop Firm',
        }
      : {
          ...fundedConfig,
          enabled: false,
        };

    const updated: AccountSettings = {
      ...editingAccount,
      accountName: name.trim(),
      initialBalance: balanceNum,
      currentBalance: balanceNum + ((editingAccount.currentBalance??editingAccount.initialBalance)-editingAccount.initialBalance),
      currentEquity: balanceNum + ((editingAccount.currentEquity??editingAccount.initialBalance)-editingAccount.initialBalance),
      currency: selectedCurrency,
      accountType: mappedType,
      accountCategory: isFunded ? 'FUNDED' : mappedType==='DEMO'?'DEMO':'PERSONAL',
      accountKind: isFunded?'FUNDED':mappedType==='DEMO'?'DEMO':isCent?'CENT':'PERSONAL',
      isDemo: mappedType==='DEMO',
      isCentAccount: isCent,
      fundedConfig: finalizedFundedConfig,
      maxDailyLossPercent: isFunded
        ? finalizedFundedConfig?.dailyDrawdownPercent || editingAccount.maxDailyLossPercent
        : editingAccount.maxDailyLossPercent,
      maxDrawdownPercent: isFunded
        ? finalizedFundedConfig?.overallDrawdownPercent || editingAccount.maxDrawdownPercent
        : editingAccount.maxDrawdownPercent,
      targetRiskPerTradePercent: isFunded
        ? finalizedFundedConfig?.preferredRiskPercent || editingAccount.targetRiskPerTradePercent
        : editingAccount.targetRiskPerTradePercent,
      maxRiskPerTradePercent: isFunded
        ? finalizedFundedConfig?.maxRiskPerTradePercent || editingAccount.maxRiskPerTradePercent
        : editingAccount.maxRiskPerTradePercent,
      broker: isFunded
        ? finalizedFundedConfig?.firmName || broker.trim() || 'My Prop Firm'
        : broker.trim() || 'Direct Market Access',
      updatedAt: new Date().toISOString(),
    };

    onUpdateAccount(updated);
    setView('LIST');
  };

  const handleDelete = (acc: AccountSettings, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setAccountToDelete(acc);
  };

  const confirmDeleteAccount = () => {
    if (!accountToDelete) return;
    onDeleteAccount(accountToDelete.id);
    setAccountToDelete(null);
    if (view === 'EDIT') {
      setView('LIST');
    }
  };

  // Body scroll lock while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm overflow-y-auto p-3 sm:p-4 animate-in fade-in duration-150">
      <div className={`relative w-full ${view === 'CREATE' ? 'max-w-4xl' : 'max-w-2xl'} bg-slate-950 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-150`}>
        {/* Modal Header (Only shown in LIST and EDIT views) */}
        {view !== 'CREATE' && (
          <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-cyan-400 shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-military font-bold tracking-wide text-slate-100">
                  {view === 'LIST'
                    ? 'TRADING ACCOUNTS & RISK PROFILES'
                    : 'ACCOUNT SETTINGS'}
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-400 font-mono-code">
                  {view === 'LIST'
                    ? `${accounts.length} ISOLATED ACCOUNTS CONFIGURED`
                    : 'OFFLINE-FIRST LOCAL ISOLATION'}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 flex items-center justify-center transition shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Modal Body */}
        <div className={`${view === 'CREATE' ? 'p-1 sm:p-2' : 'p-4 sm:p-5 md:p-6'} overflow-y-auto flex-1`}>
          {error && (
            <div className="mb-4 p-3 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {view === 'LIST' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-mono-code text-slate-400 uppercase tracking-wider">
                  Switch or manage your accounts
                </span>
                <button
                  onClick={() => handleStartCreate()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-500 hover:bg-cyan-400 text-slate-950 text-xs font-military font-bold tracking-wider transition shadow-md shadow-blue-500/20 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[3]" />
                  <span>CREATE NEW ACCOUNT</span>
                </button>
              </div>

              {/* 3 Account Types Selection (Exact Match with Initial Account Creation) */}
              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-slate-900/90 via-slate-900/60 to-slate-950 border border-cyan-500/20 shadow-md">
                <div className="text-[10px] font-mono-code text-cyan-300 font-bold uppercase tracking-wider mb-2 flex items-center justify-between">
                  <span>3 ACCOUNT CREATION OPTIONS:</span>
                  <span className="text-slate-500 text-[9px]">CLICK TO CONFIGURE</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {/* 1. Demo */}
                  <button
                    type="button"
                    onClick={() => handleStartCreate('DEMO')}
                    className="p-3 rounded-xl bg-slate-950/90 border border-cyan-500/30 hover:border-cyan-400 text-left transition group cursor-pointer hover:shadow-lg hover:shadow-cyan-950/30"
                  >
                    <div className="text-xs font-bold text-cyan-300 flex items-center justify-between">
                      <span>1. Demo Account</span>
                      <ArrowRight className="w-3.5 h-3.5 text-cyan-400 group-hover:translate-x-1 transition-transform" />
                    </div>
                    <div className="text-[10px] text-cyan-400 font-mono mt-0.5 font-bold">
                      Simulation &amp; Practice
                    </div>
                    <p className="text-[10px] text-slate-400 mt-1 leading-relaxed">
                      Virtual capital testing with risk-free setups.
                    </p>
                  </button>

                  {/* 2. Personal / $100 Cent */}
                  <button
                    type="button"
                    onClick={() => handleStartCreate('PERSONAL')}
                    className="p-3 rounded-xl bg-slate-950/90 border border-emerald-500/30 hover:border-emerald-400 text-left transition group cursor-pointer hover:shadow-lg hover:shadow-emerald-950/30"
                  >
                    <div className="text-xs font-bold text-emerald-300 flex items-center justify-between">
                      <span>2. Personal Account</span>
                      <ArrowRight className="w-3.5 h-3.5 text-emerald-400 group-hover:translate-x-1 transition-transform" />
                    </div>
                    <div className="text-[10px] text-emerald-400 font-mono mt-0.5 font-bold">
                      Live &amp; $100 Cent (10,000¢)
                    </div>
                    <p className="text-[10px] text-slate-400 mt-1 leading-relaxed">
                      Live brokers &amp; $100 Cent accounts with risk caps.
                    </p>
                  </button>

                  {/* 3. Funded Prop */}
                  <button
                    type="button"
                    onClick={() => handleStartCreate('FUNDED')}
                    className="p-3 rounded-xl bg-slate-950/90 border border-purple-500/30 hover:border-purple-400 text-left transition group cursor-pointer hover:shadow-lg hover:shadow-purple-950/30"
                  >
                    <div className="text-xs font-bold text-purple-300 flex items-center justify-between">
                      <span>3. Funded Account</span>
                      <ArrowRight className="w-3.5 h-3.5 text-purple-400 group-hover:translate-x-1 transition-transform" />
                    </div>
                    <div className="text-[10px] text-purple-300 font-mono mt-0.5 font-bold">
                      Prop Firm &amp; 100K Evaluation
                    </div>
                    <p className="text-[10px] text-slate-400 mt-1 leading-relaxed">
                      1-step &amp; 2-step challenges ($10K to $200K).
                    </p>
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {accounts.map((acc) => {
                  const isActive = acc.id === activeAccount.id;
                  return (
                    <div
                      key={acc.id}
                      onClick={() => {
                        onSelectAccount(acc.id);
                        onClose();
                      }}
                      className={`p-4 rounded-xl border cursor-pointer transition flex flex-wrap items-center justify-between gap-3 ${
                        isActive
                          ? 'bg-blue-500/10 border-blue-500/60 shadow-lg shadow-blue-500/5'
                          : 'bg-slate-950/60 border-slate-800 hover:border-slate-700 hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm ${
                            isActive
                              ? 'bg-blue-500 text-slate-950'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {acc.currency === 'PKR' ? '₨' : acc.currency === 'EUR' ? '€' : acc.currency === 'GBP' ? '£' : '$'}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-military font-bold text-slate-100">
                              {acc.accountName}
                            </span>
                            {isActive && (
                              <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-mono-code font-bold uppercase">
                                ACTIVE
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-400 font-mono-code mt-0.5 flex items-center gap-2">
                            <span className="text-cyan-400/90 font-bold">
                              Balance: {formatCurrency(acc.currentBalance ?? acc.initialBalance, acc.currency)}
                            </span>
                            <span>•</span>
                            <span className="text-slate-400">
                              (Starting: {formatCurrency(acc.initialBalance, acc.currency)})
                            </span>
                            <span>•</span>
                            <span>{acc.accountType.replace(/_/g, ' ')}</span>
                            {acc.broker && <span>• {acc.broker}</span>}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleStartEdit(acc);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-mono-code flex items-center gap-1 transition"
                        >
                          <Settings className="w-3.5 h-3.5" />
                          <span>SETTINGS</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDelete(acc, e)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/50 text-slate-400 hover:text-rose-400 transition cursor-pointer"
                          title="Delete Account"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {view === 'CREATE' && (
            <div className="py-0">
              <CreateAccountWizard
                initialKind={createInitialKind}
                onAccountCreated={(newAcc) => {
                  onCreateAccount(newAcc);
                  onSelectAccount(newAcc.id);
                  setView('LIST');
                  onClose();
                }}
                onCancel={() => setView('LIST')}
              />
            </div>
          )}

          {view === 'EDIT' && (
            <form onSubmit={handleEditSubmit} className="space-y-4">
              {/* Recalculation Warning for EDIT view */}
              <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/30 text-amber-300 text-xs flex items-start gap-2.5 leading-relaxed">
                <AlertTriangle className="w-4 h-4 shrink-0 text-cyan-400 mt-0.5" />
                <div>
                  <span className="font-bold block">NOTICE: RECALCULATION IMPACT</span>
                  Changing the starting balance will recalculate your account statistics, drawdown levels, and net P&L % based on your trade history.
                </div>
              </div>

              {/* Account Name */}
              <div>
                <label className="block text-xs font-mono-code uppercase text-slate-300 mb-1.5 font-semibold">
                  Account Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. My FTMO Account"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500 text-sm font-mono-code transition"
                />
              </div>

              {/* Starting Balance & Currency */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-mono-code uppercase text-slate-300 mb-1.5 font-semibold">
                    Starting Balance
                  </label>
                  <input
                    type="number"
                    required
                    step="any"
                    min="1"
                    value={balance}
                    onChange={(e) => setBalance(e.target.value)}
                    placeholder="5000"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500 text-sm font-mono-code transition font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono-code uppercase text-slate-300 mb-1.5 font-semibold">
                    Account Currency
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {currencyOptions.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setCurrency(c)}
                        className={`px-3 py-2 text-xs font-mono-code rounded-lg border transition font-bold text-center ${
                          currency === c
                            ? 'bg-blue-500 text-slate-950 border-cyan-400'
                            : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        {c === 'Cent' ? 'Cent (¢)' : c}
                      </button>
                    ))}
                  </div>
                  {(currency === 'Cent' || currency === 'USC') && (
                    <div className="mt-2 p-2 rounded-lg bg-blue-500/10 border border-blue-500/30 text-[11px] font-mono-code text-cyan-300">
                      <strong>Cent Account Parameters:</strong> All risk calculations (1% rule, stop-loss amount, lot sizing, and compounding) will be automatically scaled to Cent units.
                    </div>
                  )}
                  {currency === 'Custom' && (
                    <input
                      type="text"
                      value={customCurrency}
                      onChange={(e) => setCustomCurrency(e.target.value)}
                      placeholder="e.g. AUD, CAD"
                      className="mt-2 w-full px-3 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs font-mono-code uppercase"
                    />
                  )}
                </div>
              </div>

              {/* Account Type: Personal vs Funded */}
              <div className="space-y-3">
                <label className="block text-xs font-mono-code uppercase text-slate-300 font-semibold">
                  Account Type (Personal / Funded)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setAccountCategory('PERSONAL');
                      setAccountType('Personal Account');
                    }}
                    className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex items-center justify-between ${
                      accountCategory === 'PERSONAL'
                        ? 'bg-blue-500/15 border-blue-500 text-slate-100 shadow-lg shadow-blue-500/10'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="text-xs sm:text-sm font-military font-bold text-cyan-300 uppercase">
                        1. PERSONAL ACCOUNT
                      </div>
                      <div className="text-[11px] font-mono-code text-slate-400 mt-0.5">
                        Standard personal live, cent, or demo trading account
                      </div>
                    </div>
                    {accountCategory === 'PERSONAL' && (
                      <div className="w-5 h-5 rounded-full bg-blue-500 text-slate-950 flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </div>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAccountCategory('FUNDED');
                      setAccountType('Funded Account');
                      const balNum = safeNumber(balance, 5000);
                      if (balNum > 0 && fundedConfig.startingBalance !== balNum) {
                        setFundedConfig((prev) => ({
                          ...prev,
                          enabled: true,
                          startingBalance: balNum,
                          accountSize: balNum,
                        }));
                      }
                    }}
                    className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex items-center justify-between ${
                      accountCategory === 'FUNDED'
                        ? 'bg-cyan-500/15 border-cyan-400 text-slate-100 shadow-lg shadow-cyan-500/10'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="text-xs sm:text-sm font-military font-bold text-amber-300 uppercase">
                        2. FUNDED ACCOUNT
                      </div>
                      <div className="text-[11px] font-mono-code text-slate-400 mt-0.5">
                        Prop firm challenge or funded account with full Risk Engine
                      </div>
                    </div>
                    {accountCategory === 'FUNDED' && (
                      <div className="w-5 h-5 rounded-full bg-cyan-400 text-slate-950 flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </div>
                    )}
                  </button>
                </div>

                {/* Personal Account Sub-Options */}
                {accountCategory === 'PERSONAL' && (
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    {accountTypeOptions
                      .filter((o) => o.category === 'PERSONAL')
                      .map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setAccountType(opt.id)}
                          className={`p-2 rounded-lg border text-left text-xs font-mono-code transition cursor-pointer ${
                            accountType === opt.id
                              ? 'bg-blue-500/10 border-blue-500 text-amber-300 font-bold'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                  </div>
                )}
              </div>

              {/* Funded Account Configuration Section (Sections 4, 5, 6, 7, 10) */}
              {accountCategory === 'FUNDED' ? (
                <FundedAccountConfigPanel
                  config={fundedConfig}
                  currency={currency === 'Custom' ? customCurrency || 'USD' : currency}
                  onChange={setFundedConfig}
                  onSyncStartingBalance={(val) => setBalance(String(val))}
                  onSyncBroker={(firm) => setBroker(firm)}
                />
              ) : (
                /* Personal Broker Input */
                <div>
                  <label className="block text-xs font-mono-code uppercase text-slate-400 mb-1">
                    Broker Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={broker}
                    onChange={(e) => setBroker(e.target.value)}
                    placeholder="e.g. Eightcap, IC Markets, Exness"
                    className="w-full px-3.5 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 placeholder-slate-600 text-xs font-mono-code"
                  />
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-800">
                {view === 'EDIT' ? (
                  <button
                    type="button"
                    onClick={() => handleDelete(editingAccount)}
                    className="px-3 py-2 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-300 border border-rose-800/60 text-xs font-military font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>DELETE ACCOUNT</span>
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setView('LIST')}
                    className="px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-military font-bold tracking-wider cursor-pointer"
                  >
                    CANCEL
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-lg bg-blue-500 hover:bg-cyan-400 text-slate-950 text-xs font-military font-bold tracking-wider uppercase shadow-lg shadow-blue-500/20 cursor-pointer"
                  >
                    SAVE CHANGES
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* CONFIRM DELETE ACCOUNT MODAL */}
      {accountToDelete && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 md:p-6 bg-black/85 backdrop-blur-sm overflow-y-auto">
          <div className="bg-slate-950 border border-rose-500/40 rounded-2xl w-full max-w-md p-5 sm:p-6 my-auto shadow-2xl space-y-3.5 font-mono-code text-xs animate-in zoom-in-95 duration-150">
            <div className="w-11 h-11 rounded-full bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 mx-auto">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="text-center space-y-1.5">
              <h3 className="font-military font-bold text-sm sm:text-base text-slate-100 tracking-wider">
                DELETE THIS TRADING ACCOUNT?
              </h3>
              <p className="text-xs text-slate-300">
                Are you sure you want to permanently delete{' '}
                <strong className="text-cyan-400">{accountToDelete.accountName}</strong>?
              </p>
              <p className="text-[11px] text-rose-400/90 leading-relaxed pt-1">
                Associated account data, trades, and rules will be deleted permanently. If this was your active account, another account will be selected automatically, or the account creation screen will open.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setAccountToDelete(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-bold transition cursor-pointer"
              >
                CANCEL
              </button>
              <button
                type="button"
                onClick={confirmDeleteAccount}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-lg shadow-rose-600/30 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>DELETE ACCOUNT</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
