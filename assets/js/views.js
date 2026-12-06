/* Ehab Job Hub - views. Plain template functions, no framework. */
import * as store from './store.js';

export const EMPTY_FILTERS = {
  q: '',
  category: '',
  employment: '',
  remote: '',
  country: '',
  minSalary: '',
  seniority: '',
  minScore: '',
  verification: '',
  stage: '',
};

const STRONG_MATCH_SCORE = 75;

/* ---------- small helpers ---------- */

export function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

export function fmtDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return esc(String(value));
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function fmtDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return esc(String(value));
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function fmtMoney(job) {
  if (job.salary == null) return 'Not listed';
  const amount = job.salary.toLocaleString('en-US');
  return (job.currency ? job.currency + ' ' : '') + amount + ' / ' + (job.salary_period || 'month');
}

function scoreClass(score) {
  if (score == null) return 'low';
  if (score >= 80) return 'ok';
  if (score >= 60) return 'mid';
  return 'low';
}

function scoreText(score) {
  return score == null ? '—' : score + '%';
}

function verificationBadge(job) {
  const status = job.verification_status || 'unverified';
  if (status === 'verified') return '<span class="badge ok">Verified</span>';
  if (status === 'suspicious') return '<span class="badge bad">Suspicious</span>';
  if (status === 'rejected') return '<span class="badge bad">Rejected</span>';
  return '<span class="badge warn">Unverified</span>';
}

function stageBadge(jobId) {
  const entry = store.getTracker().items[jobId];
  if (!entry) return '<span class="badge neutral">New</span>';
  const tone = entry.stage === 'interview' ? 'ok' : (entry.stage === 'rejected' || entry.stage === 'closed') ? 'bad' : 'brand';
  return '<span class="badge ' + tone + '">' + esc(store.STAGE_LABELS[entry.stage] || entry.stage) + '</span>';
}

function jobById(state, id) {
  return state.jobs.find((job) => job.id === id) || null;
}

function uniqueValues(jobs, pick) {
  const seen = [];
  jobs.forEach((job) => {
    const value = pick(job);
    const values = Array.isArray(value) ? value : [value];
    values.forEach((v) => { if (v && !seen.includes(v)) seen.push(v); });
  });
  return seen.sort();
}

function matchesFilters(job, filters) {
  const tracker = store.getTracker().items[job.id];
  const stage = tracker ? tracker.stage : 'new';
  const q = filters.q.trim().toLowerCase();
  if (q) {
    const haystack = [job.title, job.company, job.location, job.description, job.category].join(' ').toLowerCase();
    if (!haystack.includes(q)) return false;
  }
  if (filters.category && job.category !== filters.category) return false;
  if (filters.employment && job.employment_type !== filters.employment) return false;
  if (filters.remote && job.remote_type !== filters.remote) return false;
  if (filters.country && !job.eligible_countries.includes(filters.country)) return false;
  if (filters.seniority && job.seniority !== filters.seniority) return false;
  if (filters.verification && job.verification_status !== filters.verification) return false;
  if (filters.stage && stage !== filters.stage) return false;
  if (filters.minSalary !== '' && Number(filters.minSalary) > 0) {
    if (job.salary == null || job.salary < Number(filters.minSalary)) return false;
  }
  if (filters.minScore !== '' && Number(filters.minScore) > 0) {
    if (job.match_score == null || job.match_score < Number(filters.minScore)) return false;
  }
  return true;
}

