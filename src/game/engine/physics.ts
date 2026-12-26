import * as THREE from 'three';
import {
  BikeSpec,
  ControlInputs,
  GameSettings,
  RidingMode,
  WeatherMode,
} from '../types';

export interface PhysicsState {
  speedMs: number;
  rpm: number;
  gear: number; // 0 = N, 1..6
  throttleAmt: number;
  brakeAmt: number;
  lateralOffset: number; // X on road (-halfWidth .. +halfWidth)
  lateralVel: number;
  headingRad: number; // yaw around +Y: 0 = forward (-Z), ±PI = backwards (+Z / U-turn)
  yawRate: number;
  wrongWay: boolean;
  engineVibration: number;
  leanAngleRad: number; // roll angle (positive = leaning left or right visually)
  steerAngleRad: number; // handlebar visual angle
  pitchRad: number; // braking dive (-) / acceleration squat & wheelie (+)
  wheelieAngleRad: number; // dedicated front-wheel lift angle (>= 0)
  wheelieAngVel: number; // angular velocity for responsive wheelie spring feel
  loopedOut: boolean; // true on the frame the rider flips over backward from over-doing a wheelie
  suspensionCompression: number;
  wheelAngleFront: number;
  wheelAngleRear: number;
  fuelPct: number;
  engineTempC: number;
  absActive: boolean;
  engineOn: boolean;
  killSwitchOn: boolean;
  standDown: boolean;
  parked: boolean;
  ridingMode: RidingMode;
  wheelieAssist: boolean;
  tucked: boolean;
  headlightOn: boolean;
  visorDark: boolean;
  nitroPct: number;
  distanceM: number;
  elapsedSec: number;
  topSpeedRunKmh: number;
  shiftFlash: 'up' | 'down' | null;
  shiftFlashTimer: number;
  warning: string | null;
  warningTimer: number;
  clutchSlipping: boolean;
  prevClutchHeld: boolean;
  isBurnout: boolean;
  burnoutIntensity: number;
  exhaustFlameIntensity: number;
  autoShiftCooldown: number;
  roadS: number; // cumulative travel distance along spline
}

export function createInitialPhysicsState(
  spec: BikeSpec,
  isNight: boolean,
): PhysicsState {
  return {
    speedMs: 0,
    rpm: 1350,
    gear: 1,
    throttleAmt: 0,
    brakeAmt: 0,
    lateralOffset: 2.2, // right lane starting position matching video
    lateralVel: 0,
    headingRad: 0,
    yawRate: 0,
    wrongWay: false,
    engineVibration: 0,
    leanAngleRad: 0,
    steerAngleRad: 0,
    pitchRad: 0,
    wheelieAngleRad: 0,
    wheelieAngVel: 0,
    loopedOut: false,
    suspensionCompression: 0,
    wheelAngleFront: 0,
    wheelAngleRear: 0,
    fuelPct: 92,
    engineTempC: 84,
    absActive: false,
    engineOn: true,
    killSwitchOn: false,
    standDown: false,
    parked: false,
    ridingMode: 'SPORT',
    wheelieAssist: true,
    tucked: false,
    headlightOn: isNight || true,
    visorDark: false,
    nitroPct: 100,
    distanceM: 0,
    elapsedSec: 0,
    topSpeedRunKmh: 0,
    shiftFlash: null,
    shiftFlashTimer: 0,
    warning: null,
    warningTimer: 0,
    clutchSlipping: false,
    prevClutchHeld: false,
    isBurnout: false,
    burnoutIntensity: 0,
    exhaustFlameIntensity: 0,
    autoShiftCooldown: 0,
    roadS: 0,
  };
}

function getModeMultipliers(mode: RidingMode) {
  switch (mode) {
    case 'RAIN':
      return { power: 0.68, grip: 0.78, maxLeanDeg: 34, response: 4.0 };
    case 'ROAD':
      return { power: 0.85, grip: 0.94, maxLeanDeg: 42, response: 6.5 };
    case 'SPORT':
      return { power: 1.0, grip: 1.04, maxLeanDeg: 49, response: 9.0 };
    case 'TRACK':
      return { power: 1.12, grip: 1.14, maxLeanDeg: 54, response: 12.0 };
  }
}

