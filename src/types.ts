export interface Preferences {
  countryEnabled: boolean;
  targetCountries: string[];
  debug: boolean;
  reducePromotions: boolean;
}

export type CameraState =
  | 'active'
  | 'granted'
  | 'denied'
  | 'prompt'
  | 'insecure'
  | 'unknown';

export type MatchState =
  | 'waiting-video'
  | 'waiting-country'
  | 'matching'
  | 'accepted'
  | 'skip-pending'
  | 'skipped'
  | 'paused'
  | 'ambiguous';

export interface CountryResult {
  code: string;
  source: string;
  score: number;
}

export interface StatusSnapshot {
  state: MatchState;
  message: string;
  country: CountryResult | null;
  camera: CameraState;
  lastActionAt: number | null;
  videoDetected: boolean;
  nextAvailable: boolean;
  updatedAt: number;
}

export type PopupMessage =
  | { type: 'GUARD_GET_STATUS' }
  | { type: 'GUARD_SKIP_NOW' };

export type CommandResult =
  | { ok: true; status: StatusSnapshot }
  | { ok: false; error: string; status: StatusSnapshot };
