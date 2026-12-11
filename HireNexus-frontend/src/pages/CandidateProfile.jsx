import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  Download,
  Mail,
  Phone,
  MapPin,
  GraduationCap,
  Briefcase,
  FolderGit2,
  CheckCircle2,
} from 'lucide-react';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';
import ScoreBreakdown from '../components/ScoreBreakdown';
import { candidatesService } from '../services/api';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'skills', label: 'Skills' },
  { id: 'experience', label: 'Experience' },
  { id: 'activity', label: 'Activity' },
];

export default function CandidateProfile() {
  const { id } = useParams();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [candidate, setCandidate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('overview');
  const [imgError, setImgError] = useState(false);
  const [noteInput, setNoteInput] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const result = await candidatesService.getCandidateById(id);
        if (active) setCandidate(result);
      } catch (err) {
        if (active) setError(err.message || 'Candidate not found.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  const handleToggleShortlist = async () => {
    if (!candidate) return;
    setActionError('');
    const nextStatus =
      candidate.status === 'Shortlisted' ? 'In Review' : 'Shortlisted';
    try {
      await candidatesService.updateStatus(candidate.id, nextStatus);
      const updated = await candidatesService.getCandidateById(candidate.id);
      setCandidate(updated);
    } catch (err) {
      setActionError(err.message || 'Unable to update candidate status.');
    }
  };

  const handleDownloadResume = () => {
    if (!candidate) return;
    const content = [
      `HireNexus CANDIDATE DOSSIER`,
      `==========================`,
      `Name: ${candidate.name}`,
      `Target Role: ${candidate.role}`,
      `Email: ${candidate.email}`,
      `Phone: ${candidate.phone || 'Not provided'}`,
      `Location: ${candidate.location || 'Remote'}`,
      `Experience: ${candidate.experience}`,
      `AI Match Score: ${candidate.matchScore}%`,
      `Status: ${candidate.status}`,
      ``,
      `SUMMARY`,
      candidate.summary,
      ``,
      `SKILLS`,
      candidate.skills.join(', '),
      ``,
      `KEY HIGHLIGHTS`,
      ...(candidate.highlights || []).map((h) => `- ${h}`),
      ``,
      `EDUCATION`,
      ...(candidate.education || []).map(
        (ed) => `- ${ed.degree}, ${ed.institution} (${ed.period})`
      ),
      ``,
      `WORK EXPERIENCE`,
      ...(candidate.workExperience || []).map(
        (exp) =>
          `- ${exp.title} at ${exp.company} (${exp.period})\n  ` +
          (exp.highlights || []).join('\n  ')
      ),
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${candidate.name.toLowerCase().replace(/\s+/g, '-')}-resume-summary.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!noteInput.trim() || !candidate) return;
    setSavingNote(true);
    try {
      const entry = await candidatesService.addNote(
        candidate.id,
        noteInput.trim(),
        candidate.status
      );
      setCandidate((prev) => ({
        ...prev,
        activity: [entry, ...(prev.activity || [])],
      }));
      setNoteInput('');
    } catch (err) {
      setActionError(err.message || 'Unable to save note.');
    } finally {
      setSavingNote(false);
    }
  };

  const initials = (candidate?.name || 'C')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const isShortlisted = candidate?.status === 'Shortlisted';

  return (
    <div className="flex min-h-screen bg-[#F7F9F7] text-[#102019]">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar
          variant="dashboard"
          pageTitle={candidate ? candidate.name : 'Candidate Profile'}
          onToggleSidebar={() => setSidebarOpen(true)}
        />

        <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
          <Link
            to="/candidates"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#43574D] hover:text-[#0B3B2C]"
          >
            <ArrowLeft size={16} />
            <span>Back to Screening Results</span>
          </Link>

          {loading ? (
            <div className="HireNexus-card h-64 animate-pulse p-6" />
          ) : error || !candidate ? (
            <div className="HireNexus-card p-8 text-center">
              <p className="font-display text-lg font-bold text-[#0B3B2C]">
                {error || 'Candidate not found'}
              </p>
              <Link
                to="/candidates"
                className="mt-4 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium HireNexus-btn-primary"
              >
                Return to Results
              </Link>
            </div>
          ) : (
            <>
              {actionError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                >
                  {actionError}
                </div>
              )}

              {/* Profile Header Card */}
              <section className="HireNexus-card p-6 sm:p-8">
                <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex items-start gap-4 sm:gap-5">
                    {candidate.avatar && !imgError ? (
                      <img
                        src={candidate.avatar}
                        alt={candidate.name}
                        referrerPolicy="no-referrer"
                        onError={() => setImgError(true)}
                        className="h-16 w-16 sm:h-20 sm:w-20 rounded-2xl object-cover bg-[#D8F3DC] shrink-0"
                      />
                    ) : (
                      <span className="inline-flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-2xl bg-[#D8F3DC] text-xl font-bold text-[#0B3B2C] shrink-0">
                        {initials}
                      </span>
                    )}

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="font-display text-2xl font-bold text-[#0B3B2C]">
                          {candidate.name}
                        </h2>
                        <span className="font-mono-tabular text-xs font-semibold text-[#1D6F52]">
                          {candidate.matchScore}% Match
                        </span>
                      </div>

                      <p className="mt-1 text-sm font-medium text-[#102019]">
                        {candidate.role} · {candidate.experience} experience ·{' '}
                        <span className="text-[#1D6F52]">{candidate.status}</span>
                      </p>

                      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#43574D]">
                        <span className="inline-flex items-center gap-1.5">
                          <Mail size={14} className="text-[#6C7F75]" />
                          {candidate.email}
                        </span>
                        {candidate.phone && (
                          <span className="inline-flex items-center gap-1.5">
                            <Phone size={14} className="text-[#6C7F75]" />
                            {candidate.phone}
                          </span>
                        )}
                        {candidate.location && (
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin size={14} className="text-[#6C7F75]" />
                            {candidate.location}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={handleDownloadResume}
                      className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium HireNexus-btn-secondary whitespace-nowrap"
                    >
                      <Download size={16} />
                      <span>Download Resume</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleShortlist}
                      className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                        isShortlisted
                          ? 'bg-[#1D6F52] text-white hover:bg-[#114B38]'
                          : 'HireNexus-btn-primary'
                      }`}
                    >
                      <Bookmark size={16} />
                      <span>{isShortlisted ? 'Shortlisted' : 'Shortlist Candidate'}</span>
                    </button>
                  </div>
                </div>

                {/* Navigation Tabs */}
                <div
                  role="tablist"
                  aria-label="Candidate profile sections"
                  className="mt-7 flex gap-2 border-t border-[rgba(16,32,25,0.08)] pt-4 overflow-x-auto"
                >
                  {TABS.map((tab) => (
                    <button
                      key={tab.id}
                      role="tab"
                      type="button"
                      aria-selected={activeTab === tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                        activeTab === tab.id
                          ? 'bg-[#0B3B2C] text-white'
                          : 'text-[#43574D] hover:bg-[#EFF5F1] hover:text-[#0B3B2C]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </section>

              {/* Tab Content */}
              {activeTab === 'overview' && (
                <div className="grid gap-6 lg:grid-cols-12 items-start">
                  <div className="space-y-6 lg:col-span-7">
                    <section className="HireNexus-card p-6">
                      <h3 className="font-display text-base font-semibold text-[#102019]">
                        Executive Summary
                      </h3>
                      <p className="mt-2.5 text-sm leading-relaxed text-[#43574D]">
                        {candidate.summary}
                      </p>

                      <h4 className="mt-6 font-display text-sm font-semibold text-[#0B3B2C]">
                        Key Highlights
                      </h4>
                      <ul className="mt-3 space-y-2.5">
                        {(candidate.highlights || []).map((item) => (
                          <li
                            key={item}
                            className="flex items-start gap-2.5 text-sm text-[#43574D]"
                          >
                            <CheckCircle2
                              size={16}
                              className="mt-0.5 text-[#1D6F52] shrink-0"
                            />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </section>

                    <section className="HireNexus-card p-6">
                      <div className="flex items-center gap-2">
                        <GraduationCap size={18} className="text-[#0B3B2C]" />
                        <h3 className="font-display text-base font-semibold text-[#102019]">
                          Education
                        </h3>
                      </div>
                      <div className="mt-4 space-y-3">
                        {(candidate.education || []).map((ed, index) => (
                          <div
                            key={`${ed.degree}-${index}`}
                            className="flex flex-col justify-between gap-1 sm:flex-row sm:items-center"
                          >
                            <div>
                              <p className="text-sm font-semibold text-[#102019]">
                                {ed.degree}
                              </p>
                              {ed.institution && (
                                <p className="text-xs text-[#43574D]">
                                  {ed.institution}
                                </p>
                              )}
                            </div>
                            <span className="font-mono-tabular text-xs text-[#6C7F75]">
                              {ed.period}
                            </span>
                          </div>
                        ))}
                      </div>
                    </section>
                  </div>

                  <aside className="HireNexus-card p-6 lg:col-span-5">
                    <ScoreBreakdown
                      overallScore={candidate.matchScore}
                      breakdown={candidate.scoreBreakdown}
                    />
                  </aside>
                </div>
              )}

              {activeTab === 'skills' && (
                <section className="HireNexus-card p-6 sm:p-8 space-y-6">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#102019]">
                      Extracted & Verified Skills
                    </h3>
                    <p className="mt-1 text-xs text-[#6C7F75]">
                      Competencies identified across work history and technical projects
                    </p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {candidate.skills.map((skill, idx) => {
                      const confidence = Math.max(78, 96 - idx * 3);
                      return (
                        <div
                          key={skill}
                          className="rounded-xl border border-[rgba(16,32,25,0.09)] bg-[#F7F9F7] p-4"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-display text-sm font-semibold text-[#0B3B2C]">
                              {skill}
                            </span>
                            <span className="font-mono-tabular text-xs font-medium text-[#1D6F52]">
                              {confidence}%
                            </span>
                          </div>
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#D8F3DC]">
                            <div
                              className="h-full rounded-full bg-[#1D6F52]"
                              style={{ width: `${confidence}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {activeTab === 'experience' && (
                <div className="grid gap-6 lg:grid-cols-12 items-start">
                  <section className="HireNexus-card p-6 sm:p-8 lg:col-span-7 space-y-5">
                    <div className="flex items-center gap-2">
                      <Briefcase size={18} className="text-[#0B3B2C]" />
                      <h3 className="font-display text-base font-semibold text-[#102019]">
                        Work Experience
                      </h3>
                    </div>

                    <div className="space-y-6">
                      {(candidate.workExperience || []).map((job, index) => (
                        <div
                          key={`${job.title}-${index}`}
                          className="border-b border-[rgba(16,32,25,0.08)] pb-5 last:border-b-0 last:pb-0"
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <h4 className="font-display text-base font-semibold text-[#0B3B2C]">
                              {job.title}
                            </h4>
                            <span className="font-mono-tabular text-xs text-[#6C7F75]">
                              {job.period}
                            </span>
                          </div>
                          {job.company && (
                            <p className="text-xs font-medium text-[#43574D]">
                              {job.company}
                            </p>
                          )}
                          <ul className="mt-3 space-y-1.5 text-sm text-[#43574D] list-disc pl-5">
                            {(job.highlights || []).map((point) => (
                              <li key={point}>{point}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="HireNexus-card p-6 sm:p-8 lg:col-span-5 space-y-4">
                    <div className="flex items-center gap-2">
                      <FolderGit2 size={18} className="text-[#0B3B2C]" />
                      <h3 className="font-display text-base font-semibold text-[#102019]">
                        Notable Projects
                      </h3>
                    </div>

                    <div className="space-y-4">
                      {(candidate.projects || []).map((proj) => (
                        <div
                          key={proj.name}
                          className="rounded-xl border border-[rgba(16,32,25,0.09)] bg-[#F7F9F7] p-4"
                        >
                          <h4 className="font-display text-sm font-semibold text-[#0B3B2C]">
                            {proj.name}
                          </h4>
                          <p className="mt-1.5 text-xs leading-relaxed text-[#43574D]">
                            {proj.summary}
                          </p>
                          <p className="mt-2.5 text-[11px] font-medium text-[#1D6F52]">
                            {proj.tech.join(' · ')}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              )}

              {activeTab === 'activity' && (
                <section className="HireNexus-card p-6 sm:p-8 space-y-6">
                  <form onSubmit={handleAddNote} className="flex flex-col gap-3 sm:flex-row">
                    <input
                      type="text"
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="Add an interview or screening note..."
                      className="flex-1 rounded-xl border border-[rgba(16,32,25,0.14)] bg-white px-4 py-2.5 text-sm text-[#102019] focus:border-[#1D6F52] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={savingNote || !noteInput.trim()}
                      className="rounded-xl px-5 py-2.5 text-sm font-medium HireNexus-btn-primary disabled:opacity-50 whitespace-nowrap"
                    >
                      {savingNote ? 'Saving...' : 'Add Note'}
                    </button>
                  </form>

                  <ul className="divide-y divide-[rgba(16,32,25,0.08)]">
                    {(candidate.activity || []).map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-col justify-between gap-1 py-3.5 sm:flex-row sm:items-center"
                      >
                        <div>
                          <p className="text-sm text-[#102019]">{item.action}</p>
                          <p className="text-xs text-[#6C7F75]">{item.actor}</p>
                        </div>
                        <span className="font-mono-tabular text-xs text-[#6C7F75]">
                          {item.time}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}