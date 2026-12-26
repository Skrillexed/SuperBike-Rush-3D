import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { UPDATE_LOGS } from '../game/data';

interface UpdatesModalProps {
  onBack: () => void;
}

export const UpdatesModal: React.FC<UpdatesModalProps> = ({ onBack }) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/82 p-4 sm:p-6">
      <div className="flex max-h-[90vh] w-full max-w-[700px] flex-col overflow-hidden border border-white/12 bg-[#0b0c10]">
        <div className="flex items-center gap-4 border-b border-white/10 px-6 py-4">
          <button
            type="button"
            onClick={onBack}
            className="flex h-10 w-10 items-center justify-center border border-white/15 bg-white/5 text-white hover:border-[#ef233c]"
            aria-label="Back"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <h2 className="font-display text-xl font-bold tracking-[0.08em] text-white">
              UPDATES &amp; PATCH NOTES
            </h2>
            <p className="text-xs text-neutral-400">Open Testing development changelog</p>
          </div>
        </div>

        <div className="rush-scroll flex-1 space-y-6 overflow-y-auto p-6">
          {UPDATE_LOGS.map((entry) => (
            <article key={entry.version} className="border-b border-white/10 pb-5 last:border-b-0">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-display text-lg font-bold text-white">{entry.title}</h3>
                <span className="font-gauge text-xs font-semibold text-[#ef233c]">
                  {entry.version}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-neutral-400">{entry.date}</p>
              <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-neutral-300">
                {entry.changes.map((c, idx) => (
                  <li key={idx} className="flex gap-2">
                    <span className="text-[#ef233c]">·</span>
                    <span>{c}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
};
