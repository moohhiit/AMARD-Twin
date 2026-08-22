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
}
