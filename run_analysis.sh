#!/usr/bin/env bash
# =============================================================================
# run_analysis.sh — Full ILP Analysis Pipeline
# =============================================================================
# Builds testbenches, traces them with PinTool, runs the analyzer on both,
# then opens the UI dashboard with the results.
#
# Usage:
#   ./run_analysis.sh --pin /opt/pin-3.31-xxx
#
# Prerequisites:
#   - Intel Pin installed (pass path via --pin or set PIN_ROOT env var)
#   - g++ with C++17
#   - graphviz (dot) for graph rendering  [optional]
#   - python3 + matplotlib                [optional, for matplotlib charts]
# =============================================================================

set -e

# ── Colour helpers ────────────────────────────────────────────────────────────
RED='\033[0;31m'; GRN='\033[0;32m'; YLW='\033[1;33m'
CYN='\033[0;36m'; BLD='\033[1m'; RST='\033[0m'

info()  { echo -e "${CYN}[INFO]${RST}  $*"; }
ok()    { echo -e "${GRN}[OK]${RST}    $*"; }
warn()  { echo -e "${YLW}[WARN]${RST}  $*"; }
err()   { echo -e "${RED}[ERR]${RST}   $*"; exit 1; }
step()  { echo -e "\n${BLD}${YLW}══ $* ══${RST}"; }

# ── Parse args ────────────────────────────────────────────────────────────────
while [[ $# -gt 0 ]]; do
    case $1 in
        --pin) PIN_ROOT="$2"; shift 2 ;;
        --max-ins) MAX_INS="$2"; shift 2 ;;
        --skip-trace) SKIP_TRACE=1; shift ;;
        *) echo "Unknown arg: $1"; exit 1 ;;
    esac
done

PIN_ROOT="${PIN_ROOT:-${PIN_ROOT}}"
MAX_INS="${MAX_INS:-500000}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

echo ""
echo -e "${BLD}ILP Analyser — Full Pipeline${RST}"
echo "=============================="
echo "Script dir : $SCRIPT_DIR"
echo "PIN_ROOT   : ${PIN_ROOT:-NOT SET}"
echo "Max ins    : $MAX_INS"
echo ""

# ── Step 1: Build PinTool ─────────────────────────────────────────────────────
step "Step 1/5: Build PinTool"

if [[ -z "$PIN_ROOT" ]]; then
    warn "PIN_ROOT not set. Skipping PinTool build and trace steps."
    warn "Set PIN_ROOT or pass --pin /path/to/pin to enable tracing."
    SKIP_TRACE=1
else
    if [[ ! -d "$PIN_ROOT" ]]; then
        err "PIN_ROOT directory not found: $PIN_ROOT"
    fi
    info "Building ilp_tracer.so..."
    cd "$SCRIPT_DIR/pintool"
    make PIN_ROOT="$PIN_ROOT" -j4
    PINTOOL="$SCRIPT_DIR/pintool/obj-intel64/ilp_tracer.so"
    [[ -f "$PINTOOL" ]] && ok "PinTool built: $PINTOOL" || err "Build failed — ilp_tracer.so not found"
fi

# ── Step 2: Build testbenches ─────────────────────────────────────────────────
step "Step 2/5: Build Testbenches"
cd "$SCRIPT_DIR/testbenches"
make
ok "Testbenches built: sequential, parallel"

# ── Step 3: Trace both programs ───────────────────────────────────────────────
step "Step 3/5: Trace with PinTool"

mkdir -p "$SCRIPT_DIR/traces"

if [[ -n "$SKIP_TRACE" ]]; then
    warn "Skipping trace step (no PIN_ROOT). Using sample traces if available."
else
    PIN="$PIN_ROOT/pin"
    info "Tracing sequential..."
    "$PIN" -t "$PINTOOL" \
        -o "$SCRIPT_DIR/traces/sequential.trace" \
        -ilp_max_ins "$MAX_INS" \
        -- "$SCRIPT_DIR/testbenches/sequential"
    ok "sequential.trace written ($(wc -l < "$SCRIPT_DIR/traces/sequential.trace") lines)"

    info "Tracing parallel..."
    "$PIN" -t "$PINTOOL" \
        -o "$SCRIPT_DIR/traces/parallel.trace" \
        -ilp_max_ins "$MAX_INS" \
        -- "$SCRIPT_DIR/testbenches/parallel"
    ok "parallel.trace written ($(wc -l < "$SCRIPT_DIR/traces/parallel.trace") lines)"
fi

# ── Step 4: Analyze both traces ───────────────────────────────────────────────
step "Step 4/5: Run ILP Analyzer"

