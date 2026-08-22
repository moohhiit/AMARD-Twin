import { getSegmentId } from "../constants/networkConstants";

type ForecastTrain = {
  train_id: string;
  current_speed_kmh: number;
  delay_minutes: number;
  status: string;
  route: string[];
  current_segment_index: number;
  position: {
    from_node: string;
    to_node: string;
    progress_percent: number;
  };
};

type ForecastTrack = {
  segment_id: string;
  status: string;
};

type ScenarioChange = {
  segment_id: string;
  status: string;
};

export type ProjectedConflict = {
  segment_id: string;
  train_ids: string[];
  eta_minutes: number;
  risk_level: string;
};

export function findProjectedConflicts(trains: ForecastTrain[]): ProjectedConflict[] {
  const trainsBySegment = new Map<string, ForecastTrain[]>();

  for (const train of trains) {
    if (train.status === "ARRIVED" || train.status === "WAITING") continue;

    const segmentId = getSegmentId(train.position.from_node, train.position.to_node);
    const segmentTrains = trainsBySegment.get(segmentId) ?? [];
    segmentTrains.push(train);
    trainsBySegment.set(segmentId, segmentTrains);
  }

  const conflicts: ProjectedConflict[] = [];
  for (const [segmentId, segmentTrains] of trainsBySegment) {
    const orderedTrains = [...segmentTrains].sort(
      (a, b) => a.position.progress_percent - b.position.progress_percent,
    );

    for (let index = 0; index < orderedTrains.length - 1; index++) {
      const trailing = orderedTrains[index];
      const leading = orderedTrains[index + 1];
      const closingSpeed = trailing.current_speed_kmh - leading.current_speed_kmh;
      if (closingSpeed <= 0) continue;

      // The progress gap is normalized to 100 km. This is sufficient for a
      // relative 5–10 minute warning until segment distance is supplied here.
      const etaMinutes = Math.ceil(
        ((leading.position.progress_percent - trailing.position.progress_percent) / 100)
        / closingSpeed
        * 60,
      );
      if (etaMinutes < 5 || etaMinutes > 10) continue;

      conflicts.push({
        segment_id: segmentId,
        train_ids: [trailing.train_id, leading.train_id],
        eta_minutes: etaMinutes,
        risk_level: etaMinutes <= 7 ? "HIGH" : "MEDIUM",
      });
    }
  }

  return conflicts;
}

function routeSegments(train: ForecastTrain): string[] {
  const startIndex = Math.max(0, train.current_segment_index);
  const segments: string[] = [
    getSegmentId(train.position.from_node, train.position.to_node),
  ];

  for (let index = startIndex; index < train.route.length - 1 && segments.length < 3; index++) {
    const segmentId = getSegmentId(train.route[index], train.route[index + 1]);
    if (!segments.includes(segmentId)) segments.push(segmentId);
  }

  return segments;
}

function statusPenalty(status: string, distanceAhead: number): number {
  if (status === "BLOCKED") return distanceAhead === 0 ? 12 : Math.max(4, 10 - distanceAhead * 2);
  if (status === "CONGESTED") return distanceAhead === 0 ? 5 : Math.max(2, 4 - distanceAhead);
  return 0;
}

function calculateMetrics(trains: ForecastTrain[], tracks: ForecastTrack[]) {
  const statusBySegment = new Map(tracks.map((track) => [track.segment_id, track.status]));
  let totalDelay = 0;
  let statusRisks = 0;

  for (const train of trains) {
    if (train.status === "ARRIVED") continue;

    const penalties = routeSegments(train).map((segmentId, index) =>
      statusPenalty(statusBySegment.get(segmentId) ?? "OPEN", index),
    );
    const penalty = Math.max(0, ...penalties);
    totalDelay += train.delay_minutes + penalty;
    if (penalty > 0) statusRisks++;
  }

  const activeTrainCount = trains.filter((train) => train.status !== "ARRIVED").length;
  return {
    avg_delay_min: activeTrainCount === 0 ? 0 : Math.round((totalDelay / activeTrainCount) * 10) / 10,
    conflicts: findProjectedConflicts(trains).length + statusRisks,
  };
}

