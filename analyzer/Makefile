# ============================================================
# Makefile for ILP Trace Analyzer
# ============================================================
# No Pin dependency — pure C++17 standard library only.
# Usage: make

CXX      := g++
CXXFLAGS := -std=c++17 -O2 -Wall -Wextra -Wpedantic
LDFLAGS  := -lstdc++fs

# Source and target
SRC  := ilp_analyzer.cpp
BIN  := ilp_analyzer

HEADERS := trace_record.hpp trace_parser.hpp dependency_graph.hpp scheduler.hpp

all: $(BIN)

$(BIN): $(SRC) $(HEADERS)
	$(CXX) $(CXXFLAGS) -o $@ $< $(LDFLAGS)
	@echo "Built: $(BIN)"

clean:
	rm -f $(BIN) *.o

.PHONY: all clean
