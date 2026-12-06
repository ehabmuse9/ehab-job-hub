/* Local, private state for Ehab Job Hub.
   Everything personal (preferences, application tracker, documents, notes)
   lives in this browser's localStorage and is never published to GitHub. */

export const KEYS = {
  prefs: 'ejh.prefs.v1',
  tracker: 'ejh.tracker.v1',
  docs: 'ejh.docs.v1',
  runs: 'ejh.runs.v1',
  theme: 'ejh.theme.v1',
};

export const STAGES = [
  { id: 'new', label: 'New' },
  { id: 'verified', label: 'Verified' },
  { id: 'strong_match', label: 'Strong Match' },
  { id: 'cv_prepared', label: 'CV Prepared' },
  { id: 'awaiting_approval', label: 'Waiting For My Approval' },
  { id: 'approved', label: 'Approved' },
  { id: 'applied', label: 'Applied' },
  { id: 'interview', label: 'Interview' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'closed', label: 'Closed' },
];

export const STAGE_LABELS = STAGES.reduce((acc, s) => { acc[s.id] = s.label; return acc; }, {});
export const APPLIED_STAGES = ['applied', 'interview', 'rejected', 'closed'];
export const DOC_STATUSES = ['Draft', 'In review', 'Approved', 'Sent', 'Archived'];
export const EMPLOYMENT_TYPES = ['full-time', 'part-time', 'contract', 'freelance', 'internship'];
export const REMOTE_TYPES = ['remote', 'hybrid', 'on-site'];
export const SALARY_PERIODS = ['month', 'year', 'hour', 'day'];

export function clone(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

export function readKey(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return clone(fallback);
    const parsed = JSON.parse(raw);
    return parsed == null ? clone(fallback) : parsed;
  } catch (err) {
    console.warn('[jobhub] could not read', key, err);
    return clone(fallback);
  }
}

export function writeKey(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.warn('[jobhub] could not save', key, err);
    return false;
  }
}

/* ---------- preferences ---------- */

export function mergePreferences(defaults, stored) {
  const out = clone(defaults || {});
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return out;
  Object.keys(stored).forEach((key) => {
    if (stored[key] === undefined || stored[key] === null) return;
    out[key] = stored[key];
  });
  return out;
}

export function loadPrefs(defaults) {
  return mergePreferences(defaults, readKey(KEYS.prefs, null));
}

export function savePrefs(prefs) {
  return writeKey(KEYS.prefs, prefs);
}

export function resetPrefs() {
  try { localStorage.removeItem(KEYS.prefs); } catch (err) { console.warn(err); }
}

export function prefsAsText(prefs) {
  const lines = [];
  const list = (label, value) => {
    const items = Array.isArray(value) ? value.filter(Boolean) : (value ? [String(value)] : []);
    lines.push(label + ': ' + (items.length ? items.join(', ') : '(none)'));
  };
  lines.push('My job search preferences (Ehab Job Hub)');
  list('Target job titles', prefs.target_titles);
  list('Category priority', prefs.category_priority);
  list('Keywords', prefs.keywords);
  list('Excluded industries', prefs.excluded_industries);
  list('Target countries', prefs.target_countries);
  lines.push('Minimum salary: ' + (prefs.min_salary || 0) + ' ' + (prefs.salary_currency || '') + ' per ' + (prefs.salary_period || 'month'));
  list('Employment types', prefs.employment_types);
  list('Remote preference', prefs.remote_preference);
  lines.push('Maximum weekly hours: ' + (prefs.max_weekly_hours || 'any'));
  lines.push('Preferred working hours: ' + (prefs.preferred_hours || '(any)'));
  list('Required skills', prefs.required_skills);
  list('My skills', prefs.profile_skills);
  list('Excluded companies', prefs.excluded_companies);
  list('Excluded job types', prefs.excluded_job_types);
  if (prefs.notes) lines.push('Notes: ' + prefs.notes);
  return lines.join('\n');
}

/* ---------- application tracker ---------- */

function emptyTracker() {
  return { version: 1, items: {} };
}

