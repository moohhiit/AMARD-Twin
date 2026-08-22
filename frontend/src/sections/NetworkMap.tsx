import { useRef, useState, useCallback, useEffect, useMemo, memo } from "react";
import { ZoomIn, ZoomOut, Crosshair } from "lucide-react";
import type { PredictedConflict, TrainState, TrackDef } from "../App";

interface StationDef {
  name: string;
  lat: number;
  lng: number;
  platforms: number;
}

interface NetworkMapProps {
  stations: Record<string, StationDef>;
  tracks: TrackDef[];
  trains: Record<string, TrainState>;
  selectedTrain: string | null;
  onSelectTrain: (id: string | null) => void;
  layerMode?: string;
  showTrackLabels: boolean;
  showTrainNames: boolean;
  predictedConflicts: PredictedConflict[];
}

// Group A/B pairs so we can draw offset parallel lines (up line / down line)
function groupTrackPairs(tracks: TrackDef[]) {
  const pairs: Record<string, { a: TrackDef | null; b: TrackDef | null }> = {};
  for (const t of tracks) {
    const base = t.segment_id.replace(/-[AB]$/, "");
    if (!pairs[base]) pairs[base] = { a: null, b: null };
    if (t.segment_id.endsWith("-A")) pairs[base].a = t;
    else if (t.segment_id.endsWith("-B")) pairs[base].b = t;
    else pairs[base].a = t;
  }
  return pairs;
}

// Perpendicular offset vector for parallel tracks
function getOffset(x1: number, y1: number, x2: number, y2: number, d: number) {
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  return { nx: (-dy / len) * d, ny: (dx / len) * d };
}

// Sleeper / tie marks crossing a rail line at regular intervals — the classic
// cartographic symbol used to make a plain line read as "railway track".
function railTicks(x1: number, y1: number, x2: number, y2: number, spacing = 15, tickLen = 3) {
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  const px = -(dy / len), py = dx / len;
  const count = Math.max(2, Math.min(60, Math.floor(len / spacing)));
  const ticks: { x1: number; y1: number; x2: number; y2: number }[] = [];
  for (let i = 1; i < count; i++) {
    const frac = i / count;
    const cx = x1 + dx * frac, cy = y1 + dy * frac;
    ticks.push({ x1: cx - px * tickLen, y1: cy - py * tickLen, x2: cx + px * tickLen, y2: cy + py * tickLen });
  }
  return ticks;
}

function getPos(stations: Record<string, StationDef>, id: string) {
  const s = stations[id];
  return s ? { x: s.lng, y: s.lat } : { x: 0, y: 0 };
}

// ── TRACK COLOR LOGIC ─────────────────────────────────────────────────────────
// Priority: BLOCKED > CONGESTED > STORM > FOG > RAIN > OPEN
function getTrackColor(t: TrackDef, predictedRisk?: string): string {
  if (predictedRisk === "HIGH")   return "#DC2626";
  if (predictedRisk === "MEDIUM") return "#D97706";
  if (t.status === "BLOCKED")   return "#DC2626";
  if (t.status === "CONGESTED") return "#D97706";
  if (t.weather === "STORM")    return "#7C3AED";   // purple
  if (t.weather === "FOG")      return "#64748B";   // slate/grey
  if (t.weather === "RAIN")     return "#2563EB";   // blue
  return "#CBD2DE";
}

function getTrackGlow(t: TrackDef, predictedRisk?: string): string | undefined {
  if (predictedRisk === "HIGH")   return "url(#glowRed)";
  if (predictedRisk === "MEDIUM") return "url(#glowAmber)";
  if (t.status === "BLOCKED")   return "url(#glowRed)";
  if (t.status === "CONGESTED") return "url(#glowAmber)";
  if (t.weather === "STORM")    return "url(#glowPurple)";
  if (t.weather === "FOG")      return undefined;
  if (t.weather === "RAIN")     return "url(#glowBlue)";
  return undefined;
}

function getTrackWidth(t: TrackDef, predictedRisk?: string): number {
  if (predictedRisk === "HIGH" || predictedRisk === "MEDIUM") return 2.8;
  if (t.status === "BLOCKED" || t.status === "CONGESTED") return 2.8;
  if (t.weather === "STORM") return 2.5;
  if (t.weather === "RAIN" || t.weather === "FOG") return 2.2;
  return 1.8;
}

