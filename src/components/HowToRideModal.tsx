import React from 'react';
import { ArrowLeft, Keyboard } from 'lucide-react';
import { TUTORIAL_STEPS } from '../game/data';

interface HowToRideModalProps {
  onBack: () => void;
}

const KEY_BINDINGS = [
  ['W', 'Accelerate (Gas)'],
  ['S / Space', 'Front & Rear Brake'],
  ['A / D', 'Steer Left / Right'],
  ['Q / E', 'Shift Down / Shift Up'],
  ['Shift', 'Nitro Boost'],
  ['C', 'Switch Camera View'],
];

export const HowToRideModal: React.FC<HowToRideModalProps> = ({ onBack }) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/84 p-4 sm:p-6">
      <div className="flex max-h-[90vh] w-full max-w-[820px] flex-col overflow-hidden border border-white/12 bg-[#0b0c10]">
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
              HOW TO RIDE
            </h2>
            <p className="text-xs text-neutral-400">
              Complete mobile touch and desktop keyboard riding guide
            </p>
          </div>
        </div>

        <div className="rush-scroll flex-1 space-y-6 overflow-y-auto p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {TUTORIAL_STEPS.map((step, i) => (
              <div
                key={step.id}
                className="border border-white/10 bg-white/[0.03] p-4"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-white">
                    {i + 1}. {step.title}
                  </h3>
                </div>
                <p className="mt-1 font-gauge text-[11px] text-[#ef233c]">{step.keys}</p>
                <p className="mt-2 text-xs leading-relaxed text-neutral-300">
                  {step.description}
                </p>
              </div>
            ))}
          </div>

          <div className="border-t border-white/10 pt-5">
            <div className="mb-3 flex items-center gap-2 text-neutral-300">
              <Keyboard size={16} className="text-[#ef233c]" />
              <p className="font-display text-xs font-bold tracking-[0.16em]">
                DESKTOP KEYBOARD SHORTCUTS
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {KEY_BINDINGS.map(([k, desc]) => (
                <div
                  key={k}
                  className="flex items-center justify-between border border-white/10 bg-black/50 px-3 py-2 text-xs"
                >
                  <span className="font-gauge font-bold text-[#ef233c]">{k}</span>
                  <span className="text-neutral-300">{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
