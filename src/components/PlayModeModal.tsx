import React, { useState } from 'react';
import { ArrowLeft, Flag, Route, Timer, Gauge, Play } from 'lucide-react';
import { ENVIRONMENTS, GAME_MODES } from '../game/data';
import { EnvironmentId, GameModeId } from '../game/types';

interface PlayModeModalProps {
  onBack: () => void;
  onStart: (mode: GameModeId, env: EnvironmentId) => void;
}

const MODE_ICONS: Record<GameModeId, React.ReactNode> = {
  free_ride: <Route size={20} />,
  highway_racing: <Gauge size={20} />,
  circuit_racing: <Flag size={20} />,
  time_trial: <Timer size={20} />,
};

export const PlayModeModal: React.FC<PlayModeModalProps> = ({ onBack, onStart }) => {
  const [selectedMode, setSelectedMode] = useState<GameModeId>('free_ride');
  const [selectedEnv, setSelectedEnv] = useState<EnvironmentId>('highway');

  const handleModePick = (modeId: GameModeId) => {
    setSelectedMode(modeId);
    const info = GAME_MODES.find((m) => m.id === modeId);
    if (info && modeId === 'circuit_racing') {
      setSelectedEnv('circuit');
    } else if (info && selectedEnv === 'circuit' && modeId === 'highway_racing') {
      setSelectedEnv('highway');
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/82 p-4 sm:p-6">
      <div className="flex max-h-[92vh] w-full max-w-[960px] flex-col overflow-hidden border border-white/12 bg-[#0b0c10]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onBack}
              className="flex h-10 w-10 items-center justify-center border border-white/15 bg-white/5 text-white transition-colors hover:border-red-500/60 hover:bg-red-600/20"
              aria-label="Back to main menu"
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <h2 className="font-display text-xl font-bold tracking-[0.08em] text-white sm:text-2xl">
                SELECT MODE &amp; ROUTE
              </h2>
              <p className="text-xs text-neutral-400">
                Choose your event type and 3D riding environment
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="rush-scroll flex-1 overflow-y-auto p-6">
          {/* Game Modes Grid */}
          <p className="mb-3 font-display text-xs font-bold tracking-[0.18em] text-neutral-400">
            GAME MODES
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {GAME_MODES.map((m) => {
              const active = selectedMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleModePick(m.id)}
                  className={`flex flex-col items-start gap-2 border p-4 text-left transition-all ${
                    active
                      ? 'border-[#ef233c] bg-[#ef233c]/14'
                      : 'border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className={active ? 'text-[#ef233c]' : 'text-neutral-300'}>
                        {MODE_ICONS[m.id]}
                      </span>
                      <span className="font-display text-lg font-bold tracking-[0.05em] text-white">
                        {m.title}
                      </span>
                    </div>
                    <span className="text-[11px] text-neutral-400 whitespace-nowrap">
                      {m.goalLabel}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-neutral-300">{m.description}</p>
                </button>
              );
            })}
          </div>

          {/* Environment Selector */}
          <p className="mt-7 mb-3 font-display text-xs font-bold tracking-[0.18em] text-neutral-400">
            ENVIRONMENT
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            {ENVIRONMENTS.map((env) => {
              const active = selectedEnv === env.id;
              return (
                <button
                  key={env.id}
                  type="button"
                  onClick={() => setSelectedEnv(env.id)}
                  className={`flex flex-col items-start justify-between border p-3.5 text-left transition-all ${
                    active
                      ? 'border-[#ef233c] bg-[#ef233c]/16'
                      : 'border-white/10 bg-white/[0.025] hover:border-white/25'
                  }`}
                >
                  <div>
                    <p className="font-display text-sm font-bold tracking-[0.04em] text-white">
                      {env.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-neutral-400">{env.timeLabel}</p>
                  </div>
                  <p className="mt-2.5 text-[11px] leading-snug text-neutral-300">
                    {env.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer Start Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 bg-black/50 px-6 py-4">
          <div className="text-xs text-neutral-400">
            Ready to ride{' '}
            <span className="font-semibold text-white">
              {GAME_MODES.find((m) => m.id === selectedMode)?.title}
            </span>{' '}
            on{' '}
            <span className="font-semibold text-white">
              {ENVIRONMENTS.find((e) => e.id === selectedEnv)?.name}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onStart(selectedMode, selectedEnv)}
            className="flex items-center gap-2.5 bg-[#dc1428] px-7 py-3 font-display text-sm font-bold tracking-[0.12em] text-white transition-colors hover:bg-[#ef233c] active:scale-[0.98] whitespace-nowrap"
          >
            <Play size={16} className="fill-white" />
            <span>START RIDE</span>
          </button>
        </div>
      </div>
    </div>
  );
};
