import { useState } from "react";
import {
  PanelLeft, Play, Pause, Clock, ChevronDown, ChevronRight,
  TrendingUp, TrendingDown, Minus, MapPin, Timer,
} from "lucide-react";
import type { TrainState } from "../App";
import ScenarioPanel from "./ScenarioPanel";

interface LeftControlPanelProps {
  collapsed:              boolean;
  onToggleCollapse:       () => void;
  trains:                 TrainState[];
  tracks:                 any[];
  platforms?:             Record<string, any[]>;
  activeTrains:           number;
  congestedTracks:        number;
  avgDelay:               number;
  freePlatforms:          string;
  selectedTrain:          string | null;
  onSelectTrain:          (id: string | null) => void;
  simSpeed:               number;
  onSpeedChange:          (speed: number) => void;
  simStartTime:           string;
  onStartTimeChange:      (t: string) => void;
  isPaused:               boolean;
  onPauseResume:          () => void;
  showTrackLabels:        boolean;
  onToggleTrackLabels:    () => void;
  showTrainNames:         boolean;
  onToggleTrainNames:     () => void;
  showAgentDecisions:     boolean;
  onToggleAgentDecisions: () => void;
  layerMode?:             string;
  onLayerModeChange?:     (m: string) => void;
}

const SPEED_PRESETS = [0.5, 1, 5, 10, 20, 50] as const;

function DelayBadge({ minutes }: { minutes: number }) {
  if (minutes > 5) return (
    <span style={{ background: "rgba(220,38,38,0.15)", color: "#DC2626", border: "1px solid rgba(220,38,38,0.3)", fontSize: 9, fontWeight: 700, borderRadius: 4, padding: "1px 5px", letterSpacing: "0.3px" }}>
      +{minutes.toFixed(0)}m LATE
    </span>
  );
  if (minutes > 1) return (
    <span style={{ background: "rgba(217,119,6,0.15)", color: "#D97706", border: "1px solid rgba(217,119,6,0.3)", fontSize: 9, fontWeight: 700, borderRadius: 4, padding: "1px 5px" }}>
      +{minutes.toFixed(0)}m
    </span>
  );
  if (minutes < -1) return (
    <span style={{ background: "rgba(5,150,105,0.15)", color: "#059669", border: "1px solid rgba(5,150,105,0.3)", fontSize: 9, fontWeight: 700, borderRadius: 4, padding: "1px 5px" }}>
      {minutes.toFixed(0)}m EARLY
    </span>
  );
  return (
    <span style={{ background: "rgba(5,150,105,0.1)", color: "#059669", border: "1px solid rgba(5,150,105,0.2)", fontSize: 9, fontWeight: 600, borderRadius: 4, padding: "1px 5px" }}>
      ON TIME
    </span>
  );
}

function StatusBadge({ status, delay }: { status: string; delay: number }) {
  const isDelayed = status === "RUNNING" && delay > 2;
  const cfg = isDelayed ? { bg: "rgba(217,119,6,0.15)", color: "#D97706", label: "DELAYED" }
    : status === "RUNNING"   ? { bg: "rgba(5,150,105,0.15)",  color: "#059669", label: "RUNNING" }
    : status === "REROUTING" ? { bg: "rgba(219,39,119,0.15)", color: "#DB2777", label: "REROUTING" }
    : status === "BRAKING"   ? { bg: "rgba(220,38,38,0.15)",   color: "#DC2626", label: "BRAKING" }
    : status === "WAITING"   ? { bg: "rgba(107,114,128,0.15)", color: "#6B7280", label: "WAITING" }
    : status === "STOPPED"   ? { bg: "rgba(220,38,38,0.15)",   color: "#DC2626", label: "STOPPED" }
    :                          { bg: "rgba(107,114,128,0.15)", color: "#6B7280",  label: status };
  return (
    <span style={{ background: cfg.bg, color: cfg.color, fontSize: 9, fontWeight: 700, borderRadius: 4, padding: "1px 5px", letterSpacing: "0.3px" }}>
      {cfg.label}
    </span>
  );
}

