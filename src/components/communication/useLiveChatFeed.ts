import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { getStoredToken } from '../../utils/authClient';
import { isConversationMessage } from '../../utils/liveChatMessages';
import type { ChatMessage } from '../CommunityChat';

function headers(): Record<string, string> {
  const token = getStoredToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function useLiveChatFeed(userId: string | undefined, active: boolean, connected: boolean) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isFeedLoading, setIsFeedLoading] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);
  const requestRefresh = useRef<() => void>(() => {});
  const refresh = useCallback(() => requestRefresh.current(), []);

  useEffect(() => {
    setMessages([]);
    setFeedError(null);
  }, [userId]);

  useEffect(() => {
    if (!userId || !active) return;
    const stop = new AbortController();
    let timer: number | undefined;
    let loading = false;
    let queued = false;
    let first = true;

    const request = () => {
      if (stop.signal.aborted || document.hidden || !navigator.onLine) return;
      if (loading) { queued = true; return; }
      if (timer === undefined) timer = window.setTimeout(() => {
        timer = undefined;
        void load();
      }, 120);
    };

    async function load() {
      if (stop.signal.aborted || document.hidden || !navigator.onLine) return;
      loading = true;
      if (first) setIsFeedLoading(true);
      try {
        const response = await fetch('/api/community/messages', {
          credentials: 'include',
          cache: 'no-store',
          headers: headers(),
          signal: AbortSignal.any([stop.signal, AbortSignal.timeout(10_000)]),
        });
        const data = await response.json();
        if (!response.ok || !Array.isArray(data.messages)) throw new Error(data.error || 'Live Chat is temporarily unavailable.');
        if (stop.signal.aborted) return;
        const incoming = (data.messages as ChatMessage[]).filter(isConversationMessage);
        setMessages(previous => {
          const reactions = new Map(previous.filter(message => message.reactions).map(message => [message.id, message.reactions]));
          const current = incoming.map(message => reactions.has(message.id) ? { ...message, reactions: reactions.get(message.id) } : message);
          return [...current, ...previous.filter(message => message.id.startsWith('pending-'))];
        });
        setFeedError(null);
      } catch (error) {
        if (!stop.signal.aborted) setFeedError(error instanceof Error ? error.message : 'Live Chat is temporarily unavailable.');
      } finally {
        first = false;
        loading = false;
        if (!stop.signal.aborted) {
          setIsFeedLoading(false);
          if (queued) { queued = false; request(); }
        }
      }
    }

    requestRefresh.current = request;
    void load();
    const poll = window.setInterval(request, connected ? 45_000 : 12_000);
    document.addEventListener('visibilitychange', request);
    window.addEventListener('online', request);
    return () => {
      stop.abort();
      requestRefresh.current = () => {};
      window.clearTimeout(timer);
      window.clearInterval(poll);
      document.removeEventListener('visibilitychange', request);
      window.removeEventListener('online', request);
    };
  }, [userId, active, connected]);

  return { messages, setMessages, isFeedLoading, feedError, refresh };
}

export function useVisibleChatReceipts(
  viewport: RefObject<HTMLDivElement | null>, messages: ChatMessage[], userId: string | undefined, active: boolean, portalMounted: boolean,
) {
  const recorded = useRef(new Set<string>());
  useEffect(() => { recorded.current = new Set(); }, [userId]);

  useEffect(() => {
    const root = viewport.current;
    if (!active || !root || !userId || !('IntersectionObserver' in window)) return;
    const stop = new AbortController();
    const known = recorded.current;
    const pending = new Set<string>();
    let timer: number | undefined;
    let sending = false;

    async function submit() {
      timer = undefined;
      if (sending || document.hidden || !navigator.onLine || stop.signal.aborted || !pending.size) return;
      sending = true;
      const messageIds = [...pending];
      pending.clear();
      try {
        const response = await fetch('/api/community/messages/seen', {
          method: 'POST', credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...headers() },
          body: JSON.stringify({ messageIds }),
          signal: AbortSignal.any([stop.signal, AbortSignal.timeout(8_000)]),
        });
        if (response.ok) messageIds.forEach(id => known.add(id));
      } catch { /* A later refresh or visibility change retries. */ }
      finally {
        sending = false;
        if (pending.size && !stop.signal.aborted) schedule();
      }
    }

    const schedule = () => { if (timer === undefined) timer = window.setTimeout(() => { void submit(); }, 260); };
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).dataset.unseenChatId;
        if (id && !known.has(id) && entry.isIntersecting && entry.intersectionRatio >= 0.1) pending.add(id);
        else if (id) pending.delete(id);
      }
      if (pending.size) schedule();
    }, { root, threshold: [0, 0.1] });

    root.querySelectorAll('[data-unseen-chat-id]').forEach(element => observer.observe(element));
    document.addEventListener('visibilitychange', schedule);
    window.addEventListener('online', schedule);
    return () => {
      stop.abort();
      observer.disconnect();
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', schedule);
      window.removeEventListener('online', schedule);
    };
  }, [viewport, messages, userId, active, portalMounted]);
}
