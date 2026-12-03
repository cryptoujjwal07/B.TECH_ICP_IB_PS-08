import React, { useMemo, useState } from 'react';
import { FileCode, Columns, AlignLeft } from 'lucide-react';

function parseUnifiedDiff(diffText) {
  if (!diffText) return [];
  const files = [];
  const chunks = diffText.split(/(?=^--- )/m).filter((c) => c.trim());

  for (const chunk of chunks) {
    const lines = chunk.split('\n');
    const headerLine = lines.find((l) => l.startsWith('+++ ')) || '';
    const fileName = headerLine.replace(/^\+\+\+\s+(?:b\/)?/, '').trim() || 'unknown';
    let additions = 0;
    let deletions = 0;
    const rows = [];

    for (const line of lines) {
      if (line.startsWith('--- ') || line.startsWith('+++ ') || line.startsWith('Index:') || line.startsWith('===')) {
        continue;
      }
      if (line.startsWith('@@')) {
        rows.push({ type: 'hunk', left: line, right: line, raw: line });
      } else if (line.startsWith('+')) {
        additions += 1;
        rows.push({ type: 'add', left: '', right: line.slice(1), raw: line });
      } else if (line.startsWith('-')) {
        deletions += 1;
        rows.push({ type: 'del', left: line.slice(1), right: '', raw: line });
      } else {
        const text = line.startsWith(' ') ? line.slice(1) : line;
        rows.push({ type: 'ctx', left: text, right: text, raw: line });
      }
    }

    files.push({ fileName, additions, deletions, rows });
  }
  return files;
}

export function DiffViewer({ diffText }) {
  const [mode, setMode] = useState('unified');
  const [selectedFile, setSelectedFile] = useState(0);

  const parsedFiles = useMemo(() => parseUnifiedDiff(diffText), [diffText]);

  if (!diffText || parsedFiles.length === 0) {
    return (
      <div className="bg-[#161B22] border border-[#30363D] rounded-lg p-6 text-center text-sm text-slate-400">
        No diff recorded for this run yet.
      </div>
    );
  }

  const active = parsedFiles[selectedFile] || parsedFiles[0];

  return (
    <div className="bg-[#161B22] border border-[#30363D] rounded-lg overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#30363D] bg-[#0D1117]/60">
        <div className="flex items-center gap-2 text-sm font-medium">
          <FileCode className="w-4 h-4 text-[#7C3AED]" />
          <span>Changed Files ({parsedFiles.length})</span>
        </div>
        <div className="inline-flex rounded-md border border-[#30363D] overflow-hidden text-xs">
          <button
            type="button"
            onClick={() => setMode('unified')}
            className={`px-3 py-1.5 flex items-center gap-1.5 ${
              mode === 'unified' ? 'bg-[#7C3AED] text-white' : 'bg-[#0D1117] text-slate-300 hover:bg-[#1F242C]'
            }`}
          >
            <AlignLeft className="w-3.5 h-3.5" /> Unified
          </button>
          <button
            type="button"
            onClick={() => setMode('split')}
            className={`px-3 py-1.5 flex items-center gap-1.5 ${
              mode === 'split' ? 'bg-[#7C3AED] text-white' : 'bg-[#0D1117] text-slate-300 hover:bg-[#1F242C]'
            }`}
          >
            <Columns className="w-3.5 h-3.5" /> Side-by-Side
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4">
        <div className="border-b lg:border-b-0 lg:border-r border-[#30363D] p-2 space-y-1 bg-[#0D1117]/40">
          {parsedFiles.map((f, idx) => (
            <button
              key={f.fileName}
              type="button"
              onClick={() => setSelectedFile(idx)}
              className={`w-full text-left px-2.5 py-2 rounded text-xs font-mono flex items-center justify-between gap-2 ${
                idx === selectedFile
                  ? 'bg-[#7C3AED]/20 text-white border border-[#7C3AED]/40'
                  : 'text-slate-300 hover:bg-[#1F242C]'
              }`}
            >
              <span className="truncate">{f.fileName}</span>
              <span className="shrink-0">
                <span className="text-[#3FB950]">+{f.additions}</span>{' '}
                <span className="text-[#F85149]">-{f.deletions}</span>
              </span>
            </button>
          ))}
        </div>

        <div className="lg:col-span-3 overflow-x-auto font-mono text-xs leading-5">
          <div className="px-3 py-2 bg-[#0D1117] border-b border-[#30363D] text-slate-300 flex justify-between">
            <span>{active.fileName}</span>
            <span>
              <span className="text-[#3FB950]">+{active.additions}</span>{' '}
              <span className="text-[#F85149]">-{active.deletions}</span>
            </span>
          </div>

          {mode === 'unified' ? (
            <div className="divide-y divide-[#21262D]">
              {active.rows.map((r, i) => (
                <div
                  key={i}
                  className={`px-3 py-0.5 whitespace-pre ${
                    r.type === 'add'
                      ? 'bg-[#3FB950]/10 text-[#7EE787]'
                      : r.type === 'del'
                      ? 'bg-[#F85149]/10 text-[#FFA198]'
                      : r.type === 'hunk'
                      ? 'bg-sky-500/10 text-sky-400'
                      : 'text-slate-300'
                  }`}
                >
                  {r.raw}
                </div>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-[#21262D] min-w-[640px]">
              {active.rows.map((r, i) => (
                <div key={i} className="grid grid-cols-2 divide-x divide-[#30363D]">
                  <div
                    className={`px-3 py-0.5 whitespace-pre overflow-x-hidden ${
                      r.type === 'del'
                        ? 'bg-[#F85149]/10 text-[#FFA198]'
                        : r.type === 'hunk'
                        ? 'bg-sky-500/10 text-sky-400'
                        : 'text-slate-400'
                    }`}
                  >
                    {r.type === 'del' ? `- ${r.left}` : r.left}
                  </div>
                  <div
                    className={`px-3 py-0.5 whitespace-pre overflow-x-hidden ${
                      r.type === 'add'
                        ? 'bg-[#3FB950]/10 text-[#7EE787]'
                        : r.type === 'hunk'
                        ? 'bg-sky-500/10 text-sky-400'
                        : 'text-slate-300'
                    }`}
                  >
                    {r.type === 'add' ? `+ ${r.right}` : r.right}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
