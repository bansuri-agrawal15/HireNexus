import axios from 'axios';

/* ------------------------------------------------------------------ */
/* Configuration & session storage                                     */
/* ------------------------------------------------------------------ */

const DEFAULT_API_BASE_URL = 'http://localhost:8000/api';
const TOKEN_KEY = 'HireNexus_session_token';
const USER_KEY = 'user';
const SETTINGS_KEY = 'HireNexus_settings';
const API_URL_KEY = 'HireNexus_api_base_url';

function readStorage(storage, key) {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function resolveApiBaseUrl() {
  return (
    readStorage(localStorage, API_URL_KEY) ||
    import.meta.env.VITE_API_BASE_URL ||
    DEFAULT_API_BASE_URL
  );
}

export const API_BASE_URL = resolveApiBaseUrl();

/** Token lives in localStorage ("remember me") or sessionStorage (this tab only). */
export const session = {
  getToken() {
    return readStorage(localStorage, TOKEN_KEY) || readStorage(sessionStorage, TOKEN_KEY);
  },
  isAuthenticated() {
    return Boolean(session.getToken());
  },
  save({ token, user, remember = true }) {
    session.clear();
    (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  },
  setUser(user) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  },
  clear() {
    try {
      localStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    } catch {
      /* storage unavailable */
    }
  },
};

/* ------------------------------------------------------------------ */
/* Axios client                                                        */
/* ------------------------------------------------------------------ */

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

apiClient.interceptors.request.use((config) => {
  const token = session.getToken();
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// An expired or invalid token sends the recruiter back to the login page.
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url = error?.config?.url || '';
    const isAuthCall = url.includes('/auth/login') || url.includes('/auth/register');
    if (status === 401 && !isAuthCall && session.getToken()) {
      session.clear();
      if (typeof window !== 'undefined' && !/^\/(login|register)/.test(window.location.pathname)) {
        window.location.assign('/login');
      }
    }
    return Promise.reject(error);
  }
);

/** Turns an axios error into a readable message for the UI. */
function toErrorMessage(err, fallback) {
  const detail = err?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail.length) {
    // FastAPI validation errors: [{ loc, msg }, ...]
    return detail
      .map((d) => {
        const field = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : '';
        const msg = String(d.msg || '').replace(/^Value error, /, '');
        return field && field !== 'body' ? `${field}: ${msg}` : msg;
      })
      .join('; ');
  }
  if (err?.code === 'ERR_NETWORK' || err?.message === 'Network Error') {
    return 'Cannot reach the backend server. Check that it is running and that VITE_API_BASE_URL is correct.';
  }
  return err?.message || fallback;
}

/* ------------------------------------------------------------------ */
/* Mapping helpers (backend snake_case  ->  UI shapes)                 */
/* ------------------------------------------------------------------ */