// Weather badge label + color
function weatherBadge(weather: string): { label: string; color: string; bg: string } | null {
  if (weather === "STORM") return { label: "⛈ STORM", color: "#7C3AED", bg: "rgba(124,58,237,0.15)" };
  if (weather === "FOG")   return { label: "🌫 FOG",   color: "#64748B", bg: "rgba(100,116,139,0.12)" };
  if (weather === "RAIN")  return { label: "🌧 RAIN",  color: "#2563EB", bg: "rgba(37,99,235,0.12)" };
  return null;
}

// Small top-down train glyph — engine body + nose + windows.
// Drawn pointing along +x; the caller rotates it to match heading.
function TrainGlyph({ color, size }: { color: string; size: number }) {
  const w = size, h = size * 0.62;
  return (
    <g>
      <rect x={-w / 2} y={-h / 2} width={w * 0.78} height={h} rx={h / 2.4}
        fill={color} stroke="#FFFFFF" strokeWidth={size > 16 ? 1.3 : 0.9} />
      <circle cx={w * 0.34} cy={0} r={h / 2.3} fill={color} stroke="#FFFFFF" strokeWidth={size > 16 ? 1.1 : 0.8} />
      <rect x={-w * 0.32} y={-h * 0.28} width={w * 0.2} height={h * 0.56} rx={1} fill="#FFFFFF" fillOpacity={0.85} />
      <rect x={-w * 0.06} y={-h * 0.28} width={w * 0.2} height={h * 0.56} rx={1} fill="#FFFFFF" fillOpacity={0.85} />
    </g>
  );
}

// ── RAILWAY SEGMENTS (double track, sleepers, weather badges) ──────────────────
// Memoized so the (relatively heavy) sleeper-tick geometry is only recomputed
// when the tracks / stations / selected route change — not on every train tick.
interface RailwaySegmentsProps {
  stations: Record<string, StationDef>;
  tracks: TrackDef[];
  showTrackLabels: boolean;
  selectedRouteColor?: string;
  selectedRoute?: string[];
  predictedConflicts: PredictedConflict[];
}
const RailwaySegments = memo(function RailwaySegments({
  stations, tracks, showTrackLabels, selectedRouteColor, selectedRoute, predictedConflicts,
}: RailwaySegmentsProps) {
  const trackPairs = groupTrackPairs(tracks);
  const predictedRiskBySegment = new Map(predictedConflicts.map(conflict => [conflict.segment_id, conflict.risk_level]));

  return (
    <>
      {Object.entries(trackPairs).map(([baseKey, pair]) => {
        const refTrack = pair.a ?? pair.b;
        if (!refTrack) return null;

        const f = getPos(stations, refTrack.from);
        const t = pair.a ? getPos(stations, pair.a.to) : getPos(stations, refTrack.to);
        const { nx, ny } = getOffset(f.x, f.y, t.x, t.y, 3.4);

        const isOnSelectedRoute =
          !!selectedRoute && selectedRoute.includes(refTrack.from) && selectedRoute.includes(refTrack.to);

        const midX = (f.x + t.x) / 2;
        const midY = (f.y + t.y) / 2;

        // Pick the "worse" track for badge display (A or B)
        const worseTrack = pair.a && (pair.a.weather !== "CLEAR" || pair.a.status !== "OPEN")
          ? pair.a
          : pair.b ?? pair.a!;
        const badge = weatherBadge(worseTrack?.weather ?? "");

        const renderRail = (track: TrackDef, ox: number, oy: number, baseOpacity: number) => {
          const predictedRisk = predictedRiskBySegment.get(track.segment_id);
          const color = predictedRisk ? getTrackColor(track, predictedRisk) : isOnSelectedRoute ? (selectedRouteColor ?? getTrackColor(track)) : getTrackColor(track);
          const width = predictedRisk ? getTrackWidth(track, predictedRisk) : isOnSelectedRoute ? 3.5 : getTrackWidth(track);
          const opacity = isOnSelectedRoute ? 0.55 : baseOpacity;
          const x1 = f.x + ox, y1 = f.y + oy, x2 = t.x + ox, y2 = t.y + oy;
          const ticks = railTicks(x1, y1, x2, y2);
          return (
            <g key={track.segment_id}>
              {/* sleepers — perpendicular ties crossing the rail, the "railway" symbol */}
              <g opacity={opacity * 0.8}>
                {ticks.map((tk, i) => (
                  <line key={i} x1={tk.x1} y1={tk.y1} x2={tk.x2} y2={tk.y2}
                    stroke="#94A3B8" strokeWidth={0.9} strokeLinecap="round" />
                ))}
              </g>
              {/* rail */}
              <line x1={x1} y1={y1} x2={x2} y2={y2}
                stroke={color} strokeWidth={width} strokeOpacity={opacity}
                filter={predictedRisk ? getTrackGlow(track, predictedRisk) : !isOnSelectedRoute ? getTrackGlow(track) : undefined}
                strokeLinecap="round" />
            </g>
          );
        };

        return (
          <g key={baseKey}>
            {/* Track A (Up) */}
            {pair.a && renderRail(pair.a, nx, ny, 1)}
            {/* Track B (Down) */}
            {pair.b && renderRail(pair.b, -nx, -ny, 0.7)}

            {/* Weather badge on segment midpoint */}
            {badge && !isOnSelectedRoute && (
              <g>
                <rect x={midX - 18} y={midY - 8} width={36} height={11} rx={3}
                  fill={badge.bg} stroke={badge.color} strokeWidth={0.5} strokeOpacity={0.6} />
                <text x={midX} y={midY + 1} textAnchor="middle" fill={badge.color}
                  fontSize="6.5" fontFamily="Inter, sans-serif" fontWeight={600}>
                  {badge.label}
                </text>
              </g>
            )}

            {/* Track label */}
            {showTrackLabels && (
              <text x={midX} y={midY - 10} textAnchor="middle" fill="#6B7280" fillOpacity="0.4"
                fontSize="7" fontFamily="JetBrains Mono, monospace"
                transform={`rotate(${Math.atan2(t.y - f.y, t.x - f.x) * 180 / Math.PI},${midX},${midY - 10})`}>
                {baseKey}
              </text>
            )}

            {/* Occupancy dot */}
            {((pair.a?.current_trains ?? 0) + (pair.b?.current_trains ?? 0)) > 0 && (
              <circle cx={midX} cy={midY + (badge ? 8 : 0)} r={3}
                fill={(pair.a?.congestion_level ?? 0) > 70 ? "#D97706" : "#059669"} fillOpacity={0.75} />
            )}
          </g>
        );
      })}
    </>
  );
});