function TrainDetailCard({ train }: { train: TrainState }) {
  const progress = train.position?.progress_percent ?? 0;
  const eta = train.distance_to_next_km > 0 && train.current_speed_kmh > 0
    ? Math.round((train.distance_to_next_km / train.current_speed_kmh) * 60)
    : null;

  return (
    <div style={{ background: "#F7F8FA", border: "1px solid #E2E5EB", borderRadius: 8, padding: "10px 12px", marginTop: 8, marginBottom: 4 }}>
      {/* Train name & type */}
      <div className="flex items-center justify-between" style={{ marginBottom: 8 }}>
        <div>
          <span className="font-mono-custom" style={{ color: train.color, fontSize: 11, fontWeight: 700 }}>
            {train.name}
          </span>
          <span style={{ color: "#6B7280", fontSize: 9, marginLeft: 6, fontFamily: "Inter, sans-serif" }}>
            {train.type}
          </span>
        </div>
        <DelayBadge minutes={train.delay_minutes} />
      </div>

      {/* Speed */}
      <div className="flex items-center justify-between" style={{ marginBottom: 6 }}>
        <span style={{ color: "#6B7280", fontSize: 10 }}>Speed</span>
        <span className="font-mono-custom" style={{ color: "#0F172A", fontSize: 11, fontWeight: 600 }}>
          {train.current_speed_kmh} <span style={{ color: "#6B7280", fontSize: 9 }}>km/h</span>
        </span>
      </div>

      {/* Route Progress Bar */}
      <div style={{ marginBottom: 8 }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 3 }}>
          <span style={{ color: "#6B7280", fontSize: 10 }}>Route Progress</span>
          <span className="font-mono-custom" style={{ color: "#0F172A", fontSize: 10 }}>
            {progress.toFixed(0)}%
          </span>
        </div>
        <div style={{ height: 4, background: "#E2E5EB", borderRadius: 2, overflow: "hidden" }}>
          <div style={{
            height: "100%", width: `${progress}%`,
            background: `linear-gradient(90deg, ${train.color}, ${train.color}aa)`,
            borderRadius: 2, transition: "width 0.5s ease",
          }} />
        </div>
      </div>

      {/* Next Station & ETA */}
      <div className="flex items-center gap-1.5" style={{ marginBottom: 5 }}>
        <MapPin className="w-3 h-3" style={{ color: "#7C3AED", flexShrink: 0 }} />
        <span style={{ color: "#6B7280", fontSize: 10 }}>Next:</span>
        <span className="font-mono-custom" style={{ color: "#0F172A", fontSize: 10, fontWeight: 600 }}>
          {train.next_station || "—"}
        </span>
        {train.distance_to_next_km > 0 && (
          <span style={{ color: "#6B7280", fontSize: 9, marginLeft: "auto" }}>
            {train.distance_to_next_km.toFixed(1)} km
          </span>
        )}
      </div>

      {/* ETA */}
      {eta !== null && (
        <div className="flex items-center gap-1.5" style={{ marginBottom: 5 }}>
          <Timer className="w-3 h-3" style={{ color: "#0891B2", flexShrink: 0 }} />
          <span style={{ color: "#6B7280", fontSize: 10 }}>ETA:</span>
          <span className="font-mono-custom" style={{ color: "#0891B2", fontSize: 10, fontWeight: 600 }}>
            {eta < 1 ? "< 1 min" : `${eta} min`}
          </span>
        </div>
      )}

      {/* Segment */}
      <div className="flex items-center gap-1.5" style={{ marginBottom: 5 }}>
        <span style={{ color: "#6B7280", fontSize: 10 }}>Segment:</span>
        <span className="font-mono-custom" style={{ color: "#6B7280", fontSize: 10 }}>
          {train.current_segment || "—"}
        </span>
      </div>

      {/* Signal & Weather row */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1">
          <span style={{
            width: 7, height: 7, borderRadius: "50%", display: "inline-block",
            background: train.signal === "GREEN" ? "#059669" : train.signal === "YELLOW" ? "#D97706" : "#DC2626",
            boxShadow: `0 0 4px ${train.signal === "GREEN" ? "#059669" : train.signal === "YELLOW" ? "#D97706" : "#DC2626"}`,
          }} />
          <span style={{ color: "#6B7280", fontSize: 9 }}>{train.signal}</span>
        </div>
        {train.weather !== "CLEAR" && (
          <span style={{ color: "#D97706", fontSize: 9, background: "rgba(217,119,6,0.1)", padding: "1px 5px", borderRadius: 3 }}>
            {train.weather}
          </span>
        )}
        {train.on_loop_line && (
          <span style={{ color: "#7C3AED", fontSize: 9, background: "rgba(124,58,237,0.1)", padding: "1px 5px", borderRadius: 3 }}>
            LOOP
          </span>
        )}
      </div>

      {/* Platform */}
      {train.assigned_platform && (
        <div style={{ marginTop: 5, color: "#6B7280", fontSize: 10 }}>
          Platform: <span className="font-mono-custom" style={{ color: "#0F172A" }}>#{train.assigned_platform}</span>
          {train.current_station && (
            <span style={{ color: "#6B7280" }}> @ {train.current_station}</span>
          )}
        </div>
      )}
    </div>
  );
}

