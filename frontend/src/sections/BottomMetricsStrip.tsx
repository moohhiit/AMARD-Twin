import { Activity, Sparkles, AlertTriangle, Info, XCircle, X, History, ChevronRight } from "lucide-react";
import { useRef, useEffect, useState } from "react";
import type { AgentDecision, AlertEvent, MaintenanceAlert, PredictedConflict, TrainState } from "../App";
import StationTimeline from "./StationTimeline";

interface BottomMetricsStripProps {
  telemetry:        string[];
  agentDecisions:   AgentDecision[];
  alerts:           AlertEvent[];
  onClearAlerts:    () => void;
  maintenanceAlerts: MaintenanceAlert[];
  maintenanceLoading: boolean;
  predictedConflicts: PredictedConflict[];
  predictionsLoading: boolean;
  // NEW
  selectedTrain?:   TrainState | null;
  stationNames?:    Record<string, string>;
  simTime?:         string;
}

type Tab = "telemetry" | "agents" | "alerts" | "maintenance" | "predicted" | "timeline";

function LoadingState({ label }: { label: string }) {
  return (
    <div className="h-full flex items-center gap-2 px-4 text-xs" style={{ color: "#9CA3AF" }}>
      <div className="w-3 h-3 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: "#E2E5EB", borderTopColor: "#6B7280" }} />
      {label}
    </div>
  );
}

