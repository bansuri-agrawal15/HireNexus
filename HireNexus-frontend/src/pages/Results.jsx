import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Download,
  UploadCloud,
  LayoutGrid,
  Table as TableIcon,
} from 'lucide-react';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';
import CandidateTable from '../components/CandidateTable';
import CandidateCard from '../components/CandidateCard';
import { candidatesService } from '../services/api';

export default function Results() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [roleFilter, setRoleFilter] = useState('All');
  const [minScore, setMinScore] = useState(0);
  const [sortBy, setSortBy] = useState('score-desc');
  const [viewMode, setViewMode] = useState('table');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const data = await candidatesService.getCandidates();
        if (active) setCandidates(data);
      } catch (err) {
        if (active) setError(err.message || 'Unable to load screened candidates.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const availableRoles = useMemo(() => {
    const roles = new Set(candidates.map((c) => c.role));
    return ['All', ...Array.from(roles)];
  }, [candidates]);

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = candidates.filter((cand) => {
      const matchesStatus =
        statusFilter === 'All' || cand.status === statusFilter;
      const matchesRole = roleFilter === 'All' || cand.role === roleFilter;
      const matchesScore = cand.matchScore >= minScore;
      const matchesSearch =
        !q ||
        cand.name.toLowerCase().includes(q) ||
        cand.email.toLowerCase().includes(q) ||
        cand.role.toLowerCase().includes(q) ||
        cand.skills.some((s) => s.toLowerCase().includes(q));
      return matchesStatus && matchesRole && matchesScore && matchesSearch;
    });

    const sorted = [...list];
    if (sortBy === 'score-desc') {
      sorted.sort((a, b) => b.matchScore - a.matchScore);
    } else if (sortBy === 'score-asc') {
      sorted.sort((a, b) => a.matchScore - b.matchScore);
    } else if (sortBy === 'exp-desc') {
      sorted.sort((a, b) => (b.experienceYears || 0) - (a.experienceYears || 0));
    } else if (sortBy === 'name-asc') {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    }
    return sorted.map((item, idx) => ({ ...item, rank: idx + 1 }));
  }, [candidates, searchQuery, statusFilter, roleFilter, minScore, sortBy]);

  const handleToggleShortlist = async (candidate) => {
    const nextStatus =
      candidate.status === 'Shortlisted' ? 'In Review' : 'Shortlisted';
    setCandidates((prev) =>
      prev.map((c) =>
        c.id === candidate.id ? { ...c, status: nextStatus } : c
      )
    );
    try {
      await candidatesService.updateStatus(candidate.id, nextStatus);
    } catch (err) {
      setCandidates((prev) =>
        prev.map((c) =>
          c.id === candidate.id ? { ...c, status: candidate.status } : c
        )
      );
      setError(err.message || 'Unable to update candidate status.');
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('All');
    setRoleFilter('All');
    setMinScore(0);
    setSortBy('score-desc');
  };

  const handleExportCsv = () => {
    if (!filteredCandidates.length) return;
    const headers = [
      'Rank',
      'Name',
      'Email',
      'Role',
      'Experience',
      'Skills',
      'Match Score',
      'Status',
    ];
    const rows = filteredCandidates.map((c) => [
      c.rank,
      `"${c.name}"`,
      `"${c.email}"`,
      `"${c.role}"`,
      `"${c.experience}"`,
      `"${c.skills.join('; ')}"`,
      `${c.matchScore}%`,
      `"${c.status}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'HireNexus-screening-results.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex min-h-screen bg-[#F7F9F7] text-[#102019]">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar
          variant="dashboard"
          pageTitle="Screening Results"
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onToggleSidebar={() => setSidebarOpen(true)}
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#0B3B2C]">
                Screened Candidates
              </h2>
              <p className="mt-1 text-sm text-[#43574D]">
                Showing{' '}
                <span className="font-mono-tabular font-semibold text-[#0B3B2C]">
                  {filteredCandidates.length}
                </span>{' '}
                ranked applicants across active job requisitions.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={!filteredCandidates.length}
                className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium HireNexus-btn-secondary disabled:opacity-50 whitespace-nowrap"
              >
                <Download size={16} />
                <span>Export CSV</span>
              </button>
              <Link
                to="/upload"
                className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium HireNexus-btn-primary whitespace-nowrap"
              >
                <UploadCloud size={16} />
                <span>Screen New Batch</span>
              </Link>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {error}
            </div>
          )}

          {/* Filter & Sort Controls */}
          <section className="HireNexus-card p-4 sm:p-5 space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <label className="relative md:hidden w-full sm:w-56">
                  <span className="sr-only">Search candidates</span>
                  <Search
                    size={15}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6C7F75]"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Name, skill, email..."
                    className="w-full rounded-xl border border-[rgba(16,32,25,0.12)] bg-[#F7F9F7] py-2 pl-9 pr-3 text-xs text-[#102019]"
                  />
                </label>

                <div
                  role="group"
                  aria-label="Filter by shortlist status"
                  className="flex items-center gap-1 rounded-xl bg-[#EFF5F1] p-1"
                >
                  {['All', 'Shortlisted', 'In Review', 'Rejected'].map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setStatusFilter(tab)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        statusFilter === tab
                          ? 'bg-white text-[#0B3B2C] shadow-xs'
                          : 'text-[#43574D] hover:text-[#0B3B2C]'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>

                <select
                  aria-label="Filter by job role"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="rounded-xl border border-[rgba(16,32,25,0.14)] bg-white px-3 py-2 text-xs font-medium text-[#102019] focus:border-[#1D6F52] focus:outline-none"
                >
                  {availableRoles.map((role) => (
                    <option key={role} value={role}>
                      {role === 'All' ? 'All Roles' : role}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Minimum match score"
                  value={minScore}
                  onChange={(e) => setMinScore(Number(e.target.value))}
                  className="rounded-xl border border-[rgba(16,32,25,0.14)] bg-white px-3 py-2 text-xs font-medium text-[#102019] focus:border-[#1D6F52] focus:outline-none"
                >
                  <option value={0}>Any Score</option>
                  <option value={85}>85%+ Strong Match</option>
                  <option value={75}>75%+ Qualified</option>
                </select>
              </div>

              <div className="flex items-center justify-between gap-3">
                <select
                  aria-label="Sort candidates"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="rounded-xl border border-[rgba(16,32,25,0.14)] bg-white px-3 py-2 text-xs font-medium text-[#102019] focus:border-[#1D6F52] focus:outline-none"
                >
                  <option value="score-desc">Sort: Highest Match</option>
                  <option value="score-asc">Sort: Lowest Match</option>
                  <option value="exp-desc">Sort: Most Experience</option>
                  <option value="name-asc">Sort: Name (A–Z)</option>
                </select>

                <div
                  role="group"
                  aria-label="Results view mode"
                  className="flex items-center gap-1 rounded-xl bg-[#EFF5F1] p-1"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    aria-label="Table view"
                    className={`rounded-lg p-1.5 transition-colors ${
                      viewMode === 'table'
                        ? 'bg-white text-[#0B3B2C] shadow-xs'
                        : 'text-[#6C7F75] hover:text-[#0B3B2C]'
                    }`}
                  >
                    <TableIcon size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    aria-label="Card grid view"
                    className={`rounded-lg p-1.5 transition-colors ${
                      viewMode === 'grid'
                        ? 'bg-white text-[#0B3B2C] shadow-xs'
                        : 'text-[#6C7F75] hover:text-[#0B3B2C]'
                    }`}
                  >
                    <LayoutGrid size={16} />
                  </button>
                </div>
              </div>
            </div>
          </section>

          {loading ? (
            <div className="HireNexus-card p-6 space-y-3">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-14 animate-pulse rounded-xl bg-[#EFF5F1]"
                />
              ))}
            </div>
          ) : viewMode === 'table' ? (
            <section className="HireNexus-card overflow-hidden">
              <CandidateTable
                candidates={filteredCandidates}
                onToggleShortlist={handleToggleShortlist}
                onResetFilters={handleResetFilters}
              />
            </section>
          ) : (
            <section className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {filteredCandidates.map((cand) => (
                <CandidateCard
                  key={cand.id}
                  candidate={cand}
                  onToggleShortlist={handleToggleShortlist}
                />
              ))}
              {!filteredCandidates.length && (
                <div className="HireNexus-card col-span-full px-6 py-12 text-center">
                  <p className="text-sm font-medium text-[#102019]">
                    No candidates match your filters
                  </p>
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="mt-3 rounded-xl px-4 py-2 text-xs font-medium HireNexus-btn-secondary"
                  >
                    Reset Filters
                  </button>
                </div>
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
