export default function ScoreBreakdown({ overallScore, breakdown }) {
  const dimensions = [
    {
      key: 'skills',
      label: 'Technical & Core Skills',
      weight: '40% weight',
      value: breakdown?.skills ?? 0,
    },
    {
      key: 'experience',
      label: 'Experience & Seniority Fit',
      weight: '30% weight',
      value: breakdown?.experience ?? 0,
    },
    {
      key: 'education',
      label: 'Education & Domain Background',
      weight: '15% weight',
      value: breakdown?.education ?? 0,
    },
    {
      key: 'impact',
      label: 'Role Description Fit',
      weight: '15% weight',
      value: breakdown?.impact ?? 0,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between border-b border-[rgba(16,32,25,0.08)] pb-3">
        <div>
          <p className="text-xs font-medium text-[#6C7F75]">
            Weighted Match Calibration
          </p>
          <p className="font-display text-base font-semibold text-[#102019]">
            AI Score Breakdown
          </p>
        </div>
        <div className="text-right">
          <span className="font-display text-2xl font-bold text-[#0B3B2C] tabular-nums">
            {overallScore}%
          </span>
          <p className="text-[11px] text-[#1D6F52]">Overall Alignment</p>
        </div>
      </div>

      <div className="space-y-3.5">
        {dimensions.map((item) => (
          <div key={item.key}>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#102019]">{item.label}</span>
              <span className="text-[#6C7F75]">
                {item.weight} ·{' '}
                <strong className="font-mono-tabular text-[#0B3B2C]">
                  {item.value}%
                </strong>
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#EFF5F1]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#1D6F52] to-[#52B788] transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, item.value))}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