function download(filename, text, type) {
  const blob = new Blob([text], { type: type || 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (err) {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', 'readonly');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    area.remove();
    return ok;
  }
}

function pageHead(title, subtitle, actions) {
  return '<div class="page-head"><div><h1>' + esc(title) + '</h1>' +
    (subtitle ? '<p class="sub">' + subtitle + '</p>' : '') +
    '</div>' + (actions ? '<div class="row">' + actions + '</div>' : '') + '</div>';
}

function dataBanner(state, ctx) {
  let html = '';
  if (state.loadError) {
    html += '<div class="banner bad" style="margin-bottom:1rem"><strong>Job data could not be loaded.</strong><br>' +
      esc(state.loadError) + '<br><button class="btn sm" type="button" data-retry style="margin-top:.5rem">Try again</button></div>';
  }
  if (state.warnings && state.warnings.length) {
    html += '<div class="banner warn" style="margin-bottom:1rem"><strong>Some records were skipped or need a fix.</strong><ul style="margin:.4rem 0 0 1rem">' +
      state.warnings.map((w) => '<li>' + esc(w) + '</li>').join('') + '</ul></div>';
  }
  return html;
}

function bindRetry(root, ctx) {
  root.querySelectorAll('[data-retry]').forEach((btn) => {
    btn.addEventListener('click', () => { ctx.reload(); });
  });
}

/* ---------- dashboard ---------- */

export function mountDashboard(root, ctx) {
  const state = ctx.state;
  const jobs = state.jobs;
  const tracker = store.getTracker().items;
  const entries = Object.values(tracker);

  const verified = jobs.filter((j) => j.verification_status === 'verified');
  const strong = verified.filter((j) => (j.match_score || 0) >= STRONG_MATCH_SCORE);
  const awaiting = entries.filter((e) => e.stage === 'awaiting_approval');
  const applied = entries.filter((e) => store.APPLIED_STAGES.includes(e.stage));
  const interviews = entries.filter((e) => e.stage === 'interview');

  const top = verified
    .slice()
    .sort((a, b) => (b.match_score || 0) - (a.match_score || 0))
    .slice(0, 5);

  const recent = jobs
    .slice()
    .sort((a, b) => new Date(b.added_at || b.posted_date || 0) - new Date(a.added_at || a.posted_date || 0))
    .slice(0, 5);

  const stat = (label, value, hint) => '<div class="stat"><div class="label">' + esc(label) + '</div>' +
    '<div class="value">' + esc(value) + '</div>' + (hint ? '<div class="hint">' + esc(hint) + '</div>' : '') + '</div>';

  let html = pageHead('Dashboard', 'Everything your job search is doing, in one place.',
    '<a class="btn" href="#/jobs">Browse jobs</a><a class="btn primary" href="#/preferences">Edit preferences</a>');
  html += dataBanner(state, ctx);

  html += '<div class="stats">' +
    stat('Available jobs', jobs.length) +
    stat('Verified', verified.length) +
    stat('Strong matches', strong.length, 'Verified and 75%+') +
    stat('Waiting for my approval', awaiting.length) +
    stat('Applications sent', applied.length) +
    stat('Interviews', interviews.length) +
    '</div>';

  html += '<div class="section"><div class="card"><div class="card-head"><h2>Top Opportunities For Me</h2>' +
    '<span class="tiny muted">Strongest verified matches first</span></div>';
  if (!top.length) {
    html += '<p class="muted small">No verified opportunities yet. Once Instinct publishes verified jobs into <code>data/jobs.json</code>, the best matches for your preferences appear here.</p>';
  } else {
    html += '<div class="stack">' + top.map((job) => (
      '<div class="row" style="justify-content:space-between;gap:.6rem">' +
      '<div><a href="#/job/' + encodeURIComponent(job.id) + '"><strong>' + esc(job.title) + '</strong></a>' +
      '<div class="tiny muted">' + esc(job.company) + (job.location ? ' · ' + esc(job.location) : '') +
      (job.remote_type ? ' · ' + esc(job.remote_type) : '') + '</div></div>' +
      '<div class="row"><span class="score ' + scoreClass(job.match_score) + '">' + scoreText(job.match_score) + '</span>' +
      stageBadge(job.id) + '</div></div>'
    )).join('') + '</div>';
  }
  html += '</div></div>';

  html += '<div class="grid cols-2 section">';

  html += '<div class="card"><div class="card-head"><h2>Recently added</h2></div>';
  if (!recent.length) {
    html += '<p class="muted small">Nothing yet.</p>';
  } else {
    html += '<div class="stack">' + recent.map((job) => (
      '<div><a href="#/job/' + encodeURIComponent(job.id) + '">' + esc(job.title) + '</a>' +
      '<div class="tiny muted">' + esc(job.company) + ' · added ' + fmtDate(job.added_at || job.posted_date) + '</div></div>'
    )).join('') + '</div>';
  }
  html += '</div>';

  html += '<div class="card"><div class="card-head"><h2>Data status</h2></div>' +
    '<dl class="kv">' +
    '<dt>Last successful update</dt><dd>' + (state.generatedAt ? fmtDateTime(state.generatedAt) : 'Never — no search published yet') + '</dd>' +
    '<dt>Published by</dt><dd>' + esc(state.generatedBy || 'Instinct (waiting for first run)') + '</dd>' +
    '<dt>Records loaded</dt><dd>' + jobs.length + '</dd>' +
    '<dt>Source file</dt><dd><code>data/jobs.json</code></dd>' +
    '</dl>' +
    '<p class="tiny muted" style="margin-top:.6rem">This page does not search for jobs by itself. Instinct runs the searches, checks the listings, and publishes them here.</p>' +
    '</div>';

  html += '</div>';

  root.innerHTML = html;
  bindRetry(root, ctx);
}

/* ---------- jobs list ---------- */

export function mountJobs(root, ctx) {
  const state = ctx.state;
  const jobs = state.jobs;

  const option = (value, label, selected) => '<option value="' + esc(value) + '"' + (selected === value ? ' selected' : '') + '>' + esc(label || value) + '</option>';
  const any = (label) => '<option value="">' + esc(label) + '</option>';

  let html = pageHead('Jobs', 'Every opportunity Instinct has published, with verification and match scores.', '');
  html += dataBanner(state, ctx);

  if (!jobs.length && !state.loadError) {
    html += '<div class="card empty"><div class="big">🗂️</div>' +
      '<h2>No jobs published yet</h2>' +
      '<p class="muted small" style="max-width:46ch;margin:.4rem auto 0">This dashboard only shows real listings. Instinct adds verified opportunities to <code>data/jobs.json</code> after each search, and they appear here automatically. Nothing is faked to fill the page.</p>' +
      '<p class="small" style="margin-top:.8rem"><a href="#/preferences">Set your preferences</a> so the next search knows what to look for.</p></div>';
    root.innerHTML = html;
    bindRetry(root, ctx);
    return;
  }

  html += '<div class="card" style="margin-bottom:1rem"><div class="filters">' +
    '<label class="field">Search<input type="search" data-filter="q" placeholder="Title, company, keyword" value="' + esc(state.filters.q) + '"></label>' +
    '<label class="field">Category<select data-filter="category">' + any('Any category') + uniqueValues(jobs, (j) => j.category).map((v) => option(v, v, state.filters.category)).join('') + '</select></label>' +
    '<label class="field">Employment type<select data-filter="employment">' + any('Any type') + uniqueValues(jobs, (j) => j.employment_type).map((v) => option(v, v, state.filters.employment)).join('') + '</select></label>' +
    '<label class="field">Remote / on-site<select data-filter="remote">' + any('Anywhere') + uniqueValues(jobs, (j) => j.remote_type).map((v) => option(v, v, state.filters.remote)).join('') + '</select></label>' +
    '<label class="field">Country eligibility<select data-filter="country">' + any('Any country') + uniqueValues(jobs, (j) => j.eligible_countries).map((v) => option(v, v, state.filters.country)).join('') + '</select></label>' +
    '<label class="field">Minimum salary<select data-filter="minSalary">' + any('Any salary') + [1000, 3000, 5000, 10000, 20000, 40000].map((v) => option(String(v), v + '+ (as listed)', state.filters.minSalary)).join('') + '</select></label>' +
    '<label class="field">Experience level<select data-filter="seniority">' + any('Any level') + uniqueValues(jobs, (j) => j.seniority).map((v) => option(v, v, state.filters.seniority)).join('') + '</select></label>' +
    '<label class="field">Match score<select data-filter="minScore">' + any('Any score') + [50, 60, 70, 80, 90].map((v) => option(String(v), v + '% and up', state.filters.minScore)).join('') + '</select></label>' +
    '<label class="field">Verification<select data-filter="verification">' + any('Any status') + ['verified', 'unverified', 'suspicious'].map((v) => option(v, v, state.filters.verification)).join('') + '</select></label>' +
    '<label class="field">Application stage<select data-filter="stage">' + any('Any stage') + store.STAGES.map((s) => option(s.id, s.label, state.filters.stage)).join('') + '</select></label>' +
    '</div><div class="row" style="margin-top:.7rem"><button class="btn sm" type="button" data-clear-filters>Clear filters</button>' +
    '<span class="tiny muted" id="job-count"></span></div></div>';

  html += '<div class="job-list" id="job-list"></div>';
  root.innerHTML = html;

  const listEl = root.querySelector('#job-list');
  const countEl = root.querySelector('#job-count');

  function renderList() {
    const filtered = jobs.filter((job) => matchesFilters(job, state.filters));
    filtered.sort((a, b) => (b.match_score || 0) - (a.match_score || 0));
    countEl.textContent = filtered.length + ' of ' + jobs.length + ' jobs shown';
    if (!filtered.length) {
      listEl.innerHTML = '<div class="card empty"><p class="muted">No jobs match these filters.</p></div>';
      return;
    }
    listEl.innerHTML = filtered.map((job) => {
      const meta = [];
      if (job.location) meta.push(esc(job.location));
      if (job.remote_type) meta.push(esc(job.remote_type));
      if (job.employment_type) meta.push(esc(job.employment_type));
      if (job.weekly_hours) meta.push(esc(job.weekly_hours) + ' h/week');
      if (job.eligible_countries.length) meta.push('Eligible: ' + esc(job.eligible_countries.join(', ')));
      return '<article class="job-card"><div>' +
        '<h3><a href="#/job/' + encodeURIComponent(job.id) + '">' + esc(job.title) + '</a></h3>' +
        '<div class="tiny muted">' + esc(job.company) + '</div>' +
        '<div class="job-meta">' + meta.map((m) => '<span>' + m + '</span>').join('') + '</div>' +
        '<div class="job-meta"><span>' + fmtMoney(job) + '</span><span>Posted ' + fmtDate(job.posted_date) + '</span>' +
        '<span>Verified ' + fmtDate(job.last_verified) + '</span></div>' +
        '</div><div class="job-side">' +
        '<span class="score ' + scoreClass(job.match_score) + '">' + scoreText(job.match_score) + ' match</span>' +
        '<div class="row">' + verificationBadge(job) + stageBadge(job.id) + '</div>' +
        '</div></article>';
    }).join('');
  }

  root.querySelectorAll('[data-filter]').forEach((input) => {
    input.addEventListener('input', () => {
      state.filters[input.dataset.filter] = input.value;
      renderList();
    });
    input.addEventListener('change', () => {
      state.filters[input.dataset.filter] = input.value;
      renderList();
    });
  });
  const clear = root.querySelector('[data-clear-filters]');
  if (clear) clear.addEventListener('click', () => {
    Object.assign(state.filters, EMPTY_FILTERS);
    mountJobs(root, ctx);
  });

  renderList();
  bindRetry(root, ctx);
}

/* ---------- single job ---------- */

export function mountJob(root, ctx, id) {
  const state = ctx.state;
  const job = jobById(state, decodeURIComponent(id || ''));
  if (!job) {
    root.innerHTML = pageHead('Job not found', 'This listing is not in the current dataset.') +
      '<div class="card empty"><p class="muted">It may have been removed when Instinct published a newer <code>data/jobs.json</code>.</p>' +
      '<p style="margin-top:.7rem"><a class="btn" href="#/jobs">Back to jobs</a></p></div>';
    return;
  }

  const entry = store.getTracker().items[job.id] || null;
  const link = (url, label) => (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + '</a>' : '<span class="muted">Not provided</span>');
  const list = (items, empty) => (items && items.length
    ? '<ul style="margin:.2rem 0 0 1.1rem;padding:0">' + items.map((i) => '<li>' + esc(i) + '</li>').join('') + '</ul>'
    : '<span class="muted">' + esc(empty) + '</span>');

  let html = '<p class="small" style="margin-bottom:.6rem"><a href="#/jobs">← All jobs</a></p>';
  html += '<div class="page-head"><div><h1>' + esc(job.title) + '</h1>' +
    '<p class="sub">' + esc(job.company) + (job.location ? ' · ' + esc(job.location) : '') + '</p></div>' +
    '<div class="row">' + verificationBadge(job) + '<span class="score ' + scoreClass(job.match_score) + '">' + scoreText(job.match_score) + ' match</span></div></div>';

  html += '<div class="grid cols-2">';

  html += '<div class="card"><div class="card-head"><h2>Overview</h2></div><dl class="kv">' +
    '<dt>Company</dt><dd>' + esc(job.company) + '</dd>' +
    '<dt>Category</dt><dd>' + (job.category ? esc(job.category) : '—') + '</dd>' +
    '<dt>Remote type</dt><dd>' + (job.remote_type ? esc(job.remote_type) : '—') + '</dd>' +
    '<dt>Eligible countries</dt><dd>' + (job.eligible_countries.length ? esc(job.eligible_countries.join(', ')) : '—') + '</dd>' +
    '<dt>Employment type</dt><dd>' + (job.employment_type ? esc(job.employment_type) : '—') + '</dd>' +
    '<dt>Weekly hours</dt><dd>' + (job.weekly_hours ? esc(job.weekly_hours) : '—') + '</dd>' +
    '<dt>Salary</dt><dd>' + esc(fmtMoney(job)) + '</dd>' +
    '<dt>Experience level</dt><dd>' + (job.seniority ? esc(job.seniority) : '—') + '</dd>' +
    '<dt>Posted</dt><dd>' + fmtDate(job.posted_date) + '</dd>' +
    '<dt>Deadline</dt><dd>' + fmtDate(job.deadline) + '</dd>' +
    '<dt>Last verified</dt><dd>' + fmtDate(job.last_verified) + '</dd>' +
    '<dt>My application stage</dt><dd>' + stageBadge(job.id) + '</dd>' +
    '</dl></div>';

  html += '<div class="card"><div class="card-head"><h2>Links</h2></div><dl class="kv">' +
    '<dt>Apply</dt><dd>' + link(job.application_url, 'Application page') + '</dd>' +
    '<dt>Company website</dt><dd>' + link(job.official_company_url, job.official_company_url || 'Company site') + '</dd>' +
    '<dt>Where it was found</dt><dd>' + link(job.source_url, job.source_url || 'Source') + '</dd>' +
    '</dl><hr class="sep">' +
    '<div class="card-head"><h2>Legitimacy check</h2></div>' +
    '<p class="small">' + esc(job.verification_evidence || 'No verification evidence recorded yet.') + '</p>' +
    '<div class="row" style="margin-top:.5rem">' + verificationBadge(job) + '</div>' +
    (job.risk_flags.length ? '<div style="margin-top:.7rem"><strong class="small">Risk flags</strong>' + list(job.risk_flags, '') + '</div>' : '') +
    '</div>';

  html += '</div>';

  html += '<div class="section"><div class="card"><div class="card-head"><h2>Why it fits me</h2></div>' +
    '<div class="grid cols-2">' +
    '<div><strong class="small">Match reasons</strong>' + list(job.match_reasons, 'None recorded.') + '</div>' +
    '<div><strong class="small">My matching skills</strong>' + list(job.matching_skills, 'None recorded.') + '</div>' +
    '<div><strong class="small">Skills I am missing</strong>' + list(job.skill_gaps, 'None recorded.') + '</div>' +
    '<div><strong class="small">Requirements</strong>' + list(job.requirements, 'None recorded.') + '</div>' +
    '</div></div></div>';

  html += '<div class="section"><div class="card"><div class="card-head"><h2>Original job description</h2></div>' +
    (job.description ? '<p class="small" style="white-space:pre-wrap">' + esc(job.description) + '</p>' : '<p class="muted small">No description was published with this listing.</p>') +
    '</div></div>';

  html += '<div class="section"><div class="card"><div class="card-head"><h2>Track this application</h2></div>' +
    '<div class="form-grid">' +
    '<label class="field">Stage<select data-stage>' + store.STAGES.map((s) => '<option value="' + s.id + '"' + (entry && entry.stage === s.id ? ' selected' : '') + '>' + esc(s.label) + '</option>').join('') + '</select></label>' +
    '<label class="field" style="grid-column:span 2">Add a note with this change (optional)<input type="text" data-stage-note placeholder="e.g. recruiter replied on LinkedIn"></label>' +
    '</div>' +
    '<label class="field" style="margin-top:.7rem">Private notes (kept in this browser only)<textarea data-notes placeholder="Interview times, contacts, what to prepare…">' + esc(entry ? entry.notes : '') + '</textarea></label>' +
    '<div class="row" style="margin-top:.6rem"><button class="btn primary" type="button" data-save-notes>Save notes</button>' +
    '<span class="tiny muted" data-save-hint>' + (entry ? 'Last change ' + fmtDateTime(entry.updated_at) : 'Not tracked yet') + '</span></div>' +
    (entry && entry.history && entry.history.length
      ? '<hr class="sep"><strong class="small">History</strong><div class="stack" style="margin-top:.4rem">' + entry.history.slice().reverse().map((h) => '<div class="tiny muted">' + fmtDateTime(h.at) + ' · ' + esc(store.STAGE_LABELS[h.from] || h.from) + ' → ' + esc(store.STAGE_LABELS[h.to] || h.to) + (h.note ? ' · ' + esc(h.note) : '') + '</div>').join('') + '</div>'
      : '') +
    '</div></div>';

  root.innerHTML = html;

  const stageSelect = root.querySelector('[data-stage]');
  const stageNote = root.querySelector('[data-stage-note]');
  if (stageSelect) {
    stageSelect.addEventListener('change', () => {
      store.setStage(job, stageSelect.value, stageNote ? stageNote.value.trim() : '');
      ctx.toast('Stage set to ' + (store.STAGE_LABELS[stageSelect.value] || stageSelect.value));
      mountJob(root, ctx, id);
    });
  }
  const saveNotes = root.querySelector('[data-save-notes]');
  if (saveNotes) {
    saveNotes.addEventListener('click', () => {
      const notes = root.querySelector('[data-notes]').value;
      if (!store.getTracker().items[job.id]) store.setStage(job, 'new', '');
      store.setNote(job.id, notes);
      ctx.toast('Notes saved in this browser');
      const hint = root.querySelector('[data-save-hint]');
      if (hint) hint.textContent = 'Saved ' + fmtDateTime(new Date().toISOString());
    });
  }
}

/* ---------- preferences ---------- */

let draft = null;

function syncScalars(root) {
  root.querySelectorAll('[data-pref]').forEach((input) => {
    const key = input.dataset.pref;
    if (input.type === 'number') draft[key] = input.value === '' ? 0 : Number(input.value);
    else draft[key] = input.value;
  });
}

function chipList(key, placeholder) {
  const items = Array.isArray(draft[key]) ? draft[key] : [];
  const chips = items.map((item, index) => (
    '<span class="chip">' + esc(item) +
    (key === 'category_priority'
      ? ' <button type="button" data-move="' + index + '" title="Move up" aria-label="Move up">↑</button>' +
        ' <button type="button" data-move-down="' + index + '" title="Move down" aria-label="Move down">↓</button>'
      : '') +
    ' <button type="button" data-remove="' + index + '" title="Remove" aria-label="Remove ' + esc(item) + '">×</button></span>'
  )).join(' ') || '<span class="tiny muted">Nothing added yet.</span>';
  return '<div class="row" style="gap:.35rem;margin-bottom:.55rem" data-chips="' + key + '">' + chips + '</div>' +
    '<form class="row" data-add-form="' + key + '"><input type="text" data-add-input placeholder="' + esc(placeholder) + '" style="max-width:320px">' +
    '<button class="btn sm" type="submit">Add</button></form>';
}

function checkboxGroup(key, values, labels) {
  const current = Array.isArray(draft[key]) ? draft[key] : [];
  return '<div class="row" style="gap:.9rem">' + values.map((value) => (
    '<label class="row small" style="gap:.35rem"><input type="checkbox" data-check="' + key + '" value="' + esc(value) + '"' +
    (current.includes(value) ? ' checked' : '') + '> ' + esc(labels && labels[value] ? labels[value] : value) + '</label>'
  )).join('') + '</div>';
}

export function mountPreferences(root, ctx) {
  const state = ctx.state;
  if (!draft) draft = store.mergePreferences(state.defaults, state.prefs);

  let html = pageHead('Job Preferences', 'What Instinct should look for on your behalf. Saved in this browser only.',
    '<a class="btn" href="#/dashboard">Back to dashboard</a>');

  html += '<div class="banner info" style="margin-bottom:1rem">These preferences live in this browser. To hand a change to Instinct, use <strong>Copy as text</strong> and send it in chat, or <strong>Export JSON</strong> and attach the file.</div>';

  html += '<div class="grid cols-2">';

  html += '<div class="card"><div class="card-head"><h2>Target job titles</h2><span class="tiny muted">What you want to be hired as</span></div>' + chipList('target_titles', 'Add a job title') + '</div>';

  html += '<div class="card"><div class="card-head"><h2>Category priority</h2><span class="tiny muted">Top of the list wins</span></div>' + chipList('category_priority', 'Add a category') + '</div>';

  html += '<div class="card"><div class="card-head"><h2>Keywords</h2><span class="tiny muted">Words that should appear in a good listing</span></div>' + chipList('keywords', 'Add a keyword') + '</div>';

  html += '<div class="card"><div class="card-head"><h2>Excluded industries</h2><span class="tiny muted">Never show me these</span></div>' + chipList('excluded_industries', 'Add an industry') + '</div>';

  html += '<div class="card"><div class="card-head"><h2>Target countries</h2><span class="tiny muted">Where you can legally work</span></div>' + chipList('target_countries', 'Add a country') + '</div>';

  html += '<div class="card"><div class="card-head"><h2>Salary floor</h2><span class="tiny muted">Below this, do not bother</span></div>' +
    '<div class="form-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">' +
    '<label class="field">Minimum<input type="number" min="0" step="100" data-pref="min_salary" value="' + esc(draft.min_salary || 0) + '"></label>' +
    '<label class="field">Currency<input type="text" data-pref="salary_currency" value="' + esc(draft.salary_currency || '') + '" placeholder="USD"></label>' +
    '<label class="field">Per<select data-pref="salary_period">' + store.SALARY_PERIODS.map((p) => '<option value="' + p + '"' + (draft.salary_period === p ? ' selected' : '') + '>' + p + '</option>').join('') + '</select></label>' +
    '</div></div>';

  html += '<div class="card"><div class="card-head"><h2>Employment types</h2></div>' +
    checkboxGroup('employment_types', store.EMPLOYMENT_TYPES) + '</div>';

  html += '<div class="card"><div class="card-head"><h2>Working arrangement</h2></div>' +
    checkboxGroup('remote_preference', store.REMOTE_TYPES) +
    '<div class="form-grid" style="margin-top:.7rem">' +
    '<label class="field">Max weekly hours<input type="number" min="0" max="80" data-pref="max_weekly_hours" value="' + esc(draft.max_weekly_hours || 0) + '"></label>' +
    '<label class="field" style="grid-column:span 2">Preferred hours<input type="text" data-pref="preferred_hours" value="' + esc(draft.preferred_hours || '') + '" placeholder="e.g. flexible, mornings"></label>' +
    '</div></div>';

  html += '<div class="card"><div class="card-head"><h2>Required skills</h2><span class="tiny muted">Skills a job must ask for</span></div>' + chipList('required_skills', 'Add a skill') + '</div>';

  html += '<div class="card"><div class="card-head"><h2>My skills</h2><span class="tiny muted">Used to score how well a job fits</span></div>' + chipList('profile_skills', 'Add a skill') + '</div>';

  html += '<div class="card"><div class="card-head"><h2>Excluded companies</h2></div>' + chipList('excluded_companies', 'Add a company') + '</div>';

  html += '<div class="card"><div class="card-head"><h2>Excluded job types</h2></div>' + chipList('excluded_job_types', 'Add a job type') + '</div>';

  html += '<div class="card"><div class="card-head"><h2>Notes for Instinct</h2></div>' +
    '<textarea data-pref="notes" placeholder="Anything else that matters, in your own words">' + esc(draft.notes || '') + '</textarea></div>';

  html += '</div>';

  html += '<div class="card section"><div class="row">' +
    '<button class="btn primary" type="button" data-save>Save preferences</button>' +
    '<button class="btn" type="button" data-copy>Copy as text</button>' +
    '<button class="btn" type="button" data-export>Export JSON</button>' +
    '<button class="btn" type="button" data-import>Import JSON</button>' +
    '<input type="file" accept="application/json,.json" data-import-input class="hide">' +
    '<span class="spacer"></span>' +
    '<button class="btn danger" type="button" data-reset>Restore defaults</button>' +
    '</div><p class="tiny muted" style="margin-top:.6rem">Restore defaults brings back the starter preferences that shipped with this site (from <code>data/default-preferences.json</code>).</p></div>';

  root.innerHTML = html;

  const rerender = () => { syncScalars(root); mountPreferences(root, ctx); };

  root.querySelectorAll('[data-add-form]').forEach((form) => {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const key = form.dataset.addForm;
      const input = form.querySelector('[data-add-input]');
      const value = input.value.trim();
      if (!value) return;
      syncScalars(root);
      const list = Array.isArray(draft[key]) ? draft[key] : [];
      if (!list.includes(value)) list.push(value);
      draft[key] = list;
      store.savePrefs(draft);
      rerender();
    });
  });

  root.querySelectorAll('[data-remove]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const chip = btn.closest('[data-chips]');
      const key = chip.dataset.chips;
      syncScalars(root);
      draft[key].splice(Number(btn.dataset.remove), 1);
      store.savePrefs(draft);
      rerender();
    });
  });

  root.querySelectorAll('[data-move]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const index = Number(btn.dataset.move);
      syncScalars(root);
      if (index > 0) {
        const list = draft.category_priority;
        [list[index - 1], list[index]] = [list[index], list[index - 1]];
        store.savePrefs(draft);
        rerender();
      }
    });
  });
  root.querySelectorAll('[data-move-down]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const index = Number(btn.dataset.moveDown);
      syncScalars(root);
      const list = draft.category_priority;
      if (index < list.length - 1) {
        [list[index + 1], list[index]] = [list[index], list[index + 1]];
        store.savePrefs(draft);
        rerender();
      }
    });
  });

  root.querySelectorAll('[data-check]').forEach((box) => {
    box.addEventListener('change', () => {
      const key = box.dataset.check;
      syncScalars(root);
      const list = Array.isArray(draft[key]) ? draft[key] : [];
      if (box.checked && !list.includes(box.value)) list.push(box.value);
      if (!box.checked) draft[key] = list.filter((v) => v !== box.value);
      else draft[key] = list;
      store.savePrefs(draft);
    });
  });

  const saveBtn = root.querySelector('[data-save]');
  if (saveBtn) saveBtn.addEventListener('click', () => {
    syncScalars(root);
    store.savePrefs(draft);
    ctx.state.prefs = draft;
    ctx.toast('Preferences saved in this browser');
  });

  const copyBtn = root.querySelector('[data-copy]');
  if (copyBtn) copyBtn.addEventListener('click', async () => {
    syncScalars(root);
    store.savePrefs(draft);
    const ok = await copyText(store.prefsAsText(draft));
    ctx.toast(ok ? 'Preferences copied — paste them in chat with Instinct' : 'Could not copy automatically. Use Export JSON instead.');
  });

  const exportBtn = root.querySelector('[data-export]');
  if (exportBtn) exportBtn.addEventListener('click', () => {
    syncScalars(root);
    store.savePrefs(draft);
    download('job-preferences.json', JSON.stringify(draft, null, 2));
    ctx.toast('Preferences exported');
  });

  const importBtn = root.querySelector('[data-import]');
  const importInput = root.querySelector('[data-import-input]');
  if (importBtn && importInput) {
    importBtn.addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', () => {
      const file = importInput.files && importInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('That file is not a preferences object.');
          draft = store.mergePreferences(state.defaults, parsed);
          store.savePrefs(draft);
          ctx.state.prefs = draft;
          ctx.toast('Preferences imported');
          mountPreferences(root, ctx);
        } catch (err) {
          ctx.toast('Import failed: ' + err.message);
        }
      };
      reader.readAsText(file);
    });
  }

  const resetBtn = root.querySelector('[data-reset]');
  if (resetBtn) resetBtn.addEventListener('click', () => {
    if (!window.confirm('Restore the starter preferences? Your current edits will be replaced.')) return;
    store.resetPrefs();
    draft = store.clone(state.defaults || {});
    store.savePrefs(draft);
    ctx.state.prefs = draft;
    ctx.toast('Defaults restored');
    mountPreferences(root, ctx);
  });
}

