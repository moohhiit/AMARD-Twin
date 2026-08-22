import { useEffect, useState } from "react";
import { toast } from "sonner";

interface TrackSegment {
  segment_id: string;
  from: string;
  to: string;
}

interface ScenarioResult {
  before: { avg_delay_min: number; conflicts: unknown };
  after:  { avg_delay_min: number; conflicts: unknown };
}

interface ScenarioPanelProps {
  tracks: TrackSegment[];
  onClose: () => void;
}

function conflictsValue(conflicts: unknown): number | string {
  if (Array.isArray(conflicts)) return conflicts.length;
  return typeof conflicts === "number" || typeof conflicts === "string" ? conflicts : "—";
}

export default function ScenarioPanel({ tracks, onClose }: ScenarioPanelProps) {
  const [segmentId, setSegmentId] = useState(tracks[0]?.segment_id ?? "");
  const [status, setStatus] = useState("OPEN");
  const [result, setResult] = useState<ScenarioResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!tracks.some(track => track.segment_id === segmentId)) {
      setSegmentId(tracks[0]?.segment_id ?? "");
    }
  }, [tracks, segmentId]);

  const runScenario = async () => {
    if (!segmentId) return;

    setIsLoading(true);
    setError("");
    try {
      const response = await fetch("/api/v1/simulation/scenario", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ segment_id: segmentId, status }),
      });
      if (!response.ok) throw new Error("Unable to run scenario");
      setResult(await response.json());
    } catch {
      setError("Scenario could not be completed. Please try again.");
      toast.error("Couldn't run scenario — please try again.", { id: "scenario-load-error" });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center p-3" style={{ backgroundColor: "rgba(15,23,42,0.35)", zIndex: 50 }}>
      <div className="panel-card w-full" style={{ maxWidth: 440, maxHeight: "calc(100vh - 24px)", overflowY: "auto", backgroundColor: "#F7F8FA", boxShadow: "0 16px 40px rgba(15,23,42,0.2)" }}>
        <div className="flex items-start justify-between gap-3" style={{ marginBottom: 14 }}>
          <div style={{ minWidth: 0 }}>
            <h2 className="font-display text-sm font-semibold" style={{ color: "#0F172A" }}>What-if Scenario</h2>
            <p style={{ color: "#6B7280", fontSize: 10, marginTop: 2 }}>Test a track status change without affecting the live simulation.</p>
          </div>
          <button type="button" onClick={onClose} className="px-2 py-1 rounded-md text-xs transition-colors hover:bg-black/5 shrink-0" style={{ color: "#6B7280" }}>
            Close
          </button>
        </div>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <label className="text-xs" style={{ color: "#6B7280" }}>Track Segment</label>
            <select value={segmentId} onChange={event => setSegmentId(event.target.value)}
              className="w-full text-xs px-2 py-1.5 rounded-md font-mono-custom"
              style={{ backgroundColor: "#FFFFFF", border: "1px solid #E2E5EB", color: "#0F172A", outline: "none" }}>
              {tracks.map(track => (
                <option key={track.segment_id} value={track.segment_id}>
                  {track.segment_id} · {track.from} → {track.to}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs" style={{ color: "#6B7280" }}>Hypothetical Status</label>
            <select value={status} onChange={event => setStatus(event.target.value)}
              className="w-full text-xs px-2 py-1.5 rounded-md font-mono-custom"
              style={{ backgroundColor: "#FFFFFF", border: "1px solid #E2E5EB", color: "#0F172A", outline: "none" }}>
              <option value="OPEN">OPEN</option>
              <option value="CONGESTED">CONGESTED</option>
              <option value="BLOCKED">BLOCKED</option>
            </select>
          </div>

          <button type="button" onClick={() => void runScenario()} disabled={!segmentId || isLoading}
            className="w-full py-2 px-3 rounded-md text-xs font-medium transition-all disabled:opacity-50"
            style={{ backgroundColor: "#FFFFFF", border: "1px solid #0891B2", color: "#0891B2" }}>
            {isLoading ? "Running Scenario…" : "Run Scenario"}
          </button>

          {error && (
            <p className="text-[10px] px-2 py-1.5 rounded" style={{ backgroundColor: "rgba(220,38,38,0.08)", color: "#DC2626" }}>
              {error}
            </p>
          )}

          {result && (
            <div style={{ borderTop: "1px solid #E2E5EB", paddingTop: 12 }}>
              <h3 className="font-display text-xs font-semibold uppercase tracking-wider" style={{ color: "#6B7280", marginBottom: 8 }}>Scenario Impact</h3>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: "Before", data: result.before, color: "#6B7280" },
                  { label: "After",  data: result.after,  color: status === "BLOCKED" ? "#DC2626" : status === "CONGESTED" ? "#D97706" : "#059669" },
                ].map(column => (
                  <div key={column.label} style={{ background: "#FFFFFF", border: "1px solid #E2E5EB", borderTop: `2px solid ${column.color}`, borderRadius: 6, padding: "8px 9px" }}>
                    <div className="font-mono-custom" style={{ color: column.color, fontSize: 10, fontWeight: 700, marginBottom: 6 }}>{column.label}</div>
                    <div style={{ color: "#6B7280", fontSize: 9 }}>Avg. delay</div>
                    <div className="font-mono-custom" style={{ color: "#0F172A", fontSize: 12, fontWeight: 600, marginBottom: 5 }}>
                      {column.data.avg_delay_min} min
                    </div>
                    <div style={{ color: "#6B7280", fontSize: 9 }}>Conflicts</div>
                    <div className="font-mono-custom" style={{ color: "#0F172A", fontSize: 12, fontWeight: 600 }}>
                      {conflictsValue(column.data.conflicts)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
