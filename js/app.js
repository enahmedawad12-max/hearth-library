import { h } from './core/dom.js';
import { t, setLang } from './core/i18n.js';
import { state, reload, DEFAULTS } from './core/store.js';
import { connect } from './database/repo.js';
import { onDataChange, toast } from './ui/components.js';
import { libraryView, bookView } from './books/views.js';
import { shelvesView } from './shelves/view.js';
import { readingView } from './reading/view.js';
import { journalView } from './journal/view.js';
import { goalsView } from './goals/view.js';
import { homeView, statsView } from './analytics/views.js';
import { settingsView } from './backup/view.js';
import { ICONS } from './ui/icons.js';

const ROUTES = { home: homeView, library: libraryView, shelves: shelvesView, reading: readingView, journal: journalView, goals: goalsView, stats: statsView, settings: settingsView, book: bookView, more: moreView };
const NAV = ['home', 'library', 'reading', 'journal', 'shelves', 'goals', 'stats', 'settings', 'more'];
const icon = name => { const s = document.createElement('span'); s.className = 'icon'; s.setAttribute('aria-hidden', 'true'); s.innerHTML = ICONS[name]; return s; }; // static, trusted SVG only

function moreView() {
  return [h('h1', {}, t('more')), h('ul', { class: 'rows' }, ['shelves', 'goals', 'stats', 'settings'].map(n => h('li', {}, h('a', { class: 'row', href: '#/' + n }, icon(n), t(n)))))];
}

let turn = 0, lastPath = '';
async function render() {
  const mine = ++turn;
  const [, name = 'home', arg] = location.hash.split('/');
  const route = ROUTES[name] ? name : 'home';
  document.documentElement.dataset.theme = state.settings.theme;
  document.querySelector('meta[name=theme-color]').content = state.settings.theme === 'light' ? '#e9dfc8' : '#1d130d';
  const content = await ROUTES[route](arg);
  if (mine !== turn) return;
  const main = document.getElementById('main'), moved = lastPath !== location.hash, y = scrollY;
  main.replaceChildren(...content.flat(Infinity).filter(Boolean));
  const current = route === 'book' ? 'library' : route;
  document.getElementById('nav').replaceChildren(...NAV.map(n => h('a', {
    href: '#/' + n, class: 'nav-' + n, 'aria-current': current === n || (n === 'more' && ['shelves', 'goals', 'stats', 'settings'].includes(current)) ? 'page' : null,
  }, icon(n), h('span', {}, t(n)))));
  const skip = document.querySelector('.skip');
  skip.textContent = t('skip');
  skip.onclick = e => { e.preventDefault(); main.focus(); };
  document.title = `${t(current)} – ${t('app')}`;
  lastPath = location.hash;
  if (moved) { scrollTo(0, 0); main.focus({ preventScroll: true }); } else scrollTo(0, y);
}

const channel = 'BroadcastChannel' in window ? new BroadcastChannel('hearth') : null;
const update = async () => { await reload(); setLang(state.settings.lang); await render(); };

async function registerWorker() {
  if (!('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.register('./sw.js');
  let asked = false;
  const offer = worker => toast(t('updateReady'), { label: t('reload'), run: () => { asked = true; worker.postMessage('skip-waiting'); } });
  if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const w = reg.installing;
    w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) location.reload(); });
}

async function start() {
  setLang(navigator.language?.startsWith('ar') ? 'ar' : 'en');
  document.getElementById('main').textContent = t('loading');
  try {
    DEFAULTS.lang = navigator.language?.startsWith('ar') ? 'ar' : 'en';
    await connect();
    onDataChange(async () => { await update(); channel?.postMessage('changed'); });
    await update();
  } catch (e) {
    console.error(e);
    document.getElementById('main').textContent = t('dbError', { m: e?.message ?? e });
    return;
  }
  addEventListener('hashchange', render);
  channel?.addEventListener('message', update);
  addEventListener('db-outdated', () => toast(t('outdated'), { label: t('reload'), run: () => location.reload() }));
  navigator.storage?.persist?.().catch(() => {});
  registerWorker().catch(e => console.warn('Service worker unavailable:', e.message));
  document.documentElement.dataset.ready = 'true';
}
start();
