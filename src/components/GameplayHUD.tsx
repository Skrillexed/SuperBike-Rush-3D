import React, { useRef, useState } from 'react';
import {
  MoreHorizontal,
  ChevronRight,
  ChevronLeft,
  ChevronUp,
  ChevronDown,
  ChevronsUp,
  Eye,
  RotateCcw,
  ArrowLeft,
  ArrowRight,
  SlidersHorizontal,
  CircleDot,
  Disc,
  Gauge,
  PersonStanding,
  ParkingCircle,
  Trophy,
  LogOut,
  LogIn,
  X,
  Upload,
  ImagePlus,
  FlipHorizontal2,
} from 'lucide-react';
import { ControlInputs, GameModeId, TelemetrySnapshot } from '../game/types';

interface GameplayHUDProps {
  telemetry: TelemetrySnapshot;
  gameMode: GameModeId;
  steeringSensitivity: number;
  onInputChange: (partial: Partial<ControlInputs>) => void;
  onShift: (dir: 'up' | 'down') => void;
  onToggleAuto: () => void;
  onCycleMode: () => void;
  onToggleStand: () => void;
  onToggleKickstand: () => void;
  onTogglePark: () => void;
  onSetLookBehind: (active: boolean) => void;
  onCycleView: () => void;
  onToggleDismount: () => void;
  onToggleEngine: () => void;
  onToggleKillSwitch: () => void;
  onResetHere: () => void;
  onToggleAbs: () => void;
  onToggleWheelieAssist: () => void;
  onToggleTuck: () => void;
  onCenterView: () => void;
  onToggleVisor: () => void;
  onCycleTimeOfDay: () => void;
  onCycleWeather: () => void;
  onOpenSettings: () => void;
  onExitToMenu: () => void;
  onRestartRun: () => void;
  customBikeName: string | null;
  importBikeStatus: string | null;
  onImportCustomBike: (files: File[]) => void;
  onApplyCustomTextures: (files: File[]) => void;
  onFlipCustomBike: () => void;
  onClearCustomBike: () => void;
}

/**
 * STRICTLY HORIZONTAL-ONLY Analog Steering Slider.
 * Vertical movement is completely disabled.
 * Smoothly drags left/right within its pill track with a glowing red displacement bar
 * and springs straight back to center (0) on pointer/touch release.
 */
const HorizontalSteeringSlider: React.FC<{
  onSteer: (value: number) => void;
}> = ({ onSteer }) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const activePointerId = useRef<number | null>(null);
  const [normX, setNormX] = useState(0); // -1 .. +1
  const [active, setActive] = useState(false);

  const computeHorizontalValue = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const handleRadius = 30;
    const halfTravel = Math.max(20, rect.width * 0.5 - handleRadius);
    const dx = clientX - (rect.left + rect.width * 0.5);
    // Notice: clientY is completely ignored — horizontal axis ONLY!
    return Math.max(-1, Math.min(1, dx / halfTravel));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerId.current = e.pointerId;
    setActive(true);
    const val = computeHorizontalValue(e.clientX);
    setNormX(val);
    onSteer(val);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    const val = computeHorizontalValue(e.clientX);
    setNormX(val);
    onSteer(val);
  };

  const release = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    activePointerId.current = null;
    setActive(false);
    setNormX(0);
    onSteer(0);
  };

  const absPct = Math.abs(normX) * 42;
  const barLeft = normX < 0 ? `${50 - absPct}%` : '50%';

  return (
    <div
      ref={trackRef}
      role="slider"
      aria-label="Horizontal Steering Control"
      aria-valuemin={-100}
      aria-valuemax={100}
      aria-valuenow={Math.round(normX * 100)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onTouchStart={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        touchAction: 'none',
        boxShadow: active ? 'inset 0 0 18px rgba(239,35,60,0.4)' : 'none',
      }}
      className="relative flex h-[68px] w-[228px] touch-none items-center justify-center overflow-hidden rounded-[22px] border border-white/30 bg-black/48 sm:h-[74px] sm:w-[272px]"
    >
      {/* Subtle red glowing displacement fill matching gameplay video */}
      {Math.abs(normX) > 0.02 && (
        <div
          className="pointer-events-none absolute top-0 bottom-0"
          style={{
            left: 0,
            right: 0,
            background:
              normX < 0
                ? 'linear-gradient(90deg, rgba(220,38,38,0.42) 0%, rgba(220,38,38,0.12) 48%, rgba(0,0,0,0) 60%)'
                : 'linear-gradient(270deg, rgba(220,38,38,0.42) 0%, rgba(220,38,38,0.12) 48%, rgba(0,0,0,0) 60%)',
          }}
        />
      )}

      {/* Horizontal guide line */}
      <div className="pointer-events-none h-[2px] w-[82%] bg-white/15" />

      {/* Active red center-to-handle bar */}
      {Math.abs(normX) > 0.02 && (
        <div
          className="pointer-events-none absolute h-[3px] bg-[#ef233c]"
          style={{
            left: barLeft,
            width: `${absPct}%`,
            boxShadow: '0 0 8px rgba(239,35,60,0.9)',
          }}
        />
      )}

      {/* Circular draggable white handle — locked strictly to horizontal translateX */}
      <div
        className={`pointer-events-none absolute h-[50px] w-[50px] rounded-full border-4 bg-white sm:h-[54px] sm:w-[54px] ${
          active ? 'border-[#ef233c]' : 'border-white/80'
        }`}
        style={{
          transform: `translateX(${normX * 88}px)`,
          transition: active ? 'none' : 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1)',
          boxShadow: active
            ? '0 0 18px rgba(239,35,60,0.85)'
            : '0 2px 10px rgba(0,0,0,0.65)',
        }}
      />
    </div>
  );
};

