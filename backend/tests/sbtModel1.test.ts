import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { SBT_RULES } from '../../src/data/sbtRules';
import { AUTHORITATIVE_SBT_MODELS } from '../../src/data/sbtModelsSourceData';
import { SBT_MODELS } from '../../src/data/sbtModelsData';
import { getSbtAssetPath } from '../../src/components/sbt/SbtModelsHub';

describe('SBT Model 1 (updated): Bullish and Bearish', () => {
  it('has the 8 updated rules, shared by both directions', () => {
    expect(SBT_RULES['SBT-01']).toHaveLength(8);
    expect(SBT_RULES['SBT-01'][0]).toMatch(/There must be a Bos/);
    expect(SBT_RULES['SBT-01'][2]).toMatch(/doji candle/);
    expect(SBT_RULES['SBT-01'][6]).toMatch(/First target will be area of 3/);
    expect(SBT_MODELS.find((m) => m.id === 'SBT-01')!.rules).toEqual(SBT_RULES['SBT-01']);
  });
  it('offers Bullish and Bearish, each with its own image that exists on disk', () => {
    const m = AUTHORITATIVE_SBT_MODELS.find((x) => x.id === 'SBT-01')!;
    expect(m.variations!.map((v) => v.id)).toEqual(['1-BULLISH', '1-BEARISH']);
    const bull = getSbtAssetPath(1, '1-BULLISH'); const bear = getSbtAssetPath(1, '1-BEARISH');
    expect(bull).not.toBe(bear);
    expect(getSbtAssetPath(1)).toBe(bull); // default view is bullish
    for (const p of [bull, bear]) expect(fs.existsSync(`public${p}`)).toBe(true);
  });
});

describe('SBT Model 2 (updated): Bullish and Bearish', () => {
  it('has the 6 updated rules shared by both directions', () => {
    expect(SBT_RULES['SBT-02']).toHaveLength(6);
    expect(SBT_RULES['SBT-02'][1]).toMatch(/overlaps with MB, before doing Bos/);
    expect(SBT_RULES['SBT-02'][5]).toMatch(/Partials close, Exit/);
    expect(SBT_MODELS.find((m) => m.id === 'SBT-02')!.rules).toEqual(SBT_RULES['SBT-02']);
  });
  it('switches between two existing images', () => {
    const m = AUTHORITATIVE_SBT_MODELS.find((x) => x.id === 'SBT-02')!;
    expect(m.variations!.map((v) => v.id)).toEqual(['2-BULLISH', '2-BEARISH']);
    const bull = getSbtAssetPath(2, '2-BULLISH'); const bear = getSbtAssetPath(2, '2-BEARISH');
    expect(bull).not.toBe(bear); expect(getSbtAssetPath(2)).toBe(bull);
    for (const p of [bull, bear]) expect(fs.existsSync(`public${p}`)).toBe(true);
  });
});

describe('SBT Model 3 (updated) and the new level labels', () => {
  it('has the 8 updated rules and two directions with existing images', () => {
    expect(SBT_RULES['SBT-03']).toHaveLength(8);
    expect(SBT_RULES['SBT-03'][1]).toMatch(/Fvg that overlaps with Mitigation Block/);
    expect(SBT_MODELS.find((m) => m.id === 'SBT-03')!.rules).toEqual(SBT_RULES['SBT-03']);
    const m = AUTHORITATIVE_SBT_MODELS.find((x) => x.id === 'SBT-03')!;
    expect(m.variations!.map((v) => v.id)).toEqual(['3-BULLISH', '3-BEARISH']);
    for (const v of ['3-BULLISH', '3-BEARISH']) expect(fs.existsSync(`public${getSbtAssetPath(3, v)}`)).toBe(true);
  });
});