/** The API returns UTC datetimes, sometimes without a timezone suffix. */
function parseApiDate(value) {
  if (!value) return null;
  const text = String(value);
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(text);
  const date = new Date(hasZone ? text : `${text}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function timeAgo(value) {
  const date = parseApiDate(value);
  if (!date) return '';
  const seconds = Math.max(0, (Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} hr ago`;
  if (seconds < 7 * 86400) {
    const days = Math.floor(seconds / 86400);
    return `${days} day${days === 1 ? '' : 's'} ago`;
  }
  return date.toLocaleDateString();
}

// UI status label <-> backend decision status
const STATUS_TO_UI = {
  shortlisted: 'Shortlisted',
  rejected: 'Rejected',
  under_review: 'In Review',
};
const STATUS_TO_API = {
  Shortlisted: 'shortlisted',
  Rejected: 'rejected',
  'In Review': 'under_review',
};

// The job form offers experience bands; the backend stores the minimum years.
function experienceToMinYears(label) {
  const match = String(label || '').match(/\d+(\.\d+)?/);
  return match ? Number(match[0]) : 0;
}

function minYearsToExperience(min) {
  const years = Number(min) || 0;
  if (years === 0) return '0–2 years';
  if (years === 3) return '3–5 years';
  if (years === 5) return '5–8 years';
  if (years === 8) return '8+ years';
  return `${years}+ years`;
}

function mapJob(job) {
  return {
    id: job.id,
    title: job.title,
    company: job.company || '',
    experience: minYearsToExperience(job.min_experience),
    minExperience: job.min_experience ?? 0,
    education: job.education || '',
    skills: job.required_skills || [],
    preferredSkills: job.preferred_skills || [],
    description: job.description || '',
    createdAt: timeAgo(job.created_at),
    createdAtRaw: job.created_at,
  };
}

function formatYears(years) {
  if (years === null || years === undefined) return 'Not specified';
  const text = Number.isInteger(years) ? String(years) : years.toFixed(1);
  return `${text} yr${years === 1 ? '' : 's'}`;
}

function mapCandidate(c) {
  const matched = c.matched_skills || [];
  const highlights = [];
  if (matched.length) {
    highlights.push(
      `Matches ${matched.length} target skill${matched.length === 1 ? '' : 's'}: ${matched
        .slice(0, 6)
        .join(', ')}`
    );
  }
  if (c.experience_years) {
    highlights.push(`About ${formatYears(c.experience_years)} of experience detected`);
  }

  return {
    id: c.id,
    resumeId: c.resume_id,
    jobId: c.job_id,
    role: c.job_title || 'Unassigned role',
    company: c.company || '',
    name: c.name || 'Unknown Candidate',
    email: c.email || '',
    phone: c.phone || '',
    avatar: '',
    fileName: c.file_name || '',
    skills: c.skills || [],
    matchedSkills: matched,
    missingSkills: c.missing_skills || [],
    matchScore: Math.round(c.overall_score ?? 0),
    scoreBreakdown: {
      skills: Math.round(c.skill_score ?? 0),
      experience: Math.round(c.experience_score ?? 0),
      education: Math.round(c.education_score ?? 0),
      impact: Math.round(c.semantic_score ?? 0), // semantic role fit
    },
    experienceYears: c.experience_years ?? 0,
    experience: formatYears(c.experience_years),
    // The backend stores education/experience as plain text lines.
    education: (c.education || []).map((line) => ({ degree: line, institution: '', period: '' })),
    workExperience: (c.experience || []).map((line) => ({
      title: line,
      company: '',
      period: '',
      highlights: [],
    })),
    projects: [],
    summary: c.explanation || '',
    highlights,
    status: STATUS_TO_UI[c.status] || 'In Review',
    notes: c.notes || '',
    activity: (c.activity || []).map((entry, index) => ({
      id: `act-${index}-${entry.time}`,
      action: entry.action,
      actor: entry.actor,
      time: timeAgo(entry.time),
    })),
    screenedAt: c.screened_at || c.uploaded_at || null,
    decidedAt: c.decided_at || null,
  };
}

/* ------------------------------------------------------------------ */
/* Time windows for the charts                                         */
/* ------------------------------------------------------------------ */

const DAY = 86400000;

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Rolling windows ending now, oldest first. */
function rollingWindows(count, days, labelFor) {
  const end = startOfDay(new Date()).getTime() + DAY;
  return Array.from({ length: count }, (_, i) => {
    const k = count - 1 - i;
    const start = end - (k + 1) * days * DAY;
    return { label: labelFor(i, new Date(start)), start, end: start + days * DAY };
  });
}

function monthWindows(count) {
  const now = new Date();
  return Array.from({ length: count }, (_, i) => {
    const k = count - 1 - i;
    const start = new Date(now.getFullYear(), now.getMonth() - k, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - k + 1, 1);
    return {
      label: start.toLocaleDateString('en-US', { month: 'short' }),
      start: start.getTime(),
      end: end.getTime(),
    };
  });
}

function countByWindow(candidates, windows) {
  return windows.map(({ label, start, end }) => {
    const inWindow = (value) => {
      const date = parseApiDate(value);
      return date && date.getTime() >= start && date.getTime() < end;
    };
    return {
      label,
      screened: candidates.filter((c) => inWindow(c.screenedAt)).length,
      shortlisted: candidates.filter(
        (c) => c.status === 'Shortlisted' && inWindow(c.decidedAt || c.screenedAt)
      ).length,
    };
  });
}

const MATCH_BUCKETS = [
  { name: 'Strong Match (85–100%)', min: 85, color: '#0B3B2C' },
  { name: 'Good Match (70–84%)', min: 70, color: '#2D8A65' },
  { name: 'Moderate Fit (55–69%)', min: 55, color: '#84C7A6' },
  { name: 'Low Fit (<55%)', min: -1, color: '#D7E5DC' },
];

function matchDistribution(candidates) {
  const counts = MATCH_BUCKETS.map(() => 0);
  candidates.forEach((c) => {
    const index = MATCH_BUCKETS.findIndex((b) => c.matchScore >= b.min);
    counts[index] += 1;
  });
  const total = candidates.length;
  return MATCH_BUCKETS.map((bucket, i) => ({
    name: bucket.name,
    color: bucket.color,
    value: counts[i],
    percentage: total ? Math.round((counts[i] / total) * 100) : 0,
  }));
}

/* ------------------------------------------------------------------ */
/* Services                                                            */
/* ------------------------------------------------------------------ */

export const authService = {
  /** POST /auth/login (OAuth2 form) then GET /auth/me  ->  { user, token } */
  async login({ email, password }) {
    if (!email || !password) {
      throw new Error('Please enter both your email address and password.');
    }
    try {
      const form = new URLSearchParams({ username: email, password });
      const { data } = await apiClient.post('/auth/login', form, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });
      const token = data.access_token;
      const { data: me } = await apiClient.get('/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      return { token, user: authService.toUser(me) };
    } catch (err) {
      throw new Error(toErrorMessage(err, 'Unable to sign in.'));
    }
  },

  /** POST /auth/register, then sign in (the API does not return a token). */
  async register({ fullName, email, company, role, password }) {
    if (!fullName || !email || !company || !password) {
      throw new Error('Please complete all required registration fields.');
    }
    try {
      await apiClient.post('/auth/register', {
        name: fullName,
        email,
        company,
        role: role || '',
        password,
      });
    } catch (err) {
      throw new Error(toErrorMessage(err, 'Unable to create account.'));
    }
    return authService.login({ email, password });
  },

  /** The backend has no password-reset endpoint yet. */
  async requestPasswordReset(email) {
    if (!email || !email.includes('@')) {
      throw new Error('Enter a valid work email address.');
    }
    throw new Error(
      'Password reset is not available yet. Please contact your workspace administrator.'
    );
  },

  toUser(me) {
    return {
      id: me.id,
      name: me.name,
      email: me.email,
      role: me.role || 'Recruiter',
      company: me.company || '',
      workspace: me.company || '',
    };
  },

  logout() {
    session.clear();
  },
};

export const jobsService = {
  /** GET /jobs */
  async getJobs() {
    try {
      const { data } = await apiClient.get('/jobs');
      return data.map(mapJob);
    } catch (err) {
      throw new Error(toErrorMessage(err, 'Unable to load jobs.'));
    }
  },

  /** POST /jobs */
  async createJob(payload) {
    try {
      const { data } = await apiClient.post('/jobs', {
        title: payload.title.trim(),
        company: payload.company.trim(),
        description: payload.description.trim(),
        required_skills: payload.skills,
        preferred_skills: [],
        min_experience: experienceToMinYears(payload.experience),
        education: payload.education.trim(),
      });
      return mapJob(data);
    } catch (err) {
      throw new Error(toErrorMessage(err, 'Unable to save job description.'));
    }
  },

  /** DELETE /jobs/:id (also removes its resumes and candidates) */
  async deleteJob(jobId) {
    try {
      await apiClient.delete(`/jobs/${jobId}`);
      return { deleted: true, jobId };
    } catch (err) {
      throw new Error(toErrorMessage(err, 'Unable to delete job.'));
    }
  },
};

export const resumeService = {
  /**
   * Upload each resume to the job, run screening, and return the ranked
   * candidates for this batch.
   *   POST /jobs/:id/resumes   (one request per file)
   *   POST /jobs/:id/screen
   *   GET  /candidates?job_id=
   */
  async analyzeBatch({ files, job }) {
    if (!job?.id) {
      throw new Error('Create a job description first, then choose it before analyzing resumes.');
    }

    const uploadedResumeIds = new Set();
    const skipped = [];

    for (const file of files) {
      const form = new FormData();
      form.append('file', file);
      try {
        const { data } = await apiClient.post(`/jobs/${job.id}/resumes`, form, {
          headers: { 'Content-Type': 'multipart/form-data' },
          timeout: 60000,
        });
        if (data.extraction_status === 'completed') {
          uploadedResumeIds.add(data.id);
        } else {
          skipped.push({
            fileName: file.name,
            reason: 'No readable text found (the file may be scanned or empty).',
          });
        }
      } catch (err) {
        skipped.push({ fileName: file.name, reason: toErrorMessage(err, 'Upload failed.') });
      }
    }

    if (uploadedResumeIds.size === 0) {
      const detail = skipped.map((s) => `${s.fileName}: ${s.reason}`).join(' ');
      throw new Error(detail || 'None of the resumes could be uploaded.');
    }

    try {
      await apiClient.post(`/jobs/${job.id}/screen`, null, { timeout: 120000 });
    } catch (err) {
      throw new Error(toErrorMessage(err, 'Resume screening failed.'));
    }

    let rows;
    try {
      const { data } = await apiClient.get('/candidates', { params: { job_id: job.id } });
      rows = data;
    } catch (err) {
      throw new Error(toErrorMessage(err, 'Screening finished but results could not be loaded.'));
    }

    const candidates = rows
      .filter((row) => uploadedResumeIds.has(row.resume_id))
      .map(mapCandidate)
      .sort((a, b) => b.matchScore - a.matchScore)
      .map((c, i) => ({ ...c, rank: i + 1 }));

    return {
      jobTitle: job.title,
      analyzedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      candidates,
      skipped,
    };
  },
};

export const candidatesService = {
  /** GET /candidates */
  async getCandidates() {
    try {
      const { data } = await apiClient.get('/candidates');
      return data.map(mapCandidate);
    } catch (err) {
      throw new Error(toErrorMessage(err, 'Unable to load candidates.'));
    }
  },

  /** GET /candidates/:id */
  async getCandidateById(id) {
    try {
      const { data } = await apiClient.get(`/candidates/${id}`);
      return mapCandidate(data);
    } catch (err) {
      if (err?.response?.status === 404 || err?.response?.status === 400) {
        throw new Error('Candidate profile not found.');
      }
      throw new Error(toErrorMessage(err, 'Unable to load candidate.'));
    }
  },

  /** PATCH /candidates/:id/decision  (the existing note is preserved) */
  async updateStatus(candidateId, nextStatus) {
    try {
      await apiClient.patch(`/candidates/${candidateId}/decision`, {
        status: STATUS_TO_API[nextStatus] || 'under_review',
      });
      return { candidateId, status: nextStatus };
    } catch (err) {
      throw new Error(toErrorMessage(err, 'Unable to update candidate status.'));
    }
  },

  /** PATCH /candidates/:id/decision with a note, keeping the current status. */
  async addNote(candidateId, noteText, currentStatus = 'In Review') {
    try {
      await apiClient.patch(`/candidates/${candidateId}/decision`, {
        status: STATUS_TO_API[currentStatus] || 'under_review',
        notes: noteText,
      });
    } catch (err) {
      throw new Error(toErrorMessage(err, 'Unable to save note.'));
    }
    const user = JSON.parse(readStorage(localStorage, USER_KEY) || 'null');
    return {
      id: `note-${Date.now()}`,
      action: `Recruiter note: "${noteText}"`,
      actor: user?.name || 'You',
      time: 'Just now',
    };
  },
};

export const dashboardService = {
  /** Built from GET /jobs and GET /candidates. */
  async getOverview() {
    const [jobs, candidates] = await Promise.all([
      jobsService.getJobs(),
      candidatesService.getCandidates(),
    ]);

    const weekAgo = Date.now() - 7 * DAY;
    const isRecent = (value) => {
      const date = parseApiDate(value);
      return date && date.getTime() >= weekAgo;
    };
    const jobsThisWeek = jobs.filter((j) => isRecent(j.createdAtRaw)).length;
    const candidatesThisWeek = candidates.filter((c) => isRecent(c.screenedAt)).length;
    const shortlisted = candidates.filter((c) => c.status === 'Shortlisted').length;

    const weekdayLabel = (_, start) => start.toLocaleDateString('en-US', { weekday: 'short' });

    return {
      kpis: [
        {
          id: 'total-jobs',
          label: 'Total Jobs',
          value: jobs.length,
          change: `+${jobsThisWeek} this week`,
          detail: 'active requisitions',
        },
        {
          id: 'total-candidates',
          label: 'Total Candidates',
          value: candidates.length,
          change: `+${candidatesThisWeek} this week`,
          detail: `across ${jobs.length} job${jobs.length === 1 ? '' : 's'}`,
        },
        {
          id: 'shortlisted-candidates',
          label: 'Shortlisted Candidates',
          value: shortlisted,
          change: candidates.length
            ? `${Math.round((shortlisted / candidates.length) * 100)}% of screened`
            : 'no candidates yet',
          detail: 'ready for interview',
        },
      ],
      hiringPerformance: {
        '7D': countByWindow(candidates, rollingWindows(7, 1, weekdayLabel)),
        '30D': countByWindow(candidates, rollingWindows(4, 7, (i) => `Wk ${i + 1}`)),
        '6M': countByWindow(candidates, monthWindows(6)),
      },
      matchDistribution: matchDistribution(candidates),
      recentCandidates: [...candidates]
        .sort(
          (a, b) =>
            (parseApiDate(b.screenedAt)?.getTime() || 0) -
            (parseApiDate(a.screenedAt)?.getTime() || 0)
        )
        .slice(0, 8),
    };
  },

  /** PATCH /candidates/:id/decision */
  async toggleShortlist(candidateId, nextStatus) {
    await candidatesService.updateStatus(candidateId, nextStatus);
    return { candidateId, status: nextStatus, synced: true };
  },
};

export const analyticsService = {
  /** Built from GET /jobs and GET /candidates. */
  async getAnalytics(range = '90D') {
    const [jobs, candidates] = await Promise.all([
      jobsService.getJobs(),
      candidatesService.getCandidates(),
    ]);

    const windowsByRange = {
      '30D': rollingWindows(4, 7, (i) => `Wk ${i + 1}`),
      '90D': rollingWindows(3, 30, (i) => `Month ${i + 1}`),
      '12M': rollingWindows(4, 91, (i) => `Q${i + 1}`),
    };
    const windows = windowsByRange[range] || windowsByRange['90D'];

    // Hiring outcomes are not tracked by the backend yet, so "hired" stays 0.
    const trends = countByWindow(candidates, windows).map((row) => ({
      period: row.label,
      applicants: row.screened,
      shortlisted: row.shortlisted,
      hired: 0,
    }));

    // Demand = candidates evaluated for jobs that ask for the skill;
    // matched = those who actually list it.
    const skillStats = new Map();
    jobs.forEach((job) => {
      const pool = candidates.filter((c) => c.jobId === job.id);
      job.skills.forEach((skill) => {
        const key = skill.toLowerCase();
        const entry = skillStats.get(key) || { skill, demand: 0, matched: 0 };
        entry.demand += pool.length;
        entry.matched += pool.filter((c) => c.matchedSkills.includes(skill)).length;
        skillStats.set(key, entry);
      });
    });
    const skillDemand = [...skillStats.values()]
      .filter((s) => s.demand > 0)
      .sort((a, b) => b.demand - a.demand)
      .slice(0, 8);

    return {
      trends,
      skillDemand,
      locations: [], // resumes are not geocoded by the backend
      matchDistribution: matchDistribution(candidates),
    };
  },
};

/* ------------------------------------------------------------------ */
/* Settings: profile lives on the server, preferences in this browser  */
/* ------------------------------------------------------------------ */

const DEFAULT_LOCAL_SETTINGS = {
  notifications: {
    dailyDigest: true,
    highMatchAlert: true,
    weeklyPipelineReport: false,
    shortlistComments: true,
  },
  preferences: {
    minMatchThreshold: 75,
    blindScreening: false,
    exportFormat: 'CSV',
  },
};

function readLocalSettings() {
  try {
    const stored = JSON.parse(readStorage(localStorage, SETTINGS_KEY) || 'null');
    return {
      notifications: { ...DEFAULT_LOCAL_SETTINGS.notifications, ...(stored?.notifications || {}) },
      preferences: { ...DEFAULT_LOCAL_SETTINGS.preferences, ...(stored?.preferences || {}) },
    };
  } catch {
    return structuredClone(DEFAULT_LOCAL_SETTINGS);
  }
}

export const settingsService = {
  /** GET /auth/me + browser-local preferences */
  async getSettings() {
    let profile = { name: '', role: '', email: '', company: '' };
    try {
      const { data } = await apiClient.get('/auth/me');
      profile = {
        name: data.name,
        role: data.role || '',
        email: data.email,
        company: data.company || '',
      };
    } catch (err) {
      throw new Error(toErrorMessage(err, 'Unable to load your profile.'));
    }
    const local = readLocalSettings();
    return {
      profile,
      notifications: local.notifications,
      preferences: { ...local.preferences, apiBaseUrl: apiClient.defaults.baseURL },
    };
  },

  /** PATCH /auth/me for the profile; everything else is stored locally. */
  async saveSettings(next) {
    try {
      const { data } = await apiClient.patch('/auth/me', {
        name: next.profile.name,
        role: next.profile.role,
        company: next.profile.company,
      });
      session.setUser(authService.toUser(data));
    } catch (err) {
      throw new Error(toErrorMessage(err, 'Unable to save your profile.'));
    }

    const { apiBaseUrl, ...preferences } = next.preferences;
    try {
      localStorage.setItem(
        SETTINGS_KEY,
        JSON.stringify({ notifications: next.notifications, preferences })
      );
      const cleaned = (apiBaseUrl || '').trim().replace(/\/+$/, '');
      if (cleaned && cleaned !== apiClient.defaults.baseURL) {
        localStorage.setItem(API_URL_KEY, cleaned);
        apiClient.defaults.baseURL = cleaned;
      }
    } catch {
      /* storage unavailable: profile was still saved on the server */
    }
    return structuredClone(next);
  },
};