interface HoldButtonProps {
  onPress: () => void;
  onRelease: () => void;
  className?: string;
  children: React.ReactNode;
  ariaLabel: string;
}

const HoldButton: React.FC<HoldButtonProps> = ({
  onPress,
  onRelease,
  className = '',
  children,
  ariaLabel,
}) => {
  const activePointers = useRef<Set<number>>(new Set());
  const [pressed, setPressed] = useState(false);

  const down = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unavailable
    }
    const wasEmpty = activePointers.current.size === 0;
    activePointers.current.add(e.pointerId);
    if (wasEmpty) {
      setPressed(true);
      onPress();
    }
  };

  const up = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    if (activePointers.current.delete(e.pointerId) && activePointers.current.size === 0) {
      setPressed(false);
      onRelease();
    }
  };

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
      onTouchStart={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      style={{ touchAction: 'none' }}
      data-pressed={pressed ? 'true' : 'false'}
      className={`touch-none select-none transition-colors duration-75 ${className}`}
    >
      {children}
    </button>
  );
};

interface VerticalPedalSliderProps {
  label: string;
  ariaLabel: string;
  icon: React.ReactNode;
  fillGradient: string;
  activeBorderClass: string;
  className: string;
  onChange: (value: number) => void;
}

/**
 * Analog vertical pedal slider (0 at bottom -> 1 at top).
 * Supports independent multi-touch pointer capture so GAS, FRONT, REAR,
 * steering, and lean controls can all be held and dragged simultaneously.
 */