import { withSbtLabel } from '../../src/utils/sbtLabels';
describe('SBT display labels', () => {
  it('adds the level labels to Models 1-3 only', () => {
    expect(withSbtLabel('SBT Model 1')).toBe('SBT Model 1 · D&S Lvl 2');
    expect(withSbtLabel('SBT Model (2)')).toBe('SBT Model (2) · D&S Lvl 1');
    expect(withSbtLabel('SBT Model 3 - Fair Value Gap')).toBe('SBT Model 3 · FVG Lvl 1 - Fair Value Gap');
    expect(withSbtLabel('SBT Model 10')).toBe('SBT Model 10 · Lvl 1');
    expect(withSbtLabel('SBT Model 7')).toBe('SBT Model 7 · Lvl 2');
    expect(withSbtLabel('SBT Model (8)')).toBe('SBT Model (8) · Lvl 1');
    expect(withSbtLabel('SBT Model 9')).toBe('SBT Model 9 · Lvl 2');
    expect(withSbtLabel(withSbtLabel('SBT Model 10'))).toBe('SBT Model 10 · Lvl 1');
    expect(withSbtLabel('SBT Model 4')).toBe('SBT Model 4 · OB Lvl 2');
    expect(withSbtLabel('SBT Model 5')).toBe('SBT Model 5 · OB Lvl 1');
    expect(withSbtLabel('SBT Model 6')).toBe('SBT Model 6');
  });
  it('is idempotent', () => { const once = withSbtLabel('SBT Model 1'); expect(withSbtLabel(once)).toBe(once); });
});

describe('SBT Model 4 (updated, OB Lvl 2)', () => {
  it('has the 8 updated rules, the bullish image and the label', () => {
    expect(SBT_RULES['SBT-04']).toHaveLength(8);
    expect(SBT_RULES['SBT-04'][1]).toMatch(/CISD\/OB at the area of 2/);
    expect(SBT_RULES['SBT-04'][6]).toMatch(/First target will be area of 3/);
    expect(SBT_MODELS.find((m) => m.id === 'SBT-04')!.rules).toEqual(SBT_RULES['SBT-04']);
    const m4 = AUTHORITATIVE_SBT_MODELS.find((x) => x.id === 'SBT-04')!;
    expect(m4.variations!.map((v) => v.id)).toEqual(['4-BULLISH', '4-BEARISH']);
    expect(getSbtAssetPath(4)).toBe('/SBT/model-04/bullish.webp');
    expect(getSbtAssetPath(4, '4-BEARISH')).toBe('/SBT/model-04/bearish.webp');
    for (const f of ['bullish', 'bearish']) expect(fs.existsSync(`public/SBT/model-04/${f}.webp`)).toBe(true);
    expect(SBT_MODELS.find((x) => x.id === 'SBT-04')!.variations.map((v) => v.id)).toEqual(['4-BULLISH', '4-BEARISH']);
  });
});

describe('SBT Model 5 (updated, OB Lvl 1): three multi-candle variations, both directions', () => {
  it('has the 8 updated rules', () => {
    expect(SBT_RULES['SBT-05']).toHaveLength(8);
    expect(SBT_RULES['SBT-05'][2]).toMatch(/overlap\/touch the area of MB/);
    expect(SBT_RULES['SBT-05'][7]).toMatch(/First target will be area of 3/);
    expect(SBT_MODELS.find((m) => m.id === 'SBT-05')!.rules).toEqual(SBT_RULES['SBT-05']);
  });
  it('offers six variations, each mapped to its own existing image', () => {
    const ids = ['5-1-BULLISH', '5-2-BULLISH', '5-3-BULLISH', '5-1-BEARISH', '5-2-BEARISH', '5-3-BEARISH'];
    const m = AUTHORITATIVE_SBT_MODELS.find((x) => x.id === 'SBT-05')!;
    expect(m.variations!.map((v) => v.id)).toEqual(ids);
    const paths = ids.map((id) => getSbtAssetPath(5, id));
    expect(new Set(paths).size).toBe(6);
    for (const p of paths) expect(fs.existsSync(`public${p}`)).toBe(true);
    expect(getSbtAssetPath(5)).toBe(paths[0]);
    expect(SBT_MODELS.find((x) => x.id === 'SBT-05')!.variations.map((v) => v.id)).toEqual(ids);
  });
});

