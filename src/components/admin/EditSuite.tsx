import React, { useState } from 'react';
import { ALL_SKILLS, DEFAULT_EDIT, GRADES, SKILL_NAMES, readEdit, saveEdit, type EditStyle, type SkillId } from '../../utils/videoFx';

/** Edit Suite: what the video editor does to every recording. Saved in this browser and read by the recorder on every take;
 *  anything left on Auto is chosen by the agent for each video. */
export function EditSuite() {
  const [e, setE] = useState<EditStyle>(() => readEdit());
  const set = (p: Partial<EditStyle>) => setE((cur) => { const n = { ...cur, ...p }; saveEdit(n); return n; });
  const on = e.skills === 'auto' ? [] : e.skills;
  const toggle = (s: SkillId) => set({ skills: on.includes(s) ? (on.filter((x) => x !== s).length ? on.filter((x) => x !== s) : 'auto') : [...on, s] });
  return (
    <details className="w-full rounded-lg border border-amber-300/30 bg-slate-950/50 p-2" data-testid="edit-suite">
      <summary className="cursor-pointer text-xs font-semibold text-amber-200">Edit Suite: colour grade, effects, motion and sound for every recording</summary>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-200">
        <label className="inline-flex items-center gap-1">colour grade
          <select value={e.grade === 'auto' ? 'auto' : String(e.grade)} onChange={(ev) => set({ grade: ev.target.value === 'auto' ? 'auto' : Number(ev.target.value) })} className="rounded bg-slate-900 px-1 py-0.5" data-testid="edit-grade">
            <option value="auto">Auto (changes every video)</option>{GRADES.map((g, i) => <option key={g.name} value={i}>{g.name}</option>)}
          </select></label>
        <label className="inline-flex items-center gap-1">effect strength {Math.round(e.intensity * 100)}%
          <input type="range" min={30} max={160} value={Math.round(e.intensity * 100)} onChange={(ev) => set({ intensity: Number(ev.target.value) / 100 })} data-testid="edit-intensity" /></label>
        <label className="inline-flex items-center gap-1">music {Math.round(e.music * 100)}%
          <input type="range" min={0} max={150} value={Math.round(e.music * 100)} onChange={(ev) => set({ music: Number(ev.target.value) / 100 })} data-testid="edit-music" /></label>
        <label className="inline-flex items-center gap-1"><input type="checkbox" checked={e.grain} onChange={(ev) => set({ grain: ev.target.checked })} /> film grain</label>
        <label className="inline-flex items-center gap-1"><input type="checkbox" checked={e.vignette} onChange={(ev) => set({ vignette: ev.target.checked })} /> vignette</label>
        <button type="button" onClick={() => { saveEdit({ ...DEFAULT_EDIT }); setE({ ...DEFAULT_EDIT }); }} className="rounded bg-slate-800 px-2 py-0.5 text-amber-300" data-testid="edit-reset">Reset to Auto</button>
      </div>
      <p className="mt-2 text-[11px] text-slate-400">Effects: {e.skills === 'auto' ? 'Auto, the agent mixes 8 of the 14 for each video. Tap to choose your own.' : `${on.length} chosen by you.`}</p>
      <div className="mt-1 flex flex-wrap gap-1">
        {ALL_SKILLS.map((s) => <button key={s} type="button" onClick={() => toggle(s)} className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${on.includes(s) ? 'border-amber-300 bg-amber-300/20 text-amber-100' : 'border-slate-700 text-slate-400'}`} data-testid={`edit-skill-${s}`}>{SKILL_NAMES[s]}</button>)}
      </div>
    </details>
  );
}
