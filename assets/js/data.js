/* Loading the public dataset that Instinct publishes into this repository.
   The site never invents jobs: whatever is in data/jobs.json is what is shown. */

const JOBS_URL = 'data/jobs.json';
const HISTORY_URL = 'data/search-history.json';
const DEFAULTS_URL = 'data/default-preferences.json';

async function getJSON(url) {
  let res;
  try {
    res = await fetch(url, { cache: 'no-store' });
  } catch (err) {
    throw new Error('Could not reach ' + url + ' (' + err.message + '). If you opened index.html straight from disk, serve the folder over HTTP instead.');
  }
  if (!res.ok) throw new Error(url + ' returned HTTP ' + res.status + '.');
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new Error(url + ' is not valid JSON (' + err.message + ').');
  }
}

function asString(value) {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

function asArray(value) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => (typeof item === 'string' ? item : asString(item && (item.name || item.label || item.skill)))).filter(Boolean);
}

function asNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function normalizeJob(raw, index, warnings) {
  if (!raw || typeof raw !== 'object') {
    warnings.push('Record #' + (index + 1) + ' in jobs.json is not an object and was skipped.');
    return null;
  }
  const id = asString(raw.id) || 'job-' + (index + 1);
  const title = asString(raw.title);
  const company = asString(raw.company);
  if (!title || !company) {
    warnings.push('Record ' + id + ' has no title or company and was skipped.');
    return null;
  }
  const score = asNumber(raw.match_score);
  return {
    id,
    company,
    title,
    category: asString(raw.category),
    location: asString(raw.location),
    remote_type: asString(raw.remote_type).toLowerCase(),
    eligible_countries: asArray(raw.eligible_countries),
    employment_type: asString(raw.employment_type).toLowerCase(),
    weekly_hours: asNumber(raw.weekly_hours),
    salary: asNumber(raw.salary),
    currency: asString(raw.currency).toUpperCase(),
    salary_period: asString(raw.salary_period).toLowerCase() || 'month',
    seniority: asString(raw.seniority),
    description: asString(raw.description),
    requirements: asArray(raw.requirements),
    source_url: asString(raw.source_url),
    official_company_url: asString(raw.official_company_url),
    application_url: asString(raw.application_url),
    posted_date: asString(raw.posted_date),
    deadline: asString(raw.deadline),
    last_verified: asString(raw.last_verified),
    verification_status: asString(raw.verification_status).toLowerCase() || 'unverified',
    verification_evidence: asString(raw.verification_evidence),
    match_score: score == null ? null : Math.max(0, Math.min(100, score)),
    match_reasons: asArray(raw.match_reasons),
    matching_skills: asArray(raw.matching_skills),
    skill_gaps: asArray(raw.skill_gaps),
    risk_flags: asArray(raw.risk_flags),
    added_at: asString(raw.added_at),
  };
}

export async function loadJobs() {
  const payload = await getJSON(JOBS_URL);
  const warnings = [];
  let list = [];
  if (Array.isArray(payload)) {
    list = payload;
    warnings.push('jobs.json is a bare array; the documented shape is an object with a "jobs" array.');
  } else if (payload && Array.isArray(payload.jobs)) {
    list = payload.jobs;
  } else {
    throw new Error('data/jobs.json has no "jobs" array. Fix the file so it matches the documented shape.');
  }
  const jobs = [];
  list.forEach((raw, index) => {
    const job = normalizeJob(raw, index, warnings);
    if (job) jobs.push(job);
  });
  return {
    jobs,
    generatedAt: asString(payload && payload.generated_at),
    generatedBy: asString(payload && payload.generated_by),
    warnings,
  };
}

export async function loadSearchHistory() {
  const payload = await getJSON(HISTORY_URL);
  const runs = Array.isArray(payload) ? payload : (payload && Array.isArray(payload.runs) ? payload.runs : []);
  return {
    runs: runs.map((run, index) => ({
      id: asString(run.id) || 'run-' + (index + 1),
      date: asString(run.date),
      opportunities_found: asNumber(run.opportunities_found),
      verified: asNumber(run.verified),
      rejected: asNumber(run.rejected),
      strong_matches: asNumber(run.strong_matches),
      new_companies: asArray(run.new_companies),
      errors: asArray(run.errors),
      source: asString(run.source),
    })),
  };
}

export async function loadDefaultPreferences() {
  return getJSON(DEFAULTS_URL);
}
