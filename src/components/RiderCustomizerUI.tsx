import React from 'react';
import { ArrowLeft, Check, RotateCcw } from 'lucide-react';
import { COLOR_SWATCHES } from '../game/data';
import { RiderConfig } from '../game/types';

interface RiderCustomizerUIProps {
  rider: RiderConfig;
  onChange: (next: RiderConfig) => void;
  onBack: () => void;
}

const SwatchRow: React.FC<{
  label: string;
  colors: string[];
  value: string;
  onPick: (c: string) => void;
}> = ({ label, colors, value, onPick }) => (
  <div className="space-y-1.5">
    <p className="text-[11px] font-semibold tracking-[0.1em] text-neutral-400">{label}</p>
    <div className="flex flex-wrap gap-2">
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onPick(c)}
          className={`h-7 w-7 border-2 transition-transform hover:scale-110 ${
            value.toLowerCase() === c.toLowerCase()
              ? 'border-[#ef233c] scale-105'
              : 'border-white/20'
          }`}
          style={{ backgroundColor: c }}
          aria-label={`${label} color ${c}`}
        />
      ))}
    </div>
  </div>
);

export const RiderCustomizerUI: React.FC<RiderCustomizerUIProps> = ({
  rider,
  onChange,
  onBack,
}) => {
  const update = <K extends keyof RiderConfig>(key: K, val: RiderConfig[K]) => {
    onChange({ ...rider, [key]: val });
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6">
      {/* Top Bar */}
      <div className="pointer-events-auto flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="flex h-10 w-10 items-center justify-center border border-white/15 bg-black/75 text-white hover:border-[#ef233c]"
          aria-label="Back"
        >
          <ArrowLeft size={18} />
        </button>
        <div>
          <h2 className="font-display text-xl font-bold tracking-[0.08em] text-white">
            CUSTOMIZE RIDER
          </h2>
          <p className="flex items-center gap-1.5 text-[11px] text-neutral-400">
            <RotateCcw size={11} />
            Drag to rotate your 3D rider preview
          </p>
        </div>
      </div>

      {/* Right Side Customization Panel (keeps 3D rider visible on left/center) */}
      <div className="pointer-events-auto my-auto ml-auto flex max-h-[82vh] w-full max-w-[330px] flex-col border border-white/12 bg-black/82">
        <div className="rush-scroll flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
          {/* Helmet */}
          <div className="space-y-2.5">
            <p className="font-display text-xs font-bold tracking-[0.14em] text-[#ef233c]">
              HELMET &amp; VISOR
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['aero_gp', 'Aero GP'],
                  ['carbon_track', 'Track'],
                  ['street_fighter', 'Street'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => update('helmetStyle', id)}
                  className={`border px-2 py-2 text-[11px] font-semibold transition-colors ${
                    rider.helmetStyle === id
                      ? 'border-[#ef233c] bg-[#ef233c]/20 text-white'
                      : 'border-white/10 bg-white/5 text-neutral-300 hover:border-white/30'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['dark', 'Dark Smoke'],
                  ['clear', 'Clear'],
                  ['iridium_blue', 'Iridium Blue'],
                  ['iridium_red', 'Iridium Red'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => update('visorTint', id)}
                  className={`border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                    rider.visorTint === id
                      ? 'border-[#ef233c] bg-[#ef233c]/20 text-white'
                      : 'border-white/10 bg-white/5 text-neutral-300 hover:border-white/30'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <SwatchRow
              label="HELMET COLOR"
              colors={COLOR_SWATCHES.helmet}
              value={rider.helmetColor}
              onPick={(c) => update('helmetColor', c)}
            />
          </div>

          <div className="h-[1px] bg-white/10" />

          {/* Racing Suit */}
          <div className="space-y-2.5">
            <p className="font-display text-xs font-bold tracking-[0.14em] text-[#ef233c]">
              RACING SUIT
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['pro_race', 'Pro Race'],
                  ['stealth_carbon', 'Stealth'],
                  ['galaxy_limited', 'Galaxy'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => update('suitStyle', id)}
                  className={`border px-2 py-2 text-[11px] font-semibold transition-colors ${
                    rider.suitStyle === id
                      ? 'border-[#ef233c] bg-[#ef233c]/20 text-white'
                      : 'border-white/10 bg-white/5 text-neutral-300 hover:border-white/30'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <SwatchRow
              label="SUIT PRIMARY"
              colors={COLOR_SWATCHES.suitPrimary}
              value={rider.suitPrimaryColor}
              onPick={(c) => update('suitPrimaryColor', c)}
            />
            <SwatchRow
              label="SUIT ACCENT & SLIDERS"
              colors={COLOR_SWATCHES.suitAccent}
              value={rider.suitAccentColor}
              onPick={(c) => update('suitAccentColor', c)}
            />
          </div>

          <div className="h-[1px] bg-white/10" />

          {/* Gloves & Boots */}
          <div className="space-y-2.5">
            <p className="font-display text-xs font-bold tracking-[0.14em] text-[#ef233c]">
              GLOVES &amp; BOOTS
            </p>
            <SwatchRow
              label="GLOVE COLOR"
              colors={COLOR_SWATCHES.gloves}
              value={rider.gloveColor}
              onPick={(c) => update('gloveColor', c)}
            />
            <SwatchRow
              label="BOOT COLOR"
              colors={COLOR_SWATCHES.boots}
              value={rider.bootColor}
              onPick={(c) => update('bootColor', c)}
            />
          </div>
        </div>

        <div className="border-t border-white/10 p-4">
          <button
            type="button"
            onClick={onBack}
            className="flex w-full items-center justify-center gap-2 bg-[#dc1428] py-2.5 font-display text-sm font-bold tracking-[0.1em] text-white transition-colors hover:bg-[#ef233c]"
          >
            <Check size={16} />
            <span>SAVE &amp; RETURN</span>
          </button>
        </div>
      </div>
    </div>
  );
};
