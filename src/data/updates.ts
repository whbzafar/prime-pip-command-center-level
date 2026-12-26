/**
 * WHAT'S NEW — the list behind the "What's new" button. Newest first.
 *
 * Add an entry here in the same change that adds or improves something users can notice. Write it for a trader, not a developer:
 * what they can do now, and where. Everyone who has not seen it gets a badge and one short notice. Never reuse an id.
 *   kind      new = something that was not there before · improved = better or faster than before · fixed = a fault that is gone
 *   tab       the category its "Open" button goes to (leave out when there is nothing to open)
 *   audience  'owner' = only the owner sees it (default: everyone)
 */
export type UpdateKind = 'new' | 'improved' | 'fixed';
export interface UpdateEntry { id: string; date: string; kind: UpdateKind; title: string; detail: string; tab?: string; audience?: 'owner' }

export const UPDATES: UpdateEntry[] = [
  { id: 'build-status', date: '2026-12-26', kind: 'new', title: 'Check your terminal version',
    detail: 'Open the gift icon beside Announcements to check for updates. Save any unfinished work before choosing Update now.' },
  { id: 'broker-share-links', date: '2026-12-26', kind: 'fixed', title: 'Share the chart you marked up', tab: 'PRO_TRADING',
    detail: 'Choose Share, check the image, broker and timeframe, then select Create & copy link. Anyone with the link can see the image and its visible notes.' },
  { id: 'replay-revisit', date: '2026-12-26', kind: 'improved', title: 'Reopen recent replay charts faster', tab: 'BACKTESTING',
    detail: 'Backtesting reuses closed candles for the same broker, pair and intraday timeframe until the next candle closes.' },
  { id: 'trade-feed-recovery', date: '2026-12-26', kind: 'fixed', title: 'Find hourly setups in Announcements',
    detail: 'Open Trade to see Upcoming and Ready setups. The Log keeps earlier events separate while the feed checks for fresh candles.' },
  { id: 'prime-routing', date: '2026-12-26', kind: 'improved', title: 'Ask Prime learns which models respond reliably',
    detail: 'Prime uses recent response times and failures to choose among available models for similar tasks. These measurements exclude chat text.' },
  { id: 'prime-pro-team', date: '2026-12-26', kind: 'new', title: 'Prime Pro: an expert for every field', tab: 'PRIME_AGENT', audience: 'owner',
    detail: 'Write what you need in Prime’s Team and Prime chooses one of 27 experts: writer, script writer, teacher, translator, software engineer, designer, marketing, business, numbers, contracts and more. Two versions are written by different models, two others review them, and the best one is improved. You see every stage, and you can save the result as PDF, Word, PowerPoint or Excel.' },
  { id: 'prime-builder-team', date: '2026-12-26', kind: 'improved', title: 'Prime Builder plans, reviews and tests your app', tab: 'PRIME_AGENT', audience: 'owner',
    detail: 'Every app is planned first, written as real files, read by a second model and tried out in your own browser at desktop and phone size, with every button pressed. What fails is repaired. Your server no longer needs its own browser for this, so nobody else has to wait.' },
  { id: 'ask-prime-experts', date: '2026-12-26', kind: 'improved', title: 'Ask Prime for finished work',
    detail: 'Ask for a plan, letter, CV, video script, lesson, translation, code, budget or an explained contract. An expert works on it in the background, it is reviewed, and the finished work arrives in your chat. You have a few of these every day.' },
  { id: 'light-pdf', date: '2026-12-25', kind: 'improved', title: 'PDF files are ready right away',
    detail: 'PDFs in English, Urdu and Arabic are now made in a moment instead of minutes, and making one no longer slows the terminal down for everyone else.' },
  { id: 'mission-facts', date: '2026-12-25', kind: 'fixed', title: 'Prime Mission uses what it already found', tab: 'PRIME_AGENT', audience: 'owner',
    detail: 'Prime no longer asks you for a price that an earlier step already found, and it no longer makes the same document twice: the final check now sees what is in the file and how many pages it has.' },
  { id: 'no-more-freezes', date: '2026-12-25', kind: 'fixed', title: 'The terminal no longer stops for seconds',
    detail: 'Reading the options data for the gamma levels could hold up every page for many seconds. That calculation is now several times lighter, with exactly the same results.' },
  { id: 'prime-no-waiting', date: '2026-12-25', kind: 'fixed', title: 'Prime no longer waits for a silent AI model', tab: 'PRIME_AGENT', audience: 'owner',
    detail: 'When a model does not answer in time, Prime asks the next one. The three Groq models work with your key now, and Particle-1 replaces a model that is no longer free. Prime Sight also names what the server was busy with when it stood still.' },
  { id: 'ask-prime-helpers', date: '2026-12-25', kind: 'new', title: 'Ask Prime can do longer work for you',
    detail: 'Ask for research with sources, a fact check, both sides of a market, a tested idea, Pine Script or an answer from your own journal. Prime works on it in the background and writes the answer into your chat. You have a few of these every day.' },
  { id: 'ask-prime-second-opinion', date: '2026-12-25', kind: 'improved', title: 'Second opinion in Ask Prime',
    detail: 'Say “double-check this” or “give me a second opinion”. Several AI models answer on their own, and you get one checked answer that also shows where they disagree.' },
  { id: 'prime-mission', date: '2026-12-25', kind: 'new', title: 'Prime Mission: Prime does the whole job', tab: 'PRIME_AGENT', audience: 'owner',
    detail: 'Give one goal. Prime plans it, works with all his tools (web, market, code, files, your computer), and shows the evidence for every requirement. Anything that changes your computer waits for your yes.' },
  { id: 'prime-admin-only', date: '2026-12-25', kind: 'improved', title: 'Prime Agent opens for the admin only', tab: 'PRIME_AGENT', audience: 'owner',
    detail: 'Whichever link, button or notification somebody else uses, the category stays closed and says so. Members keep Ask Prime with all the AI you connected.' },
  { id: 'chart-go-to-date', date: '2026-12-24', kind: 'new', title: 'Open any date in Unlimited Charts', tab: 'CHART_ANALYSIS',
    detail: 'Press “Go to date”, choose a day and time, and the chart opens there straight away. It works on one chart or on all of them together. Press “Live” to return to the current price.' },
  { id: 'whats-new', date: '2026-12-24', kind: 'new', title: 'What’s new',
    detail: 'This list. When something is added, improved or fixed, a number appears on the button, and you can read here exactly what changed.' },
  { id: 'faster-start', date: '2026-12-24', kind: 'improved', title: 'The terminal opens faster',
    detail: 'The first download is almost half the size, so the first screen appears sooner, most of all on phones and slow connections. Gold SBT charts are prepared in advance for each new candle.' },
  { id: 'prime-team', date: '2026-12-24', kind: 'new', title: 'Prime’s Team: ten specialist agents', tab: 'PRIME_AGENT', audience: 'owner',
    detail: 'Manager, Researcher, Fact checker, Market analyst, Strategy tester, Pine coder, Trade data analyst, Web agent, Computer assistant and System doctor. Give one a goal by text or voice, watch it, change direction or stop it.' },
  { id: 'prime-models', date: '2026-12-24', kind: 'new', title: 'Prime Models: ten free AI models', tab: 'PRIME_AGENT', audience: 'owner',
    detail: 'Add two free keys once, and Prime can use models from seven companies. “Ask all” lets several answer the same question and shows where they disagree.' },
  { id: 'prime-drive', date: '2026-12-24', kind: 'new', title: 'Prime Drive: Prime uses your computer', tab: 'PRIME_AGENT', audience: 'owner',
    detail: 'With your permission each time, Prime sees your Windows screen and uses the mouse and keyboard. It needs Prime Companion 1.1 on that computer.' },
  { id: 'prime-sight', date: '2026-12-24', kind: 'new', title: 'Prime Sight: a live view of the terminal', tab: 'PRIME_AGENT', audience: 'owner',
    detail: 'Prime sees which part is slow or failing, which outside service it waits for, and how fast the page feels to real visitors.' },
  { id: 'sbt-first-view', date: '2026-12-22', kind: 'improved', title: 'SBT chart appears in stages', tab: 'PRO_TRADING',
    detail: 'The latest candles are drawn first while the full history is still being worked out, and the chart tells you which stage it is in.' },
  { id: 'broker-recovery', date: '2026-12-22', kind: 'fixed', title: 'Charts recover from broken price history', tab: 'PRO_TRADING',
    detail: 'When the price source stops halfway or sends nothing, the chart now asks again.' },
  { id: 'sbt-course-sections', date: '2026-12-21', kind: 'new', title: 'Pro SBT Course: Time Frame, Risk and Psychology', tab: 'SBT_MODELS',
    detail: 'Three new sections: choosing time frames, risk management with break-even and partial closing, and trading psychology.' },
  { id: 'themes-10', date: '2026-12-21', kind: 'improved', title: '10 new themes',
    detail: 'The old colour sets were replaced with 10 themes that restyle the whole terminal. Open them with the themes button at the top right.' },
  { id: 'share-chart', date: '2026-12-21', kind: 'improved', title: 'Shared charts keep your markings', tab: 'PRO_TRADING',
    detail: 'A chart you share now shows your drawings, with the same broker and time frame you were using.' },
  { id: 'sbt-trial', date: '2026-12-21', kind: 'new', title: '30-minute SBT chart trial', tab: 'PRO_TRADING',
    detail: 'New sign-ups and terminal subscribers can try the SBT chart once for 30 minutes.' },
  { id: 'fundamentals-reasons', date: '2026-12-20', kind: 'improved', title: 'Fundamentals explains missing scores', tab: 'FUNDAMENTAL_INDICATORS',
    detail: 'Assets without a score are listed together with the reason.' },
];