/* ---------- tracker ---------- */

export function mountTracker(root, ctx) {
  const state = ctx.state;
  const tracker = store.getTracker();
  const entries = Object.values(tracker.items);

  let html = pageHead('Application Tracker', 'Every opportunity you are tracking, from new to closed.',
    '<button class="btn" type="button" data-export-tracker>Export JSON</button><button class="btn" type="button" data-import-tracker>Import JSON</button><input type="file" accept="application/json,.json" data-import-tracker-input class="hide">');

  if (!entries.length) {
    html += '<div class="card empty"><div class="big">📋</div><h2>Nothing tracked yet</h2>' +
      '<p class="muted small" style="max-width:44ch;margin:.4rem auto 0">Open any job and set its stage to start tracking it. Your stages, notes and history stay in this browser.</p>' +
      '<p style="margin-top:.8rem"><a class="btn" href="#/jobs">Go to jobs</a></p></div>';
    root.innerHTML = html;
    bindTrackerTools(root, ctx);
    return;
  }

  html += '<div class="board">';
  store.STAGES.forEach((stage) => {
    const items = entries.filter((e) => e.stage === stage.id);
    html += '<div class="col"><h3>' + esc(stage.label) + ' <span class="count">' + items.length + '</span></h3>';
    if (!items.length) html += '<p class="tiny muted">—</p>';
    items.forEach((entry) => {
      const job = jobById(state, entry.job_id);
      html += '<div class="tcard"><div class="t">' + esc(entry.title || (job && job.title) || entry.job_id) + '</div>' +
        '<div class="c">' + esc(entry.company || (job && job.company) || '') + '</div>' +
        '<select data-move-stage="' + esc(entry.job_id) + '">' + store.STAGES.map((s) => '<option value="' + s.id + '"' + (s.id === entry.stage ? ' selected' : '') + '>' + esc(s.label) + '</option>').join('') + '</select>' +
        '<details><summary>Notes &amp; history</summary>' +
        '<textarea data-note="' + esc(entry.job_id) + '" style="margin-top:.35rem;min-height:60px">' + esc(entry.notes || '') + '</textarea>' +
        '<button class="btn sm" type="button" data-save-note="' + esc(entry.job_id) + '">Save note</button>' +
        (entry.history && entry.history.length
          ? '<div class="stack" style="margin-top:.4rem">' + entry.history.slice().reverse().map((h) => '<div class="tiny muted">' + fmtDateTime(h.at) + ' · ' + esc(store.STAGE_LABELS[h.to] || h.to) + (h.note ? ' · ' + esc(h.note) : '') + '</div>').join('') + '</div>'
          : '') +
        (job ? '<div style="margin-top:.35rem"><a class="tiny" href="#/job/' + encodeURIComponent(job.id) + '">Open job</a></div>' : '<div class="tiny muted" style="margin-top:.35rem">Job no longer in the dataset</div>') +
        '</details></div>';
    });
    html += '</div>';
  });
  html += '</div>';

  html += '<p class="tiny muted section">Stages and notes are saved in this browser only. Use Export JSON for a backup you can restore on another device.</p>';

  root.innerHTML = html;

  root.querySelectorAll('[data-move-stage]').forEach((select) => {
    select.addEventListener('change', () => {
      const jobId = select.dataset.moveStage;
      const job = jobById(state, jobId) || { id: jobId, company: '', title: '' };
      store.setStage(job, select.value, '');
      ctx.toast('Moved to ' + (store.STAGE_LABELS[select.value] || select.value));
      mountTracker(root, ctx);
    });
  });
  root.querySelectorAll('[data-save-note]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const jobId = btn.dataset.saveNote;
      const area = root.querySelector('[data-note="' + jobId + '"]');
      store.setNote(jobId, area ? area.value : '');
      ctx.toast('Note saved');
    });
  });
  bindTrackerTools(root, ctx);
}

