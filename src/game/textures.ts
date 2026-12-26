import * as THREE from 'three';
import { TelemetrySnapshot, EnvironmentId } from './types';

function configureColorTexture(tex: THREE.CanvasTexture, anisotropy: number): THREE.CanvasTexture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createCarbonFiberTexture(anisotropy = 4): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#181a1f';
  ctx.fillRect(0, 0, size, size);

  const cell = 8;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const parity = ((x / cell) + (y / cell)) % 2;
      const g = ctx.createLinearGradient(x, y, x + cell, y + cell);
      if (parity === 0) {
        g.addColorStop(0, '#2e333c');
        g.addColorStop(0.5, '#191c22');
        g.addColorStop(1, '#323842');
      } else {
        g.addColorStop(0, '#14171c');
        g.addColorStop(0.5, '#262b33');
        g.addColorStop(1, '#12151a');
      }
      ctx.fillStyle = g;
      ctx.fillRect(x, y, cell, cell);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return configureColorTexture(tex, anisotropy);
}

export function createTireTreadTexture(anisotropy = 4): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1c1d21';
  ctx.fillRect(0, 0, w, h);

  // Subtle rubber grain
  for (let i = 0; i < 2000; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const v = 22 + Math.floor(Math.random() * 18);
    ctx.fillStyle = `rgb(${v},${v},${v + 2})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Sportbike chevron sipes
  ctx.strokeStyle = '#0c0d10';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  for (let y = -32; y < h + 64; y += 36) {
    ctx.beginPath();
    ctx.moveTo(w * 0.46, y);
    ctx.lineTo(w * 0.16, y + 22);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(w * 0.54, y + 18);
    ctx.lineTo(w * 0.84, y + 40);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 5);
  return configureColorTexture(tex, anisotropy);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.48,
  );
  grad.addColorStop(0, 'rgba(0,0,0,0.85)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.42)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRoadTexture(
  env: EnvironmentId,
  anisotropy = 8,
  wet = false,
): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const baseTone =
    env === 'night'
      ? wet
        ? '#181c22'
        : '#1d2026'
      : env === 'circuit'
        ? '#2d3138'
        : wet
          ? '#262a31'
          : '#34383f';
  ctx.fillStyle = baseTone;
  ctx.fillRect(0, 0, w, h);

  // Subtle darker tire track lanes for realism
  const lanes = env === 'mountain' ? 2 : env === 'circuit' || env === 'coastal' ? 3 : 4;
  for (let i = 0; i < lanes; i++) {
    const cx = ((i + 0.5) / lanes) * w;
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(cx - w / lanes * 0.28, 0, w / lanes * 0.14, h);
    ctx.fillRect(cx + w / lanes * 0.14, 0, w / lanes * 0.14, h);
  }

  // Asphalt aggregate speckle
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const shade = 25 + Math.floor(Math.random() * (wet ? 38 : 48));
    ctx.fillStyle = `rgba(${shade},${shade},${shade + 4},0.22)`;
    ctx.fillRect(x, y, Math.random() < 0.7 ? 2 : 3, Math.random() < 0.7 ? 2 : 3);
  }

  // Longitudinal subtle wear streaks
  for (let i = 0; i < 45; i++) {
    const x = Math.random() * w;
    ctx.fillStyle = 'rgba(255,255,255,0.025)';
    ctx.fillRect(x, 0, 2, h);
  }

  // Edge shoulder lines
  if (env === 'circuit') {
    // Bold racing white edge lines
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(10, 0, 10, h);
    ctx.fillRect(w - 20, 0, 10, h);
    // Faint racing rubber groove
    ctx.fillStyle = 'rgba(10,12,16,0.22)';
    ctx.fillRect(w * 0.44, 0, w * 0.14, h);
  } else {
    // Left yellow line (highway style matching video)
    ctx.fillStyle = env === 'night' ? '#f5b82e' : '#eab308';
    ctx.fillRect(14, 0, 9, h);
    // Right crisp white shoulder line
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(w - 23, 0, 9, h);

    // Subtle rumble strips on outer shoulder
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    for (let y = 0; y < h; y += 24) {
      ctx.fillRect(2, y, 8, 8);
      ctx.fillRect(w - 10, y, 8, 8);
    }

    // Center / lane divider markings
    for (let i = 1; i < lanes; i++) {
      const lx = (i / lanes) * w;
      if (env === 'mountain' && i === 1) {
        // Double yellow center line on mountain pass
        ctx.fillStyle = '#eab308';
        ctx.fillRect(lx - 7, 0, 5, h);
        ctx.fillRect(lx + 2, 0, 5, h);
      } else {
        ctx.fillStyle = 'rgba(241,245,249,0.92)';
        ctx.fillRect(lx - 4, 0, 8, 175);
        ctx.fillRect(lx - 4, 256, 8, 175);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 22);
  return configureColorTexture(tex, anisotropy);
}

export function createShowroomFloorTexture(anisotropy = 4): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#09090d';
  ctx.fillRect(0, 0, size, size);

  // Subtle dark slate tile grid
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= size; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Subtle red micro accent reflection glow
  const rg = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  rg.addColorStop(0, 'rgba(220,38,38,0.08)');
  rg.addColorStop(0.55, 'rgba(59,130,246,0.03)');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return configureColorTexture(tex, anisotropy);
}

export function createGalaxySuitTexture(anisotropy = 4): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#09081f');
  grad.addColorStop(0.35, '#3b1d8c');
  grad.addColorStop(0.65, '#6b21a8');
  grad.addColorStop(1, '#1d4ed8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Soft nebula clouds
  for (let i = 0; i < 12; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 30 + Math.random() * 55;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const col = i % 2 === 0 ? 'rgba(192,132,252,0.32)' : 'rgba(56,189,248,0.28)';
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Crisp tiny stars
  for (let i = 0; i < 220; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const s = Math.random() < 0.85 ? 1.2 : 2.3;
    ctx.fillStyle = `rgba(255,255,255,${0.4 + Math.random() * 0.6})`;
    ctx.fillRect(x, y, s, s);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return configureColorTexture(tex, anisotropy);
}

/**
 * Live TFT Cockpit Dashboard renderer drawn onto a CanvasTexture.
 * Updates dynamically with speed, RPM, gear, fuel, temp, ABS, lights, mode.
 */
export class LiveDashboardTexture {
  public readonly canvas: HTMLCanvasElement;
  public readonly ctx: CanvasRenderingContext2D;
  public readonly texture: THREE.CanvasTexture;
  private lastDrawTime = 0;

  constructor(anisotropy = 4) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 256;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = Math.max(1, anisotropy);
    this.drawInitial();
  }

  private drawInitial(): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#07090d';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#ef4444';
    ctx.font = 'bold 28px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SUPERBIKE RUSH', 256, 134);
    this.texture.needsUpdate = true;
  }

  public update(telemetry: TelemetrySnapshot, nowMs: number): void {
    // Throttle canvas repaint to ~20 Hz for silky Android performance
    if (nowMs - this.lastDrawTime < 50) return;
    this.lastDrawTime = nowMs;

    const ctx = this.ctx;
    const w = 512;
    const h = 256;

    // Deep TFT LCD background
    ctx.fillStyle = '#080b10';
    ctx.fillRect(0, 0, w, h);

    // Subtle bezel border
    ctx.strokeStyle = telemetry.engineOn ? '#273140' : '#15181e';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    if (!telemetry.engineOn) {
      ctx.fillStyle = '#475569';
      ctx.font = '700 22px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('IGNITION OFF', w / 2, h / 2 + 8);
      this.texture.needsUpdate = true;
      return;
    }

    // RPM Bar across top (36 segments)
    const totalSegs = 32;
    const rpmRatio = Math.min(1, telemetry.rpm / Math.max(1, telemetry.redlineRpm));
    const litSegs = Math.round(rpmRatio * totalSegs);
    for (let i = 0; i < totalSegs; i++) {
      const sx = 22 + i * 14.6;
      const t = i / totalSegs;
      const barH = 18 + t * 18;
      const sy = 50 - barH;
      if (i < litSegs) {
        if (t > 0.84) ctx.fillStyle = '#ef4444';
        else if (t > 0.68) ctx.fillStyle = '#f59e0b';
        else ctx.fillStyle = '#38bdf8';
      } else {
        ctx.fillStyle = '#1b222e';
      }
      ctx.fillRect(sx, sy, 10, barH);
    }

    // Shift light flash
    if (rpmRatio > 0.91) {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(w / 2, 14, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Digital Speed (big center)
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 92px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.round(telemetry.speedKmh)).padStart(3, '0'), 235, 162);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('KM/H', 235, 188);

    // Gear Box (right side)
    ctx.fillStyle = telemetry.gear === 0 ? '#14532d' : '#1e293b';
    ctx.fillRect(382, 76, 98, 106);
    ctx.strokeStyle = telemetry.gear === 0 ? '#22c55e' : '#ef4444';
    ctx.lineWidth = 3;
    ctx.strokeRect(382, 76, 98, 106);

    ctx.fillStyle = telemetry.gear === 0 ? '#4ade80' : '#ffffff';
    ctx.font = 'bold 78px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(telemetry.gear === 0 ? 'N' : String(telemetry.gear), 431, 152);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(telemetry.autoTransmission ? 'AUTO' : 'MAN', 431, 174);

    // Left Mini Indicators (Fuel + Temp + RPM digits)
    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(`RPM ${(telemetry.rpm / 1000).toFixed(1)}k`, 24, 84);

    // Fuel bar
    ctx.fillText('FUEL', 24, 122);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(24, 130, 82, 12);
    ctx.fillStyle = telemetry.fuelPct < 20 ? '#ef4444' : '#22c55e';
    ctx.fillRect(24, 130, Math.max(4, (telemetry.fuelPct / 100) * 82), 12);

    // Engine Temp
    ctx.fillStyle = telemetry.engineTempC > 105 ? '#ef4444' : '#e2e8f0';
    ctx.fillText(`${Math.round(telemetry.engineTempC)}°C`, 24, 176);

    // Bottom Indicator Strip
    ctx.fillStyle = '#0f141d';
    ctx.fillRect(8, 206, w - 16, 42);

    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'left';
    // Mode badge
    ctx.fillStyle =
      telemetry.ridingMode === 'TRACK'
        ? '#ef4444'
        : telemetry.ridingMode === 'SPORT'
          ? '#f59e0b'
          : telemetry.ridingMode === 'RAIN'
            ? '#38bdf8'
            : '#e2e8f0';
    ctx.fillText(telemetry.ridingMode, 22, 234);

    // ABS badge
    ctx.fillStyle = telemetry.absActive ? '#facc15' : '#475569';
    ctx.fillText('ABS', 120, 234);

    // Headlight badge
    ctx.fillStyle = telemetry.headlightOn ? '#38bdf8' : '#475569';
    ctx.fillText('HI-BEAM', 182, 234);

    // Stand/Park badge
    if (telemetry.standDown) {
      ctx.fillStyle = '#ef4444';
      ctx.fillText('STAND', 292, 234);
    } else if (telemetry.parked) {
      ctx.fillStyle = '#f59e0b';
      ctx.fillText('PARK', 292, 234);
    }

    // Lean angle readout
    ctx.textAlign = 'right';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(`${Math.abs(Math.round(telemetry.leanAngleDeg))}°`, 490, 234);

    this.texture.needsUpdate = true;
  }

  public dispose(): void {
    this.texture.dispose();
  }
}

export function createGantrySignTexture(title: string, subtitle: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#065f46';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 72);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 26px sans-serif';
  ctx.fillText(subtitle, 256, 118);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCheckerTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const cell = 16;
  for (let y = 0; y < 64; y += cell) {
    for (let x = 0; x < size; x += cell) {
      ctx.fillStyle = ((x / cell) + (y / cell)) % 2 === 0 ? '#f8fafc' : '#111318';
      ctx.fillRect(x, y, cell, cell);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCurbTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#dc2626' : '#f8fafc';
    ctx.fillRect(0, i * 64, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 20);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