export function triggerShift(
  state: PhysicsState,
  direction: 'up' | 'down',
  spec: BikeSpec,
  clutchHeld: boolean,
  isAuto: boolean,
): { shifted: boolean; warning?: string } {
  // In MANUAL mode, the clutch must be held to change gears
  if (!isAuto && !clutchHeld) {
    return { shifted: false };
  }

  if (direction === 'up') {
    if (state.gear >= 6) return { shifted: false };
    if (isAuto && state.gear === 0 && state.speedMs > 10) {
      // Coming out of N while rolling in AUTO: pick the best matching gear for current speed
      const wheelCircumference = 2 * Math.PI * 0.325;
      const topSpeedMs = spec.topSpeedKmh / 3.6;
      const topWheelRpm = (topSpeedMs / wheelCircumference) * 60;
      const primaryScale =
        (spec.redlineRpm * 0.96) / Math.max(1, topWheelRpm * spec.gearRatios[5] * spec.finalDrive);
      const wheelRpm = (state.speedMs / wheelCircumference) * 60;
      let bestGear = 1;
      for (let g = 1; g <= 6; g++) {
        const gRpm = wheelRpm * spec.gearRatios[g - 1] * spec.finalDrive * primaryScale;
        if (gRpm > spec.redlineRpm * 0.85) bestGear = Math.min(6, g + 1);
      }
      state.gear = bestGear;
      const ratio = spec.gearRatios[state.gear - 1] * spec.finalDrive * primaryScale;
      state.rpm = Math.min(spec.redlineRpm * 0.92, Math.max(1600, wheelRpm * ratio));
    } else {
      state.gear += 1;
      state.rpm =
        state.gear === 1
          ? Math.max(1450, state.rpm * 0.82)
          : Math.max(1400, state.rpm * 0.72);
    }
    state.shiftFlash = 'up';
    state.shiftFlashTimer = 0.25;
    state.exhaustFlameIntensity = 0.6;
    state.autoShiftCooldown = isAuto ? 0.55 : 0.45;
    return { shifted: true };
  } else {
    if (state.gear <= 0) return { shifted: false };
    state.gear -= 1;
    if (state.gear === 0) {
      // Shifted into Neutral — stays in N in both AUTO and MAN until user shifts up
      state.rpm = Math.max(1350, state.rpm * 0.75);
      state.autoShiftCooldown = 0.5;
    } else {
      state.rpm = Math.min(spec.redlineRpm * 0.96, Math.max(1600, state.rpm * 1.24));
      state.autoShiftCooldown = isAuto ? 1.8 : 0.45;
    }
    state.shiftFlash = 'down';
    state.shiftFlashTimer = 0.25;
    state.exhaustFlameIntensity = 0.75;
    return { shifted: true };
  }
}

