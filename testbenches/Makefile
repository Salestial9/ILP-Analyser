CXX      := g++
CXXFLAGS := -std=c++17

# sequential: -O0 preserves the RAW chain exactly as written
# parallel:   -O2 lets the compiler exploit the independent streams
all: sequential parallel

sequential: sequential.cpp
	$(CXX) $(CXXFLAGS) -O0 -o sequential sequential.cpp
	@echo "Built sequential (O0)"

parallel: parallel.cpp
	$(CXX) $(CXXFLAGS) -O2 -o parallel parallel.cpp
	@echo "Built parallel (O2)"

# Trace both under PinTool
# Usage: make trace PIN_ROOT=/opt/pin-3.x PINTOOL=../pintool/obj-intel64/ilp_tracer.so
trace: all
	@mkdir -p traces
	$(PIN_ROOT)/pin -t $(PINTOOL) -o traces/sequential.trace -ilp_max_ins 500000 -- ./sequential
	$(PIN_ROOT)/pin -t $(PINTOOL) -o traces/parallel.trace   -ilp_max_ins 500000 -- ./parallel
	@echo "Traces written to traces/"

clean:
	rm -f sequential parallel
	rm -rf traces/