export default function LeftControlPanel({
  collapsed, onToggleCollapse, trains, tracks,
  selectedTrain, onSelectTrain,
  simSpeed, onSpeedChange,
  simStartTime, onStartTimeChange,
  isPaused, onPauseResume,
  showTrackLabels, onToggleTrackLabels,
  showTrainNames, onToggleTrainNames,
  showAgentDecisions, onToggleAgentDecisions,
}: LeftControlPanelProps) {
  const [trainListExpanded, setTrainListExpanded] = useState(true);
  const [showScenarioPanel, setShowScenarioPanel] = useState(false);
  const [updatingTrain, setUpdatingTrain] = useState<string | null>(null);
  const sortedTrains = [...trains].sort((a, b) => a.train_id.localeCompare(b.train_id));
  const selectedTrainData = selectedTrain ? trains.find(t => t.train_id === selectedTrain) : null;
  const speedPercent = Math.min(100, (simSpeed / 50) * 100);

  const updateTrainSpeed = async (train: TrainState, change: number) => {
    const speed_kmh = Math.max(0, Math.min(train.max_speed_kmh + change, 300));
    if (speed_kmh === train.max_speed_kmh) return;

    setUpdatingTrain(`${train.train_id}-speed`);
    try {
      const response = await fetch(`/api/v1/trains/${encodeURIComponent(train.train_id)}/speed`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ speed_kmh }),
      });
      if (!response.ok) throw new Error("Unable to update train speed");
    } catch {
      // The next dashboard refresh will retain the last confirmed train state.
    } finally {
      setUpdatingTrain(null);
    }
  };

  const updateTrainStatus = async (train: TrainState, status: string) => {
    if (status === train.status) return;

    setUpdatingTrain(`${train.train_id}-status`);
    try {
      const response = await fetch(`/api/v1/trains/${encodeURIComponent(train.train_id)}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!response.ok) throw new Error("Unable to update train status");
    } catch {
      // The next dashboard refresh will retain the last confirmed train state.
    } finally {
      setUpdatingTrain(null);
    }
  };

  if (collapsed) {
    return (
      <div className="flex flex-col items-center py-3 gap-4 shrink-0"
        style={{ width: 48, borderRight: "1px solid #E2E5EB", backgroundColor: "#F7F8FA" }}>
        <button onClick={onToggleCollapse} className="p-1.5 rounded-md hover:bg-black/5 transition-colors">
          <PanelLeft className="w-4 h-4" style={{ color: "#6B7280" }} />
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col shrink-0 overflow-y-auto"
      style={{ width: 280, borderRight: "1px solid #E2E5EB", backgroundColor: "#F7F8FA" }}>

      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: "1px solid #E2E5EB" }}>
        <span className="font-display text-sm font-semibold" style={{ color: "#0F172A" }}>Controls</span>
        <button onClick={onToggleCollapse} className="p-1.5 rounded-md hover:bg-black/5 transition-colors">
          <PanelLeft className="w-4 h-4" style={{ color: "#6B7280" }} />
        </button>
      </div>

      <div className="p-4 space-y-4">

        {/* ── Sim Controls ── */}
        <div className="panel-card space-y-3">
          <h3 className="font-display text-xs font-semibold uppercase tracking-wider" style={{ color: "#6B7280" }}>Simulation</h3>
          <button onClick={onPauseResume}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-medium transition-all"
            style={{ backgroundColor: "#FFFFFF", border: "1px solid #0891B2", color: "#0891B2" }}>
            {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            {isPaused ? "Resume Engine" : "Pause Engine"}
          </button>
        </div>

        {/* ── What-if Scenario ── */}
        <div className="panel-card space-y-2">
          <h3 className="font-display text-xs font-semibold uppercase tracking-wider" style={{ color: "#6B7280" }}>What-if Analysis</h3>
          <button type="button" onClick={() => setShowScenarioPanel(true)}
            className="w-full py-2 px-3 rounded-md text-xs font-medium transition-all"
            style={{ backgroundColor: "#FFFFFF", border: "1px solid #7C3AED", color: "#7C3AED" }}>
            Open Scenario Panel
          </button>
        </div>

        {/* ── Time Frame ── */}
        <div className="panel-card space-y-3">
          <h3 className="font-display text-xs font-semibold uppercase tracking-wider" style={{ color: "#6B7280" }}>Time Frame</h3>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs" style={{ color: "#6B7280" }}>Start Time</span>
              <Clock className="w-3 h-3" style={{ color: "#6B7280" }} />
            </div>
            <input type="time" value={simStartTime} onChange={e => onStartTimeChange(e.target.value)}
              className="w-full text-xs px-2 py-1.5 rounded-md font-mono-custom"
              style={{ backgroundColor: "#FFFFFF", border: "1px solid #E2E5EB", color: "#0F172A", outline: "none" }} />
            <p className="text-[10px]" style={{ color: "#4B5563" }}>Jump sim clock to this time</p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs" style={{ color: "#6B7280" }}>Speed</span>
              <span className="font-mono-custom text-xs font-semibold px-1.5 py-0.5 rounded"
                style={{ backgroundColor: "#FFFFFF", color: simSpeed >= 20 ? "#D97706" : simSpeed >= 10 ? "#DB2777" : "#0891B2" }}>
                {simSpeed < 1 ? `${simSpeed.toFixed(1)}×` : `${Math.round(simSpeed)}×`}
                {simSpeed >= 20 && " 🚀"}
              </span>
            </div>
            <input type="range" min={0.1} max={50} step={0.1} value={simSpeed}
              onChange={e => onSpeedChange(parseFloat(e.target.value))}
              className="w-full h-1 rounded-full appearance-none cursor-pointer"
              style={{ background: `linear-gradient(to right, #0891B2 0%, #0891B2 ${speedPercent}%, #E2E5EB ${speedPercent}%, #E2E5EB 100%)` }} />
            <div className="flex justify-between text-[9px]" style={{ color: "#9CA3AF" }}>
              <span>0.1×</span><span>Slow</span><span>Normal</span><span>Fast</span><span>50×</span>
            </div>
            <div className="grid grid-cols-6 gap-1">
              {SPEED_PRESETS.map(preset => {
                const isActive = Math.abs(simSpeed - preset) < 0.1;
                return (
                  <button key={preset} onClick={() => onSpeedChange(preset)}
                    className="py-0.5 text-[10px] rounded font-mono-custom font-semibold transition-all"
                    style={{
                      backgroundColor: isActive ? "rgba(8,145,178,0.15)" : "#FFFFFF",
                      border: `1px solid ${isActive ? "#0891B2" : "#E2E5EB"}`,
                      color: isActive ? "#0891B2" : "#6B7280",
                    }}>
                    {preset}×
                  </button>
                );
              })}
            </div>
            {simSpeed >= 20 && (
              <p className="text-[10px] px-1.5 py-1 rounded" style={{ backgroundColor: "rgba(217,119,6,0.08)", color: "#D97706" }}>
                ⚡ Ultra-fast mode active
              </p>
            )}
          </div>
        </div>

        {/* ── View Toggles ── */}
        <div className="panel-card space-y-2">
          <h3 className="font-display text-xs font-semibold uppercase tracking-wider" style={{ color: "#6B7280" }}>View Options</h3>
          {[
            { label: "Track Labels",    value: showTrackLabels,    onChange: onToggleTrackLabels },
            { label: "Train Names",     value: showTrainNames,     onChange: onToggleTrainNames },
            { label: "Agent Decisions", value: showAgentDecisions, onChange: onToggleAgentDecisions },
          ].map(toggle => (
            <label key={toggle.label} className="flex items-center justify-between cursor-pointer py-1">
              <span className="text-xs" style={{ color: "#0F172A" }}>{toggle.label}</span>
              <div className="w-8 h-4 rounded-full relative transition-colors"
                style={{ backgroundColor: toggle.value ? "#0891B2" : "#E2E5EB" }}
                onClick={toggle.onChange}>
                <div className="absolute top-0.5 w-3 h-3 rounded-full bg-white transition-transform"
                  style={{ transform: toggle.value ? "translateX(16px)" : "translateX(2px)" }} />
              </div>
            </label>
          ))}
        </div>

        {/* ── Selected Train Detail ── */}
        {selectedTrainData && (
          <div className="panel-card space-y-1">
            <h3 className="font-display text-xs font-semibold uppercase tracking-wider" style={{ color: "#6B7280" }}>
              Selected Train
            </h3>
            <TrainDetailCard train={selectedTrainData} />
          </div>
        )}

        {/* ── Active Trains List ── */}
        <div className="panel-card space-y-2">
          <button
            className="w-full flex items-center justify-between"
            onClick={() => setTrainListExpanded(p => !p)}>
            <h3 className="font-display text-xs font-semibold uppercase tracking-wider" style={{ color: "#6B7280" }}>
              Active Trains ({sortedTrains.length})
            </h3>
            {trainListExpanded
              ? <ChevronDown className="w-3.5 h-3.5" style={{ color: "#6B7280" }} />
              : <ChevronRight className="w-3.5 h-3.5" style={{ color: "#6B7280" }} />}
          </button>

          {trainListExpanded && (
            <div className="space-y-1 max-h-64 overflow-y-auto">
              {sortedTrains.map(train => (
                <div key={train.train_id}
                  className="w-full text-left px-2 py-2 rounded-md transition-colors"
                  style={{
                    backgroundColor: selectedTrain === train.train_id ? "#FFFFFF" : "transparent",
                    border: selectedTrain === train.train_id ? "1px solid #E2E5EB" : "1px solid transparent",
                  }}>
                  <button type="button"
                    onClick={() => onSelectTrain(selectedTrain === train.train_id ? null : train.train_id)}
                    className="w-full flex items-center gap-2 mb-1 text-left">
                    <div className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: train.color, boxShadow: `0 0 4px ${train.color}` }} />
                    <span className="font-mono-custom text-xs font-medium" style={{ color: "#0F172A", flex: 1 }}>
                      {train.train_id}
                    </span>
                    <StatusBadge status={train.status} delay={train.delay_minutes} />
                  </button>

                  {/* Speed + delay row */}
                  <div className="flex items-center gap-2 ml-4">
                    <span style={{ color: "#6B7280", fontSize: 10 }}>
                      {train.current_speed_kmh} km/h
                    </span>
                    {/* delay indicator icon */}
                    {train.delay_minutes > 2 && (
                      <span className="flex items-center gap-0.5" style={{ color: "#D97706", fontSize: 10 }}>
                        <TrendingUp className="w-2.5 h-2.5" />
                        +{train.delay_minutes.toFixed(0)}m
                      </span>
                    )}
                    {train.delay_minutes < -1 && (
                      <span className="flex items-center gap-0.5" style={{ color: "#059669", fontSize: 10 }}>
                        <TrendingDown className="w-2.5 h-2.5" />
                        {train.delay_minutes.toFixed(0)}m
                      </span>
                    )}
                    {Math.abs(train.delay_minutes) <= 1 && (
                      <span className="flex items-center gap-0.5" style={{ color: "#059669", fontSize: 10 }}>
                        <Minus className="w-2.5 h-2.5" />
                        On time
                      </span>
                    )}
                  </div>

                  {/* Progress bar */}
                  {train.position && (
                    <div className="ml-4 mt-1">
                      <div style={{ height: 2, background: "#E2E5EB", borderRadius: 1, overflow: "hidden" }}>
                        <div style={{
                          height: "100%",
                          width: `${train.position.progress_percent ?? 0}%`,
                          background: train.color,
                          borderRadius: 1,
                          transition: "width 0.5s ease",
                        }} />
                      </div>
                    </div>
                  )}

                  {/* Train controls */}
                  <div className="flex items-center gap-2 ml-4 mt-2" onClick={event => event.stopPropagation()}>
                    <div className="flex items-center rounded-md overflow-hidden" style={{ border: "1px solid #E2E5EB", background: "#FFFFFF" }}>
                      <button type="button"
                        aria-label={`Decrease ${train.train_id} maximum speed`}
                        disabled={updatingTrain !== null || train.max_speed_kmh <= 0}
                        onClick={() => void updateTrainSpeed(train, -10)}
                        className="px-1.5 py-1 text-xs font-semibold disabled:opacity-50"
                        style={{ color: "#0891B2", borderRight: "1px solid #E2E5EB" }}>
                        −
                      </button>
                      <span className="font-mono-custom" style={{ minWidth: 42, textAlign: "center", color: "#0F172A", fontSize: 10 }}>
                        {train.max_speed_kmh}
                      </span>
                      <button type="button"
                        aria-label={`Increase ${train.train_id} maximum speed`}
                        disabled={updatingTrain !== null || train.max_speed_kmh >= 300}
                        onClick={() => void updateTrainSpeed(train, 10)}
                        className="px-1.5 py-1 text-xs font-semibold disabled:opacity-50"
                        style={{ color: "#0891B2", borderLeft: "1px solid #E2E5EB" }}>
                        +
                      </button>
                    </div>
                    <span style={{ color: "#6B7280", fontSize: 9 }}>max km/h</span>
                    <select
                      aria-label={`${train.train_id} status`}
                      value={train.status}
                      disabled={updatingTrain !== null}
                      onChange={event => void updateTrainStatus(train, event.target.value)}
                      className="ml-auto rounded-md px-1.5 py-1 text-[10px] font-mono-custom disabled:opacity-50"
                      style={{ background: "#FFFFFF", border: "1px solid #E2E5EB", color: "#0F172A", outline: "none" }}>
                      {["RUNNING", "WAITING", "BRAKING", "STOPPED", "REROUTING", "ARRIVED"].map(status => (
                        <option key={status} value={status}>{status}</option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>
      {showScenarioPanel && (
        <ScenarioPanel tracks={tracks} onClose={() => setShowScenarioPanel(false)} />
      )}
    </div>
  );
}
