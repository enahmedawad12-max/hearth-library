import { periodRange } from '../core/dates.js';
import { finishes, id, str, int, day, stamps, ValidationError } from '../books/model.js';
import { totals } from '../reading/stats.js';

export const METRICS = ['books', 'pages', 'minutes', 'days'];
export const PERIODS = ['day', 'week', 'month', 'year', 'custom'];

export function cleanGoal(r) {
  if (!METRICS.includes(r.metric)) throw new ValidationError('metric', 'type');
  if (!PERIODS.includes(r.period)) throw new ValidationError('period', 'type');
  const custom = r.period === 'custom';
  const g = {
    id: id(r.id), title: str(r.title, 'title', 200), metric: r.metric, period: r.period,
    target: int(r.target || 'x', 'target', 1, 1e7),
    start: day(r.start, 'start', custom), end: day(r.end, 'end', custom), ...stamps(r),
  };
  if (custom && g.end < g.start) throw new ValidationError('end', 'order');
  return g;
}

/** Recurring goals measure the period containing `now`; custom challenges use their own dates. */
export function goalProgress(goal, books, sessions, now, weekStart = 1) {
  const [from, to] = goal.period === 'custom' ? [goal.start, goal.end] : periodRange(goal.period, now, weekStart);
  const value = goal.metric === 'books'
    ? books.flatMap(finishes).filter(d => d >= from && d <= to).length
    : totals(sessions, from, to)[goal.metric];
  return { value, from, to, percent: Math.min(100, Math.floor((value / goal.target) * 100)), done: value >= goal.target, ended: now > to, upcoming: now < from };
}
