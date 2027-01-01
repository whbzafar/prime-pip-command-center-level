/**
 * Release dates that the publishers themselves have announced for a whole year. The live calendar only reaches about a month
 * ahead, so these fill the rest of the year. A date in the live calendar always wins (publishers move dates now and then), and
 * when a year is over the lists simply stop matching: nothing here can turn into an invented date.
 * Every list was copied from the page named in `url` on 1 January 2027.
 */
export interface OfficialDates { url: string; dates: string[] }
const days = (year: number, list: string): string[] => list.trim().split(/\s+/).map((d) => `${year}-${d}`);
/** One number per month, January to December; 0 = no release in that month. */
const monthly = (year: number, n: number[]): string[] => n.flatMap((d, i) => (d ? [`${year}-${String(i + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`] : []));

/** Days on which the interest-rate decision is announced. */
export const DECISION_DATES: Record<string, OfficialDates> = {
  // Revised on 12 Nov 2026: the October meeting is about strategy only and ends without a decision, so seven in 2027.
  USD: { url: 'https://www.federalreserve.gov/newsevents/pressreleases/monetary20261112a.htm', dates: [...days(2027, '01-27 03-17 04-28 06-09 07-28 09-15 11-17'), '2028-01-26'] },
  EUR: { url: 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html', dates: [...days(2027, '02-04 03-18 04-29 06-10 07-22 09-09 10-28 12-16'), ...days(2028, '02-03 03-23 05-04 06-08 07-20 09-07 10-12 12-07')] },
  GBP: { url: 'https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates', dates: days(2027, '02-04 03-18 04-29 06-17 07-29 09-16 11-04 12-16') },
  JPY: { url: 'https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm', dates: days(2027, '01-22 03-18 04-28 06-11 07-22 09-22 10-29 12-17') },
  CAD: { url: 'https://www.bankofcanada.ca/2026/07/bank-canada-publishes-2027-schedule-policy-interest-rate-announcements-other-major-publications/', dates: days(2027, '01-27 03-03 04-28 06-02 07-21 09-08 10-27 12-08') },
  AUD: { url: 'https://www.rba.gov.au/schedules-events/board-meeting-schedules.html', dates: [...days(2027, '02-09 03-23 05-04 06-22 08-10 09-28 11-02 12-14'), ...days(2028, '02-08 03-28 05-02 06-20 08-01 09-19 11-07 12-12')] },
  NZD: { url: 'https://www.rbnz.govt.nz/news-and-events/how-we-release-information/ocr-decision-dates-and-financial-stability-report-dates-to-feb-2028', dates: [...days(2027, '02-10 03-17 05-05 06-16 08-04 09-15 10-27 12-08'), '2028-02-09'] },
  CHF: { url: 'https://www.snb.ch/en/services-events/digital-services/event-schedule', dates: [...days(2027, '03-18 06-24 09-23 12-16'), '2028-03-23'] },
};

/**
 * Unscheduled decisions that the decision archive leaves out. Without them two cuts would look like one larger cut.
 * CHF: target range lowered by a full point to 0.5–1.5% on 20 Nov 2008 (snb.ch, press release pre_20081120).
 */
export const MISSED_DECISIONS: Record<string, Array<{ date: string; rate: number }>> = { CHF: [{ date: '2008-11-20', rate: 1 }] };

const PFEI = 'https://www.whitehouse.gov/wp-content/uploads/2026/10/FY2027-PFEI.pdf';
/** United States: the government's yearly schedule of its principal economic indicators. */
export const US_DATES: Record<string, OfficialDates> = {
  jobs: { url: PFEI, dates: monthly(2027, [8, 5, 5, 2, 7, 4, 2, 6, 3, 8, 5, 3]) },
  cpi: { url: PFEI, dates: monthly(2027, [13, 11, 10, 13, 12, 10, 14, 11, 14, 14, 10, 10]) },
  ppi: { url: PFEI, dates: monthly(2027, [14, 12, 12, 14, 13, 11, 15, 10, 10, 15, 12, 15]) },
  eci: { url: PFEI, dates: monthly(2027, [29, 0, 0, 30, 0, 0, 30, 0, 0, 29, 0, 0]) },
  gdp: { url: PFEI, dates: monthly(2027, [28, 25, 31, 29, 27, 25, 29, 25, 30, 28, 24, 22]) },
  retail: { url: PFEI, dates: monthly(2027, [15, 17, 16, 16, 14, 16, 16, 16, 16, 15, 16, 15]) },
};