describe('SBT Model 7 (updated): 7A / 7B views, Variation 2 and Wrong 7B', () => {
  const ids = ['7-A-BULLISH', '7-A-BEARISH', '7-A-WRONG-BULLISH', '7-A-WRONG-BEARISH', '7-A-R1-BULLISH', '7-A-R1-BEARISH', '7-A-R2-BULLISH', '7-A-R2-BEARISH', '7-B-BULLISH', '7-B-BEARISH', '7-B-VAR2', '7-B-WRONG'];
  it('has the 17 updated rules, shared by every view', () => {
    expect(SBT_RULES['SBT-07']).toHaveLength(17);
    expect(SBT_RULES['SBT-07'][8]).toMatch(/first inducement/);
    expect(SBT_RULES['SBT-07'][9]).toMatch(/IDM B, market creates a support which can be SND\/OB\/Two candle retracement/);
    expect(SBT_RULES['SBT-07'][16]).toMatch(/First target will be area of 3/);
    expect(SBT_MODELS.find((m) => m.id === 'SBT-07')!.rules).toEqual(SBT_RULES['SBT-07']);
  });
  it('offers twelve views, each with its own existing image; the wrong example is labelled', () => {
    const m = AUTHORITATIVE_SBT_MODELS.find((x) => x.id === 'SBT-07')!;
    expect(m.variations!.map((v) => v.id)).toEqual(ids);
    expect(m.variations!.find((v) => v.id === '7-B-WRONG')!.name).toBe('Wrong 7B');
    const paths = ids.map((id) => getSbtAssetPath(7, id));
    expect(new Set(paths).size).toBe(12);
    for (const p of paths) expect(fs.existsSync(`public${p}`)).toBe(true);
    expect(getSbtAssetPath(7)).toBe(paths[0]);
    expect(SBT_MODELS.find((x) => x.id === 'SBT-07')!.variations.map((v) => v.id)).toEqual(ids);
  });
});

describe('SBT Model 8 (updated images): 8A / 8B, bullish and bearish', () => {
  const ids = ['8-A-BULLISH', '8-A-BEARISH', '8-B-BULLISH', '8-B-BEARISH', '8-B-FVG-BULLISH', '8-B-FVG-BEARISH'];
  it('keeps its rules and offers four views with their own existing images', () => {
    expect(SBT_RULES['SBT-08A']).toHaveLength(6);
    const m = AUTHORITATIVE_SBT_MODELS.find((x) => x.id === 'SBT-08')!;
    expect(m.variations!.map((v) => v.id)).toEqual(ids);
    const paths = ids.map((id) => getSbtAssetPath(8, id));
    expect(new Set(paths).size).toBe(6);
    for (const p of paths) expect(fs.existsSync(`public${p}`)).toBe(true);
    expect(getSbtAssetPath(8)).toBe(paths[0]);
    expect(SBT_MODELS.find((x) => x.id === 'SBT-08')!.variations.map((v) => v.id)).toEqual(ids);
  });
});

