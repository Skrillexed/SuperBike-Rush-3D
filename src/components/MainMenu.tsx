import React from 'react';
import {
  Play,
  Settings,
  AlertTriangle,
  Map as MapIcon,
  Bike,
  Shield,
} from 'lucide-react';
import { GAME_VERSION } from '../game/data';

interface MainMenuProps {
  selectedBikeName: string;
  onPlay: () => void;
  onCustomizeRider: () => void;
  onChangeBike: () => void;
  onSettings: () => void;
  onUpdates: () => void;
  onHowToRide: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  selectedBikeName,
  onPlay,
  onCustomizeRider,
  onChangeBike,
  onSettings,
  onUpdates,
  onHowToRide,
}) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10 lg:pl-16">
      {/* Subtle dark gradient scrim on left side so white typography always has high contrast against showroom studio */}
      <div
        className="pointer-events-none fixed inset-y-0 left-0 w-[56%] max-w-[680px]"
        style={{
          background:
            'linear-gradient(90deg, rgba(4,4,6,0.92) 0%, rgba(4,4,6,0.72) 60%, rgba(4,4,6,0) 100%)',
        }}
      />

      {/* Subtle glowing vertical red separator bar echoing screenshot */}
      <div
        className="pointer-events-none fixed top-[14%] bottom-[16%] left-[340px] hidden w-[1px] sm:left-[390px] lg:block"
        style={{
          background:
            'linear-gradient(180deg, rgba(239,35,60,0) 0%, rgba(239,35,60,0.85) 35%, rgba(239,35,60,0.7) 75%, rgba(239,35,60,0) 100%)',
          boxShadow: '0 0 12px rgba(239,35,60,0.65)',
        }}
      />

      {/* Top Logo Zone */}
      <div className="relative z-10 max-w-[440px] pt-2">
        <h1 className="font-display text-3xl font-bold italic tracking-[0.06em] sm:text-[42px] sm:leading-none">
          <span className="text-white">SUPERBIKE </span>
          <span className="text-[#ef233c]">RUSH</span>
        </h1>
        <p className="mt-1.5 text-[11px] font-semibold tracking-[0.42em] text-neutral-200 sm:text-xs">
          OPEN TESTING
        </p>
      </div>

      {/* Center Vertical Navigation Stack matching reference screenshot */}
      <nav
        aria-label="Main Menu"
        className="pointer-events-auto relative z-10 my-auto flex w-full max-w-[340px] flex-col"
      >
        {/* PLAY — Signature Red Gradient Primary Button */}
        <button
          type="button"
          onClick={onPlay}
          className="group relative flex h-[54px] w-full items-center gap-4 px-5 text-left transition-transform duration-150 hover:translate-x-1 active:scale-[0.99]"
          style={{
            background:
              'linear-gradient(90deg, rgba(220,20,40,0.98) 0%, rgba(185,18,36,0.72) 48%, rgba(20,0,4,0) 100%)',
            borderLeft: '3px solid #ff4b5c',
          }}
        >
          <Play
            size={20}
            className="shrink-0 fill-white text-white transition-transform duration-150 group-hover:scale-110"
          />
          <span className="font-display text-[20px] font-bold tracking-[0.08em] text-white whitespace-nowrap">
            PLAY
          </span>
        </button>

        <div className="h-[1px] w-[85%] bg-gradient-to-r from-white/20 via-white/10 to-transparent" />

        {/* CUSTOMIZE RIDER */}
        <button
          type="button"
          onClick={onCustomizeRider}
          className="group flex h-[50px] w-full items-center gap-4 px-5 text-left text-neutral-100 transition-all duration-150 hover:translate-x-1 hover:bg-white/[0.04] hover:text-white active:scale-[0.99]"
        >
          <Shield
            size={19}
            className="shrink-0 text-white/90 transition-colors group-hover:text-red-400"
          />
          <span className="font-display text-[17px] font-semibold tracking-[0.06em] whitespace-nowrap">
            CUSTOMIZE RIDER
          </span>
        </button>

        <div className="h-[1px] w-[85%] bg-gradient-to-r from-white/16 via-white/8 to-transparent" />

        {/* CHANGE BIKE */}
        <button
          type="button"
          onClick={onChangeBike}
          className="group flex h-[50px] w-full items-center gap-4 px-5 text-left text-neutral-100 transition-all duration-150 hover:translate-x-1 hover:bg-white/[0.04] hover:text-white active:scale-[0.99]"
        >
          <Bike
            size={20}
            className="shrink-0 text-white/90 transition-colors group-hover:text-red-400"
          />
          <span className="font-display text-[17px] font-semibold tracking-[0.06em] whitespace-nowrap">
            CHANGE BIKE
          </span>
          <span className="ml-auto rounded-full bg-[#e11d38] px-2.5 py-0.5 text-[10px] font-bold tracking-[0.08em] text-white whitespace-nowrap shrink-0">
            NEW BIKES!
          </span>
        </button>

        <div className="h-[1px] w-[85%] bg-gradient-to-r from-white/16 via-white/8 to-transparent" />

        {/* SETTINGS */}
        <button
          type="button"
          onClick={onSettings}
          className="group flex h-[50px] w-full items-center gap-4 px-5 text-left text-neutral-100 transition-all duration-150 hover:translate-x-1 hover:bg-white/[0.04] hover:text-white active:scale-[0.99]"
        >
          <Settings
            size={19}
            className="shrink-0 text-white/90 transition-transform duration-300 group-hover:rotate-45 group-hover:text-red-400"
          />
          <span className="font-display text-[17px] font-semibold tracking-[0.06em] whitespace-nowrap">
            SETTINGS
          </span>
        </button>

        <div className="h-[1px] w-[85%] bg-gradient-to-r from-white/16 via-white/8 to-transparent" />

        {/* UPDATES */}
        <button
          type="button"
          onClick={onUpdates}
          className="group flex h-[50px] w-full items-center gap-4 px-5 text-left text-neutral-100 transition-all duration-150 hover:translate-x-1 hover:bg-white/[0.04] hover:text-white active:scale-[0.99]"
        >
          <AlertTriangle
            size={19}
            className="shrink-0 text-white/90 transition-colors group-hover:text-red-400"
          />
          <span className="font-display text-[17px] font-semibold tracking-[0.06em] whitespace-nowrap">
            UPDATES
          </span>
        </button>

        <div className="h-[1px] w-[85%] bg-gradient-to-r from-white/16 via-white/8 to-transparent" />

        {/* HOW TO RIDE */}
        <button
          type="button"
          onClick={onHowToRide}
          className="group flex h-[50px] w-full items-center gap-4 px-5 text-left text-neutral-100 transition-all duration-150 hover:translate-x-1 hover:bg-white/[0.04] hover:text-white active:scale-[0.99]"
        >
          <MapIcon
            size={19}
            className="shrink-0 text-white/90 transition-colors group-hover:text-red-400"
          />
          <span className="font-display text-[17px] font-semibold tracking-[0.06em] whitespace-nowrap">
            HOW TO RIDE
          </span>
        </button>
      </nav>

      {/* Bottom Left Early Development Disclaimer & Active Bike Info */}
      <div className="relative z-10 flex items-end justify-between gap-4">
        <div className="flex items-start gap-3 text-neutral-300">
          <AlertTriangle size={20} className="mt-0.5 shrink-0 text-neutral-400" />
          <div>
            <p className="font-display text-xs font-bold tracking-[0.12em] text-white">
              EARLY DEVELOPMENT
            </p>
            <p className="text-xs text-neutral-400">
              Expect bugs and changes during public testing.{' '}
              <span className="text-neutral-500">· {GAME_VERSION}</span>
            </p>
          </div>
        </div>

        <div className="hidden text-right sm:block">
          <p className="text-[11px] font-medium tracking-[0.18em] text-neutral-400">
            SELECTED MACHINE
          </p>
          <p className="font-display text-sm font-bold tracking-[0.06em] text-white">
            {selectedBikeName}
          </p>
        </div>
      </div>
    </div>
  );
};
