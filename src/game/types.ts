export type AppScreen =
  | 'menu'
  | 'play_select'
  | 'rider'
  | 'garage'
  | 'settings'
  | 'updates'
  | 'tutorial'
  | 'playing';

export type GameModeId =
  | 'free_ride'
  | 'highway_racing'
  | 'circuit_racing'
  | 'time_trial';

export type EnvironmentId =
  | 'highway'
  | 'mountain'
  | 'circuit'
  | 'coastal'
  | 'night';

export type CameraMode = 'rider' | 'tank' | 'tail' | 'chase' | 'cinematic';

export type RidingMode = 'RAIN' | 'ROAD' | 'SPORT' | 'TRACK';

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export type WeatherMode = 'clear' | 'overcast' | 'rain';

export type TimeOfDayMode = 'day' | 'dusk' | 'night';

export type BikeId =
  | 'kawasaka_h2r'
  | 'yamahiro_r1m'
  | 'ducatti_v4'
  | 'suzuki_gx'
  | 'bmw_m1000rrx'
  | 'aprilla_rsv4x';

export interface BikeSpec {
  id: BikeId;
  manufacturer: string;
  model: string;
  displayName: string;
  category: string;
  description: string;
  primaryColor: string;
  secondaryColor: string;
  frameColor: string;
  wheelColor: string;
  forkColor: string;
  accentColor: string;
  exhaustType: 'side_cannon' | 'underbelly' | 'dual_high' | 'stubby_gp';
  wingStyle: 'aggressive' | 'biplane' | 'compact' | 'aero_sculpt' | 'tricolor' | 'carbon_gp';
  engineLayout: 'inline4_sc' | 'inline4_cp' | 'v4' | 'inline4_tour' | 'inline4_rr' | 'v4_compact';
  powerHp: number;
  topSpeedKmh: number;
  weightKg: number;
  zeroToHundred: number;
  redlineRpm: number;
  gearRatios: number[];
  finalDrive: number;
  stats: {
    acceleration: number; // 0-100
    handling: number; // 0-100
    braking: number; // 0-100
    topSpeed: number; // 0-100
    weightScore: number; // 0-100 (higher = lighter feel)
  };
  unlockRequirement?: string;
  defaultUnlocked: boolean;
  isNew?: boolean;
}

export interface RiderConfig {
  helmetStyle: 'aero_gp' | 'carbon_track' | 'street_fighter';
  helmetColor: string;
  visorTint: 'dark' | 'clear' | 'iridium_blue' | 'iridium_red';
  suitStyle: 'pro_race' | 'stealth_carbon' | 'galaxy_limited';
  suitPrimaryColor: string;
  suitAccentColor: string;
  gloveStyle: 'short_sport' | 'gauntlet_pro';
  gloveColor: string;
  bootStyle: 'track_slider' | 'tour_armored';
  bootColor: string;
}

export interface GameSettings {
  graphics: GraphicsQuality;
  masterVolume: number; // 0-1
  engineVolume: number; // 0-1
  musicVolume: number; // 0-1
  effectsVolume: number; // 0-1
  steeringSensitivity: number; // 0.4-1.8
  cameraSensitivity: number; // 0.4-1.8
  absEnabled: boolean;
  autoTransmission: boolean;
  defaultCamera: CameraMode;
  cameraDistance: number; // 0.75-1.5
  showControlLabels: boolean;
}

export interface ControlInputs {
  steer: number; // -1 (left) to +1 (right), strictly horizontal
  throttle: number; // 0 to 1 analog slider
  frontBrake: number; // 0 to 1 analog slider
  rearBrake: number; // 0 to 1 analog slider
  clutch: boolean;
  leanUp: boolean; // tuck / forward weight
  leanDown: boolean; // lean back / wheelie
  nitro: boolean;
}

export interface TelemetrySnapshot {
  speedKmh: number;
  rpm: number;
  redlineRpm: number;
  gear: number; // 0 = N, 1..6
  throttleAmt: number;
  brakeAmt: number;
  leanAngleDeg: number;
  pitchDeg: number;
  headingDeg: number;
  wrongWay: boolean;
  fuelPct: number;
  engineTempC: number;
  absActive: boolean;
  absEnabled: boolean;
  headlightOn: boolean;
  engineOn: boolean;
  killSwitchOn: boolean;
  standDown: boolean;
  standingOnBike: boolean;
  parked: boolean;
  dismounted: boolean;
  autoTransmission: boolean;
  ridingMode: RidingMode;
  cameraMode: CameraMode;
  freeLook: boolean;
  weather: WeatherMode;
  timeOfDay: TimeOfDayMode;
  tucked: boolean;
  wheelieAssist: boolean;
  visorDark: boolean;
  nitroPct: number;
  distanceM: number;
  elapsedSec: number;
  score: number;
  nearMisses: number;
  lap: number;
  totalLaps: number;
  bestLapSec: number | null;
  lastLapSec: number | null;
  position: number;
  totalRacers: number;
  raceStatus: 'active' | 'finished' | 'crashed';
  warning: string | null;
  topSpeedRunKmh: number;
  shiftFlash: 'up' | 'down' | null;
  clutchSlipping: boolean;
}

export interface GameModeInfo {
  id: GameModeId;
  title: string;
  tagline: string;
  description: string;
  defaultEnv: EnvironmentId;
  goalLabel: string;
}

export interface EnvironmentInfo {
  id: EnvironmentId;
  name: string;
  description: string;
  timeLabel: string;
  defaultTime: TimeOfDayMode;
  trafficDensity: number;
  hasCurves: boolean;
  curveAmp: number;
  hasElevation: boolean;
  roadWidth: number;
  lanes: number;
}

export interface PersistentProgress {
  selectedBikeId: BikeId;
  unlockedBikes: BikeId[];
  rider: RiderConfig;
  settings: GameSettings;
  totalDistanceKm: number;
  bestSpeedKmh: number;
  bestHighwayScore: number;
  bestTimeTrialSec: number | null;
  bestCircuitLapSec: number | null;
}