export default function BottomMetricsStrip({
  telemetry, agentDecisions, alerts, onClearAlerts,
  maintenanceAlerts, maintenanceLoading,
  predictedConflicts, predictionsLoading,
  selectedTrain, stationNames = {}, simTime = "00:00",
}: BottomMetricsStripProps) {
  const [activeTab, setActiveTab] = useState<Tab>("telemetry");
  const telemetryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeTab === "telemetry" && telemetryRef.current) {
      telemetryRef.current.scrollTop = telemetryRef.current.scrollHeight;
    }
  }, [telemetry, activeTab]);

  // Auto-switch to timeline when a train is selected
  useEffect(() => {
    if (selectedTrain) setActiveTab("timeline");
  }, [selectedTrain?.train_id]);

  const criticalCount = alerts.filter(a => a.severity === "CRITICAL").length;
  const warnCount     = alerts.filter(a => a.severity === "WARNING").length;

  const severityColor = (s: string) =>
    s === "CRITICAL" ? "#DC2626" : s === "WARNING" ? "#D97706" : "#0891B2";

  const severityIcon = (s: string) =>
    s === "CRITICAL" ? <XCircle className="w-3 h-3" />
    : s === "WARNING" ? <AlertTriangle className="w-3 h-3" />
    : <Info className="w-3 h-3" />;

  const TABS: { id: Tab; label: string; badge?: number; color?: string }[] = [
    { id: "telemetry", label: "Live Telemetry" },
    { id: "agents",    label: "AI Agents",  badge: agentDecisions.length > 0 ? agentDecisions.length : undefined },
    { id: "alerts",    label: "Alerts",     badge: criticalCount || warnCount || undefined, color: criticalCount > 0 ? "#DC2626" : "#D97706" },
    { id: "maintenance", label: "Maintenance", badge: maintenanceAlerts.length || undefined, color: "#D97706" },
    { id: "predicted", label: "Predicted",  badge: predictedConflicts.length || undefined, color: predictedConflicts.some(c => c.risk_level === "HIGH") ? "#DC2626" : "#D97706" },
    { id: "timeline",  label: "Timeline",   badge: selectedTrain ? 1 : undefined, color: selectedTrain?.color },
  ];

  return (
    <div className="flex flex-col shrink-0" style={{ height: 220, borderTop: "1px solid #E2E5EB" }}>

      {/* Tab Bar */}
      <div className="flex items-center shrink-0" style={{ borderBottom: "1px solid #E2E5EB", backgroundColor: "#F7F8FA" }}>
        {TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium transition-colors"
            style={{
              color: activeTab === tab.id ? "#0F172A" : "#6B7280",
              borderBottom: `2px solid ${activeTab === tab.id ? "#0891B2" : "transparent"}`,
              fontFamily: "Inter, sans-serif",
              position: "relative",
            }}>
            {tab.id === "telemetry" && <Activity className="w-3.5 h-3.5" style={{ color: activeTab === tab.id ? "#059669" : "#6B7280" }} />}
            {tab.id === "agents"    && <Sparkles  className="w-3.5 h-3.5" style={{ color: activeTab === tab.id ? "#DB2777" : "#6B7280" }} />}
            {tab.id === "alerts"    && <AlertTriangle className="w-3.5 h-3.5" style={{ color: activeTab === tab.id ? "#D97706" : "#6B7280" }} />}
            {tab.id === "maintenance" && <AlertTriangle className="w-3.5 h-3.5" style={{ color: activeTab === tab.id ? "#D97706" : "#6B7280" }} />}
            {tab.id === "predicted" && <AlertTriangle className="w-3.5 h-3.5" style={{ color: activeTab === tab.id ? (tab.color ?? "#D97706") : "#6B7280" }} />}
            {tab.id === "timeline"  && <History   className="w-3.5 h-3.5" style={{ color: activeTab === tab.id ? (selectedTrain?.color ?? "#7C3AED") : "#6B7280" }} />}
            {tab.label}
            {tab.badge !== undefined && (
              <span style={{
                fontSize: 9, fontWeight: 700, padding: "1px 4px", borderRadius: 3, lineHeight: 1.4,
                background: tab.color ? `${tab.color}20` : "rgba(107,114,128,0.2)",
                color: tab.color ?? "#6B7280",
                border: `1px solid ${tab.color ? `${tab.color}40` : "#9CA3AF"}`,
              }}>
                {tab.id === "timeline" && selectedTrain ? selectedTrain.train_id : tab.badge}
              </span>
            )}
          </button>
        ))}

        {/* Clear alerts button — only on alerts tab */}
        {activeTab === "alerts" && alerts.length > 0 && (
          <button onClick={onClearAlerts}
            className="ml-auto flex items-center gap-1 text-[10px] px-3 py-1.5 rounded transition-colors hover:bg-black/5"
            style={{ color: "#9CA3AF", marginRight: 8 }}>
            <X className="w-3 h-3" />Clear
          </button>
        )}
      </div>

      {/* Panel content */}
      <div className="flex-1 overflow-hidden">

        {/* ── TELEMETRY ── */}
        {activeTab === "telemetry" && (
          <div ref={telemetryRef} className="h-full overflow-y-auto px-4 py-2 space-y-0.5">
            {telemetry.length === 0 && (
              <span className="text-xs" style={{ color: "#9CA3AF" }}>Waiting for train updates...</span>
            )}
            {telemetry.map((line, i) => (
              <div key={i} className="font-mono-custom text-[10px] leading-4" style={{
                color: line.includes("SLOW") || line.includes("⚠") ? "#D97706"
                  : line.includes("ARRIVED") ? "#059669"
                  : line.includes("[SCHED]") ? "#0891B2"
                  : line.includes("[SIGNAL]") ? "#DB2777"
                  : "#6B7280",
              }}>
                {line}
              </div>
            ))}
          </div>
        )}

        {/* ── AI AGENTS ── */}
        {activeTab === "agents" && (
          <div className="h-full overflow-y-auto px-4 py-2 space-y-2">
            {agentDecisions.length === 0 && (
              <span className="text-xs" style={{ color: "#9CA3AF" }}>No agent decisions yet...</span>
            )}
            {agentDecisions.slice(-10).reverse().map((d, i) => (
              <div key={i} className="pl-3 py-1.5" style={{
                borderLeft: `2px solid ${d.agent_type === "REROUTING" ? "#DB2777" : d.agent_type === "MASTER" ? "#7C3AED" : "#0891B2"}`,
                animation: "slideInRight 0.3s cubic-bezier(0.34,1.56,0.64,1)",
              }}>
                <div className="flex items-center gap-1.5 mb-0.5">
                  <span style={{
                    color: d.agent_type === "REROUTING" ? "#DB2777" : d.agent_type === "MASTER" ? "#7C3AED" : "#0891B2",
                    fontSize: 9, fontWeight: 700, textTransform: "uppercase",
                    fontFamily: "JetBrains Mono, monospace", letterSpacing: "0.5px",
                  }}>
                    {d.agent_type === "REROUTING" ? "Rerouting Agent" : d.agent_type === "MASTER" ? "Master Agent" : "Platform Agent"}
                  </span>
                  <ChevronRight className="w-2.5 h-2.5" style={{ color: "#9CA3AF" }} />
                  <span style={{ color: "#9CA3AF", fontSize: 9 }}>{new Date(d.timestamp).toLocaleTimeString()}</span>
                </div>
                <div style={{ color: "#0F172A", fontSize: 10, fontFamily: "JetBrains Mono, monospace" }}>
                  Train {d.train_id}: {d.decision}
                </div>
                <div style={{ color: "#6B7280", fontSize: 9 }}>{d.reason}</div>
              </div>
            ))}
          </div>
        )}

        {/* ── ALERTS ── */}
        {activeTab === "alerts" && (
          <div className="h-full overflow-y-auto px-4 py-2 space-y-2">
            {alerts.length === 0 && (
              <span className="text-xs" style={{ color: "#9CA3AF" }}>No active alerts...</span>
            )}
            {alerts.slice(-15).reverse().map(alert => (
              <div key={alert.id} className="pl-3 py-1.5" style={{ borderLeft: `2px solid ${severityColor(alert.severity)}` }}>
                <div className="flex items-center gap-1.5 mb-0.5">
                  <span style={{ color: severityColor(alert.severity) }}>{severityIcon(alert.severity)}</span>
                  <span style={{ color: severityColor(alert.severity), fontSize: 9, fontWeight: 700, textTransform: "uppercase", fontFamily: "JetBrains Mono, monospace", letterSpacing: "0.5px" }}>
                    {alert.severity}
                  </span>
                  <span style={{ color: "#9CA3AF", fontSize: 9 }}>{new Date(alert.timestamp).toLocaleTimeString()}</span>
                </div>
                <div style={{ color: "#0F172A", fontSize: 10, fontWeight: 500 }}>{alert.message}</div>
                <div style={{ color: "#6B7280", fontSize: 9 }}>{alert.detail}</div>
              </div>
            ))}
          </div>
        )}

        {/* ── MAINTENANCE ── */}
        {activeTab === "maintenance" && (
          <div className="h-full overflow-y-auto px-4 py-2 space-y-2">
            {maintenanceLoading ? (
              <LoadingState label="Loading maintenance alerts..." />
            ) : maintenanceAlerts.length === 0 ? (
              <span className="text-xs" style={{ color: "#9CA3AF" }}>No maintenance alerts...</span>
            ) : maintenanceAlerts.slice(-15).reverse().map((alert, i) => (
              <div key={`${alert.train_id}-${i}`} className="pl-3 py-1.5" style={{ borderLeft: "2px solid #D97706" }}>
                <div className="flex items-center gap-1.5 mb-0.5">
                  <span style={{ color: "#D97706" }}><AlertTriangle className="w-3 h-3" /></span>
                  <span style={{ color: "#D97706", fontSize: 9, fontWeight: 700, textTransform: "uppercase", fontFamily: "JetBrains Mono, monospace", letterSpacing: "0.5px" }}>
                    {alert.wear_level} wear
                  </span>
                </div>
                <div style={{ color: "#0F172A", fontSize: 10, fontWeight: 500 }}>Train {alert.train_id}</div>
                <div style={{ color: "#6B7280", fontSize: 9 }}>{alert.message}</div>
              </div>
            ))}
          </div>
        )}

        {/* ── PREDICTED CONFLICTS ── */}
        {activeTab === "predicted" && (
          <div className="h-full overflow-y-auto px-4 py-2 space-y-2">
            {predictionsLoading ? (
              <LoadingState label="Loading predicted conflicts..." />
            ) : predictedConflicts.length === 0 ? (
              <span className="text-xs" style={{ color: "#9CA3AF" }}>No conflicts predicted right now</span>
            ) : predictedConflicts.slice(-15).reverse().map((conflict, i) => {
              const color = conflict.risk_level === "HIGH" ? "#DC2626" : "#D97706";
              return (
                <div key={`${conflict.segment_id}-${i}`} className="pl-3 py-1.5" style={{ borderLeft: `2px solid ${color}` }}>
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span style={{ color }}><AlertTriangle className="w-3 h-3" /></span>
                    <span style={{ color, fontSize: 9, fontWeight: 700, textTransform: "uppercase", fontFamily: "JetBrains Mono, monospace", letterSpacing: "0.5px" }}>
                      {conflict.risk_level}
                    </span>
                    <span style={{ color: "#9CA3AF", fontSize: 9 }}>ETA {conflict.eta_minutes}m</span>
                  </div>
                  <div style={{ color: "#0F172A", fontSize: 10, fontWeight: 500 }}>Conflict predicted on {conflict.segment_id}</div>
                  <div style={{ color: "#6B7280", fontSize: 9 }}>Trains: {conflict.train_ids.join(", ")}</div>
                </div>
              );
            })}
          </div>
        )}

        {/* ── STATION TIMELINE ── */}
        {activeTab === "timeline" && (
          <div className="h-full overflow-hidden">
            <StationTimeline
              train={selectedTrain ?? null}
              stationNames={stationNames}
              simTime={simTime}
            />
          </div>
        )}
      </div>
    </div>
  );
}
