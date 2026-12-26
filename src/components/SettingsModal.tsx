import React from 'react';
import { ArrowLeft, Smartphone } from 'lucide-react';
import { CameraMode, GameSettings, GraphicsQuality } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onBack: () => void;
}

const SliderRow: React.FC<{
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  displayValue: string;
  onChange: (val: number) => void;
}> = ({ label, value, min = 0, max = 1, step = 0.05, displayValue, onChange }) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between text-xs">
      <span className="font-medium text-neutral-300">{label}</span>
      <span className="font-gauge font-semibold text-white">{displayValue}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="rush-slider w-full"
    />
  </div>
);

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  onBack,
}) => {
  const update = <K extends keyof GameSettings>(key: K, val: GameSettings[K]) => {
    onChange({ ...settings, [key]: val });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/84 p-4 sm:p-6">
      <div className="flex max-h-[92vh] w-full max-w-[780px] flex-col overflow-hidden border border-white/12 bg-[#0b0c10]">
        {/* Header */}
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
              SETTINGS
            </h2>
            <p className="text-xs text-neutral-400">
              Graphics, audio mix, handling sensitivity, and camera preferences
            </p>
          </div>
        </div>

        {/* Body */}
        <div className="rush-scroll flex-1 space-y-6 overflow-y-auto p-6">
          {/* Graphics */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-display text-xs font-bold tracking-[0.16em] text-[#ef233c]">
                GRAPHICS
              </p>
              <button
                type="button"
                onClick={() => update('graphics', 'medium')}
                className="flex items-center gap-1.5 border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-neutral-200 hover:border-[#ef233c]"
              >
                <Smartphone size={12} />
                <span>Android Eco Preset</span>
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {(['low', 'medium', 'high', 'ultra'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => update('graphics', q)}
                  className={`border py-2.5 font-display text-xs font-bold uppercase tracking-[0.1em] transition-colors ${
                    settings.graphics === q
                      ? 'border-[#ef233c] bg-[#ef233c]/20 text-white'
                      : 'border-white/12 bg-white/[0.03] text-neutral-300 hover:border-white/30'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </section>

          <div className="h-[1px] bg-white/10" />

          {/* Audio */}
          <section className="space-y-3.5">
            <p className="font-display text-xs font-bold tracking-[0.16em] text-[#ef233c]">
              AUDIO MIX
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <SliderRow
                label="Master Volume"
                value={settings.masterVolume}
                displayValue={`${Math.round(settings.masterVolume * 100)}%`}
                onChange={(v) => update('masterVolume', v)}
              />
              <SliderRow
                label="Engine Volume"
                value={settings.engineVolume}
                displayValue={`${Math.round(settings.engineVolume * 100)}%`}
                onChange={(v) => update('engineVolume', v)}
              />
              <SliderRow
                label="Ambient Music"
                value={settings.musicVolume}
                displayValue={`${Math.round(settings.musicVolume * 100)}%`}
                onChange={(v) => update('musicVolume', v)}
              />
              <SliderRow
                label="Wind & FX Volume"
                value={settings.effectsVolume}
                displayValue={`${Math.round(settings.effectsVolume * 100)}%`}
                onChange={(v) => update('effectsVolume', v)}
              />
            </div>
          </section>

          <div className="h-[1px] bg-white/10" />

          {/* Gameplay */}
          <section className="space-y-4">
            <p className="font-display text-xs font-bold tracking-[0.16em] text-[#ef233c]">
              GAMEPLAY
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <SliderRow
                label="Steering Sensitivity"
                value={settings.steeringSensitivity}
                min={0.4}
                max={1.8}
                step={0.05}
                displayValue={`${settings.steeringSensitivity.toFixed(2)}×`}
                onChange={(v) => update('steeringSensitivity', v)}
              />
              <SliderRow
                label="Camera Sensitivity"
                value={settings.cameraSensitivity}
                min={0.4}
                max={1.8}
                step={0.05}
                displayValue={`${settings.cameraSensitivity.toFixed(2)}×`}
                onChange={(v) => update('cameraSensitivity', v)}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => update('absEnabled', !settings.absEnabled)}
                className={`flex items-center justify-between border px-4 py-3 text-left text-xs font-semibold transition-colors ${
                  settings.absEnabled
                    ? 'border-[#ef233c] bg-[#ef233c]/18 text-white'
                    : 'border-white/12 bg-white/[0.03] text-neutral-300'
                }`}
              >
                <span>Anti-Lock Braking (ABS)</span>
                <span className="font-gauge">{settings.absEnabled ? 'ON' : 'OFF'}</span>
              </button>

              <button
                type="button"
                onClick={() => update('autoTransmission', !settings.autoTransmission)}
                className={`flex items-center justify-between border px-4 py-3 text-left text-xs font-semibold transition-colors ${
                  settings.autoTransmission
                    ? 'border-[#ef233c] bg-[#ef233c]/18 text-white'
                    : 'border-white/12 bg-white/[0.03] text-neutral-300'
                }`}
              >
                <span>Transmission Mode</span>
                <span className="font-gauge">
                  {settings.autoTransmission ? 'AUTOMATIC' : 'MANUAL'}
                </span>
              </button>
            </div>
          </section>

          <div className="h-[1px] bg-white/10" />

          {/* Camera */}
          <section className="space-y-3.5">
            <p className="font-display text-xs font-bold tracking-[0.16em] text-[#ef233c]">
              CAMERA
            </p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {(['rider', 'tank', 'tail', 'chase', 'cinematic'] as CameraMode[]).map((cam) => (
                <button
                  key={cam}
                  type="button"
                  onClick={() => update('defaultCamera', cam)}
                  className={`border py-2 font-display text-[11px] font-bold uppercase tracking-[0.08em] ${
                    settings.defaultCamera === cam
                      ? 'border-[#ef233c] bg-[#ef233c]/20 text-white'
                      : 'border-white/12 bg-white/[0.03] text-neutral-300 hover:border-white/30'
                  }`}
                >
                  {cam}
                </button>
              ))}
            </div>
            <SliderRow
              label="Chase Camera Distance"
              value={settings.cameraDistance}
              min={0.75}
              max={1.45}
              step={0.05}
              displayValue={`${settings.cameraDistance.toFixed(2)}×`}
              onChange={(v) => update('cameraDistance', v)}
            />
          </section>
        </div>

        <div className="flex justify-end border-t border-white/10 bg-black/50 px-6 py-3.5">
          <button
            type="button"
            onClick={onBack}
            className="bg-[#dc1428] px-7 py-2.5 font-display text-xs font-bold tracking-[0.12em] text-white hover:bg-[#ef233c]"
          >
            DONE
          </button>
        </div>
      </div>
    </div>
  );
};