function bindTrackerTools(root, ctx) {
  const exportBtn = root.querySelector('[data-export-tracker]');
  if (exportBtn) exportBtn.addEventListener('click', () => {
    download('application-tracker.json', JSON.stringify(store.getTracker(), null, 2));
    ctx.toast('Tracker exported');
  });
  const importBtn = root.querySelector('[data-import-tracker]');
  const importInput = root.querySelector('[data-import-tracker-input]');
  if (importBtn && importInput) {
    importBtn.addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', () => {
      const file = importInput.files && importInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          const payload = parsed && parsed.items ? { tracker: parsed } : parsed;
          store.importBackup(payload);
          ctx.toast('Tracker restored');
          mountTracker(root, ctx);
        } catch (err) {
          ctx.toast('Import failed: ' + err.message);
        }
      };
      reader.readAsText(file);
    });
  }
}

/* ---------- documents ---------- */

export function mountDocuments(root, ctx) {
  const docs = store.getDocs().items;

  let html = pageHead('CV & Documents', 'Customised CVs and application files. Links point to your private Drive; nothing here is published.',
    '<button class="btn" type="button" data-export-docs>Export JSON</button>');

  html += '<div class="banner info" style="margin-bottom:1rem">This section stores only references you add here, in this browser. CV files, phone numbers, addresses and application answers are never uploaded to the public repository.</div>';

  html += '<div class="card section"><div class="card-head"><h2>Add a document reference</h2></div>' +
    '<div class="form-grid">' +
    '<label class="field">Company<input type="text" data-doc="company" placeholder="e.g. Vodafone"></label>' +
    '<label class="field">Job title<input type="text" data-doc="job_title" placeholder="e.g. Business Analyst"></label>' +
    '<label class="field">Created<input type="date" data-doc="created_at"></label>' +
    '<label class="field">Status<select data-doc="status">' + store.DOC_STATUSES.map((s) => '<option value="' + esc(s) + '">' + esc(s) + '</option>').join('') + '</select></label>' +
    '<label class="field" style="grid-column:span 2">Private Drive link (optional)<input type="url" data-doc="drive_url" placeholder="https://drive.google.com/…"></label>' +
    '</div>' +
    '<label class="field" style="margin-top:.6rem">Note<input type="text" data-doc="note" placeholder="e.g. tailored for the BA role, 2 pages"></label>' +
    '<div class="row" style="margin-top:.7rem"><button class="btn primary" type="button" data-add-doc>Add document</button></div></div>';

  html += '<div class="section"><div class="card"><div class="card-head"><h2>Documents</h2><span class="tiny muted">' + docs.length + ' saved</span></div>';
  if (!docs.length) {
    html += '<div class="empty"><div class="big">📄</div><p class="muted small">No documents yet. Add one above after you tailor a CV for a role.</p></div>';
  } else {
    html += '<div class="table-wrap"><table><thead><tr><th>Company</th><th>Job title</th><th>Created</th><th>Status</th><th>Private reference</th><th>Note</th><th></th></tr></thead><tbody>';
    docs.forEach((doc) => {
      html += '<tr><td>' + esc(doc.company || '—') + '</td><td>' + esc(doc.job_title || '—') + '</td><td>' + fmtDate(doc.created_at) + '</td>' +
        '<td><select data-doc-status="' + esc(doc.id) + '">' + store.DOC_STATUSES.map((s) => '<option value="' + esc(s) + '"' + (doc.status === s ? ' selected' : '') + '>' + esc(s) + '</option>').join('') + '</select></td>' +
        '<td>' + (doc.drive_url ? '<a href="' + esc(doc.drive_url) + '" target="_blank" rel="noopener noreferrer">Open in Drive</a>' : '<span class="muted">—</span>') + '</td>' +
        '<td>' + esc(doc.note || '') + '</td>' +
        '<td><button class="btn sm danger" type="button" data-del-doc="' + esc(doc.id) + '">Delete</button></td></tr>';
    });
    html += '</tbody></table></div>';
  }
  html += '</div></div>';

  root.innerHTML = html;

  const addBtn = root.querySelector('[data-add-doc]');
  if (addBtn) addBtn.addEventListener('click', () => {
    const get = (key) => { const el = root.querySelector('[data-doc="' + key + '"]'); return el ? el.value.trim() : ''; };
    if (!get('company') && !get('job_title')) { ctx.toast('Add at least a company or a job title'); return; }
    store.addDoc({
      company: get('company'),
      job_title: get('job_title'),
      created_at: get('created_at') || new Date().toISOString().slice(0, 10),
      status: get('status'),
      drive_url: get('drive_url'),
      note: get('note'),
    });
    ctx.toast('Document reference saved in this browser');
    mountDocuments(root, ctx);
  });

  root.querySelectorAll('[data-doc-status]').forEach((select) => {
    select.addEventListener('change', () => {
      store.updateDoc(select.dataset.docStatus, { status: select.value });
      ctx.toast('Status updated');
    });
  });
  root.querySelectorAll('[data-del-doc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!window.confirm('Delete this document reference?')) return;
      store.deleteDoc(btn.dataset.delDoc);
      mountDocuments(root, ctx);
    });
  });
  const exportBtn = root.querySelector('[data-export-docs]');
  if (exportBtn) exportBtn.addEventListener('click', () => {
    download('job-documents.json', JSON.stringify(store.getDocs(), null, 2));
    ctx.toast('Documents exported');
  });
}

