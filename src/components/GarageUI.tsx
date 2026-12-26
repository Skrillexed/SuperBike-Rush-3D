import React from 'react';
import {
  ArrowLeft,
  Check,
  Lock,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';
import { BIKES } from '../game/data';
import { BikeId, BikeSpec } from '../game/types';

interface GarageUIProps {
  selectedBikeId: BikeId;
  unlockedBikes: BikeId[];
  onPreviewBike: (bikeId: BikeId) => void;
  onUnlockBike: (bikeId: BikeId) => void;
  onConfirm: () => void;
  onBack: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
}

const StatBar: React.FC<{ label: string; value: number; valueText?: string }> = ({
  label,
  value,
  valueText,
}) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-[11px]">
      <span className="font-medium tracking-[0.08em] text-neutral-400">{label}</span>
      <span className="font-gauge font-semibold text-white">
        {valueText ?? `${value}`}
      </span>
    </div>
    <div className="h-1.5 w-full bg-white/10">
      <div
        className="h-full bg-[#ef233c] transition-all duration-300"
        style={{ width: `${Math.min(100, Math.max(4, value))}%` }}
      />
    </div>
  </div>
);

export const GarageUI: React.FC<GarageUIProps> = ({
  selectedBikeId,
  unlockedBikes,
  onPreviewBike,
  onUnlockBike,
  onConfirm,
  onBack,
  onZoomIn,
  onZoomOut,
}) => {
  const bike: BikeSpec = BIKES.find((b) => b.id === selectedBikeId) ?? BIKES[0];
  const isUnlocked = unlockedBikes.includes(bike.id);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6">
      {/* Top Bar */}
      <div className="pointer-events-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="flex h-10 w-10 items-center justify-center border border-white/15 bg-black/75 text-white transition-colors hover:border-[#ef233c]"
            aria-label="Back"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <h2 className="font-display text-xl font-bold tracking-[0.08em] text-white">
              GARAGE
            </h2>
            <p className="flex items-center gap-1.5 text-[11px] text-neutral-400">
              <RotateCcw size={11} />
              Drag to rotate · Scroll to zoom
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onZoomOut}
            className="flex h-10 w-10 items-center justify-center border border-white/15 bg-black/75 text-white hover:border-white/40"
            aria-label="Zoom out"
          >
            <ZoomOut size={16} />
          </button>
          <button
            type="button"
            onClick={onZoomIn}
            className="flex h-10 w-10 items-center justify-center border border-white/15 bg-black/75 text-white hover:border-white/40"
            aria-label="Zoom in"
          >
            <ZoomIn size={16} />
          </button>
        </div>
      </div>

      {/* Middle Row: Right Specs Panel (center 3D motorcycle stays unobstructed!) */}
      <div className="flex flex-1 items-center justify-end py-4">
        <div className="pointer-events-auto w-full max-w-[290px] border border-white/12 bg-black/78 p-4 sm:p-5">
          <p className="text-[11px] font-medium tracking-[0.14em] text-[#ef233c]">
            {bike.category}
          </p>
          <h3 className="mt-0.5 font-display text-2xl font-bold tracking-[0.04em] text-white">
            {bike.displayName}
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-neutral-300">
            {bike.description}
          </p>

          <div className="mt-4 space-y-2.5 border-t border-white/10 pt-3.5">
            <StatBar
              label="TOP SPEED"
              value={bike.stats.topSpeed}
              valueText={`${bike.topSpeedKmh} KM/H`}
            />
            <StatBar
              label="ACCELERATION"
              value={bike.stats.acceleration}
              valueText={`0-100 ${bike.zeroToHundred}s`}
            />
            <StatBar label="HANDLING" value={bike.stats.handling} />
            <StatBar label="BRAKING" value={bike.stats.braking} />
            <StatBar
              label="WEIGHT"
              value={bike.stats.weightScore}
              valueText={`${bike.weightKg} KG`}
            />
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3 text-xs text-neutral-300">
            <span>Power Output</span>
            <span className="font-gauge font-bold text-white">{bike.powerHp} HP</span>
          </div>

          {isUnlocked ? (
            <button
              type="button"
              onClick={onConfirm}
              className="mt-4 flex w-full items-center justify-center gap-2 bg-[#dc1428] py-2.5 font-display text-sm font-bold tracking-[0.1em] text-white transition-colors hover:bg-[#ef233c]"
            >
              <Check size={16} />
              <span>SELECT &amp; CONFIRM</span>
            </button>
          ) : (
            <div className="mt-4 space-y-2">
              <p className="text-[11px] text-amber-300">
                <Lock size={11} className="mr-1 inline" />
                {bike.unlockRequirement}
              </p>
              <button
                type="button"
                onClick={() => onUnlockBike(bike.id)}
                className="flex w-full items-center justify-center gap-2 border border-amber-400/60 bg-amber-500/20 py-2.5 font-display text-xs font-bold tracking-[0.1em] text-amber-200 transition-colors hover:bg-amber-500/35"
              >
                <span>UNLOCK TEST ACCESS</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Bike Strip */}
      <div className="pointer-events-auto rush-scroll flex gap-2 overflow-x-auto pb-1">
        {BIKES.map((b) => {
          const active = b.id === selectedBikeId;
          const unlocked = unlockedBikes.includes(b.id);
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => onPreviewBike(b.id)}
              className={`flex min-w-[165px] shrink-0 flex-col items-start border px-3.5 py-2.5 text-left transition-all ${
                active
                  ? 'border-[#ef233c] bg-[#ef233c]/18'
                  : 'border-white/12 bg-black/75 hover:border-white/30'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-[10px] font-medium tracking-[0.12em] text-neutral-400">
                  {b.manufacturer}
                </span>
                {!unlocked ? (
                  <Lock size={12} className="text-amber-400" />
                ) : (
                  <span
                    className="h-2.5 w-2.5 border border-white/30"
                    style={{ backgroundColor: b.primaryColor }}
                  />
                )}
              </div>
              <span className="mt-0.5 font-display text-sm font-bold text-white whitespace-nowrap">
                {b.model}
              </span>
              <span className="font-gauge text-[11px] text-neutral-400">
                {b.powerHp} HP · {b.topSpeedKmh} km/h
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
