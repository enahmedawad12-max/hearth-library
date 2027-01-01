import { h } from '../core/dom.js';
import { t, fmtDate } from '../core/i18n.js';
import { today } from '../core/dates.js';
import { state } from '../core/store.js';
import { save, remove, newId } from '../database/repo.js';
import { METRICS, PERIODS, goalProgress } from './progress.js';
import { formDialog, confirmDialog, button, bar, empty, refresh } from '../ui/components.js';

export function goalForm(goal) {
  const g = goal ?? { metric: 'books', period: 'year', start: today() };
  return formDialog({
    title: t(goal ? 'editGoal' : 'addGoal'),
    fields: [
      { name: 'title', label: t('goalTitle'), value: g.title, wide: true },
      { name: 'metric', label: t('metric'), type: 'select', value: g.metric, options: METRICS.map(m => [m, t('m_' + m)]) },
      { name: 'period', label: t('period'), type: 'select', value: g.period, options: PERIODS.map(p => [p, t('p_' + p)]) },
      { name: 'target', label: t('target'), type: 'number', value: g.target },
      { name: 'start', label: `${t('start')} (${t('p_custom')})`, type: 'date', value: g.start },
      { name: 'end', label: `${t('end')} (${t('p_custom')})`, type: 'date', value: g.end },
    ],
    onSubmit: v => save('goals', { ...g, ...v, id: goal?.id ?? newId() }),
  });
}

export const measure = g => goalProgress(g, state.books, state.sessions, today(), state.settings.weekStart);

export function goalCard(g, editable = true) {
  const p = measure(g);
  const name = g.title || `${t('p_' + g.period)}: ${t('m_' + g.metric)}`;
  return h('article', { class: 'card goal' + (p.done ? ' done' : '') },
    h('h3', { dir: 'auto' }, name),
    h('p', {}, t('ofTarget', { a: p.value, b: g.target }) + ' ' + t('m_' + g.metric)),
    bar(p.percent, name),
    h('p', { class: 'muted' }, [p.done ? t('done') : p.ended ? t('ended') : p.upcoming ? t('upcoming') : '', p.from === p.to ? fmtDate(p.from) : `${fmtDate(p.from)} – ${fmtDate(p.to)}`].filter(Boolean).join(' | ')),
    editable ? h('div', { class: 'actions start' }, button(t('edit'), () => goalForm(g), 'ghost small'),
      button(t('del'), async () => { if (await confirmDialog(t('deleteItem'), true)) { await remove('goals', g.id); refresh(); } }, 'ghost small')) : null);
}

export const goalsView = () => [
  h('header', { class: 'page-head' }, h('h1', {}, t('goals')), button(t('addGoal'), () => goalForm())),
  state.goals.length ? h('div', { class: 'cards' }, state.goals.map(g => goalCard(g))) : empty(t('noGoals')),
];
