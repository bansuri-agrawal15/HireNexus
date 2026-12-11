import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Check,
  Loader2,
  ArrowRight,
  RotateCcw,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';
import ResumeUpload from '../components/ResumeUpload';
import { jobsService, resumeService } from '../services/api';

const STEPS = [
  { id: 1, label: 'Upload' },
  { id: 2, label: 'Analyze' },
  { id: 3, label: 'Results' },
];

export default function UploadResume() {
  const [searchParams] = useSearchParams();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [jobs, setJobs] = useState([]);
  const [selectedJobId, setSelectedJobId] = useState('');
  const [files, setFiles] = useState([]);
  const [currentStep, setCurrentStep] = useState(1);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadJobs() {
      let list;
      try {
        list = await jobsService.getJobs();
      } catch (err) {
        if (active) setError(err.message || 'Unable to load jobs.');
        return;
      }
      if (!active) return;
      setJobs(list);
      const paramId = searchParams.get('jobId');
      if (paramId && list.some((j) => j.id === paramId)) {
        setSelectedJobId(paramId);
      } else if (list.length > 0) {
        setSelectedJobId(list[0].id);
      }
    }
    loadJobs();
    return () => {
      active = false;
    };
  }, [searchParams]);

  const selectedJob = jobs.find((j) => j.id === selectedJobId) || null;

  const handleAnalyze = async () => {
    setError('');
    if (!selectedJob) {
      setError('Create a job description first, then choose it before analyzing resumes.');
      return;
    }
    if (files.length === 0) {
      setError('Please add at least one PDF or DOCX resume before analyzing.');
      return;
    }

    setCurrentStep(2);
    try {
      const result = await resumeService.analyzeBatch({
        files,
        job: selectedJob,
      });
      setAnalysisResult(result);
      setCurrentStep(3);
    } catch (err) {
      setError(err.message || 'Analysis failed. Please try again.');
      setCurrentStep(1);
    }
  };

  const handleReset = () => {
    setFiles([]);
    setAnalysisResult(null);
    setError('');
    setCurrentStep(1);
  };

  return (
    <div className="flex min-h-screen bg-[#F7F9F7] text-[#102019]">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar
          variant="dashboard"
          pageTitle="Upload Resumes"
          onToggleSidebar={() => setSidebarOpen(true)}
        />

        <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#0B3B2C]">
                Resume Screening Pipeline
              </h2>
              <p className="mt-1 text-sm text-[#43574D]">
                Select a target job description, upload candidate resumes, and
                preview ranked match scores.
              </p>
            </div>
            <Link
              to="/jobs"
              className="text-sm font-medium text-[#0B3B2C] hover:underline whitespace-nowrap"
            >
              + Create New Job
            </Link>
          </div>

          {/* 3-Step Progress Indicator: Upload -> Analyze -> Results */}
          <nav
            aria-label="Screening progress"
            className="HireNexus-card px-6 py-5"
          >
            <ol className="grid grid-cols-3 gap-4">
              {STEPS.map((step, index) => {
                const isDone = currentStep > step.id;
                const isActive = currentStep === step.id;
                return (
                  <li key={step.id} className="flex items-center gap-3">
                    <span
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold shrink-0 transition-colors ${
                        isDone
                          ? 'bg-[#1D6F52] text-white'
                          : isActive
                            ? 'bg-[#0B3B2C] text-white'
                            : 'bg-[#EFF5F1] text-[#6C7F75]'
                      }`}
                    >
                      {isDone ? <Check size={15} /> : step.id}
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-semibold truncate ${
                          isActive || isDone
                            ? 'text-[#0B3B2C]'
                            : 'text-[#6C7F75]'
                        }`}
                      >
                        {step.label}
                      </p>
                      <p className="hidden sm:block text-xs text-[#6C7F75] truncate">
                        {index === 0 && 'PDF / DOCX batch'}
                        {index === 1 && 'Role skill matching'}
                        {index === 2 && 'Ranked candidate list'}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </nav>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              <AlertCircle size={17} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Step 1: Upload */}
          {currentStep === 1 && (
            <section className="HireNexus-card p-6 sm:p-8 space-y-6">
              <div>
                <label
                  htmlFor="target-job"
                  className="block text-sm font-medium text-[#102019]"
                >
                  Target Job Description
                </label>
                <select
                  id="target-job"
                  value={selectedJobId}
                  onChange={(e) => setSelectedJobId(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[rgba(16,32,25,0.14)] bg-white px-3.5 py-2.5 text-sm text-[#102019] focus:border-[#1D6F52] focus:outline-none"
                >
                  {jobs.map((job) => (
                    <option key={job.id} value={job.id}>
                      {job.title} — {job.company} ({job.experience})
                    </option>
                  ))}
                </select>
                {selectedJob && (
                  <p className="mt-2 text-xs text-[#6C7F75]">
                    Matching against: {selectedJob.skills.join(' · ')}
                  </p>
                )}
              </div>

              <ResumeUpload files={files} onFilesChange={setFiles} />

              <div className="flex flex-col-reverse gap-3 border-t border-[rgba(16,32,25,0.08)] pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-[#6C7F75]">
                  Supported formats: PDF and DOCX.
                </p>
                <button
                  type="button"
                  onClick={handleAnalyze}
                  disabled={files.length === 0 || !selectedJob}
                  className="inline-flex items-center justify-center gap-2 rounded-xl px-6 py-2.5 text-sm font-medium HireNexus-btn-primary disabled:opacity-50 whitespace-nowrap"
                >
                  <Sparkles size={16} />
                  <span>Analyze Resumes</span>
                </button>
              </div>
            </section>
          )}

          {/* Step 2: Analyze */}
          {currentStep === 2 && (
            <section className="HireNexus-card px-6 py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EFF5F1] text-[#0B3B2C]">
                <Loader2 size={26} className="animate-spin" />
              </div>
              <h3 className="mt-5 font-display text-xl font-bold text-[#0B3B2C]">
                Analyzing {files.length} resume{files.length > 1 ? 's' : ''}...
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-[#43574D]">
                Extracting candidate skills, tenure, and alignment against{' '}
                <span className="font-medium text-[#102019]">
                  {selectedJob?.title || 'the selected role'}
                </span>
                .
              </p>
            </section>
          )}

          {/* Step 3: Results Summary */}
          {currentStep === 3 && analysisResult && (
            <section className="HireNexus-card overflow-hidden">
              <div className="flex flex-col gap-4 border-b border-[rgba(16,32,25,0.08)] px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-medium text-[#1D6F52]">
                    Analysis Complete · {analysisResult.analyzedAt}
                  </p>
                  <h3 className="mt-1 font-display text-lg font-bold text-[#0B3B2C]">
                    Ranked Matches for {analysisResult.jobTitle}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium HireNexus-btn-secondary"
                  >
                    <RotateCcw size={15} />
                    <span>Upload Another Batch</span>
                  </button>
                  <Link
                    to="/candidates"
                    className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium HireNexus-btn-primary"
                  >
                    <span>View Full Results</span>
                    <ArrowRight size={15} />
                  </Link>
                </div>
              </div>

              {analysisResult.skipped?.length > 0 && (
                <div
                  role="alert"
                  className="border-b border-amber-200 bg-amber-50 px-6 py-3 text-xs text-amber-900"
                >
                  <p className="font-medium">
                    {analysisResult.skipped.length} file
                    {analysisResult.skipped.length > 1 ? 's were' : ' was'} not screened:
                  </p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5">
                    {analysisResult.skipped.map((item) => (
                      <li key={item.fileName}>
                        {item.fileName} — {item.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[rgba(16,32,25,0.08)] bg-[#F7F9F7] text-xs font-medium text-[#6C7F75]">
                      <th className="px-6 py-3">Rank</th>
                      <th className="px-4 py-3">Candidate / File</th>
                      <th className="px-4 py-3">Matched Skills</th>
                      <th className="px-4 py-3 text-right">Match Score</th>
                      <th className="px-6 py-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(16,32,25,0.07)]">
                    {analysisResult.candidates.map((cand) => (
                      <tr key={cand.id} className="hover:bg-[#F7F9F7]/75">
                        <td className="px-6 py-3.5 font-mono-tabular font-semibold text-[#0B3B2C]">
                          #{cand.rank}
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-[#102019]">
                            {cand.name}
                          </p>
                          <p className="text-xs text-[#6C7F75]">
                            {cand.fileName}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#43574D]">
                          {cand.skills.join(' · ')}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono-tabular font-semibold text-[#0B3B2C]">
                          {cand.matchScore}%
                        </td>
                        <td className="px-6 py-3.5 text-right text-xs font-medium text-[#1D6F52]">
                          {cand.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
