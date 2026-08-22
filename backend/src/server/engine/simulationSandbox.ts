import { simulator } from "./simulator";
import { trackManager } from "./trackManager";
import * as forecastEngine from "./forecastEngine";

export function createScenario(segmentId: string, newStatus: string) {
  const trains = structuredClone(Array.from(simulator.getTrains().values()));
  const tracks = structuredClone(trackManager.getAllSegments());

  return forecastEngine.runScenario(trains, tracks, {
    segment_id: segmentId,
    status: newStatus,
  }, 8);
}