describe('SBT Model 9 (updated images): two variations, bullish and bearish', () => {
  const ids = ['9-1-BULLISH', '9-2-BULLISH', '9-1-BEARISH', '9-2-BEARISH'];
  it('has the 9 updated rules and four views with their own existing images', () => {
    expect(SBT_RULES['SBT-09']).toHaveLength(9);
    expect(SBT_RULES['SBT-09'][2]).toMatch(/There is no idm present/);
    expect(SBT_RULES['SBT-09'][6]).toMatch(/close back above the LS/);
    expect(SBT_MODELS.find((x) => x.id === 'SBT-09')!.rules).toEqual(SBT_RULES['SBT-09']);
    const m = AUTHORITATIVE_SBT_MODELS.find((x) => x.id === 'SBT-09')!;
    expect(m.variations!.map((v) => v.id)).toEqual(ids);
    const paths = ids.map((id) => getSbtAssetPath(9, id));
    expect(new Set(paths).size).toBe(4);
    for (const p of paths) expect(fs.existsSync(`public${p}`)).toBe(true);
    expect(getSbtAssetPath(9)).toBe(paths[0]);
    expect(SBT_MODELS.find((x) => x.id === 'SBT-09')!.variations.map((v) => v.id)).toEqual(ids);
  });
});

describe('SBT Model 10 (updated images): 10A / 10B / 10B variation, bullish and bearish', () => {
  const ids = ['10-A-BULLISH', '10-A-BEARISH', '10-B-BULLISH', '10-B-BEARISH', '10-B2-BULLISH', '10-B2-BEARISH'];
  it('has the 7 updated rules and six views with their own existing images', () => {
    expect(SBT_RULES['SBT-10']).toHaveLength(7);
    expect(SBT_RULES['SBT-10'][2]).toMatch(/dont have any idm/);
    expect(SBT_RULES['SBT-10'][4]).toMatch(/close back above MB/);
    expect(SBT_MODELS.find((x) => x.id === 'SBT-10')!.rules).toEqual(SBT_RULES['SBT-10']);
    const m = AUTHORITATIVE_SBT_MODELS.find((x) => x.id === 'SBT-10')!;
    expect(m.variations!.map((v) => v.id)).toEqual(ids);
    const paths = ids.map((id) => getSbtAssetPath(10, id));
    expect(new Set(paths).size).toBe(6);
    for (const p of paths) expect(fs.existsSync(`public${p}`)).toBe(true);
    expect(getSbtAssetPath(10)).toBe(paths[0]);
    expect(SBT_MODELS.find((x) => x.id === 'SBT-10')!.variations.map((v) => v.id)).toEqual(ids);
  });
});

describe('SBT Model 11 (Deeper Model): 11A / 11B / 11C / 11C second, bullish and bearish', () => {
  const ids = ['11-A-BULLISH', '11-A-BEARISH', '11-B-BULLISH', '11-B-BEARISH', '11-C-BULLISH', '11-C-BEARISH', '11-C2-BULLISH', '11-C2-BEARISH'];
  it('has the 4 rules and eight views with their own existing images', () => {
    expect(SBT_RULES['SBT-11']).toHaveLength(4);
    expect(SBT_RULES['SBT-11'][0]).toMatch(/8B.*NOT.*8A/);
    expect(SBT_RULES['SBT-11'][1]).toMatch(/either an 8B or an 8A/);
    expect(SBT_RULES['SBT-11'][3]).toMatch(/Level 1 and Level 2 overlap/);
    expect(SBT_MODELS.find((x) => x.id === 'SBT-11')!.rules).toEqual(SBT_RULES['SBT-11']);
    const m = AUTHORITATIVE_SBT_MODELS.find((x) => x.id === 'SBT-11')!;
    expect(m.variations!.map((v) => v.id)).toEqual(ids);
    const paths = ids.map((id) => getSbtAssetPath(11, id));
    expect(new Set(paths).size).toBe(8);
    for (const p of paths) { expect(fs.existsSync(`public${p}`)).toBe(true); expect(fs.existsSync(`public${p.replace('.webp', '.thumb.webp')}`)).toBe(true); }
    expect(SBT_MODELS.find((x) => x.id === 'SBT-11')!.variations.map((v) => v.id)).toEqual(ids);
    expect(withSbtLabel('Deeper Model')).toBe('Deeper Model');
    expect(withSbtLabel('SBT Model 1')).toBe('SBT Model 1 · D&S Lvl 2');
  });
});