export function runScenario(
  trains: ForecastTrain[],
  tracks: ForecastTrack[],
  change: ScenarioChange,
) {
  const before = calculateMetrics(trains, tracks);
  const track = tracks.find((candidate) => candidate.segment_id === change.segment_id);
  if (!track) throw new Error(`Track ${change.segment_id} not found`);

  track.status = change.status;
  const after = calculateMetrics(trains, tracks);

  return { before, after };
// Pure, side-effect-free forecast of near-term train separation.
// This module intentionally does not import any live simulator service.
import type { EngineTrain } from "./movementEngine";
import { getSegmentId } from "../constants/networkConstants";
import type { TrackSegment } from "../types";

const SAFE_DISTANCE_KM = 2.5;
const WARNING_DISTANCE_KM = 5;
const ACCEL_KMHS = 15;
const DECEL_KMHS = 22;

// Kept local so forecasting never reads the live TrackManager cache.
const SEGMENT_DISTANCE_KM: Record<string, number> = {
  "DEL|J_NW": 260, "J_NW|DEL": 260, "J_NW|AGR": 120, "AGR|J_NW": 120,
  "AGR|J_NC": 200, "J_NC|AGR": 200, "J_NC|J_NE": 300, "J_NE|J_NC": 300,
  "J_NE|PAT": 140, "PAT|J_NE": 140, "PAT|KOL": 390, "KOL|PAT": 390,
  "DEL|J_CW": 450, "J_CW|DEL": 450, "J_CW|SUR": 180, "SUR|J_CW": 180,
  "SUR|MUM": 270, "MUM|SUR": 270, "DEL|J_CN": 620, "J_CN|DEL": 620,
  "J_CN|HYD": 360, "HYD|J_CN": 360, "HYD|J_SC": 220, "J_SC|HYD": 220,
  "J_SC|BLR": 230, "BLR|J_SC": 230, "HYD|J_CE": 270, "J_CE|HYD": 270,
  "J_CE|CHN": 190, "CHN|J_CE": 190, "BLR|CHN": 350, "CHN|BLR": 350,
  "MUM|J_SW": 340, "J_SW|MUM": 340, "J_SW|GOA": 240, "GOA|J_SW": 240,
  "GOA|BLR": 470, "BLR|GOA": 470, "MUM|J_MW": 160, "J_MW|MUM": 160,
  "J_MW|J_MC": 200, "J_MC|J_MW": 200, "J_MC|HYD": 250, "HYD|J_MC": 250,
  "J_MC|J_SC": 210, "J_SC|J_MC": 210, "KOL|J_CE": 520, "J_CE|KOL": 520,
  "J_CN|J_MC": 300, "J_MC|J_CN": 300, "AGR|J_CN": 380, "J_CN|AGR": 380,
};

type RiskLevel = "LOW" | "MEDIUM" | "HIGH";
type ProjectedConflict = {
  segment_id: string;
  train_ids: [string, string];
  eta_minutes: number;
  risk_level: RiskLevel;
};

type SimulationResult = {
  trains: EngineTrain[];
  conflicts: ProjectedConflict[];
};

/**
 * Predicts close following movements without mutating trains or consulting
 * simulator state.  Each simulation step represents one simulated minute.
 */
export function findProjectedConflicts(
  trains: EngineTrain[],
  minutesAhead = 8,
): ProjectedConflict[] {
  return simulate(clone(trains), [], minutesAhead).conflicts;
}

/**
 * Compares the normal projection with one made after a track-status change.
 * Both branches receive independent clones, so scenario analysis is isolated
 * from live simulator inputs and from the other branch.
 */
export function runScenario(
  trains: EngineTrain[],
  tracks: TrackSegment[],
  hypotheticalChange: { segment_id: string; status: string },
  ticks: number,
): {
  before: { avg_delay_min: number; conflicts: ProjectedConflict[] };
  after: { avg_delay_min: number; conflicts: ProjectedConflict[] };
} {
  const before = simulate(clone(trains), clone(tracks), ticks);
  const scenarioTracks = clone(tracks);
  const changedTrack = scenarioTracks.find(
    (track) => track.segment_id === hypotheticalChange.segment_id,
  );
  if (changedTrack) changedTrack.status = hypotheticalChange.status as TrackSegment["status"];
  const after = simulate(clone(trains), scenarioTracks, ticks);

  return {
    before: { avg_delay_min: averageDelay(before.trains), conflicts: before.conflicts },
    after: { avg_delay_min: averageDelay(after.trains), conflicts: after.conflicts },
  };
}

function simulate(
  projected: EngineTrain[],
  tracks: TrackSegment[],
  ticks: number,
): SimulationResult {
  const conflicts = new Map<string, ProjectedConflict>();
  const steps = Math.max(0, Math.floor(ticks));
  const tracksById = new Map(tracks.map((track) => [track.segment_id, track]));

  for (let minute = 1; minute <= steps; minute++) {
    for (const train of projected) advanceOneMinute(train, tracksById);

    for (const conflict of checkDistances(projected, minute)) {
      const key = `${conflict.segment_id}|${conflict.train_ids.join("|")}`;
      const existing = conflicts.get(key);
      if (!existing || riskRank(conflict.risk_level) > riskRank(existing.risk_level)) {
        conflicts.set(key, conflict);
      }
    }
  }

  return {
    trains: projected,
    conflicts: [...conflicts.values()].sort((a, b) => a.eta_minutes - b.eta_minutes),
  };
}

function advanceOneMinute(train: EngineTrain, tracksById: Map<string, TrackSegment>): void {
  if (train.status === "ARRIVED" || train.status === "WAITING") return;

  if (train.current_segment_index >= train.route.length - 1) {
    train.status = "ARRIVED";
    train.current_speed_kmh = 0;
    return;
  }

  const from = train.route[train.current_segment_index];
  const to = train.route[train.current_segment_index + 1];
  const distanceKm = segmentDistance(from, to);
  if (!distanceKm) return;

  const trackStatus = tracksById.get(getSegmentId(from, to))?.status ?? "OPEN";
  let target = Math.max(0, Math.min(train.max_speed_kmh, train.target_speed_kmh));
  if (trackStatus === "CONGESTED") target *= 0.5;
  if (trackStatus === "BLOCKED") {
    target = 0;
    // A blocked segment consumes a simulated minute without timetable progress.
    train.delay_minutes += 1;
  }
  train.current_speed_kmh = train.current_speed_kmh < target
    ? Math.min(target, train.current_speed_kmh + ACCEL_KMHS * 60)
    : Math.max(target, train.current_speed_kmh - DECEL_KMHS * 60);

  const progressDelta = (train.current_speed_kmh / 60 / distanceKm) * 100;
  const progress = train.position.progress_percent + progressDelta;

  // This follows movementEngine's segment-completion behaviour: any distance
  // beyond the endpoint is not carried into the following segment this tick.
  if (progress >= 100) {
    train.current_segment_index++;
    if (train.current_segment_index >= train.route.length - 1) {
      train.status = "ARRIVED";
      train.current_speed_kmh = 0;
      train.target_speed_kmh = 0;
      train.position.progress_percent = 100;
      return;
    }

    train.position.from_node = train.route[train.current_segment_index];
    train.position.to_node = train.route[train.current_segment_index + 1];
    train.position.progress_percent = 0;
    return;
  }

  train.position.progress_percent = progress;
  train.status = train.current_speed_kmh > 0 ? "RUNNING" : "BRAKING";
}

function checkDistances(trains: EngineTrain[], etaMinutes: number): ProjectedConflict[] {
  const bySegment = new Map<string, EngineTrain[]>();
  for (const train of trains) {
    // WAITING trains are held at a station (often at 0% progress), not
    // occupying the track segment. Including them creates false conflicts
    // when multiple departures share the same origin segment.
    if (train.status === "ARRIVED" || train.status === "WAITING") continue;
    const key = `${train.position.from_node}|${train.position.to_node}`;
    const group = bySegment.get(key) ?? [];
    group.push(train);
    bySegment.set(key, group);
  }

  const conflicts: ProjectedConflict[] = [];
  for (const [segmentKey, group] of bySegment) {
    const distanceKm = SEGMENT_DISTANCE_KM[segmentKey];
    if (!distanceKm || group.length < 2) continue;

    const sorted = [...group].sort(
      (a, b) => b.position.progress_percent - a.position.progress_percent,
    );
    for (let index = 1; index < sorted.length; index++) {
      const leader = sorted[index - 1];
      const follower = sorted[index];
      const gapKm = ((leader.position.progress_percent - follower.position.progress_percent) / 100) * distanceKm;
      if (gapKm >= WARNING_DISTANCE_KM) continue;

      conflicts.push({
        segment_id: segmentId(segmentKey),
        train_ids: [leader.train_id, follower.train_id],
        eta_minutes: etaMinutes,
        risk_level: riskFor(gapKm, etaMinutes),
      });
    }
  }
  return conflicts;
}

function segmentDistance(from: string, to: string): number | undefined {
  return SEGMENT_DISTANCE_KM[`${from}|${to}`];
}

function segmentId(segmentKey: string): string {
  const [from, to] = segmentKey.split("|");
  return getSegmentId(from, to);
}

function riskFor(gapKm: number, etaMinutes: number): RiskLevel {
  if (gapKm < SAFE_DISTANCE_KM || etaMinutes <= 2) return "HIGH";
  if (gapKm < 4 || etaMinutes <= 4) return "MEDIUM";
  return "LOW";
}

function riskRank(risk: RiskLevel): number {
  return risk === "HIGH" ? 3 : risk === "MEDIUM" ? 2 : 1;
}

function averageDelay(trains: EngineTrain[]): number {
  if (trains.length === 0) return 0;
  const total = trains.reduce((sum, train) => sum + train.delay_minutes, 0);
  return Math.round((total / trains.length) * 10) / 10;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
