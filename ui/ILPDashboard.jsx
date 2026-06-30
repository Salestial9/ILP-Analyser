import { useState, useRef, useCallback } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  LineChart, Line, ReferenceLine
} from "recharts";

// ─── Design tokens ───────────────────────────────────────────────────────────
const C = {
  bg:       "#0a0c10",
  surface:  "#0f1318",
  card:     "#151b24",
  border:   "#1e2a38",
  seq:      "#f59e0b",   // amber  — sequential
  par:      "#22d3ee",   // cyan   — parallel
  raw:      "#ef4444",
  war:      "#f97316",
  waw:      "#a855f7",
  mem:      "#10b981",
  muted:    "#4a5568",
  text:     "#e2e8f0",
  textDim:  "#718096",
};

// ─── Sample data mirroring real metrics.json format ──────────────────────────
const SAMPLE = {
  sequential: {
    label: "Sequential",
    color: C.seq,
    total_instructions: 336429,
    critical_path_cycles: 336429,
    theoretical_ilp: 1.0,
    hw_reorder_ilp: 1.04,
    sw_reorder_ilp: 1.02,
    raw_count: 552590,
    war_count: 341471,
    waw_count: 410967,
    mem_dep_count: 120118,
    dependency_density: 3.879,
    max_parallelism: 1,
  },
  parallel: {
    label: "Parallel",
    color: C.par,
    total_instructions: 336429,
    critical_path_cycles: 42000,
    theoretical_ilp: 8.01,
    hw_reorder_ilp: 7.84,
    sw_reorder_ilp: 3.98,
    raw_count: 89200,
    war_count: 54100,
    waw_count: 63800,
    mem_dep_count: 14900,
    dependency_density: 0.641,
    max_parallelism: 8,
  },
};

// ─── File parser ─────────────────────────────────────────────────────────────
function parseMetricsJSON(text, label, color) {
  try {
    const d = JSON.parse(text);
    return { ...d, label, color };
  } catch {
    return null;
  }
}

