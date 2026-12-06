import React, { useEffect, useRef, useState } from 'react';
import { LevelAlertBanner, LevelAlertEnablePrompt } from './sbt/LevelAlerts';
import { openChart } from './fundamentalAnalysis/LiveBiasStrip';
import { AnnouncementsCenter } from './alerts/AnnouncementsCenter';
import { Bell, BellOff, MessageSquare, Phone, Users, Volume2, VolumeX, X } from 'lucide-react';
import { UserAccount } from '../types';
import { DemoAnnouncements } from './alerts/DemoAnnouncements';
import { hasFullAccess } from '../utils/authClient';

type AppNotification = {
  id: string;
  type: string;
  title: string;
  body: string;
  data?: Record<string, any>;
  created_at: string;
  read_at?: string | null;
};

interface CommunicationNotificationsProps {
  currentUser?: UserAccount | null;
  onOpenCommunication?: (contact?: { id: string; username: string }) => void;
  onOpenSubscription?: () => void;
}

export const CommunicationNotifications: React.FC<CommunicationNotificationsProps> = ({ currentUser, onOpenCommunication, onOpenSubscription }) => {
  const isSubscriber = hasFullAccess(currentUser || null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [muted, setMuted] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [toast, setToast] = useState<AppNotification | null>(null);
  const [msgOpen, setMsgOpen] = useState(false);
  const previousIds = useRef<Set<string>>(new Set());

  const playIncomingSound = () => {
    if (muted || !soundEnabled) return;
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;
      const context = new AudioContextClass();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(880, context.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(660, context.currentTime + 0.14);
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.09, context.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.18);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.2);
      window.setTimeout(() => void context.close(), 300);
    } catch {}
  };

  const load = async () => {
    if (!currentUser) return;
    try {
      const res = await fetch('/api/notifications', { credentials: 'include', cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const next: AppNotification[] = data.notifications || [];
      const settings = data.settings || {};
      setNotifications(next);
      setMuted(Boolean(settings.muted));
      setSoundEnabled(settings.sound_enabled !== false);

      const newUnread = next.filter((item) => !item.read_at && !previousIds.current.has(item.id));
      if (previousIds.current.size > 0 && newUnread.length > 0) {
        const newest = newUnread[0];
        setToast(newest);
        playIncomingSound();
        window.setTimeout(() => setToast((current) => current?.id === newest.id ? null : current), 5000);
      }
      previousIds.current = new Set(next.map((item) => item.id));
    } catch {}
  };

  useEffect(() => {
    previousIds.current = new Set();
    load();
    const handleVisibility = () => {
      if (!document.hidden) load();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    // Poll every 12 seconds instead of every 1 second to eliminate UI lag
    const timer = window.setInterval(() => {
      if (!document.hidden) load();
    }, 12000);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(timer);
    };
  }, [currentUser?.id]);

  const updateSettings = async (nextMuted: boolean, nextSound: boolean) => {
    setMuted(nextMuted);
    setSoundEnabled(nextSound);
    try {
      await fetch('/api/notifications/settings', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ muted: nextMuted, soundEnabled: nextSound }),
      });
    } catch {}
  };

  const markRead = async (id: string) => {
    setNotifications((prev) => prev.map((item) => item.id === id ? { ...item, read_at: new Date().toISOString() } : item));
    try {
      await fetch('/api/notifications/read', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: [id] }),
      });
    } catch {}
  };

  // Phones: the floating buttons step aside while you scroll down (so they never sit on what you are
  // reading) and come back the moment you scroll up or reach the top.
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const phone = window.innerWidth < 768;
      const hide = phone && y > 80 && y > last + 4;
      const show = !phone || y < 80 || y < last - 4;
      if (hide) document.documentElement.classList.add('ppfx-float-away');
      else if (show) document.documentElement.classList.remove('ppfx-float-away');
      if (Math.abs(y - last) > 4) last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); document.documentElement.classList.remove('ppfx-float-away'); };
  }, []);

  if (!currentUser) {
    // Guest / demo: only the Pakistan-news announcements are available.
    return (
      <div className="ppfx-global-float fixed top-[calc(env(safe-area-inset-top,0px)+0.75rem)] right-[calc(env(safe-area-inset-right,0px)+0.75rem)] z-[80] flex items-center gap-1.5">
        <DemoAnnouncements onOpenSubscription={onOpenSubscription} />
      </div>
    );
  }

  const unread = notifications.filter((item) => !item.read_at).length;
  const unreadMessages = notifications.filter((item) => !item.read_at && (item.type === 'MESSAGE' || item.type === 'GROUP_MESSAGE'));
  const openMessage = (n: AppNotification) => {
    markRead(n.id); setMsgOpen(false); setToast(null);
    const id = n.data?.senderId || n.data?.conversationWith;
    const username = n.data?.senderUsername;
    onOpenCommunication?.(n.type === 'MESSAGE' && id && username ? { id, username } : undefined);
  };

  const iconFor = (type: string) => {
    if (type === 'CALL') return <Phone className="w-4 h-4" />;
    if (type === 'GROUP' || type === 'GROUP_MESSAGE') return <Users className="w-4 h-4" />;
    return <MessageSquare className="w-4 h-4" />;
  };

  return (
    <>
      {isSubscriber && <LevelAlertBanner onOpen={openChart} />}
      {isSubscriber && <LevelAlertEnablePrompt />}
      <div className="ppfx-global-float fixed top-[calc(env(safe-area-inset-top,0px)+0.75rem)] right-[calc(env(safe-area-inset-right,0px)+0.75rem)] z-[80] flex items-center gap-1.5">
        {isSubscriber ? <AnnouncementsCenter /> : <DemoAnnouncements onOpenSubscription={onOpenSubscription} />}
        {onOpenCommunication && (
          <div className="relative">
            <button type="button" onClick={() => setMsgOpen((open) => !open)} title="Messages" aria-label="Messages" aria-expanded={msgOpen} className="relative p-2 rounded-xl bg-slate-950/95 border border-slate-700 hover:border-cyan-500/50">
              <MessageSquare className="w-4 h-4 text-cyan-300" />
              {unreadMessages.length > 0 && <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-emerald-500 text-white text-[9px] font-bold flex items-center justify-center">{unreadMessages.length > 99 ? '99+' : unreadMessages.length}</span>}
            </button>
            {msgOpen && (
              <div className="absolute right-0 mt-2 w-[min(320px,calc(100vw-1.5rem))] rounded-2xl bg-slate-950 border border-cyan-500/30 shadow-2xl p-2 z-[82]">
                <div className="flex items-center justify-between px-2 py-1 text-[11px] font-bold text-slate-300">
                  New messages
                  <button type="button" aria-label="Close messages" onClick={() => setMsgOpen(false)} className="text-slate-500 hover:text-slate-200"><X className="w-3.5 h-3.5" /></button>
                </div>
                {unreadMessages.length === 0 ? (
                  <button type="button" onClick={() => { setMsgOpen(false); onOpenCommunication(); }} className="w-full text-left rounded-xl px-3 py-3 text-[11px] text-slate-400 hover:bg-white/5">Open Contacts</button>
                ) : unreadMessages.slice(0, 8).map((notification) => (
                  <button key={notification.id} type="button" onClick={() => openMessage(notification)} className="w-full text-left rounded-xl px-3 py-2 hover:bg-white/5">
                    <div className="text-xs font-bold text-slate-100">{notification.title}</div>
                    <div className="text-[11px] text-slate-400 truncate">{notification.body}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <button type="button" onClick={() => updateSettings(!muted, soundEnabled)} title={muted ? 'Unmute notifications' : 'Mute notifications'} className="relative p-2 rounded-xl bg-slate-950/95 border border-slate-700 text-slate-300 shadow-xl">
          {muted ? <BellOff className="w-4 h-4 text-rose-300" /> : <Bell className="w-4 h-4 text-cyan-300" />}
          {unread > 0 && <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">{unread > 99 ? '99+' : unread}</span>}
        </button>
        <button type="button" onClick={() => updateSettings(muted, !soundEnabled)} title={soundEnabled ? 'Disable notification sound' : 'Enable notification sound'} className="p-2 rounded-xl bg-slate-950/95 border border-slate-700 text-slate-300 shadow-xl">
          {soundEnabled ? <Volume2 className="w-4 h-4 text-emerald-300" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
        </button>
      </div>

      {toast && (
        <div className="fixed top-[calc(env(safe-area-inset-top,0px)+3.5rem)] right-3 z-[81] w-[min(360px,calc(100vw-1.5rem))] rounded-2xl bg-slate-950 border border-cyan-500/30 shadow-2xl p-3">
          <div className="flex items-start gap-2">
            <div className="p-2 rounded-xl bg-blue-500/10 text-cyan-300">{iconFor(toast.type)}</div>
            <button type="button" onClick={() => setToast(null)} className="ml-auto text-slate-500 hover:text-slate-200"><X className="w-4 h-4" /></button>
          </div>
          <button type="button" onClick={() => { if (toast.type === 'MESSAGE' || toast.type === 'GROUP_MESSAGE') openMessage(toast); else { markRead(toast.id); setToast(null); onOpenCommunication?.(); } }} className="mt-2 text-left w-full">
            <div className="text-xs font-bold text-slate-100">{toast.title}</div>
            <div className="text-[11px] text-slate-400 mt-1">{toast.body}</div>
          </button>
        </div>
      )}
    </>
  );
};