const VerticalPedalSlider: React.FC<VerticalPedalSliderProps> = ({
  label,
  ariaLabel,
  icon,
  fillGradient,
  activeBorderClass,
  className,
  onChange,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const activePointerId = useRef<number | null>(null);
  const [value, setValue] = useState(0);
  const [active, setActive] = useState(false);

  const computeValue = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const pad = Math.min(14, rect.height * 0.12);
    const usable = Math.max(16, rect.height - pad * 2);
    const raw = (rect.bottom - pad - clientY) / usable;
    return Math.max(0, Math.min(1, raw));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    activePointerId.current = e.pointerId;
    setActive(true);
    const next = computeValue(e.clientY);
    setValue(next);
    onChange(next);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    const next = computeValue(e.clientY);
    setValue(next);
    onChange(next);
  };

  const release = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    activePointerId.current = null;
    setActive(false);
    setValue(0);
    onChange(0);
  };

  const pct = Math.round(value * 100);

  return (
    <div
      ref={trackRef}
      role="slider"
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onTouchStart={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      style={{ touchAction: 'none' }}
      className={`relative flex touch-none select-none flex-col items-center justify-end overflow-hidden rounded-2xl border bg-black/54 pb-2.5 ${
        active ? activeBorderClass : 'border-white/24'
      } ${className}`}
    >
      {/* Subtle vertical guide rail */}
      <div className="pointer-events-none absolute top-3 bottom-3 w-[2px] rounded-full bg-white/15" />

      {/* Rising analog pressure/throttle fill */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0"
        style={{
          height: `${pct}%`,
          background: fillGradient,
          transition: active ? 'none' : 'height 120ms ease-out',
        }}
      />

      {/* Crisp sliding thumb bar */}
      {pct > 2 && (
        <div
          className="pointer-events-none absolute inset-x-1.5 h-[3px] rounded-full bg-white"
          style={{
            bottom: `calc(${pct}% - 2px)`,
            boxShadow: '0 0 8px rgba(255,255,255,0.85)',
            transition: active ? 'none' : 'bottom 120ms ease-out',
          }}
        />
      )}

      {/* Icon + Label + live % readout when sliding */}
      <div className="pointer-events-none relative z-10 flex flex-col items-center gap-0.5 text-white drop-shadow">
        {icon}
        <span className="text-[10px] font-bold tracking-[0.08em]">{label}</span>
        {active && (
          <span className="font-gauge text-[9px] font-bold leading-none text-white/95">
            {pct}%
          </span>
        )}
      </div>
    </div>
  );
};

export const GameplayHUD: React.FC<GameplayHUDProps> = ({
  telemetry,
  gameMode,
  onInputChange,
  onShift,
  onToggleAuto,
  onCycleMode,
  onToggleStand,
  onToggleKickstand,
  onTogglePark,
  onSetLookBehind,
  onCycleView,
  onToggleDismount,
  onToggleEngine,
  onToggleKillSwitch,
  onResetHere,
  onToggleAbs,
  onToggleWheelieAssist,
  onToggleTuck,
  onCenterView,
  onToggleVisor,
  onCycleTimeOfDay,
  onCycleWeather,
  onOpenSettings,
  onExitToMenu,
  onRestartRun,
  customBikeName,
  importBikeStatus,
  onImportCustomBike,
  onApplyCustomTextures,
  onFlipCustomBike,
  onClearCustomBike,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textureInputRef = useRef<HTMLInputElement>(null);
  const [toolbarCollapsed, setToolbarCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [clutchHeld, setClutchHeld] = useState(false);
  const [backHeld, setBackHeld] = useState(false);
  const [fwdHeld, setFwdHeld] = useState(false);
  const [shiftDownHeld, setShiftDownHeld] = useState(false);
  const [shiftUpHeld, setShiftUpHeld] = useState(false);

  const rpmRatio = Math.min(1, telemetry.rpm / Math.max(1, telemetry.redlineRpm));
  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const ms = Math.floor((sec % 1) * 10);
    return `${m}:${String(s).padStart(2, '0')}.${ms}`;
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Dark visor tint overlay when toggled */}
      {telemetry.visorDark && (
        <div className="pointer-events-none fixed inset-0 bg-black/38" />
      )}

      {/* Subtle top helmet rim arch in first-person Rider view matching gameplay video */}
      {telemetry.cameraMode === 'rider' && (
        <div
          className="pointer-events-none fixed inset-x-0 top-0 h-[12vh]"
          style={{
            background:
              'radial-gradient(ellipse 90% 100% at 50% -25%, rgba(0,0,0,0.88) 45%, rgba(0,0,0,0) 75%)',
          }}
        />
      )}

      {/* ===== TOP ROW: COMPACT DIGITAL TELEMETRY + GAMEPLAY TOOLBAR ===== */}
      <div className="relative z-20 flex items-start justify-between gap-2">
        {/* Compact left-top speed/gear cluster (unobtrusive, leaves cockpit & road clear) */}
        <div className="flex flex-col gap-1">
          <div className="flex items-end gap-2.5 border border-white/15 bg-black/58 px-3 py-1.5">
            <div>
              <span className="font-gauge text-2xl font-bold leading-none text-white sm:text-3xl">
                {Math.round(telemetry.speedKmh)}
              </span>
              <span className="ml-1 text-[10px] font-semibold text-neutral-400">KM/H</span>
            </div>
            <div className="h-6 w-[1px] bg-white/15" />
            <div className="text-center leading-none">
              <span
                className={`font-gauge text-2xl font-bold ${
                  telemetry.gear === 0
                    ? 'text-emerald-400'
                    : telemetry.shiftFlash === 'up'
                      ? 'text-red-400'
                      : 'text-white'
                }`}
              >
                {telemetry.gear === 0 ? 'N' : telemetry.gear}
              </span>
              <p className="text-[9px] font-semibold tracking-wider text-neutral-400">
                {telemetry.autoTransmission ? 'AUTO' : 'MAN'}
              </p>
            </div>
            <div className="hidden flex-col gap-0.5 pl-1 sm:flex">
              <span className="font-gauge text-[10px] text-neutral-300">
                {telemetry.ridingMode}
              </span>
              <span className="font-gauge text-[10px] text-neutral-400">
                {Math.round(telemetry.engineTempC)}°C · {Math.round(telemetry.fuelPct)}%
              </span>
            </div>
          </div>

          {/* Slim RPM bar */}
          <div className="h-1 w-full bg-white/15">
            <div
              className="h-full transition-all duration-75"
              style={{
                width: `${rpmRatio * 100}%`,
                backgroundColor:
                  rpmRatio > 0.88 ? '#ef4444' : rpmRatio > 0.68 ? '#f59e0b' : '#38bdf8',
              }}
            />
          </div>

          {/* Mode-specific crisp stat line */}
          <div className="flex items-center gap-2 text-[11px] font-semibold text-white/90 drop-shadow">
            {gameMode === 'highway_racing' && (
              <>
                <span className="font-gauge">PTS {telemetry.score.toLocaleString()}</span>
                <span className="text-white/40">·</span>
                <span className="font-gauge">NM {telemetry.nearMisses}</span>
              </>
            )}
            {gameMode === 'circuit_racing' && (
              <>
                <span className="font-gauge">
                  LAP {telemetry.lap}/{telemetry.totalLaps}
                </span>
                <span className="text-white/40">·</span>
                <span className="font-gauge">
                  P{telemetry.position}/{telemetry.totalRacers}
                </span>
              </>
            )}
            {gameMode === 'time_trial' && (
              <>
                <span className="font-gauge">
                  {Math.min(3.0, telemetry.distanceM / 1000).toFixed(2)} / 3.00 KM
                </span>
                <span className="text-white/40">·</span>
                <span className="font-gauge">{formatTime(telemetry.elapsedSec)}</span>
              </>
            )}
            {gameMode === 'free_ride' && (
              <span className="font-gauge text-neutral-200">
                {(telemetry.distanceM / 1000).toFixed(2)} KM · {telemetry.cameraMode.toUpperCase()}
              </span>
            )}
            <span className="text-white/40">·</span>
            <span
              className={`font-gauge ${
                telemetry.wrongWay ? 'font-bold text-red-400' : 'text-neutral-300'
              }`}
            >
              {telemetry.wrongWay ? 'REV' : 'HDG'} {Math.abs(Math.round(telemetry.headingDeg))}°
            </span>
          </div>
        </div>

        {/* Top Gameplay Toolbar matching reference video exactly */}
        <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-white/18 bg-black/55 p-1">
          <button
            type="button"
            onClick={() => {
              setToolbarCollapsed((v) => !v);
              setMoreOpen(false);
            }}
            className="flex h-[48px] w-[30px] items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
            aria-label={toolbarCollapsed ? 'Expand toolbar' : 'Collapse toolbar'}
          >
            {toolbarCollapsed ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
          </button>

          {!toolbarCollapsed && (
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMoreOpen((v) => !v);
                }}
                aria-expanded={moreOpen}
                aria-label="More quick actions"
                className={`flex h-[48px] min-w-[46px] touch-manipulation flex-col items-center justify-center gap-0.5 rounded-lg px-1.5 text-[9px] font-bold tracking-[0.06em] transition-colors ${
                  moreOpen ? 'bg-[#dc1428] text-white' : 'text-white/90 hover:bg-white/10'
                }`}
              >
                <MoreHorizontal size={17} />
                <span>MORE</span>
              </button>

              <button
                type="button"
                onClick={onToggleAuto}
                aria-label={
                  telemetry.autoTransmission
                    ? 'Switch to manual transmission'
                    : 'Switch to automatic transmission'
                }
                className={`flex h-[48px] min-w-[46px] flex-col items-center justify-center gap-0.5 rounded-lg px-1.5 text-[9px] font-bold tracking-[0.06em] transition-colors ${
                  !telemetry.autoTransmission
                    ? 'bg-[#dc1428] text-white'
                    : 'text-white/90 hover:bg-white/10'
                }`}
              >
                <SlidersHorizontal size={16} />
                <span>{telemetry.autoTransmission ? 'AUTO' : 'MAN'}</span>
              </button>

              <button
                type="button"
                onClick={onCycleMode}
                className="flex h-[48px] min-w-[46px] flex-col items-center justify-center gap-0.5 rounded-lg px-1.5 text-[9px] font-bold tracking-[0.06em] text-white/90 transition-colors hover:bg-white/10"
              >
                <Gauge size={16} />
                <span>MODE</span>
              </button>

              <button
                type="button"
                onClick={onToggleStand}
                aria-label="Stand up on the bike"
                className={`flex h-[48px] min-w-[46px] flex-col items-center justify-center gap-0.5 rounded-lg px-1.5 text-[9px] font-bold tracking-[0.06em] transition-colors ${
                  telemetry.standingOnBike
                    ? 'bg-[#dc1428] text-white'
                    : 'text-white/90 hover:bg-white/10'
                }`}
              >
                <PersonStanding size={17} />
                <span>STAND</span>
              </button>

              <button
                type="button"
                onClick={onTogglePark}
                className={`flex h-[48px] min-w-[46px] flex-col items-center justify-center gap-0.5 rounded-lg px-1.5 text-[9px] font-bold tracking-[0.06em] transition-colors ${
                  telemetry.parked
                    ? 'bg-[#d97706] text-white'
                    : 'text-white/90 hover:bg-white/10'
                }`}
              >
                <ParkingCircle size={16} />
                <span>PARK</span>
              </button>

              <HoldButton
                ariaLabel="Hold to look behind"
                onPress={() => onSetLookBehind(true)}
                onRelease={() => onSetLookBehind(false)}
                className={`flex h-[48px] min-w-[46px] flex-col items-center justify-center gap-0.5 rounded-lg px-1.5 text-[9px] font-bold tracking-[0.06em] ${
                  telemetry.freeLook
                    ? 'bg-[#dc1428] text-white'
                    : 'text-white/90 hover:bg-white/10'
                }`}
              >
                <RotateCcw size={16} />
                <span>LOOK</span>
              </HoldButton>

              <button
                type="button"
                onClick={onCycleView}
                className="flex h-[48px] min-w-[46px] flex-col items-center justify-center gap-0.5 rounded-lg px-1.5 text-[9px] font-bold tracking-[0.06em] text-white/90 transition-colors hover:bg-white/10"
              >
                <Eye size={16} />
                <span>VIEW</span>
              </button>

              <button
                type="button"
                onClick={onToggleDismount}
                className={`flex h-[48px] min-w-[46px] flex-col items-center justify-center gap-0.5 rounded-lg px-1.5 text-[9px] font-bold tracking-[0.06em] transition-colors ${
                  telemetry.dismounted
                    ? 'bg-[#dc1428] text-white'
                    : 'text-white/90 hover:bg-white/10'
                }`}
                aria-label={telemetry.dismounted ? 'Get back on the bike' : 'Get off the bike'}
              >
                {telemetry.dismounted ? <LogIn size={16} /> : <LogOut size={16} />}
                <span>{telemetry.dismounted ? 'ON' : 'OFF'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ===== MORE QUICK-ACTION DRAWER (Fixed floating panel directly under top toolbar) ===== */}
      {moreOpen && (
        <div
          className="pointer-events-auto fixed top-[66px] right-2.5 z-40 w-[calc(100vw-20px)] max-w-[520px] rounded-xl border border-white/20 bg-black/92 p-3 shadow-2xl sm:top-[74px] sm:right-4"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="mb-2 flex items-center justify-between border-b border-white/12 pb-2">
            <span className="font-display text-xs font-bold tracking-[0.14em] text-white">
              MORE OPTIONS
            </span>
            <button
              type="button"
              onClick={() => setMoreOpen(false)}
              aria-label="Close more options"
              className="flex h-7 w-7 items-center justify-center rounded-md bg-white/10 text-white hover:bg-[#dc1428]"
            >
              <X size={14} />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
            {[
              { id: 'visor', label: `Visor: ${telemetry.visorDark ? 'Tint' : 'Clear'}`, active: telemetry.visorDark, onClick: onToggleVisor },
              { id: 'engine', label: `Engine: ${telemetry.engineOn ? 'ON' : 'OFF'}`, active: telemetry.engineOn, onClick: onToggleEngine },
              { id: 'kill', label: `Kill: ${telemetry.killSwitchOn ? 'ON' : 'OFF'}`, active: telemetry.killSwitchOn, onClick: onToggleKillSwitch },
              { id: 'kickstand', label: `Kickstand: ${telemetry.standDown ? 'DOWN' : 'UP'}`, active: telemetry.standDown, onClick: onToggleKickstand },
              { id: 'abs', label: `ABS: ${!telemetry.absEnabled ? 'OFF' : telemetry.absActive ? 'ACT' : 'ON'}`, active: telemetry.absEnabled, onClick: onToggleAbs },
              { id: 'wheelie', label: `Wheelie: ${telemetry.wheelieAssist ? 'ASSIST' : 'PRO'}`, active: telemetry.wheelieAssist, onClick: onToggleWheelieAssist },
              { id: 'tuck', label: `Tuck: ${telemetry.tucked ? 'ON' : 'OFF'}`, active: telemetry.tucked, onClick: onToggleTuck },
              { id: 'center', label: 'Center View', active: false, onClick: onCenterView },
              { id: 'time', label: `Time: ${telemetry.timeOfDay.toUpperCase()}`, active: false, onClick: onCycleTimeOfDay },
              { id: 'weather', label: `Wx: ${telemetry.weather.toUpperCase()}`, active: false, onClick: onCycleWeather },
              { id: 'reset', label: 'Reset Here', active: false, onClick: () => { setMoreOpen(false); onResetHere(); } },
              { id: 'settings', label: 'Settings', active: false, onClick: () => { setMoreOpen(false); onOpenSettings(); } },
              { id: 'menu', label: 'Main Menu', active: false, onClick: () => { setMoreOpen(false); onExitToMenu(); } },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  item.onClick();
                }}
                className={`touch-manipulation rounded-lg border px-2 py-2.5 text-[11px] font-semibold transition-colors ${
                  item.active
                    ? 'border-[#ef233c] bg-[#dc1428]/35 text-white'
                    : 'border-white/12 bg-white/[0.07] text-white hover:border-[#ef233c] hover:bg-[#ef233c]/20'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="mt-2.5 border-t border-white/12 pt-2.5">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".zip,.glb,.gltf,.bin,.png,.jpg,.jpeg,.webp"
              className="hidden"
              onChange={(e) => {
                const files = e.target.files ? Array.from(e.target.files) : [];
                e.target.value = '';
                if (files.length > 0) {
                  onImportCustomBike(files);
                }
              }}
            />
            <input
              ref={textureInputRef}
              type="file"
              multiple
              accept=".png,.jpg,.jpeg,.webp"
              className="hidden"
              onChange={(e) => {
                const files = e.target.files ? Array.from(e.target.files) : [];
                e.target.value = '';
                if (files.length > 0) {
                  onApplyCustomTextures(files);
                }
              }}
            />
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
                className="flex min-w-[170px] flex-1 touch-manipulation items-center justify-center gap-1.5 rounded-lg border border-white/18 bg-white/[0.08] px-3 py-2 text-[11px] font-semibold text-white transition-colors hover:border-[#ef233c] hover:bg-[#ef233c]/25"
              >
                <Upload size={14} />
                <span>Import 3D Bike</span>
              </button>
              {customBikeName && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onFlipCustomBike();
                    }}
                    className="flex touch-manipulation items-center justify-center gap-1 rounded-lg border border-white/18 bg-white/[0.08] px-2.5 py-2 text-[11px] font-semibold text-white transition-colors hover:border-[#ef233c] hover:bg-[#ef233c]/25"
                  >
                    <FlipHorizontal2 size={13} />
                    <span>Flip 180°</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      textureInputRef.current?.click();
                    }}
                    className="flex touch-manipulation items-center justify-center gap-1 rounded-lg border border-white/18 bg-white/[0.08] px-2.5 py-2 text-[11px] font-semibold text-white transition-colors hover:border-[#ef233c] hover:bg-[#ef233c]/25"
                  >
                    <ImagePlus size={13} />
                    <span>Textures</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onClearCustomBike();
                    }}
                    className="flex touch-manipulation items-center justify-center gap-1 rounded-lg border border-[#ef233c]/70 bg-[#dc1428]/25 px-2.5 py-2 text-[11px] font-semibold text-white transition-colors hover:bg-[#dc1428]/50"
                  >
                    <RotateCcw size={13} />
                    <span>Stock</span>
                  </button>
                </>
              )}
            </div>
            <p className="mt-1.5 truncate text-[10px] font-medium text-neutral-300">
              {importBikeStatus ??
                (customBikeName
                  ? `Active: ${customBikeName}`
                  : 'Supports .zip, .glb, or .gltf + .bin + textures selected together.')}
            </p>
          </div>
        </div>
      )}

      {/* ===== FINISH OVERLAY (Circuit / Time Trial) ===== */}
      {telemetry.raceStatus === 'finished' && (
        <div className="pointer-events-auto mx-auto my-auto w-full max-w-[420px] border border-[#ef233c] bg-black/90 p-6 text-center">
          <Trophy size={32} className="mx-auto text-amber-400" />
          <h3 className="mt-2 font-display text-2xl font-bold tracking-[0.08em] text-white">
            RUN COMPLETE
          </h3>
          <div className="mt-4 grid grid-cols-2 gap-3 border-y border-white/12 py-3 text-left text-xs">
            <div>
              <p className="text-neutral-400">TIME</p>
              <p className="font-gauge text-lg font-bold text-white">
                {formatTime(telemetry.elapsedSec)}
              </p>
            </div>
            <div>
              <p className="text-neutral-400">TOP SPEED</p>
              <p className="font-gauge text-lg font-bold text-white">
                {Math.round(telemetry.topSpeedRunKmh)} KM/H
              </p>
            </div>
            <div>
              <p className="text-neutral-400">DISTANCE</p>
              <p className="font-gauge text-lg font-bold text-white">
                {(telemetry.distanceM / 1000).toFixed(2)} KM
              </p>
            </div>
            <div>
              <p className="text-neutral-400">
                {gameMode === 'circuit_racing' ? 'FINISH POS' : 'SCORE'}
              </p>
              <p className="font-gauge text-lg font-bold text-white">
                {gameMode === 'circuit_racing'
                  ? `P${telemetry.position}`
                  : telemetry.score.toLocaleString()}
              </p>
            </div>
          </div>
          <div className="mt-4 flex gap-2.5">
            <button
              type="button"
              onClick={onRestartRun}
              className="flex-1 bg-[#dc1428] py-2.5 font-display text-xs font-bold tracking-[0.1em] text-white hover:bg-[#ef233c]"
            >
              RIDE AGAIN
            </button>
            <button
              type="button"
              onClick={onExitToMenu}
              className="flex-1 border border-white/20 bg-white/10 py-2.5 font-display text-xs font-bold tracking-[0.1em] text-white hover:bg-white/20"
            >
              MAIN MENU
            </button>
          </div>
        </div>
      )}

      {/* ===== BOTTOM CONTROLS (ALWAYS VISIBLE DURING GAMEPLAY) ===== */}
      <div
        className="mt-auto flex items-end justify-between gap-2 pb-1"
        style={{ touchAction: 'none' }}
      >
        {/* LEFT SIDE: CLUTCH, BACK (Wheelie), FWD (Stop Wheelie / Lean Forward) + HORIZONTAL-ONLY STEERING SLIDER */}
        <div className="pointer-events-auto flex flex-col gap-2" style={{ touchAction: 'none' }}>
          <div className="flex items-center gap-2">
            {/* CLUTCH */}
            <HoldButton
              ariaLabel="Clutch"
              onPress={() => {
                setClutchHeld(true);
                onInputChange({ clutch: true });
              }}
              onRelease={() => {
                setClutchHeld(false);
                onInputChange({ clutch: false });
              }}
              className={`flex h-[62px] w-[62px] flex-col items-center justify-center gap-1 rounded-2xl border sm:h-[66px] sm:w-[66px] ${
                clutchHeld
                  ? 'border-[#ef233c] bg-[#dc1428]/80 text-white'
                  : 'border-white/20 bg-black/52 text-white hover:border-white/40'
              }`}
            >
              <SlidersHorizontal size={19} />
              <span className="text-[9px] font-bold tracking-[0.08em]">CLUTCH</span>
            </HoldButton>

            {/* BACK (Hold to pull a Wheelie at speed) */}
            <HoldButton
              ariaLabel="Lean Back / Wheelie"
              onPress={() => {
                setBackHeld(true);
                onInputChange({ leanDown: true });
              }}
              onRelease={() => {
                setBackHeld(false);
                onInputChange({ leanDown: false });
              }}
              className={`flex h-[62px] w-[62px] flex-col items-center justify-center gap-1 rounded-2xl border sm:h-[66px] sm:w-[66px] ${
                backHeld
                  ? 'border-[#ef233c] bg-[#dc1428]/85 text-white'
                  : 'border-white/20 bg-black/52 text-white hover:border-white/40'
              }`}
            >
              <ArrowLeft size={19} />
              <span className="text-[9px] font-bold tracking-[0.08em]">BACK</span>
            </HoldButton>

            {/* FWD (Hold to lean forward & stop/drop wheelie) */}
            <HoldButton
              ariaLabel="Lean Forward / Stop Wheelie"
              onPress={() => {
                setFwdHeld(true);
                onInputChange({ leanUp: true });
              }}
              onRelease={() => {
                setFwdHeld(false);
                onInputChange({ leanUp: false });
              }}
              className={`flex h-[62px] w-[62px] flex-col items-center justify-center gap-1 rounded-2xl border sm:h-[66px] sm:w-[66px] ${
                fwdHeld
                  ? 'border-[#ef233c] bg-[#dc1428]/85 text-white'
                  : 'border-white/20 bg-black/52 text-white hover:border-white/40'
              }`}
            >
              <ArrowRight size={19} />
              <span className="text-[9px] font-bold tracking-[0.08em]">FWD</span>
            </HoldButton>
          </div>

          {/* Horizontal-Only Analog Steering Slider */}
          <HorizontalSteeringSlider
            onSteer={(val) => onInputChange({ steer: val })}
          />
        </div>

        {/* RIGHT SIDE: DOWN/UP SHIFTERS + REAR / FRONT / GAS SLIDERS */}
        <div className="pointer-events-auto flex items-end gap-2" style={{ touchAction: 'none' }}>
          <div className="flex flex-col gap-2">
            {/* Upper Pair: Gear Shifters (Down & Up) */}
            <div className="flex gap-2">
              <HoldButton
                ariaLabel="Shift Down"
                onPress={() => {
                  setShiftDownHeld(true);
                  onShift('down');
                }}
                onRelease={() => {
                  setShiftDownHeld(false);
                }}
                className={`flex h-[52px] w-[66px] items-center justify-center rounded-2xl border sm:h-[58px] sm:w-[74px] ${
                  shiftDownHeld
                    ? 'border-[#ef233c] bg-[#dc1428]/85 text-white'
                    : 'border-white/22 bg-black/50 text-white'
                }`}
              >
                <ChevronDown size={24} />
              </HoldButton>

              <HoldButton
                ariaLabel="Shift Up"
                onPress={() => {
                  setShiftUpHeld(true);
                  onShift('up');
                }}
                onRelease={() => {
                  setShiftUpHeld(false);
                }}
                className={`flex h-[52px] w-[66px] items-center justify-center rounded-2xl border sm:h-[58px] sm:w-[74px] ${
                  shiftUpHeld
                    ? 'border-[#ef233c] bg-[#dc1428]/85 text-white'
                    : 'border-white/22 bg-black/50 text-white'
                }`}
              >
                <ChevronUp size={24} />
              </HoldButton>
            </div>

            {/* Lower Brake Pair: Analog Vertical Sliders REAR & FRONT */}
            <div className="flex gap-2">
              <VerticalPedalSlider
                label="REAR"
                ariaLabel="Rear Brake Slider"
                icon={<Disc size={20} />}
                fillGradient="linear-gradient(0deg, rgba(180,83,9,0.92) 0%, rgba(245,158,11,0.78) 100%)"
                activeBorderClass="border-amber-400"
                className="h-[104px] w-[66px] sm:h-[118px] sm:w-[74px]"
                onChange={(val) => onInputChange({ rearBrake: val })}
              />

              <VerticalPedalSlider
                label="FRONT"
                ariaLabel="Front Brake Slider"
                icon={<CircleDot size={20} />}
                fillGradient="linear-gradient(0deg, rgba(153,27,27,0.94) 0%, rgba(239,35,60,0.82) 100%)"
                activeBorderClass="border-[#ef233c]"
                className="h-[104px] w-[66px] sm:h-[118px] sm:w-[74px]"
                onChange={(val) => onInputChange({ frontBrake: val })}
              />
            </div>
          </div>

          {/* Tall Analog Vertical GAS Throttle Slider */}
          <VerticalPedalSlider
            label="GAS"
            ariaLabel="Gas Throttle Slider"
            icon={<ChevronsUp size={26} />}
            fillGradient="linear-gradient(0deg, rgba(185,28,28,0.95) 0%, rgba(239,35,60,0.88) 65%, rgba(251,146,60,0.85) 100%)"
            activeBorderClass="border-[#ff5a6c]"
            className="h-[164px] w-[66px] sm:h-[184px] sm:w-[74px]"
            onChange={(val) => onInputChange({ throttle: val })}
          />
        </div>
      </div>
    </div>
  );
};