// ─── Shared components ───────────────────────────────────────────────────────
function Card({ children, style, className }) {
  return (
    <div
      className={className}
      style={{
        background: C.card,
        border: `1px solid ${C.border}`,
        borderRadius: 8,
        padding: "1.25rem",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function SectionLabel({ children }) {
  return (
    <div style={{
      fontFamily: "monospace",
      fontSize: 10,
      letterSpacing: "0.15em",
      textTransform: "uppercase",
      color: C.textDim,
      marginBottom: "0.75rem",
      borderBottom: `1px solid ${C.border}`,
      paddingBottom: "0.4rem",
    }}>
      {children}
    </div>
  );
}

function BigNumber({ value, label, color, unit = "" }) {
  return (
    <div style={{ textAlign: "center" }}>
      <div style={{
        fontFamily: "monospace",
        fontSize: "2rem",
        fontWeight: 700,
        color: color || C.text,
        lineHeight: 1,
      }}>
        {typeof value === "number" ? value.toFixed(value % 1 === 0 ? 0 : 3) : value}
        {unit && <span style={{ fontSize: "0.9rem", marginLeft: 3, color: C.textDim }}>{unit}</span>}
      </div>
      <div style={{ fontFamily: "monospace", fontSize: 11, color: C.textDim, marginTop: 4 }}>
        {label}
      </div>
    </div>
  );
}

function ILPBadge({ ilp, color }) {
  const grade = ilp >= 6 ? "HIGH" : ilp >= 2.5 ? "MED" : "LOW";
  const gradeColor = ilp >= 6 ? C.par : ilp >= 2.5 ? C.war : C.raw;
  return (
    <span style={{
      display: "inline-block",
      padding: "2px 8px",
      borderRadius: 3,
      background: gradeColor + "22",
      border: `1px solid ${gradeColor}55`,
      color: gradeColor,
      fontFamily: "monospace",
      fontSize: 11,
      fontWeight: 700,
      letterSpacing: "0.1em",
    }}>
      {grade}
    </span>
  );
}

// ─── Dependency flow animation (signature element) ───────────────────────────
function DepFlowDiagram({ seqData, parData }) {
  // Animated SVG showing how instructions flow through cycles
  const nodes = 8;
  return (
    <svg viewBox="0 0 700 120" style={{ width: "100%", maxWidth: 700 }}>
      <defs>
        <marker id="arrow-seq" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
          <path d="M0,0 L6,3 L0,6 Z" fill={C.seq} />
        </marker>
        <marker id="arrow-par" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
          <path d="M0,0 L6,3 L0,6 Z" fill={C.par} />
        </marker>
      </defs>

      {/* Sequential: chain */}
      <text x="10" y="18" fill={C.seq} fontFamily="monospace" fontSize="10" fontWeight="700">SEQUENTIAL — serial chain</text>
      {Array.from({ length: nodes }).map((_, i) => (
        <g key={`s${i}`}>
          <rect x={10 + i * 82} y={24} width={60} height={28} rx={4}
            fill={C.card} stroke={C.seq} strokeWidth={1.5} />
          <text x={40 + i * 82} y={42} fill={C.seq} fontFamily="monospace"
            fontSize="9" textAnchor="middle">INS {i + 1}</text>
          {i < nodes - 1 && (
            <line x1={70 + i * 82} y1={38} x2={80 + i * 82} y2={38}
              stroke={C.seq} strokeWidth={1.5} markerEnd="url(#arrow-seq)" />
          )}
        </g>
      ))}
      <text x="10" y="66" fill={C.textDim} fontFamily="monospace" fontSize="9">
        Each instruction waits for the previous → 8 cycles minimum
      </text>

      {/* Parallel: all at once */}
      <text x="10" y="84" fill={C.par} fontFamily="monospace" fontSize="10" fontWeight="700">PARALLEL — independent streams</text>
      {Array.from({ length: nodes }).map((_, i) => (
        <g key={`p${i}`}>
          <rect x={10 + i * 82} y={90} width={60} height={20} rx={4}
            fill={C.card} stroke={C.par} strokeWidth={1.5} />
          <text x={40 + i * 82} y={104} fill={C.par} fontFamily="monospace"
            fontSize="9" textAnchor="middle">INS {i + 1}</text>
        </g>
      ))}
      <text x="10" y="118" fill={C.textDim} fontFamily="monospace" fontSize="9">
        All 8 instructions have no dependencies → execute in 1 cycle
      </text>
    </svg>
  );
}

// ─── ILP bar comparison ───────────────────────────────────────────────────────
function ILPComparisonChart({ seqData, parData }) {
  const data = [
    { name: "Theoretical", sequential: seqData.theoretical_ilp, parallel: parData.theoretical_ilp },
    { name: "HW (OOO)", sequential: seqData.hw_reorder_ilp, parallel: parData.hw_reorder_ilp },
    { name: "SW (Compiler)", sequential: seqData.sw_reorder_ilp, parallel: parData.sw_reorder_ilp },
  ];
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 5, right: 10, left: -10, bottom: 5 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
        <XAxis dataKey="name" tick={{ fill: C.textDim, fontSize: 11, fontFamily: "monospace" }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: C.textDim, fontSize: 11, fontFamily: "monospace" }} axisLine={false} tickLine={false} />
        <Tooltip
          contentStyle={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 6, fontFamily: "monospace", fontSize: 12 }}
          labelStyle={{ color: C.text }}
          formatter={(v, name) => [v.toFixed(3), name]}
        />
        <Legend wrapperStyle={{ fontFamily: "monospace", fontSize: 11 }} />
        <Bar dataKey="sequential" name="Sequential" fill={C.seq} radius={[3, 3, 0, 0]} />
        <Bar dataKey="parallel"   name="Parallel"   fill={C.par} radius={[3, 3, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

// ─── Dependency breakdown ─────────────────────────────────────────────────────
function DepBreakdownChart({ seqData, parData }) {
  const types = [
    { key: "raw_count",     label: "RAW",    color: C.raw },
    { key: "war_count",     label: "WAR",    color: C.war },
    { key: "waw_count",     label: "WAW",    color: C.waw },
    { key: "mem_dep_count", label: "Memory", color: C.mem },
  ];
  const seqTotal = types.reduce((s, t) => s + (seqData[t.key] || 0), 0) || 1;
  const parTotal = types.reduce((s, t) => s + (parData[t.key] || 0), 0) || 1;

  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
      {[{ d: seqData, total: seqTotal, label: "Sequential" }, { d: parData, total: parTotal, label: "Parallel" }].map(({ d, total, label }) => (
        <div key={label}>
          <div style={{ fontFamily: "monospace", fontSize: 11, color: C.textDim, marginBottom: 8 }}>{label}</div>
          {types.map(t => {
            const val = d[t.key] || 0;
            const pct = ((val / total) * 100).toFixed(1);
            return (
              <div key={t.key} style={{ marginBottom: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "monospace", fontSize: 11, marginBottom: 3 }}>
                  <span style={{ color: t.color }}>{t.label}</span>
                  <span style={{ color: C.textDim }}>{val.toLocaleString()} ({pct}%)</span>
                </div>
                <div style={{ height: 6, background: C.border, borderRadius: 3 }}>
                  <div style={{ height: 6, width: `${pct}%`, background: t.color, borderRadius: 3, transition: "width 0.6s ease" }} />
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// ─── Radar comparison ────────────────────────────────────────────────────────
function RadarComparison({ seqData, parData }) {
  const normalize = (val, max) => Math.min(100, (val / max) * 100);
  const data = [
    { metric: "HW ILP",    sequential: normalize(seqData.hw_reorder_ilp, 10), parallel: normalize(parData.hw_reorder_ilp, 10) },
    { metric: "SW ILP",    sequential: normalize(seqData.sw_reorder_ilp, 6),  parallel: normalize(parData.sw_reorder_ilp, 6) },
    { metric: "Low Deps",  sequential: normalize(1 / (seqData.dependency_density + 0.1), 1), parallel: normalize(1 / (parData.dependency_density + 0.1), 1) },
    { metric: "Parallelism", sequential: normalize(seqData.max_parallelism, 10), parallel: normalize(parData.max_parallelism, 10) },
    { metric: "Low RAW",   sequential: normalize(1, 1) - normalize(seqData.raw_count / (seqData.total_instructions || 1), 5),
                           parallel:   normalize(1, 1) - normalize(parData.raw_count / (parData.total_instructions || 1), 5) },
  ];
  return (
    <ResponsiveContainer width="100%" height={220}>
      <RadarChart data={data}>
        <PolarGrid stroke={C.border} />
        <PolarAngleAxis dataKey="metric" tick={{ fill: C.textDim, fontSize: 10, fontFamily: "monospace" }} />
        <PolarRadiusAxis angle={90} domain={[0, 100]} tick={false} axisLine={false} />
        <Radar name="Sequential" dataKey="sequential" stroke={C.seq} fill={C.seq} fillOpacity={0.18} strokeWidth={2} />
        <Radar name="Parallel"   dataKey="parallel"   stroke={C.par} fill={C.par} fillOpacity={0.18} strokeWidth={2} />
        <Legend wrapperStyle={{ fontFamily: "monospace", fontSize: 11 }} />
        <Tooltip contentStyle={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 6, fontFamily: "monospace", fontSize: 11 }} />
      </RadarChart>
    </ResponsiveContainer>
  );
}

// ─── Speedup meter ────────────────────────────────────────────────────────────
function SpeedupMeter({ seqIlp, parIlp, label }) {
  const speedup = parIlp / Math.max(seqIlp, 0.001);
  const pct = Math.min(100, (speedup / 10) * 100);
  const color = speedup >= 5 ? C.par : speedup >= 2 ? C.mem : C.war;
  return (
    <div style={{ marginBottom: "1rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "monospace", fontSize: 12, marginBottom: 4 }}>
        <span style={{ color: C.textDim }}>{label}</span>
        <span style={{ color, fontWeight: 700 }}>{speedup.toFixed(2)}× faster</span>
      </div>
      <div style={{ height: 10, background: C.border, borderRadius: 5, overflow: "hidden" }}>
        <div style={{
          height: 10,
          width: `${pct}%`,
          background: `linear-gradient(90deg, ${color}88, ${color})`,
          borderRadius: 5,
          transition: "width 0.8s ease",
        }} />
      </div>
    </div>
  );
}

// ─── File upload panel ───────────────────────────────────────────────────────
function UploadPanel({ onLoad }) {
  const seqRef = useRef();
  const parRef = useRef();
  const [seqLoaded, setSeqLoaded] = useState(false);
  const [parLoaded, setParLoaded] = useState(false);
  const [error, setError] = useState("");

  const handleFile = (file, label, color, setLoaded) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const data = parseMetricsJSON(e.target.result, label, color);
      if (!data) { setError(`Could not parse ${file.name} as metrics.json`); return; }
      setError("");
      setLoaded(true);
      onLoad(label === "Sequential" ? "seq" : "par", data);
    };
    reader.readAsText(file);
  };

  return (
    <Card style={{ marginBottom: "1.5rem", background: C.surface }}>
      <SectionLabel>Load Your Own metrics.json Files</SectionLabel>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
        {[
          { ref: seqRef, label: "Sequential", color: C.seq, key: "seq", loaded: seqLoaded, setLoaded: setSeqLoaded },
          { ref: parRef, label: "Parallel",   color: C.par, key: "par", loaded: parLoaded, setLoaded: setParLoaded },
        ].map(({ ref, label, color, loaded, setLoaded }) => (
          <div key={label}>
            <input ref={ref} type="file" accept=".json" style={{ display: "none" }}
              onChange={e => handleFile(e.target.files[0], label, color, setLoaded)} />
            <button
              onClick={() => ref.current.click()}
              style={{
                width: "100%", padding: "0.75rem",
                background: loaded ? color + "22" : C.card,
                border: `1px solid ${loaded ? color : C.border}`,
                borderRadius: 6, cursor: "pointer",
                color: loaded ? color : C.textDim,
                fontFamily: "monospace", fontSize: 12,
                display: "flex", alignItems: "center", gap: 8,
              }}
            >
              <span style={{ fontSize: 16 }}>{loaded ? "✓" : "↑"}</span>
              {loaded ? `${label} loaded` : `Upload ${label} metrics.json`}
            </button>
          </div>
        ))}
      </div>
      {error && <div style={{ color: C.raw, fontFamily: "monospace", fontSize: 11, marginTop: 8 }}>{error}</div>}
      <div style={{ fontFamily: "monospace", fontSize: 10, color: C.textDim, marginTop: 8 }}>
        No files? The dashboard loads with sample data. Generate your own by running: <span style={{ color: C.par }}>./ilp_analyzer -i trace.out -o output/</span>
      </div>
    </Card>
  );
}

// ─── Summary stat row ────────────────────────────────────────────────────────
function StatRow({ label, seqVal, parVal, fmt = (v) => v, highlight }) {
  const seqF = fmt(seqVal);
  const parF = fmt(parVal);
  const better = parVal > seqVal;
  return (
    <div style={{
      display: "grid",
      gridTemplateColumns: "2fr 1fr 1fr",
      gap: "0.5rem",
      padding: "0.5rem 0",
      borderBottom: `1px solid ${C.border}`,
      fontFamily: "monospace",
      fontSize: 12,
      alignItems: "center",
    }}>
      <span style={{ color: C.textDim }}>{label}</span>
      <span style={{ color: highlight === "seq" ? C.seq : C.text, textAlign: "right" }}>{seqF}</span>
      <span style={{ color: highlight === "par" ? (better ? C.par : C.raw) : C.text, textAlign: "right" }}>{parF}</span>
    </div>
  );
}

// ─── Main dashboard ──────────────────────────────────────────────────────────
export default function ILPDashboard() {
  const [seqData, setSeqData] = useState(SAMPLE.sequential);
  const [parData, setParData] = useState(SAMPLE.parallel);
  const [usingSample, setUsingSample] = useState(true);

  const handleLoad = useCallback((key, data) => {
    if (key === "seq") setSeqData(data);
    if (key === "par") setParData(data);
    setUsingSample(false);
  }, []);

  const hwSpeedup   = parData.hw_reorder_ilp / Math.max(seqData.hw_reorder_ilp, 0.001);
  const swSpeedup   = parData.sw_reorder_ilp / Math.max(seqData.sw_reorder_ilp, 0.001);
  const depReduction = ((seqData.raw_count - parData.raw_count) / Math.max(seqData.raw_count, 1) * 100);

  return (
    <div style={{ background: C.bg, minHeight: "100vh", padding: "1.5rem", color: C.text, fontFamily: "system-ui, sans-serif" }}>
      {/* ── Header ── */}
      <div style={{ marginBottom: "1.5rem" }}>
        <div style={{
          display: "flex", alignItems: "baseline", gap: "0.75rem",
          borderBottom: `1px solid ${C.border}`, paddingBottom: "1rem", marginBottom: "0.75rem",
        }}>
          <h1 style={{ margin: 0, fontSize: "1.4rem", fontFamily: "monospace", fontWeight: 700, color: C.text }}>
            ILP Analyser
          </h1>
          <span style={{ fontFamily: "monospace", fontSize: 11, color: C.textDim }}>
            Intel PinTool · Dynamic Dependency Analysis
          </span>
          {usingSample && (
            <span style={{
              marginLeft: "auto", fontFamily: "monospace", fontSize: 10, color: C.war,
              padding: "2px 8px", border: `1px solid ${C.war}44`, borderRadius: 3,
            }}>sample data</span>
          )}
        </div>

        {/* Dep flow diagram */}
        <Card style={{ marginBottom: "1rem" }}>
          <SectionLabel>Instruction-Level Parallelism — Core Concept</SectionLabel>
          <DepFlowDiagram seqData={seqData} parData={parData} />
        </Card>
      </div>

      {/* ── Upload ── */}
      <UploadPanel onLoad={handleLoad} />

      {/* ── Headline speedups ── */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "1rem", marginBottom: "1.5rem" }}>
        <Card style={{ textAlign: "center" }}>
          <SectionLabel>HW Speedup (OOO)</SectionLabel>
          <div style={{ fontSize: "2.5rem", fontWeight: 800, fontFamily: "monospace", color: C.par }}>
            {hwSpeedup.toFixed(2)}×
          </div>
          <div style={{ fontFamily: "monospace", fontSize: 10, color: C.textDim, marginTop: 4 }}>
            parallel ÷ sequential HW ILP
          </div>
        </Card>
        <Card style={{ textAlign: "center" }}>
          <SectionLabel>SW Speedup (Compiler)</SectionLabel>
          <div style={{ fontSize: "2.5rem", fontWeight: 800, fontFamily: "monospace", color: C.mem }}>
            {swSpeedup.toFixed(2)}×
          </div>
          <div style={{ fontFamily: "monospace", fontSize: 10, color: C.textDim, marginTop: 4 }}>
            parallel ÷ sequential SW ILP
          </div>
        </Card>
        <Card style={{ textAlign: "center" }}>
          <SectionLabel>RAW Dep Reduction</SectionLabel>
          <div style={{ fontSize: "2.5rem", fontWeight: 800, fontFamily: "monospace", color: C.raw }}>
            {depReduction > 0 ? `−${depReduction.toFixed(0)}%` : `+${Math.abs(depReduction).toFixed(0)}%`}
          </div>
          <div style={{ fontFamily: "monospace", fontSize: 10, color: C.textDim, marginTop: 4 }}>
            fewer true data dependencies
          </div>
        </Card>
      </div>

      {/* ── Main grid ── */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem", marginBottom: "1.5rem" }}>

        {/* ILP comparison bar chart */}
        <Card>
          <SectionLabel>ILP Comparison — All Models</SectionLabel>
          <ILPComparisonChart seqData={seqData} parData={parData} />
          <div style={{ display: "flex", gap: "1rem", justifyContent: "center", marginTop: 8 }}>
            <span style={{ fontFamily: "monospace", fontSize: 10, color: C.seq }}>■ Sequential</span>
            <span style={{ fontFamily: "monospace", fontSize: 10, color: C.par }}>■ Parallel</span>
          </div>
        </Card>

        {/* Radar */}
        <Card>
          <SectionLabel>Performance Profile</SectionLabel>
          <RadarComparison seqData={seqData} parData={parData} />
        </Card>

        {/* Dependency breakdown */}
        <Card>
          <SectionLabel>Dependency Breakdown</SectionLabel>
          <DepBreakdownChart seqData={seqData} parData={parData} />
        </Card>

        {/* Speedup bars */}
        <Card>
          <SectionLabel>Parallel vs Sequential — Speedup</SectionLabel>
          <SpeedupMeter seqIlp={seqData.theoretical_ilp} parIlp={parData.theoretical_ilp} label="Theoretical ILP" />
          <SpeedupMeter seqIlp={seqData.hw_reorder_ilp}  parIlp={parData.hw_reorder_ilp}  label="Hardware (OOO)" />
          <SpeedupMeter seqIlp={seqData.sw_reorder_ilp}  parIlp={parData.sw_reorder_ilp}  label="Software (Compiler)" />
          <div style={{ marginTop: "1rem", fontFamily: "monospace", fontSize: 10, color: C.textDim, lineHeight: 1.7 }}>
            <div style={{ color: C.text, marginBottom: 4, fontSize: 11 }}>What the gap means:</div>
            <div>· HW &gt; SW → hardware out-of-order execution finds parallelism the compiler missed</div>
            <div>· SW ≈ HW → compiler scheduling is as effective as OOO hardware</div>
            <div>· Both ≈ 1.0 → true data dependency chain, no parallelism possible</div>
          </div>
        </Card>
      </div>

      {/* ── Side-by-side stat table ── */}
      <Card style={{ marginBottom: "1.5rem" }}>
        <SectionLabel>Full Metrics — Side by Side</SectionLabel>
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: "0.5rem", marginBottom: "0.5rem" }}>
          <span style={{ fontFamily: "monospace", fontSize: 11, color: C.textDim }}>Metric</span>
          <span style={{ fontFamily: "monospace", fontSize: 11, color: C.seq,     textAlign: "right" }}>Sequential</span>
          <span style={{ fontFamily: "monospace", fontSize: 11, color: C.par,     textAlign: "right" }}>Parallel</span>
        </div>
        <StatRow label="Total Instructions"       seqVal={seqData.total_instructions}     parVal={parData.total_instructions}     fmt={v => v.toLocaleString()} />
        <StatRow label="Critical Path (cycles)"   seqVal={seqData.critical_path_cycles}   parVal={parData.critical_path_cycles}   fmt={v => v.toLocaleString()} />
        <StatRow label="Theoretical ILP"          seqVal={seqData.theoretical_ilp}        parVal={parData.theoretical_ilp}        fmt={v => v.toFixed(3)} highlight="par" />
        <StatRow label="HW Reorder ILP (OOO)"     seqVal={seqData.hw_reorder_ilp}         parVal={parData.hw_reorder_ilp}         fmt={v => v.toFixed(3)} highlight="par" />
        <StatRow label="SW Reorder ILP (Compiler)"seqVal={seqData.sw_reorder_ilp}         parVal={parData.sw_reorder_ilp}         fmt={v => v.toFixed(3)} highlight="par" />
        <StatRow label="Max Parallelism (ins/cyc)"seqVal={seqData.max_parallelism}        parVal={parData.max_parallelism}        fmt={v => v.toLocaleString()} highlight="par" />
        <StatRow label="RAW Dependencies"         seqVal={seqData.raw_count}              parVal={parData.raw_count}              fmt={v => v.toLocaleString()} />
        <StatRow label="WAR Dependencies"         seqVal={seqData.war_count}              parVal={parData.war_count}              fmt={v => v.toLocaleString()} />
        <StatRow label="WAW Dependencies"         seqVal={seqData.waw_count}              parVal={parData.waw_count}              fmt={v => v.toLocaleString()} />
        <StatRow label="Memory Dependencies"      seqVal={seqData.mem_dep_count}          parVal={parData.mem_dep_count}          fmt={v => v.toLocaleString()} />
        <StatRow label="Dependency Density (e/n)" seqVal={seqData.dependency_density}     parVal={parData.dependency_density}     fmt={v => v.toFixed(3)} />
      </Card>

      {/* ── Legend / explanation ── */}
      <Card style={{ background: C.surface }}>
        <SectionLabel>Dependency Types Explained</SectionLabel>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.75rem" }}>
          {[
            { type: "RAW", color: C.raw,  title: "Read After Write",  body: "True data dependency. INS B reads a register written by INS A. Cannot be eliminated — this is what actually limits ILP." },
            { type: "WAR", color: C.war,  title: "Write After Read",  body: "Anti-dependency. INS B writes a register read by INS A. Can be eliminated by register renaming — hardware OOO does this automatically." },
            { type: "WAW", color: C.waw,  title: "Write After Write", body: "Output dependency. Two instructions write the same register. Eliminated by renaming; only the last write matters." },
            { type: "MEM", color: C.mem,  title: "Memory Dependency", body: "Store-to-load forwarding, aliased writes. Occurs when two instructions access overlapping memory addresses." },
            { type: "Density", color: C.textDim, title: "Dep Density (e/n)", body: "Total edges ÷ nodes in the dependency graph. Higher = more serialised. Low density means the graph is sparse = high ILP potential." },
            { type: "Critical Path", color: C.text, title: "Critical Path", body: "Longest chain of RAW dependencies. The absolute minimum cycles the program needs even with infinite hardware resources." },
          ].map(({ type, color, title, body }) => (
            <div key={type} style={{ padding: "0.75rem", background: C.card, borderRadius: 6, border: `1px solid ${C.border}` }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                <span style={{ fontFamily: "monospace", fontSize: 11, fontWeight: 700, color, background: color + "22", padding: "1px 6px", borderRadius: 3 }}>{type}</span>
                <span style={{ fontFamily: "monospace", fontSize: 11, color: C.text }}>{title}</span>
              </div>
              <p style={{ margin: 0, fontSize: 11, color: C.textDim, lineHeight: 1.6 }}>{body}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* ── Footer ── */}
      <div style={{ marginTop: "1.5rem", textAlign: "center", fontFamily: "monospace", fontSize: 10, color: C.muted }}>
        ILP Analyser · Intel PinTool · Akshita Dhiman (2024CSB1098) · Saloni Mahajan (2024CSB1149)
      </div>
    </div>
  );
}
