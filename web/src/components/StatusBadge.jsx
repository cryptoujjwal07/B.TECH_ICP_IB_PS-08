import React from 'react';

const STYLES = {
  SUCCEEDED: 'bg-[#3FB950]/15 text-[#3FB950] border-[#3FB950]/30',
  DONE: 'bg-[#3FB950]/15 text-[#3FB950] border-[#3FB950]/30',
  RUNNING: 'bg-[#7C3AED]/20 text-[#A78BFA] border-[#7C3AED]/40 animate-pulse',
  IN_PROGRESS: 'bg-[#7C3AED]/20 text-[#A78BFA] border-[#7C3AED]/40',
  IN_REVIEW: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
  TODO: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  QUEUED: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  NEEDS_HUMAN: 'bg-[#D29922]/15 text-[#D29922] border-[#D29922]/40',
  SKIPPED: 'bg-slate-500/15 text-slate-400 border-slate-600/30',
  FAILED: 'bg-[#F85149]/15 text-[#F85149] border-[#F85149]/30',
  CANCELLED: 'bg-[#F85149]/15 text-[#F85149] border-[#F85149]/30',
  BLOCKED: 'bg-[#F85149]/15 text-[#F85149] border-[#F85149]/30',
  PR_ONLY: 'bg-[#7C3AED]/15 text-[#C4B5FD] border-[#7C3AED]/30',
  DRY_RUN: 'bg-[#D29922]/15 text-[#D29922] border-[#D29922]/30',
  AUTO_MERGE_IF_GREEN: 'bg-[#3FB950]/15 text-[#3FB950] border-[#3FB950]/30',
};

export function StatusBadge({ status, className = '' }) {
  const style = STYLES[status] || 'bg-slate-700/30 text-slate-300 border-slate-600';
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${style} ${className}`}
    >
      {status}
    </span>
  );
}