import { SBT_CONDITIONS, SBT_CONDITIONS_TOTAL } from '../../src/data/sbtConditions';
describe('SBT Conditions section', () => {
  it('lists conditions 1-4 with bullish and bearish images that exist; all five are listed', () => {
    expect(SBT_CONDITIONS_TOTAL).toBe(5);
    expect(SBT_CONDITIONS.map((c) => c.number)).toEqual([1, 2, 3, 4, 5]);
    expect(SBT_CONDITIONS[0].title).toMatch(/PD Array is already Mitigated/);
    expect(SBT_CONDITIONS[0].variations).toHaveLength(2);
    expect(SBT_CONDITIONS[1].variations).toHaveLength(2);
    const files: string[] = [];
    for (const c of SBT_CONDITIONS) {
      expect(c.appliesTo).toMatch(/7 to 10/);
      for (const v of c.variations) { expect(v.bullishImage).not.toBe(v.bearishImage); files.push(v.bullishImage, v.bearishImage); }
    }
    expect(new Set(files).size).toBe(files.length);
    for (const f of files) expect(fs.existsSync(`public${f.split("?")[0]}`), f).toBe(true); // the address may end in a version, ?v=…
  });
});

describe('SBT Model 6 (updated): single and multi-candle OB, bullish and bearish', () => {
  const ids = ['6-SINGLE-BULLISH', '6-SINGLE-BEARISH', '6-MULTI-BULLISH', '6-MULTI-BEARISH'];
  it('has the 6 updated rules and four views with their own existing images', () => {
    expect(SBT_RULES['SBT-06']).toHaveLength(6);
    expect(SBT_RULES['SBT-06'][5]).toMatch(/4 consecutive candles closing below the OB zone on H1/);
    expect(SBT_MODELS.find((x) => x.id === 'SBT-06')!.rules).toEqual(SBT_RULES['SBT-06']);
    const m = AUTHORITATIVE_SBT_MODELS.find((x) => x.id === 'SBT-06')!;
    expect(m.variations!.map((v) => v.id)).toEqual(ids);
    const paths = ids.map((id) => getSbtAssetPath(6, id));
    expect(new Set(paths).size).toBe(4);
    for (const p of paths) expect(fs.existsSync(`public${p}`)).toBe(true);
    expect(getSbtAssetPath(6)).toBe(paths[0]);
    expect(SBT_MODELS.find((x) => x.id === 'SBT-06')!.variations.map((v) => v.id)).toEqual(ids);
  });
});

import { SBT_USE_CASES, SBT_USE_CASES_OVERVIEW_IMAGE } from '../../src/data/sbtUseCases';
describe('SBT Use Cases section', () => {
  it('has the overview image and Finding Targets with bullish and bearish images and rules', () => {
    expect(fs.existsSync(`public${SBT_USE_CASES_OVERVIEW_IMAGE}`)).toBe(true);
    const t = SBT_USE_CASES.find((u) => u.id === 'UC-1-TARGETS')!;
    expect(t.title).toBe('Finding Targets');
    for (const d of [t.bullish!, t.bearish!]) { expect(fs.existsSync(`public${d.image}`)).toBe(true); expect(d.rules.join(' ')).toMatch(/141-161/); expect(d.rules.join(' ')).toMatch(/200/); }
    expect(t.bullish!.image).not.toBe(t.bearish!.image);
    const r = SBT_USE_CASES.find((u) => u.id === 'UC-2-RETRACEMENTS')!;
    expect(r.levels!.map((l) => l.kind)).toEqual(['Shallow retracement', 'Deep retracement']);
    expect(r.levels![0].text).toContain('23-38%');
    expect(r.levels![1].text).toContain('50-61.8%');
    expect(r.frameworks![0].rules).toHaveLength(5);
    expect(r.frameworks![0].question).toBe('How are we going to trade?');
    expect(r.subItems).toEqual(['Anticipating reversals', 'Finding major correction']);
  });
});
