export interface LatLng {
  lat: number;
  lng: number;
}

export interface LivePosition extends LatLng {
  jobId: string;
  driverId: string;
  truckId: string | null;
  chassisId: string | null;
  speedMph: number;
  at: string;
  stale: boolean;
  since: string;
  etaAt: string | null;
  distanceMi: number | null;
  path: LatLng[];
  destination: (LatLng & { label: string }) | null;
  portalViewsToday: number;
}

export interface TrailPoint extends LatLng {
  at: string;
  speedMph: number;
}

export interface TrailStage {
  label: string;
  at: string;
}

export interface TrailStop extends LatLng {
  label: string;
  from: string;
  to: string;
}

export interface TrailGap {
  from: string;
  to: string;
}

export type NoTrailReason =
  | "not_started"
  | "predates_tracking"
  | "permission_never_granted"
  | "no_signal_whole_run"
  | "purged";

export interface Trail {
  reason: NoTrailReason | null;
  complete: boolean;
  points: TrailPoint[];
  stages: TrailStage[];
  stops: TrailStop[];
  gaps: TrailGap[];
}

export interface TrackingRepo {
  live(): Promise<LivePosition[]>;
  trail(jobId: string): Promise<Trail>;
}
