import { trackManager } from "../engine/trackManager";
import { neo4jSession } from "../config/neo4j";
import { Neo4jQueries } from "../models/neo4j/queries";

export async function createTrack(data: Record<string, unknown>) {
  const session = neo4jSession();
  try {
    await session.run(Neo4jQueries.createTrack, data);
  } finally {
    await session.close();
  }
  await trackManager.loadSegments();
  return trackManager.getSegment(data.segment_id as string);
}

export async function deleteTrack(segmentId: string) {
  const session = neo4jSession();
  try {
    await session.run(Neo4jQueries.deleteTrack, { segment_id: segmentId });
  } finally {
    await session.close();
  }
  await trackManager.loadSegments();
  return { segment_id: segmentId, deleted: true };
}

export async function getAllTracks() {
  return trackManager.getAllSegments().map((seg) => ({
    segment_id: seg.segment_id,
    from: seg.from,
    to: seg.to,
    distance_km: seg.distance_km,
    max_speed_kmh: seg.max_speed_kmh,
    capacity: seg.capacity,
    status: seg.status,
    direction: seg.direction,
    current_trains: seg.current_trains,
    congestion_level: Math.round(seg.congestion_level * 100) / 100,
  }));
}

export async function getTrack(segmentId: string) {
  return trackManager.getSegment(segmentId);
}

export async function updateTrackStatus(segmentId: string, status: "OPEN" | "CONGESTED" | "BLOCKED") {
  await trackManager.updateSegmentStatus(segmentId, status);
  return { segment_id: segmentId, status };
}

export async function getCongestedTracks() {
  return trackManager.getAllSegments().filter((s) => s.status === "CONGESTED" || s.status === "BLOCKED");
}
