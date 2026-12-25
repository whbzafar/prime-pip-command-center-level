/** Prime's specialists as the voice and chat tools name them. server/agent/core/team.test.ts checks that this list matches the real team. */
export const EXPERTS: Record<string, string> = {
  researcher: 'reports with sources', checker: 'is a claim true', analyst: 'both sides on a market', tester: 'backtest an idea', coder: 'Pine Script', data: 'their own trade journal', web: 'find something exact on a website',
  tradeplan: 'trading plan and money rules', scientist: 'maths, physics, logic with checked steps', numbers: 'statistics, budgets, spreadsheets', writer: 'articles, letters, applications, CVs, speeches', script: 'video scripts, shorts, stories', teacher: 'lessons, courses, quizzes, exam preparation, explanations', translator: 'translations',
  engineer: 'complete code in any language', codecheck: 'finds bugs and security holes in code', architect: 'plans an app or system', designer: 'brand, interface and page design', marketer: 'growth plans, content, SEO, ads', business: 'business plans, prices, offers', contracts: 'explains contracts and their risks', planner: 'realistic plans and routines', adviser: 'weighs a decision', helper: 'computer, phone and MetaTrader problems',
};
export const OWNER_ONLY: Record<string, string> = { manager: 'big tasks with several parts', computer: 'files on his computer', doctor: 'why the terminal is slow' };
export const MEMBER_IDS = Object.keys(EXPERTS); export const OWNER_IDS = ['auto', ...Object.keys(OWNER_ONLY), ...MEMBER_IDS];
export const listOf = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `${k} (${v})`).join(', ');
