import { useState, useEffect } from "react";
import { Train, Clock } from "lucide-react";

interface HeaderProps {
  connected: boolean;
  simTime?: string;
  simSpeed?: number;
}

export default function Header({ connected, simTime, simSpeed = 1 }: HeaderProps) {
  const [wallTime, setWallTime] = useState(new Date());
  const [tick, setTick] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setWallTime(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const t = setInterval(() => setTick(p => !p), 1000);
    return () => clearInterval(t);
  }, []);

  return (
    <header
      className="flex items-center justify-between px-5 h-14 shrink-0 z-50"
      style={{ backgroundColor: "#FFFFFF", borderBottom: "1px solid #E2E5EB", boxShadow: "0 1px 2px rgba(15,23,42,0.04)" }}
    >
      {/* Logo */}
      <div className="flex items-center gap-3">
        <Train className="w-5 h-5" style={{ color: "#0891B2" }} />
        <h1 className="font-display text-lg font-semibold tracking-tight" style={{ color: "#0F172A", letterSpacing: "-0.5px" }}>
          Railway Control Center
        </h1>
      </div>

      {/* Right side */}
      <div className="flex items-center gap-5">

        {/* Connection */}
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full" style={{
            backgroundColor: connected ? "#059669" : "#DC2626",
            boxShadow: connected ? "0 0 6px 1px rgba(5,150,105,0.4)" : "0 0 6px 1px rgba(220,38,38,0.4)",
            animation: "glowPulse 2s ease-in-out infinite",
          }} />
          <span style={{ color: "#6B7280", fontFamily: "Inter, sans-serif", fontSize: "11px", letterSpacing: "0.5px" }}>
            {connected ? "System Online" : "Disconnected"}
          </span>
        </div>

        <div style={{ width: 1, height: 24, backgroundColor: "#E2E5EB" }} />

        {/* Railway Clock */}
        <div className="flex items-center gap-2">
          <Clock className="w-3.5 h-3.5" style={{ color: "#0891B2" }} />
          <div style={{ lineHeight: 1 }}>
            <div style={{ color: "#6B7280", fontSize: "9px", letterSpacing: "0.8px", textTransform: "uppercase", fontFamily: "Inter, sans-serif", marginBottom: 2 }}>
              Railway Time
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-mono-custom" style={{
                color: "#0E7490", fontSize: "16px", fontWeight: 700, letterSpacing: "2px",
              }}>
                {simTime ?? "--:--"}
              </span>
              {/* blinking tick dot */}
              <span style={{
                width: 5, height: 5, borderRadius: "50%",
                backgroundColor: tick ? "#0891B2" : "transparent",
                border: "1px solid rgba(8,145,178,0.5)",
                transition: "background-color 0.2s",
                display: "inline-block",
              }} />
              {simSpeed !== 1 && (
                <span style={{
                  color: simSpeed >= 20 ? "#B45309" : "#BE185D",
                  fontSize: "10px", fontFamily: "Inter, sans-serif", fontWeight: 700,
                  background: simSpeed >= 20 ? "rgba(217,119,6,0.1)" : "rgba(219,39,119,0.1)",
                  border: `1px solid ${simSpeed >= 20 ? "rgba(217,119,6,0.25)" : "rgba(219,39,119,0.25)"}`,
                  borderRadius: 4, padding: "1px 5px",
                }}>
                  {simSpeed < 1 ? `${simSpeed.toFixed(1)}×` : `${Math.round(simSpeed)}×`}
                </span>
              )}
            </div>
          </div>
        </div>

        <div style={{ width: 1, height: 24, backgroundColor: "#E2E5EB" }} />

        {/* Wall Clock */}
        <div style={{ lineHeight: 1 }}>
          <div style={{ color: "#6B7280", fontSize: "9px", letterSpacing: "0.8px", textTransform: "uppercase", fontFamily: "Inter, sans-serif", marginBottom: 2 }}>
            Local Time
          </div>
          <span className="font-mono-custom" style={{ color: "#4B5563", fontSize: "13px" }}>
            {wallTime.toLocaleTimeString("en-IN", { hour12: false })}
          </span>
        </div>
      </div>
    </header>
  );
}
