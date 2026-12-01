import React, { useEffect, useState } from 'react';
import { agentApi, onSyncStatus } from '../../utils/agentCloud';
import { langName, savedLang } from '../../utils/agentVoice';
import { PlaybookView, type Playbook } from './PlaybookView';
import { JournalCoach } from './JournalCoach';
import { StudentTutor } from './StudentTutor';
import { CourseLearner } from './CourseLearner';
import { Mt5Audit } from './Mt5Audit';

/** Owner studio: write the playbook from everything taught, open the student tutor, and get a voice review of your journal. */
export const AgentStudio: React.FC = () => {
  const [tab, setTab] = useState<'course' | 'audit' | 'book' | 'tutor' | 'coach'>('course');
  const [mem, setMem] = useState<{ notes: number; rules: number; playbook: Playbook | null; tutorOn: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sync, setSync] = useState('');
  useEffect(() => onSyncStatus(setSync), []);
  const load = () => agentApi('/memory').then((j) => setMem({ notes: j.memory.notes.length, rules: j.memory.lessons.length, playbook: j.memory.playbook, tutorOn: j.memory.tutorOn })).catch((e) => setErr(e.message));
  useEffect(() => { void load(); }, [sync]);

  const write = async () => {
    setBusy(true); setErr('');
    try { const j = await agentApi('/playbook', { lang: langName(savedLang()) }); setMem((m) => (m ? { ...m, playbook: j.playbook } : m)); } catch (e: any) { setErr(e.message); }
    setBusy(false);
  };
  const setTutor = async (on: boolean) => { try { const j = await agentApi('/tutor/settings', { tutorOn: on }); setMem((m) => (m ? { ...m, tutorOn: j.tutorOn } : m)); } catch (e: any) { setErr(e.message); } };

  const card = 'rounded-2xl border border-white/10 bg-white/[0.03] p-4';
  return (
    <div className={card} data-testid="agent-studio">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-semibold">🏛 Agent Studio <span className="ml-1 text-xs font-normal text-slate-400">☁ account memory: {mem ? `${mem.notes} notes · ${mem.rules} rules` : '…'} {sync && `· ${sync}`}</span></h2>
        {([['course', '📚 Learn a course'], ['audit', '🔍 MT5 trade audit'], ['book', '📘 Playbook'], ['tutor', '🎓 Student tutor'], ['coach', '🎯 Journal coach']] as const).map(([id, l]) => <button key={id} onClick={() => setTab(id)} className={`rounded-full px-3 py-1 text-sm ${tab === id ? 'bg-amber-400 font-bold text-black' : 'border border-white/15 text-slate-300'}`}>{l}</button>)}
      </div>
      {err && <p className="mb-2 text-sm text-rose-300">{err}</p>}

      {tab === 'book' && (
        <div>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <p className="mr-auto text-sm text-slate-400">The agent writes a full strategy book only from what you taught: chapters, exact rules, worked examples, mistakes, checklists, and a list of gaps it will not guess. Language follows the agent's language setting.</p>
            <button data-testid="playbook-write" onClick={write} disabled={busy} className="rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-4 py-1.5 text-sm font-bold text-black disabled:opacity-50">{busy ? 'Writing your playbook (up to a minute)…' : mem?.playbook ? '↻ Rewrite with new lessons' : '✍ Write my playbook'}</button>
          </div>
          {mem?.playbook ? <><PlaybookView book={mem.playbook} lang={savedLang()} /><p className="mt-2 text-xs text-slate-500">Written {mem.playbook.at ? new Date(mem.playbook.at).toLocaleString() : ''} from {mem.playbook.basedOn?.notes ?? 0} notes and {mem.playbook.basedOn?.rules ?? 0} rules. Students see it only when the tutor is open.</p></> : <p className="text-sm text-slate-500">No playbook yet.</p>}
        </div>
      )}

      {tab === 'tutor' && (
        <div>
          <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-emerald-400/30 bg-emerald-500/5 p-3">
            <div className="mr-auto text-sm"><b>{mem?.tutorOn ? '🟢 Open to students' : '⚪ Closed to students'}</b><p className="text-xs text-slate-400">Paying students get a "Prime Tutor" page: they ask by voice or text in Urdu or English, answers come only from your lessons, they can read your playbook and get their own journal reviewed.</p></div>
            <button data-testid="tutor-toggle" onClick={() => setTutor(!mem?.tutorOn)} className={`rounded-xl px-4 py-1.5 text-sm font-bold ${mem?.tutorOn ? 'bg-rose-500 text-white' : 'bg-emerald-400 text-black'}`}>{mem?.tutorOn ? 'Close tutor' : 'Open tutor to students'}</button>
          </div>
          <p className="mb-2 text-xs text-slate-500">Preview: this is exactly what a student sees.</p>
          <StudentTutor preview />
        </div>
      )}

      {tab === 'course' && <CourseLearner />}
      {tab === 'audit' && <Mt5Audit />}
      {tab === 'coach' && <JournalCoach />}
    </div>
  );
};
export default AgentStudio;