cd "$SCRIPT_DIR/analyzer"
make -j4
ok "ilp_analyzer built"

mkdir -p "$SCRIPT_DIR/output/sequential" "$SCRIPT_DIR/output/parallel"

if [[ -z "$SKIP_TRACE" ]] && [[ -f "$SCRIPT_DIR/traces/sequential.trace" ]]; then
    info "Analyzing sequential trace..."
    ./ilp_analyzer \
        -i "$SCRIPT_DIR/traces/sequential.trace" \
        -o "$SCRIPT_DIR/output/sequential"
    ok "Sequential analysis done → output/sequential/"

    info "Analyzing parallel trace..."
    ./ilp_analyzer \
        -i "$SCRIPT_DIR/traces/parallel.trace" \
        -o "$SCRIPT_DIR/output/parallel"
    ok "Parallel analysis done → output/parallel/"
else
    # Fall back to the sample outputs included in the repo
    info "Using sample_outputs as analysis results..."
    cp -r "$SCRIPT_DIR/sample_outputs/sequential/." "$SCRIPT_DIR/output/sequential/"
    cp -r "$SCRIPT_DIR/sample_outputs/parallel/."   "$SCRIPT_DIR/output/parallel/"
    ok "Sample outputs copied to output/"
fi

# Render DOT graphs if graphviz is available
if command -v dot &>/dev/null; then
    info "Rendering dependency graphs..."
    for run in sequential parallel; do
        dot_file="$SCRIPT_DIR/output/$run/dependency_graph.dot"
        if [[ -f "$dot_file" ]]; then
            dot -Tpng "$dot_file" -o "$SCRIPT_DIR/output/$run/dependency_graph.png"
            ok "Rendered: output/$run/dependency_graph.png"
        fi
    done
else
    warn "graphviz not found — skipping .dot → .png rendering (install with: sudo apt install graphviz)"
fi

# ── Step 5: Launch UI ─────────────────────────────────────────────────────────
step "Step 5/5: Open UI Dashboard"

UI_FILE="$SCRIPT_DIR/ui/index.html"

# Inject the real metrics JSON into the UI so it loads without a web server
SEQ_JSON=$(cat "$SCRIPT_DIR/output/sequential/metrics.json" 2>/dev/null || echo '{}')
PAR_JSON=$(cat "$SCRIPT_DIR/output/parallel/metrics.json"   2>/dev/null || echo '{}')

info "Injecting metrics into UI..."
# Write a tiny data-loader JS file the UI picks up
cat > "$SCRIPT_DIR/ui/metrics_data.js" <<JSEOF
// Auto-generated by run_analysis.sh — do not edit manually
window.ILP_METRICS = {
  sequential: $SEQ_JSON,
  parallel:   $PAR_JSON
};
JSEOF
ok "metrics_data.js written"

# Try to open the UI
if command -v xdg-open &>/dev/null; then
    xdg-open "$UI_FILE" &
elif command -v open &>/dev/null; then
    open "$UI_FILE"
else
    info "Open manually: $UI_FILE"
fi

# ── Summary ───────────────────────────────────────────────────────────────────
echo ""
echo -e "${BLD}${GRN}✓ Pipeline complete${RST}"
echo ""
echo "Output files:"
echo "  output/sequential/metrics.json  — sequential ILP metrics"
echo "  output/parallel/metrics.json    — parallel ILP metrics"
echo "  output/sequential/ilp_report.txt"
echo "  output/parallel/ilp_report.txt"
echo "  ui/index.html                   — open this in any browser"
echo ""

# Print quick comparison
if command -v python3 &>/dev/null; then
python3 - "$SCRIPT_DIR/output/sequential/metrics.json" "$SCRIPT_DIR/output/parallel/metrics.json" << 'PYEOF'
import json, sys
try:
    s = json.load(open(sys.argv[1]))
    p = json.load(open(sys.argv[2]))
    print(f"{'Metric':<30} {'Sequential':>12} {'Parallel':>12} {'Speedup':>10}")
    print("-" * 68)
    for k, label in [('hw_reorder_ilp','HW ILP (OOO)'),('sw_reorder_ilp','SW ILP (Compiler)'),
                     ('raw_count','RAW deps'),('dependency_density','Dep density')]:
        sv, pv = s.get(k,0), p.get(k,0)
        ratio = f"{pv/sv:.2f}x" if sv and k.endswith('ilp') else ""
        print(f"  {label:<28} {sv:>12.3f} {pv:>12.3f} {ratio:>10}")
except Exception as e:
    print(f"(summary skipped: {e})")
PYEOF
fi
