import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, ArrowUpRight } from 'lucide-react';

function RowAvatar({ candidate }) {
  const [imgError, setImgError] = useState(false);
  const initials = candidate.name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  if (candidate.avatar && !imgError) {
    return (
      <img
        src={candidate.avatar}
        alt={candidate.name}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className="h-9 w-9 rounded-full object-cover bg-[#D8F3DC] shrink-0"
      />
    );
  }

  return (
    <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#D8F3DC] text-xs font-semibold text-[#0B3B2C] shrink-0">
      {initials}
    </span>
  );
}

export default function CandidateTable({
  candidates,
  onToggleShortlist,
  onResetFilters,
}) {
  if (!candidates.length) {
    return (
      <div className="px-6 py-14 text-center">
        <p className="font-display text-base font-semibold text-[#102019]">
          No candidates match your filters
        </p>
        <p className="mt-1 text-sm text-[#6C7F75]">
          Adjust your search query, role selection, or minimum match threshold.
        </p>
        {onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 rounded-xl px-4 py-2 text-xs font-medium HireNexus-btn-secondary"
          >
            Reset All Filters
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-[rgba(16,32,25,0.08)] bg-[#F7F9F7] text-xs font-medium text-[#6C7F75]">
            <th className="px-6 py-3">Rank</th>
            <th className="px-4 py-3">Candidate</th>
            <th className="px-4 py-3">Skills</th>
            <th className="px-4 py-3">Experience</th>
            <th className="px-4 py-3 text-right">AI Match Score</th>
            <th className="px-4 py-3">Shortlist Status</th>
            <th className="px-6 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[rgba(16,32,25,0.07)]">
          {candidates.map((candidate) => {
            const isShortlisted = candidate.status === 'Shortlisted';
            return (
              <tr
                key={candidate.id}
                className="hover:bg-[#F7F9F7]/75 transition-colors"
              >
                <td className="px-6 py-3.5 font-mono-tabular font-semibold text-[#0B3B2C]">
                  #{candidate.rank}
                </td>

                <td className="px-4 py-3.5">
                  <div className="flex items-center gap-3">
                    <RowAvatar candidate={candidate} />
                    <div className="min-w-0">
                      <Link
                        to={`/candidates/${candidate.id}`}
                        className="font-medium text-[#102019] hover:text-[#0B3B2C] hover:underline truncate block"
                      >
                        {candidate.name}
                      </Link>
                      <p className="text-xs text-[#6C7F75] truncate">
                        {candidate.email}
                      </p>
                    </div>
                  </div>
                </td>

                <td className="px-4 py-3.5 max-w-xs">
                  <p className="text-xs text-[#43574D] truncate">
                    {candidate.skills.slice(0, 4).join(' · ')}
                  </p>
                  <p className="text-[11px] text-[#6C7F75] truncate">
                    {candidate.role}
                  </p>
                </td>

                <td className="px-4 py-3.5 text-[#43574D] tabular-nums whitespace-nowrap">
                  {candidate.experience}
                </td>

                <td className="px-4 py-3.5 text-right whitespace-nowrap">
                  <span className="font-mono-tabular font-semibold text-[#0B3B2C]">
                    {candidate.matchScore}%
                  </span>
                </td>

                <td className="px-4 py-3.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => onToggleShortlist(candidate)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                      isShortlisted
                        ? 'bg-[#0B3B2C] text-white hover:bg-[#0D3A2B]'
                        : 'border border-[rgba(16,32,25,0.14)] bg-white text-[#43574D] hover:bg-[#EFF5F1] hover:text-[#0B3B2C]'
                    }`}
                  >
                    <Bookmark size={12} />
                    <span>{candidate.status}</span>
                  </button>
                </td>

                <td className="px-6 py-3.5 text-right whitespace-nowrap">
                  <Link
                    to={`/candidates/${candidate.id}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B3B2C] hover:underline"
                  >
                    <span>View Profile</span>
                    <ArrowUpRight size={14} />
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
