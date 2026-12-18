// Local calendar day as YYYY-MM-DD: daily rewards, missions and the daily challenge roll over at the
// player's midnight
export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function getTodayKey(): string {
  return toDateKey(new Date());
}

export function getYesterdayKey(): string {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return toDateKey(yesterday);
}

// Local ISO 8601 week (starting on Monday) with its year, as one number: 202651 for the 51st week
// of 2026. Weekly missions roll over when it changes, so the same week of another year differs.
export function getWeekKey(date: Date = new Date()): number {
  const dayFromMonday = (d: Date) => (d.getDay() + 6) % 7;
  // A week belongs to the year of its Thursday
  const thursday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - dayFromMonday(date) + 3);
  const year = thursday.getFullYear();
  const jan4 = new Date(year, 0, 4); // always in week 1
  const firstThursday = new Date(year, 0, 4 - dayFromMonday(jan4) + 3);
  // Rounded: a daylight saving change makes the gap an hour off from whole weeks
  const week = 1 + Math.round((thursday.getTime() - firstThursday.getTime()) / (7 * 86400000));
  return year * 100 + week;
}
