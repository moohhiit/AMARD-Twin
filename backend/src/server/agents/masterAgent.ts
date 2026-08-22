import { getSegmentId } from "../constants/networkConstants";
import { trackManager } from "../engine/trackManager";
import { signalSystem } from "../engine/signalSystem";
import type { EngineTrain } from "../engine/movementEngine";

export type MasterAction =
  | { type: "REQUEST_PLATFORM"; train: EngineTrain; reason: string }
  | { type: "REQUEST_REROUTE"; train: EngineTrain; reason: string }
  | { type: "RELEASE_LOOP"; train: EngineTrain; reason: string };

/**
 * Coordinates the specialist agents. It never overrides collision protection;
 * instead it acts early to prevent waits from becoming long delays.
 */
export class MasterAgent {
  private readonly MAX_LOOP_HOLD_MS = 15_000;
  // An intervention is announced once when it begins. It is cleared after the
  // train recovers, so a stalled train cannot flood the dashboard with the
  // same unproductive instruction.
  private activeInterventions = new Map<string, MasterAction["type"]>();

  evaluate(trains: EngineTrain[]): MasterAction[] {
    const now = Date.now();
    const actions: MasterAction[] = [];

    const request = (action: MasterAction) => {
      if (this.activeInterventions.get(action.train.train_id) === action.type) return;
      this.activeInterventions.set(action.train.train_id, action.type);
      actions.push(action);
    };

    for (const train of trains) {
      if (train.status === "ARRIVED") continue;

      const nextNode = train.route[train.current_segment_index + 1];
      const segment = nextNode
        ? trackManager.getSegment(getSegmentId(train.position.from_node, nextNode))
        : undefined;
      const distanceToNext = segment
        ? segment.distance_km * (1 - train.position.progress_percent / 100)
        : Infinity;
      const signal = nextNode ? signalSystem.getSignal(getSegmentId(train.position.from_node, nextNode)) : "GREEN";

      if (train.status === "WAITING" && train.on_loop_line) {
        const waitingSince = (train as EngineTrain & { master_wait_started_at?: number }).master_wait_started_at ?? now;
        (train as EngineTrain & { master_wait_started_at?: number }).master_wait_started_at = waitingSince;
        if (now - waitingSince >= this.MAX_LOOP_HOLD_MS) {
          request({ type: "RELEASE_LOOP", train, reason: "Maximum loop hold reached; safely resuming service" });
        }
        continue;
      }

      // Reserve a berth earlier than the local platform agent's final approach.
      if (nextNode && !train.assigned_platform && distanceToNext <= 20) {
        request({ type: "REQUEST_PLATFORM", train, reason: `Proactive platform check for ${nextNode}` });
        continue;
      }

      // Escalate a red/congested stop to the rerouting specialist before it
      // turns into a long wait. Collision safety remains enforced downstream.
      if (["STOPPED", "BRAKING"].includes(train.status) &&
          (segment?.status === "CONGESTED" || segment?.status === "BLOCKED" || signal === "RED" || train.delay_minutes > 2)) {
        request({ type: "REQUEST_REROUTE", train, reason: "Protecting the published timetable from an extended stop" });
        continue;
      }

      this.activeInterventions.delete(train.train_id);
    }

    // A train with the greatest timetable delay is handled first when several
    // conflicts arise at once; collision avoidance still has final authority.
    return actions.sort((a, b) => b.train.delay_minutes - a.train.delay_minutes);
  }
}

export const masterAgent = new MasterAgent();