/* ---------- search history ---------- */

export function mountHistory(root, ctx) {
  const state = ctx.state;
  const runs = state.runs.slice().sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

  let html = pageHead('Search History', 'What each job search run found, as published by Instinct.', '');

  if (!runs.length) {
    html += '<div class="card empty"><div class="big">🕓</div><h2>No searches recorded yet</h2>' +
      '<p class="muted small" style="max-width:46ch;margin:.4rem auto 0">Each time Instinct runs a job search it publishes a summary into <code>data/search-history.json</code>: how many opportunities it found, how many it verified or rejected, which companies were new, and anything that failed.</p></div>';
    root.innerHTML = html;
    return;
  }

  html += '<div class="card"><div class="table-wrap"><table><thead><tr><th>Date</th><th>Found</th><th>Verified</th><th>Rejected</th><th>Strong matches</th><th>New companies</th><th>Errors / unavailable sources</th></tr></thead><tbody>';
  runs.forEach((run) => {
    html += '<tr><td>' + fmtDate(run.date) + '</td>' +
      '<td>' + (run.opportunities_found == null ? '—' : esc(run.opportunities_found)) + '</td>' +
      '<td>' + (run.verified == null ? '—' : esc(run.verified)) + '</td>' +
      '<td>' + (run.rejected == null ? '—' : esc(run.rejected)) + '</td>' +
      '<td>' + (run.strong_matches == null ? '—' : esc(run.strong_matches)) + '</td>' +
      '<td>' + (run.new_companies.length ? esc(run.new_companies.join(', ')) : '—') + '</td>' +
      '<td>' + (run.errors.length ? esc(run.errors.join('; ')) : '—') + '</td></tr>';
  });
  html += '</tbody></table></div></div>';
  html += '<p class="tiny muted section">A run only appears here when Instinct publishes it. This site does not search on its own.</p>';

  root.innerHTML = html;
}