export function getTracker() {
  const value = readKey(KEYS.tracker, null);
  if (!value || typeof value !== 'object' || typeof value.items !== 'object' || value.items === null) {
    return emptyTracker();
  }
  return value;
}

export function saveTracker(tracker) {
  return writeKey(KEYS.tracker, tracker);
}

export function trackerEntry(jobId) {
  return getTracker().items[jobId] || null;
}

export function setStage(job, stage, note) {
  const tracker = getTracker();
  const id = job.id;
  const now = new Date().toISOString();
  const entry = tracker.items[id] || {
    job_id: id,
    company: job.company || '',
    title: job.title || '',
    stage: 'new',
    notes: '',
    created_at: now,
    updated_at: now,
    history: [],
  };
  const from = entry.stage;
  entry.company = job.company || entry.company;
  entry.title = job.title || entry.title;
  entry.stage = stage;
  entry.updated_at = now;
  if (note) entry.notes = entry.notes ? entry.notes + '\n' + note : note;
  entry.history = Array.isArray(entry.history) ? entry.history : [];
  if (from !== stage) entry.history.push({ at: now, from: from || 'new', to: stage, note: note || '' });
  tracker.items[id] = entry;
  saveTracker(tracker);
  return entry;
}

export function setNote(jobId, notes) {
  const tracker = getTracker();
  const entry = tracker.items[jobId];
  if (!entry) return null;
  entry.notes = notes;
  entry.updated_at = new Date().toISOString();
  saveTracker(tracker);
  return entry;
}

/* ---------- documents ---------- */

export function getDocs() {
  const value = readKey(KEYS.docs, null);
  if (!value || !Array.isArray(value.items)) return { version: 1, items: [] };
  return value;
}

export function saveDocs(docs) {
  return writeKey(KEYS.docs, docs);
}

export function addDoc(doc) {
  const docs = getDocs();
  const item = {
    id: 'doc-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    company: doc.company || '',
    job_title: doc.job_title || '',
    created_at: doc.created_at || new Date().toISOString().slice(0, 10),
    status: doc.status || DOC_STATUSES[0],
    drive_url: doc.drive_url || '',
    note: doc.note || '',
  };
  docs.items.unshift(item);
  saveDocs(docs);
  return item;
}

export function updateDoc(id, patch) {
  const docs = getDocs();
  const idx = docs.items.findIndex((d) => d.id === id);
  if (idx < 0) return null;
  docs.items[idx] = Object.assign({}, docs.items[idx], patch);
  saveDocs(docs);
  return docs.items[idx];
}

export function deleteDoc(id) {
  const docs = getDocs();
  docs.items = docs.items.filter((d) => d.id !== id);
  saveDocs(docs);
}

/* ---------- local search runs (notes you add yourself) ---------- */

export function getLocalRuns() {
  const value = readKey(KEYS.runs, null);
  if (!value || !Array.isArray(value.runs)) return { version: 1, runs: [] };
  return value;
}

/* ---------- backup ---------- */

export function exportBackup() {
  return {
    app: 'ehab-job-hub',
    version: 1,
    exported_at: new Date().toISOString(),
    preferences: loadPrefs({}),
    tracker: getTracker(),
    documents: getDocs(),
    local_search_runs: getLocalRuns(),
  };
}

export function importBackup(payload) {
  if (!payload || typeof payload !== 'object') throw new Error('The file is not a JSON object.');
  const known = ['preferences', 'tracker', 'documents', 'local_search_runs', 'prefs', 'docs', 'runs'];
  if (!known.some((k) => k in payload)) throw new Error('No Job Hub data found in that file.');
  const prefs = payload.preferences || payload.prefs;
  if (prefs && typeof prefs === 'object') savePrefs(prefs);
  if (payload.tracker && typeof payload.tracker === 'object' && payload.tracker.items) writeKey(KEYS.tracker, payload.tracker);
  if (payload.documents && Array.isArray(payload.documents.items)) writeKey(KEYS.docs, payload.documents);
  if (payload.local_search_runs && Array.isArray(payload.local_search_runs.runs)) writeKey(KEYS.runs, payload.local_search_runs);
  return true;
}