export function stepMotorcyclePhysics(
  state: PhysicsState,
  inputs: ControlInputs,
  spec: BikeSpec,
  settings: GameSettings,
  roadWidth: number,
  weather: WeatherMode,
  dtRaw: number,
): void {
  const dt = Math.min(0.05, Math.max(0.001, dtRaw));
  const modeCfg = getModeMultipliers(state.ridingMode);
  const weatherGrip = weather === 'rain' ? 0.74 : weather === 'overcast' ? 0.94 : 1.0;
  const totalGrip = modeCfg.grip * weatherGrip;

  state.elapsedSec += dt;
  if (state.shiftFlashTimer > 0) {
    state.shiftFlashTimer -= dt;
    if (state.shiftFlashTimer <= 0) state.shiftFlash = null;
  }
  if (state.warningTimer > 0) {
    state.warningTimer -= dt;
    if (state.warningTimer <= 0) state.warning = null;
  }
  if (state.autoShiftCooldown > 0) state.autoShiftCooldown -= dt;

  // Exhaust flame decays smoothly
  state.exhaustFlameIntensity = THREE.MathUtils.damp(
    state.exhaustFlameIntensity,
    0,
    9,
    dt,
  );

  // Determine effective engine running state
  const engineActive = state.engineOn && !state.killSwitchOn;

  // Analog throttle smoothing (0..1 slider)
  const throttleIn = THREE.MathUtils.clamp(inputs.throttle, 0, 1);
  const targetThrottle = engineActive ? throttleIn : 0;
  state.throttleAmt = THREE.MathUtils.damp(
    state.throttleAmt,
    targetThrottle,
    modeCfg.response,
    dt,
  );

  // Clear warnings (keep riding view completely clean)
  state.warning = null;

  // Analog braking forces (front ~70%, rear ~30% — progressive hydraulic feel)
  const frontBrakeIn = THREE.MathUtils.clamp(inputs.frontBrake, 0, 1);
  const rearBrakeIn = THREE.MathUtils.clamp(inputs.rearBrake, 0, 1);
  const inWheelie = state.wheelieAngleRad > 0.04;
  // While the front tire is in the air during a wheelie, the front brake cannot slow the bike — only the rear brake works!
  const effectiveFrontBrake = inWheelie ? 0 : frontBrakeIn;
  const rawBrake = Math.min(1, effectiveFrontBrake * 0.78 + rearBrakeIn * 0.36);
  state.brakeAmt = THREE.MathUtils.damp(state.brakeAmt, rawBrake, 12, dt);

  // ABS activation check under hard braking on slippery/fast surface
  state.absActive =
    settings.absEnabled &&
    state.brakeAmt > 0.65 &&
    state.speedMs > 5.5 &&
    (weather === 'rain' || effectiveFrontBrake > 0.72);

  const canDrive =
    engineActive && !state.standDown && !state.parked && state.gear > 0 && !inputs.clutch;

  // Calculate realistic wheel-to-engine RPM including motorcycle primary drive reduction
  const wheelCircumference = 2 * Math.PI * 0.325;
  const topSpeedMs = spec.topSpeedKmh / 3.6;
  const topWheelRpm = (topSpeedMs / wheelCircumference) * 60;
  // Scale so 6th gear reaches ~96% redline cleanly at the bike's rated topSpeedKmh
  const primaryScale =
    (spec.redlineRpm * 0.96) / Math.max(1, topWheelRpm * spec.gearRatios[5] * spec.finalDrive);
  const currentRatio =
    state.gear > 0 ? spec.gearRatios[state.gear - 1] * spec.finalDrive * primaryScale : 0;
  const wheelRpm = (state.speedMs / wheelCircumference) * 60;
  const coupledEngineRpm = currentRatio > 0 ? wheelRpm * currentRatio : 0;

  // Burnout state: holding FRONT brake + GAS locks the front wheel & spins the rear tire furiously!
  const burnoutActive =
    canDrive &&
    frontBrakeIn > 0.35 &&
    throttleIn > 0.2 &&
    state.speedMs < 9.5;
  state.isBurnout = burnoutActive;
  state.burnoutIntensity = THREE.MathUtils.damp(
    state.burnoutIntensity,
    burnoutActive ? Math.min(1, throttleIn * 1.1) : 0,
    burnoutActive ? 7.5 : 5.0,
    dt,
  );

  // Clutch, Neutral & Burnout free-rev simulation
  state.clutchSlipping = inputs.clutch && state.gear > 0 && state.speedMs > 2;
  if (!engineActive) {
    state.rpm = THREE.MathUtils.damp(state.rpm, 0, 5, dt);
  } else if (burnoutActive) {
    // Screaming rear-wheel-spin RPM matched to analog throttle slider
    const burnoutRpm = Math.min(
      spec.redlineRpm * 0.98,
      3600 + state.throttleAmt * (spec.redlineRpm * 0.78),
    );
    state.rpm = THREE.MathUtils.damp(state.rpm, burnoutRpm, 9.0, dt);
    if (state.rpm > spec.redlineRpm * 0.88 && Math.random() < 0.25) {
      state.exhaustFlameIntensity = Math.max(state.exhaustFlameIntensity, 0.72);
    }
  } else if (state.gear === 0 || inputs.clutch || state.standDown || state.parked) {
    const revTarget = 1350 + state.throttleAmt * (spec.redlineRpm - 1800);
    state.rpm = THREE.MathUtils.damp(state.rpm, revTarget, 7.5, dt);
  } else {
    const idleFloor = 1350 + state.throttleAmt * 900;
    const targetRpm = Math.min(
      spec.redlineRpm * 1.02,
      Math.max(idleFloor, coupledEngineRpm),
    );
    state.rpm = THREE.MathUtils.damp(state.rpm, targetRpm, 9.5, dt);
  }

  // Clutch bite / launch dump when releasing clutch while revving above wheel RPM
  const clutchJustReleased = state.prevClutchHeld && !inputs.clutch;
  let clutchLaunchBoost = 0;
  if (
    clutchJustReleased &&
    engineActive &&
    !state.standDown &&
    !state.parked &&
    state.gear > 0
  ) {
    const excessRpm = Math.max(0, state.rpm - coupledEngineRpm);
    if (excessRpm > 1800) {
      const dumpNorm = Math.min(1, (excessRpm - 1800) / (spec.redlineRpm * 0.65));
      const gearMult = 1.15 - (state.gear - 1) * 0.14;
      clutchLaunchBoost = dumpNorm * 10.5 * Math.max(0.35, gearMult);
      state.exhaustFlameIntensity = Math.max(state.exhaustFlameIntensity, dumpNorm * 0.9);
      if (state.gear <= 2 && dumpNorm > 0.35 && !inputs.leanUp && frontBrakeIn < 0.2) {
        state.wheelieAngVel += dumpNorm * 1.9;
      }
    }
  }
  state.prevClutchHeld = inputs.clutch;

  // Automatic transmission shifting logic (NEVER overrides Neutral N, pauses on clutch & burnout)
  if (
    settings.autoTransmission &&
    engineActive &&
    !state.standDown &&
    !state.parked &&
    !inputs.clutch &&
    !burnoutActive &&
    state.gear > 0 &&
    state.autoShiftCooldown <= 0
  ) {
    const upshiftRatio =
      state.ridingMode === 'TRACK'
        ? 0.91
        : state.ridingMode === 'SPORT'
          ? 0.85
          : state.ridingMode === 'ROAD'
            ? 0.78
            : 0.70;
    if (
      state.gear < 6 &&
      state.rpm > spec.redlineRpm * upshiftRatio &&
      state.throttleAmt > 0.08 &&
      state.speedMs > 7
    ) {
      state.gear += 1;
      state.rpm *= 0.74;
      state.shiftFlash = 'up';
      state.shiftFlashTimer = 0.22;
      state.exhaustFlameIntensity = 0.7;
      state.autoShiftCooldown = 0.34;
    } else if (state.gear > 1 && state.rpm < spec.redlineRpm * 0.36 && state.speedMs > 3) {
      state.gear -= 1;
      state.rpm = Math.min(spec.redlineRpm * 0.82, state.rpm * 1.28);
      state.shiftFlash = 'down';
      state.shiftFlashTimer = 0.22;
      state.autoShiftCooldown = 0.34;
    }
  }

  // Longitudinal Acceleration / Drag / Braking (tuned to realistic superbike 0-100 & 0-200 km/h)
  const powerWeightFactor = (spec.powerHp / spec.weightKg) * 4.55; // realistic ~3.2 to 6.5
  const gearTorqueBoost =
    state.gear > 0 ? Math.pow(spec.gearRatios[state.gear - 1] / spec.gearRatios[5], 0.42) : 0;

  let accel = 0;
  if (canDrive && !burnoutActive) {
    const rpmNorm = THREE.MathUtils.clamp(state.rpm / spec.redlineRpm, 0.15, 1.0);
    // Realistic progressive superbike torque curve
    const torqueCurve = 0.56 + Math.sin(rpmNorm * Math.PI * 0.92) * 0.52;
    accel =
      state.throttleAmt *
      powerWeightFactor *
      gearTorqueBoost *
      torqueCurve *
      modeCfg.power *
      0.96;

    // Physical tire-traction cap on forward acceleration (~1.15g dry, lower in rain)
    const maxTractionAccel = 11.4 * totalGrip;
    if (accel > maxTractionAccel) accel = maxTractionAccel;

    // Aero tuck bonus at high speed
    if (inputs.leanUp || state.tucked) accel *= 1.06;

    // Nitro boost
    if (inputs.nitro && state.nitroPct > 1) {
      accel += 7.5;
      state.nitroPct = Math.max(0, state.nitroPct - 24 * dt);
      state.exhaustFlameIntensity = 1.0;
    }
  }

  if (!inputs.nitro && state.nitroPct < 100) {
    state.nitroPct = Math.min(100, state.nitroPct + 5.5 * dt);
  }

  // Aerodynamic drag + realistic rolling resistance vs engine braking
  const aeroDragCoeff = inputs.leanUp || state.tucked ? 0.86 : 1.0;
  const drivetrainDisengaged = inputs.clutch || state.gear === 0;
  const gearMaxMs =
    currentRatio > 0
      ? ((spec.redlineRpm * 1.01) / (60 * currentRatio)) * wheelCircumference
      : topSpeedMs * 1.18;
  const maxAllowedMs = drivetrainDisengaged
    ? topSpeedMs * 1.18
    : gearMaxMs *
      (inputs.nitro && state.nitroPct > 1 ? 1.15 : inputs.leanUp || state.tucked ? 1.04 : 1.0);

  const engineBrake = drivetrainDisengaged
    ? 0.35 // true free coasting with clutch pulled or in Neutral (N)
    : canDrive && state.throttleAmt > 0.04
      ? 0
      : 1.4 + (7 - Math.max(1, state.gear)) * 0.25;

  const drag =
    state.speedMs * state.speedMs * 0.00054 * aeroDragCoeff +
    engineBrake +
    (!drivetrainDisengaged && state.speedMs > maxAllowedMs
      ? (state.speedMs - maxAllowedMs) * 4.5
      : 0);

  // Braking deceleration
  const brakingStrength = (spec.stats.braking / 100) * 28.0 * totalGrip;
  const brakeDecel =
    state.brakeAmt * brakingStrength * (state.absActive ? 0.95 : 1.0) +
    (state.parked ? 22 : 0) +
    (state.standDown ? 14 : 0);

  if (burnoutActive) {
    // Front brake pins the bike in place while roasting the rear tire (tiny slow creep if front brake feathered)
    const creep = Math.max(0, (throttleIn - frontBrakeIn * 1.15) * 1.2);
    state.speedMs = THREE.MathUtils.damp(state.speedMs, creep, 8.0, dt);
  } else {
    state.speedMs += clutchLaunchBoost + (accel - drag - brakeDecel) * dt;
  }
  if (state.speedMs < 0) state.speedMs = 0;

  // Hard cap near redline
  if (state.speedMs > topSpeedMs * 1.18) {
    state.speedMs = topSpeedMs * 1.18;
  }

  // Fuel & Engine Temperature simulation
  if (engineActive) {
    state.fuelPct = Math.max(
      0,
      state.fuelPct - (0.008 + state.throttleAmt * 0.06) * dt,
    );
    const targetTemp = 83 + (state.rpm / spec.redlineRpm) * 21 + (state.speedMs < 6 ? 6 : -3);
    state.engineTempC = THREE.MathUtils.damp(state.engineTempC, targetTemp, 0.35, dt);
  } else {
    state.engineTempC = THREE.MathUtils.damp(state.engineTempC, 38, 0.12, dt);
  }

  // ===== REAL HEADING/YAW MOTORCYCLE STEERING, U-TURNS & LEAN PHYSICS =====
  const steerInput = THREE.MathUtils.clamp(inputs.steer, -1, 1); // -1 = left, +1 = right
  const handlingFactor = (spec.stats.handling / 100) * settings.steeringSensitivity;
  const speedKmhNow = state.speedMs * 3.6;

  // Low-speed tight U-turn turning vs high-speed gyroscopic lane-change stability!
  // 0–35 km/h: agile handlebar lock turning so a full 180° U-turn fits naturally across the highway.
  // 35–100 km/h: smooth transition into sportbike lean-driven arcs.
  // 100+ km/h: realistic high-speed inertia limits max yaw rate so steering cleanly shifts lanes.
  const lowSpeedFactor = THREE.MathUtils.clamp(state.speedMs / 3.5, 0, 1); // smooth ramp from standstill
  let maxYawRate: number;
  if (speedKmhNow < 38) {
    // Low speed: tight U-turn capability (~1.65 rad/s -> 180° U-turn in ~1.9s)
    maxYawRate = 1.65 * handlingFactor * (0.35 + 0.65 * lowSpeedFactor);
  } else if (speedKmhNow < 95) {
    // Mid speed: blending down from nimble cornering to high-speed lane agility
    const t = (speedKmhNow - 38) / 57;
    maxYawRate = THREE.MathUtils.lerp(1.38, 0.36, t) * handlingFactor;
  } else {
    // High speed (95–380 km/h): gentle gyroscopic yaw limited strictly to crisp lane changes!
    const t = THREE.MathUtils.clamp((speedKmhNow - 95) / 210, 0, 1);
    maxYawRate = THREE.MathUtils.lerp(0.36, 0.11, t) * handlingFactor;
  }

  // Right-handed +Y yaw: turning RIGHT (steerInput > 0) rotates bike clockwise -> yaw DECREASES
  const targetYawRate = state.speedMs < 0.25 ? 0 : -steerInput * maxYawRate;
  const yawResponse = speedKmhNow < 40 ? 9.5 : 5.2;
  state.yawRate = THREE.MathUtils.damp(state.yawRate, targetYawRate, yawResponse, dt);

  // Subtle self-alignment toward road direction ONLY at high speed with zero steering input
  if (Math.abs(steerInput) < 0.05 && speedKmhNow > 120) {
    // Gently keeps straight lane tracking at extreme speeds unless already turned backwards
    const nearestDir = Math.abs(state.headingRad) > Math.PI * 0.5
      ? Math.sign(state.headingRad || 1) * Math.PI
      : 0;
    const diff = nearestDir - state.headingRad;
    if (Math.abs(diff) < 0.35) {
      state.headingRad += diff * dt * 1.4;
    }
  }

  state.headingRad += state.yawRate * dt;
  // Normalize heading cleanly to [-PI, PI]
  if (state.headingRad > Math.PI) state.headingRad -= Math.PI * 2;
  if (state.headingRad < -Math.PI) state.headingRad += Math.PI * 2;

  state.wrongWay = Math.abs(state.headingRad) > Math.PI * 0.58;

  // Move along TRUE bike forward vector: (-sin(yaw), 0, -cos(yaw))
  // +roadS goes forward along -Z; +lateralOffset goes RIGHT along +X
  const moveForwardS = Math.cos(state.headingRad) * state.speedMs;
  const moveLateralX = -Math.sin(state.headingRad) * state.speedMs;
  state.lateralVel = moveLateralX;
  state.lateralOffset += moveLateralX * dt;

  // Realistic guardrail collision & sliding deflection (handles U-turns cleanly!)
  const maxHalfRoad = roadWidth * 0.5 - 0.85;
  if (state.lateralOffset < -maxHalfRoad) {
    state.lateralOffset = -maxHalfRoad;
    const impact = Math.abs(moveLateralX);
    if (impact > 4) state.speedMs *= 0.82;
    else state.speedMs *= 0.97;
    // Gently deflect nose parallel to left barrier when hitting head-on
    const sinH = Math.sin(state.headingRad);
    if (sinH > 0.05) {
      const targetParallel = Math.cos(state.headingRad) >= 0 ? 0 : Math.PI;
      state.headingRad = THREE.MathUtils.damp(state.headingRad, targetParallel, 4.5, dt);
    }
  } else if (state.lateralOffset > maxHalfRoad) {
    state.lateralOffset = maxHalfRoad;
    const impact = Math.abs(moveLateralX);
    if (impact > 4) state.speedMs *= 0.82;
    else state.speedMs *= 0.97;
    // Gently deflect nose parallel to right barrier when hitting head-on
    const sinH = Math.sin(state.headingRad);
    if (sinH < -0.05) {
      const targetParallel = Math.cos(state.headingRad) >= 0 ? 0 : -Math.PI;
      state.headingRad = THREE.MathUtils.damp(state.headingRad, targetParallel, 4.5, dt);
    }
  }

  // Natural motorcycle lean angle — self-rights smoothly when slider returns to center!
  const maxLeanRad = THREE.MathUtils.degToRad(modeCfg.maxLeanDeg);
  const standLeanRad = state.standDown && state.speedMs < 1.5 ? THREE.MathUtils.degToRad(11) : 0;
  const leanSpeedScale = THREE.MathUtils.clamp(state.speedMs / 20, 0.2, 1.0);
  const targetLeanRad =
    state.speedMs < 0.8
      ? standLeanRad
      : -steerInput * maxLeanRad * leanSpeedScale;
  state.leanAngleRad = THREE.MathUtils.damp(state.leanAngleRad, targetLeanRad, 6.2, dt);

  // Authentic handlebar steer lock (wide ±34° at low speed for U-turns, subtle ±5° counter-steer at high speed)
  const visualSteer =
    speedKmhNow < 30
      ? -steerInput * 0.58 * (1 - (speedKmhNow / 30) * 0.55)
      : -steerInput * 0.085;
  state.steerAngleRad = THREE.MathUtils.damp(state.steerAngleRad, visualSteer, 11, dt);

  // Subtle realistic engine vibration (idle throb + high-RPM buzz + burnout chassis shake)
  state.engineVibration = engineActive
    ? 0.0014 +
      Math.pow(state.rpm / Math.max(1, spec.redlineRpm), 2) * 0.0042 +
      state.burnoutIntensity * 0.0085
    : 0;

  // Pitch: speed-gated wheelie (BACK = raise, holds angle on release, FWD = control/lower, over-do = fall over!)
  const hasWheelieSpeed = state.speedMs >= 5.5; // ~20 km/h minimum speed
  const balanceRad = state.wheelieAssist ? 0.56 : 0.62; // ~32°-35° sweet spot
  const loopOutRad = state.wheelieAssist ? 0.96 : 0.88; // ~55° Assist / ~50° Pro = loop-out fall!

  if (
    inputs.leanDown &&
    !inputs.leanUp &&
    !state.standDown &&
    !state.parked &&
    (inWheelie || frontBrakeIn < 0.2)
  ) {
    if (hasWheelieSpeed) {
      // Smoothly lift up; keep climbing past the balance point if rider holds BACK too long!
      const throttleBoost = canDrive ? 0.65 + state.throttleAmt * 0.95 : 0.72;
      const rearStabilize = 1 - rearBrakeIn * 0.75;
      const pastBalance = state.wheelieAngleRad > balanceRad;
      const climbSpeed = pastBalance
        ? state.wheelieAssist
          ? 0.58 // forgiving warning climb in Assist so you can still save it with FWD
          : 1.05 // snappy loop-out danger in Pro
        : 1.45;
      const desiredVel = climbSpeed * throttleBoost * rearStabilize;
      state.wheelieAngVel = THREE.MathUtils.damp(state.wheelieAngVel, desiredVel, 10, dt);
    }
  } else if (inputs.leanUp) {
    // FWD actively pushes the wheelie down at a controlled rate so you can balance at any lower angle
    const targetDownVel = state.wheelieAngleRad > 0.005 ? -1.45 : 0;
    state.wheelieAngVel = THREE.MathUtils.damp(state.wheelieAngVel, targetDownVel, 12, dt);
  } else if (state.speedMs < 2.5 || state.standDown || state.parked) {
    // Set the front tire down naturally when coming to a stop or parking
    state.wheelieAngVel += (-state.wheelieAngleRad * 6.5 - state.wheelieAngVel * 5.2) * dt;
  } else if (rearBrakeIn > 0.08 && state.wheelieAngleRad > 0.01) {
    // Only the REAR brake brings a wheelie down (like a real motorcycle foot brake!)
    state.wheelieAngVel = THREE.MathUtils.damp(state.wheelieAngVel, -rearBrakeIn * 1.85, 11, dt);
  } else {
    // HOLD the wheelie angle cleanly even after releasing BACK — front brake does NOT drop it!
    state.wheelieAngVel *= Math.exp(-10 * dt);
  }

  state.wheelieAngleRad += state.wheelieAngVel * dt;
  if (state.wheelieAngleRad < 0) {
    state.wheelieAngleRad = 0;
    if (state.wheelieAngVel < 0) state.wheelieAngVel = 0;
  } else if (state.wheelieAngleRad >= loopOutRad) {
    // Over-did the wheelie past the balance limit — rider loops out and falls over!
    state.wheelieAngleRad = loopOutRad;
    state.wheelieAngVel = 0;
    state.loopedOut = true;
  }

  const forwardLeanBias = inputs.leanUp ? -0.052 : state.tucked ? -0.022 : 0;
  const targetPitch =
    -state.brakeAmt * 0.078 +
    Math.max(0, accel) * 0.0042 +
    state.wheelieAngleRad +
    forwardLeanBias -
    state.burnoutIntensity * 0.045;
  state.pitchRad = THREE.MathUtils.damp(state.pitchRad, targetPitch, 14, dt);

  // Front fork compression + extension during wheelie + subtle asphalt ripple
  const roadRipple =
    state.speedMs > 3 ? Math.sin(state.roadS * 0.65) * 0.004 * Math.min(1, state.speedMs / 35) : 0;
  const targetComp =
    state.brakeAmt * 0.055 +
    state.burnoutIntensity * 0.03 +
    (inputs.leanUp ? 0.022 : 0) -
    state.wheelieAngleRad * 0.14 +
    roadRipple;
  state.suspensionCompression = THREE.MathUtils.damp(
    state.suspensionCompression,
    targetComp,
    12,
    dt,
  );

  // Allow subtle rear-tire swing/pivot around locked front wheel while doing a burnout
  if (burnoutActive && Math.abs(steerInput) > 0.05) {
    state.headingRad -= steerInput * 0.72 * dt;
    if (state.headingRad > Math.PI) state.headingRad -= Math.PI * 2;
    if (state.headingRad < -Math.PI) state.headingRad += Math.PI * 2;
  }

  // Spin wheels physically accurate to speed (front locked & rear smoking rapidly during burnout,
  // or airborne front tire stopped in mid-air if front brake is squeezed during a wheelie!)
  const dAngle = (state.speedMs * dt) / 0.315;
  if (burnoutActive) {
    // Front wheel stays pinned by front brake; rear tire spins furiously!
    state.wheelAngleRear -= (24 + state.throttleAmt * 48) * dt;
  } else {
    if (!(inWheelie && frontBrakeIn > 0.15)) {
      state.wheelAngleFront -= dAngle;
    }
    state.wheelAngleRear -= dAngle;
  }

  // Track total distance traveled & directional progress along road spline (supports backward travel after U-turn!)
  const dDist = state.speedMs * dt;
  state.distanceM += dDist;
  state.roadS += moveForwardS * dt;
  const speedKmh = state.speedMs * 3.6;
  if (speedKmh > state.topSpeedRunKmh) state.topSpeedRunKmh = speedKmh;
}
