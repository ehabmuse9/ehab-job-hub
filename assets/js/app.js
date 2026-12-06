/* Ehab Job Hub - app shell: theme, routing, data loading. */
import * as store from './store.js';
import * as data from './data.js';
import * as views from './views.js';

const root = document.getElementById('view');
const footerStatus = document.getElementById('footer-status');
const themeButton = document.getElementById('theme-toggle');
const toastEl = document.getElementById('toast');

export const state = {
  jobs: [],
  generatedAt: '',
  generatedBy: '',
  loadError: '',
  warnings: [],
  runs: [],
  prefs: {},
  defaults: {},
  filters: Object.assign({}, views.EMPTY_FILTERS),
  searchText: '',
};

let toastTimer = null;

export function toast(message) {
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
}

export const ctx = {
  state,
  toast,
  refresh: () => render(),
  reload: async () => { await loadAll(); render(); },
  go: (hash) => { if (location.hash === hash) render(); else location.hash = hash; },
};

function applyTheme() {
  const saved = localStorage.getItem(store.KEYS.theme);
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const theme = saved || (prefersDark ? 'dark' : 'light');
  document.documentElement.setAttribute('data-theme', theme);
  if (themeButton) themeButton.textContent = theme === 'dark' ? '☀' : '◐';
}

function toggleTheme() {
  const now = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', now);
  localStorage.setItem(store.KEYS.theme, now);
  if (themeButton) themeButton.textContent = now === 'dark' ? '☀' : '◐';
}

async function loadAll() {
  try {
    state.defaults = await data.loadDefaultPreferences();
  } catch (err) {
    console.warn('[jobhub] default preferences could not be loaded', err);
    state.defaults = {};
  }
  state.prefs = store.loadPrefs(state.defaults);

  try {
    const result = await data.loadJobs();
    state.jobs = result.jobs;
    state.generatedAt = result.generatedAt;
    state.generatedBy = result.generatedBy;
    state.warnings = result.warnings;
    state.loadError = '';
  } catch (err) {
    state.jobs = [];
    state.generatedAt = '';
    state.warnings = [];
    state.loadError = err.message || String(err);
  }

  try {
    const history = await data.loadSearchHistory();
    state.runs = history.runs;
  } catch (err) {
    console.warn('[jobhub] search history could not be loaded', err);
    state.runs = [];
  }
  updateFooter();
}

function updateFooter() {
  if (!footerStatus) return;
  if (state.loadError) {
    footerStatus.textContent = 'Job data could not be loaded';
    return;
  }
  footerStatus.textContent = state.generatedAt
    ? 'Job data published ' + views.fmtDate(state.generatedAt) + ' by ' + (state.generatedBy || 'Instinct')
    : 'No job data published yet';
}

function currentRoute() {
  const raw = (location.hash || '').replace(/^#\/?/, '');
  const parts = raw.split('/').filter(Boolean);
  return { section: parts[0] || 'dashboard', param: parts.slice(1).join('/') };
}

function render() {
  const { section, param } = currentRoute();
  const routes = {
    dashboard: views.mountDashboard,
    jobs: views.mountJobs,
    job: views.mountJob,
    preferences: views.mountPreferences,
    tracker: views.mountTracker,
    documents: views.mountDocuments,
    history: views.mountHistory,
  };
  const mount = routes[section] || routes.dashboard;
  document.querySelectorAll('[data-nav]').forEach((link) => {
    const target = link.dataset.nav;
    const active = target === section || (section === 'job' && target === 'jobs');
    link.classList.toggle('active', active);
  });
  root.innerHTML = '';
  try {
    mount(root, ctx, param);
  } catch (err) {
    console.error('[jobhub] view failed', err);
    root.innerHTML = '<div class="banner bad">This page hit an error: ' + views.esc(err.message || String(err)) + '</div>';
  }
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
}

if (themeButton) themeButton.addEventListener('click', toggleTheme);
window.addEventListener('hashchange', render);
applyTheme();
loadAll().then(render).catch((err) => {
  console.error(err);
  render();
});