export default function NetworkMap({
  stations, tracks, trains, selectedTrain, onSelectTrain,
  showTrackLabels, showTrainNames, predictedConflicts,
}: NetworkMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef({ x: 80, y: 50, zoom: 0.9 });
  const [transform, setTransform] = useState("translate(80px, 50px) scale(0.9)");
  const [isDragging, setIsDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0 });
  const [hoveredStation, setHoveredStation] = useState<string | null>(null);
  const [hoveredTrain, setHoveredTrain]     = useState<string | null>(null);

  const selectedTrainData = selectedTrain ? trains[selectedTrain] : null;

  const handleZoom = useCallback((delta: number, cx?: number, cy?: number) => {
    const v = viewRef.current;
    const newZoom = Math.max(0.4, Math.min(3.5, v.zoom + delta));
    if (cx !== undefined && cy !== undefined) {
      const rect = containerRef.current?.getBoundingClientRect();
      if (rect) {
        const mx = cx - rect.left, my = cy - rect.top;
        v.x = mx - (mx - v.x) * (newZoom / v.zoom);
        v.y = my - (my - v.y) * (newZoom / v.zoom);
      }
    }
    v.zoom = newZoom;
    setTransform(`translate(${v.x}px,${v.y}px) scale(${v.zoom})`);
  }, []);

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    handleZoom(e.deltaY > 0 ? -0.1 : 0.1, e.clientX, e.clientY);
  }, [handleZoom]);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "svg" || tag === "rect") {
      setIsDragging(true);
      dragStart.current = { x: e.clientX - viewRef.current.x, y: e.clientY - viewRef.current.y };
    }
  }, []);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDragging) return;
    viewRef.current.x = e.clientX - dragStart.current.x;
    viewRef.current.y = e.clientY - dragStart.current.y;
    setTransform(`translate(${viewRef.current.x}px,${viewRef.current.y}px) scale(${viewRef.current.zoom})`);
  }, [isDragging]);

  const handleMouseUp = useCallback(() => setIsDragging(false), []);

  const fitToNetwork = useCallback(() => {
    viewRef.current = { x: 80, y: 50, zoom: 0.9 };
    setTransform("translate(80px,50px) scale(0.9)");
  }, []);

  useEffect(() => { fitToNetwork(); }, [fitToNetwork]);

  const pos = (id: string) => getPos(stations, id);

  const isStation = (id: string) => stations[id]?.platforms > 0;

  // Which stations currently have a train sitting on their loop line (siding),
  // used to light up the loop-line siding drawn next to the platform.
  const loopActiveStations = useMemo(() => {
    const set = new Set<string>();
    Object.values(trains).forEach(tr => {
      if (tr.on_loop_line && (tr.current_station || tr.next_station)) {
        set.add(tr.current_station ?? tr.next_station);
      }
    });
    return set;
  }, [trains]);

  return (
    <div
      ref={containerRef}
      className="w-full h-full relative overflow-hidden"
      style={{
        backgroundColor: "#FFFFFF",
        backgroundImage: `linear-gradient(rgba(107,114,128,0.06) 1px,transparent 1px),linear-gradient(90deg,rgba(107,114,128,0.06) 1px,transparent 1px)`,
        backgroundSize: "40px 40px",
        cursor: isDragging ? "grabbing" : "grab",
      }}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      <svg
        className="w-full h-full"
        style={{ transform, transformOrigin: "0 0", transition: isDragging ? "none" : "transform 0.2s ease-out" }}
        viewBox="0 0 800 750"
      >
        <defs>
          <filter id="glowCyan"   x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
          <filter id="glowAmber"  x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
          <filter id="glowRed"    x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
          <filter id="glowPurple" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
          <filter id="glowBlue"   x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
          <filter id="glowPink"   x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        </defs>

        <rect x="0" y="0" width="800" height="750" fill="transparent" />

        {/* ── DOUBLE TRACKS, DRAWN AS RAILWAY (rails + sleepers) ── */}
        <RailwaySegments
          stations={stations}
          tracks={tracks}
          showTrackLabels={showTrackLabels}
          selectedRouteColor={selectedTrainData?.color}
          selectedRoute={selectedTrainData?.route}
          predictedConflicts={predictedConflicts}
        />

        {/* ── STATIONS (platforms) & JUNCTIONS ── */}
        {Object.keys(stations).map(id => {
          const p = pos(id);
          const isSt = isStation(id);
          const isHov = hoveredStation === id;
          const hasApproaching = Object.values(trains).some(
            t => t.next_station === id && t.distance_to_next_km < 50
          );
          const platformCount = stations[id]?.platforms ?? 0;
          const shownPlatforms = Math.min(platformCount, 6);
          const loopActive = loopActiveStations.has(id);

          return (
            <g key={id}
              onMouseEnter={() => setHoveredStation(id)}
              onMouseLeave={() => setHoveredStation(null)}
              style={{ cursor: "pointer" }}>

              {isSt ? (
                <g>
                  {/* approach / hover glow */}
                  {(isHov || hasApproaching) && (
                    // Keep the CSS pulse anchored to this rectangle rather than the SVG viewport.
                    <rect x={p.x - 27} y={p.y - 15} width={54} height={30} rx={7}
                      fill="none" stroke="#7C3AED" strokeWidth={2} filter="url(#glowPurple)"
                      style={{
                        animation: hasApproaching ? "stationPulse 1.5s ease-in-out infinite" : "none",
                        transformBox: "fill-box",
                        transformOrigin: "center",
                      }} />
                  )}

                  {/* loop line siding — diverges from and rejoins the main line at the station */}
                  <path
                    d={`M ${p.x - 22} ${p.y + 11} Q ${p.x} ${p.y + 21} ${p.x + 22} ${p.y + 11}`}
                    fill="none"
                    stroke={loopActive ? "#DB2777" : "#94A3B8"}
                    strokeWidth={loopActive ? 1.8 : 1.1}
                    strokeDasharray={loopActive ? undefined : "2.5 3"}
                    strokeOpacity={loopActive ? 0.9 : 0.6}
                    filter={loopActive ? "url(#glowPink)" : undefined}
                  />

                  {/* platform bed */}
                  <rect x={p.x - 20} y={p.y - 9} width={40} height={18} rx={4}
                    fill="#F4F0FF" stroke="#7C3AED" strokeWidth={1.4} />

                  {/* platform edge markers, one per platform (capped at 6) */}
                  {Array.from({ length: shownPlatforms }).map((_, i) => {
                    const tx = shownPlatforms === 1
                      ? p.x
                      : p.x - 15 + (i * 30) / (shownPlatforms - 1);
                    return (
                      <line key={i} x1={tx} y1={p.y - 8} x2={tx} y2={p.y + 8}
                        stroke="#7C3AED" strokeWidth={1.1} strokeOpacity={0.5} />
                    );
                  })}

                  <text x={p.x} y={p.y + 3} textAnchor="middle" fill="#4C1D95"
                    fontSize="7.5" fontFamily="JetBrains Mono, monospace" fontWeight={700}>
                    {id}
                  </text>
                </g>
              ) : (
                <rect x={p.x - 3.5} y={p.y - 3.5} width={7} height={7} fill="#7C3AED"
                  transform={`rotate(45 ${p.x} ${p.y})`} />
              )}

              <text x={p.x} y={p.y + (isSt ? 30 : 16)}
                textAnchor="middle" fill="#0F172A"
                fontSize={isSt ? "10" : "8"}
                fontFamily="JetBrains Mono, monospace" fontWeight={500}>
                {stations[id]?.name || id}
              </text>
              {isSt && (
                <text x={p.x} y={p.y + 42} textAnchor="middle" fill="#6B7280" fontSize="8" fontFamily="JetBrains Mono, monospace">
                  P:{platformCount}{platformCount > 6 ? ` (+${platformCount - 6})` : ""}
                </text>
              )}

              {/* Tooltip */}
              {isHov && isSt && (
                <g>
                  <rect x={p.x + 15} y={p.y - 35} width={150} height={68} rx={6}
                    fill="#FFFFFF" stroke="#E2E5EB" strokeWidth={1} />
                  <text x={p.x + 23} y={p.y - 20} fill="#0F172A" fontSize="9" fontFamily="JetBrains Mono, monospace" fontWeight={600}>
                    {stations[id]?.name}
                  </text>
                  <text x={p.x + 23} y={p.y - 8} fill="#6B7280" fontSize="8" fontFamily="JetBrains Mono, monospace">
                    Platforms: {stations[id]?.platforms}
                  </text>
                  <text x={p.x + 23} y={p.y + 4} fill="#6B7280" fontSize="8" fontFamily="JetBrains Mono, monospace">
                    Trains nearby: {Object.values(trains).filter(t => t.next_station === id).length}
                  </text>
                  <text x={p.x + 23} y={p.y + 16} fill={loopActive ? "#DB2777" : "#6B7280"} fontSize="8" fontFamily="JetBrains Mono, monospace">
                    Loop line: {loopActive ? "occupied" : "clear"}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* ── TRAIN MARKERS ── */}
        {Object.values(trains).map(train => {
          const isHov  = hoveredTrain === train.train_id;
          const isSel  = selectedTrain === train.train_id;
          const detail = isHov || isSel;
          const isRerouting = train.status === "REROUTING";
          const isDelayed   = train.delay_minutes > 2;
          const isEarly     = train.delay_minutes < -1;
          const progress    = train.position?.progress_percent ?? 0;

          const fromP = pos(train.position.from_node);
          const toP   = pos(train.position.to_node);
          const heading = (fromP.x === toP.x && fromP.y === toP.y)
            ? 0
            : Math.atan2(toP.y - fromP.y, toP.x - fromP.x) * 180 / Math.PI;

          return (
            <g key={train.train_id}
              style={{ transform: `translate(${train.position.lng}px,${train.position.lat}px)`, transition: "transform 300ms linear", cursor: "pointer" }}
              onMouseEnter={() => setHoveredTrain(train.train_id)}
              onMouseLeave={() => setHoveredTrain(null)}
              onClick={e => { e.stopPropagation(); onSelectTrain(isSel ? null : train.train_id); }}>

              {isRerouting && (
                <circle r={14} fill="none" stroke="#DB2777" strokeWidth={2}
                  style={{ animation: "reroutePulse 1.5s ease-out infinite" }} />
              )}
              {detail && (
                <circle r={18} fill="none" stroke={train.color} strokeWidth={2} strokeOpacity={0.35} />
              )}

              {/* Train glyph, oriented to direction of travel */}
              <g style={{ transform: `rotate(${heading}deg)`, transition: "transform 300ms linear" }}
                filter={detail ? "url(#glowCyan)" : undefined}>
                <TrainGlyph color={train.color} size={detail ? 22 : 13} />
              </g>

              {/* On-loop-line badge */}
              {train.on_loop_line && (
                <g transform={`translate(${detail ? -15 : -10},${detail ? -15 : -10})`}>
                  <circle r={5.5} fill="#DB2777" stroke="white" strokeWidth={1} />
                  <text textAnchor="middle" y={2.5} fontSize={6.5} fill="white" fontWeight={700} fontFamily="Inter, sans-serif">L</text>
                </g>
              )}

              {/* Delay ring */}
              {isDelayed && !detail && (
                <circle r={9} fill="none" stroke="#D97706" strokeWidth={1.5}
                  strokeOpacity={0.6} strokeDasharray="4 2" />
              )}
              {isEarly && !detail && (
                <circle r={9} fill="none" stroke="#059669" strokeWidth={1.5}
                  strokeOpacity={0.6} strokeDasharray="4 2" />
              )}

              {/* Train ID label */}
              {showTrainNames && (
                <text x={detail ? 0 : 10} y={detail ? -14 : -9}
                  textAnchor={detail ? "middle" : "start"}
                  fill={train.color}
                  fontSize={detail ? 11 : 8}
                  fontFamily="JetBrains Mono, monospace" fontWeight={600}>
                  {train.train_id}{detail && ` · ${train.current_speed_kmh}km/h`}
                </text>
              )}

              {/* Detail card */}
              {detail && (
                <g transform="translate(18, -65)">
                  <rect x={0} y={0} width={178} height={112} rx={8}
                    fill="#FFFFFF" stroke={train.color} strokeWidth={1} strokeOpacity={0.4}
                    style={{ filter: "drop-shadow(0 4px 16px rgba(15,23,42,0.3))" }} />
                  <rect x={0} y={0} width={178} height={20} rx={8} fill={train.color} fillOpacity={0.15} />
                  <text x={10} y={14} fill={train.color} fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight={700}>
                    {train.train_id} — {train.name}
                  </text>
                  <text x={10} y={31} fill="#0F172A" fontSize="9" fontFamily="JetBrains Mono, monospace">
                    Speed: {train.current_speed_kmh} km/h
                  </text>
                  <text x={10} y={44} fill="#0F172A" fontSize="9" fontFamily="JetBrains Mono, monospace">
                    Seg: {train.current_segment}{train.on_loop_line ? " (loop)" : ""}
                  </text>
                  <text x={10} y={57} fill="#0F172A" fontSize="9" fontFamily="JetBrains Mono, monospace">
                    Next: {train.next_station} ({train.distance_to_next_km.toFixed(1)} km)
                  </text>
                  <text x={10} y={70}
                    fill={isDelayed ? "#D97706" : isEarly ? "#059669" : "#059669"}
                    fontSize="9" fontFamily="JetBrains Mono, monospace">
                    {isDelayed ? `⚠ Delayed +${train.delay_minutes.toFixed(1)}m`
                      : isEarly  ? `✓ Early ${train.delay_minutes.toFixed(1)}m`
                      : "✓ On Time"}
                  </text>
                  <text x={10} y={83} fill="#6B7280" fontSize="8" fontFamily="JetBrains Mono, monospace">
                    Route {progress.toFixed(0)}%
                  </text>
                  <rect x={10} y={87} width={158} height={3} rx={1.5} fill="#E2E5EB" />
                  <rect x={10} y={87} width={158 * progress / 100} height={3} rx={1.5} fill={train.color} />
                  {/* Signal dot */}
                  <circle cx={162} cy={31} r={4}
                    fill={train.signal === "GREEN" ? "#059669" : train.signal === "YELLOW" ? "#D97706" : "#DC2626"} />
                  {/* Weather badge on card if train affected */}
                  {train.weather !== "CLEAR" && (
                    <text x={10} y={100} fill="#64748B" fontSize="8" fontFamily="Inter, sans-serif">
                      {train.weather === "STORM" ? "⛈ STORM" : train.weather === "FOG" ? "🌫 FOG" : "🌧 RAIN"}
                    </text>
                  )}
                </g>
              )}
            </g>
          );
        })}
      </svg>

      {/* Map Controls */}
      <div className="absolute bottom-4 right-4 flex flex-col gap-1.5 p-1.5 rounded-lg"
        style={{ backgroundColor: "#F7F8FA", border: "1px solid #E2E5EB" }}>
        <button onClick={() => handleZoom(0.2)} className="p-1.5 rounded-md hover:bg-black/5 transition-colors" title="Zoom In">
          <ZoomIn className="w-4 h-4" style={{ color: "#6B7280" }} />
        </button>
        <button onClick={() => handleZoom(-0.2)} className="p-1.5 rounded-md hover:bg-black/5 transition-colors" title="Zoom Out">
          <ZoomOut className="w-4 h-4" style={{ color: "#6B7280" }} />
        </button>
        <button onClick={fitToNetwork} className="p-1.5 rounded-md hover:bg-black/5 transition-colors" title="Fit to Network">
          <Crosshair className="w-4 h-4" style={{ color: "#6B7280" }} />
        </button>
      </div>

      {/* Legend */}
      <div className="absolute top-3 right-3 p-2.5 rounded-lg"
        style={{ backgroundColor: "rgba(255,255,255,0.97)", border: "1px solid #E2E5EB", fontFamily: "Inter, sans-serif", minWidth: 130 }}>
        <div style={{ color: "#6B7280", marginBottom: 6, fontSize: 8, letterSpacing: "0.5px", textTransform: "uppercase", fontWeight: 600 }}>
          Track Legend
        </div>

        {/* Track types */}
        {[
          { color: "#CBD2DE",  label: "Clear (Up track)" },
          { color: "#CBD2DE",  label: "Clear (Down track)", opacity: 0.6 },
          { color: "#D97706",  label: "Congested" },
          { color: "#DC2626",  label: "Blocked" },
        ].map(item => (
          <div key={item.label} className="flex items-center gap-2 mb-1">
            <div style={{ width: 18, height: 2.5, background: item.color, borderRadius: 1, opacity: item.opacity ?? 1, flexShrink: 0 }} />
            <span style={{ color: "#6B7280", fontSize: 9 }}>{item.label}</span>
          </div>
        ))}

        {/* Separator */}
        <div style={{ height: 1, background: "#E2E5EB", margin: "5px 0" }} />
        <div style={{ color: "#6B7280", marginBottom: 4, fontSize: 8, letterSpacing: "0.5px", textTransform: "uppercase", fontWeight: 600 }}>
          Weather
        </div>

        {[
          { color: "#2563EB", label: "🌧 Rain" },
          { color: "#64748B", label: "🌫 Fog" },
          { color: "#7C3AED", label: "⛈ Storm" },
        ].map(item => (
          <div key={item.label} className="flex items-center gap-2 mb-1">
            <div style={{ width: 18, height: 2.5, background: item.color, borderRadius: 1, flexShrink: 0 }} />
            <span style={{ color: "#6B7280", fontSize: 9 }}>{item.label}</span>
          </div>
        ))}

        {/* Separator */}
        <div style={{ height: 1, background: "#E2E5EB", margin: "5px 0" }} />
        <div style={{ color: "#6B7280", marginBottom: 4, fontSize: 8, letterSpacing: "0.5px", textTransform: "uppercase", fontWeight: 600 }}>
          Infrastructure
        </div>
        <div className="flex items-center gap-2 mb-1">
          <svg width={18} height={12}><rect x={2} y={2} width={14} height={8} rx={2} fill="#F4F0FF" stroke="#7C3AED" strokeWidth={1} /></svg>
          <span style={{ color: "#6B7280", fontSize: 9 }}>Platform</span>
        </div>
        <div className="flex items-center gap-2 mb-1">
          <svg width={18} height={12}><rect x={5} y={2} width={7} height={7} fill="#7C3AED" transform="rotate(45 8.5 5.5)" /></svg>
          <span style={{ color: "#6B7280", fontSize: 9 }}>Junction</span>
        </div>
        <div className="flex items-center gap-2 mb-1">
          <svg width={18} height={12}><path d="M2 8 Q9 2 16 8" fill="none" stroke="#94A3B8" strokeWidth={1.2} strokeDasharray="2 2" /></svg>
          <span style={{ color: "#6B7280", fontSize: 9 }}>Loop line</span>
        </div>
      </div>
    </div>
  );
}
