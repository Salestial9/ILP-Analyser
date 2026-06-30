/*
 * sequential.cpp — Low ILP Testbench (Serial / No Parallelism)
 * ==============================================================
 * Every operation depends on the result of the previous one.
 * This is the WORST CASE for ILP: the CPU must execute instructions
 * one at a time because each RAW dependency blocks the next.
 *
 * Kernel: LCG random number chain (classic dependency chain)
 *   x[i+1] = x[i] * A + C    ← x[i+1] reads x[i] → strict RAW chain
 *
 * Expected metrics:
 *   SW ILP  ≈ 1.0   (compiler sees the chain, cannot reorder)
 *   HW ILP  ≈ 1.0   (OOO hardware blocked by true RAW dependencies)
 *   dep_density  HIGH  (dense RAW edges per node)
 *
 * Build:
 *   g++ -O0 -std=c++17 -o sequential sequential.cpp
 *   (-O0 prevents compiler from eliminating the chain)
 */

#include <iostream>
#include <cstdint>

// Prevent dead-code elimination
volatile uint64_t OUTPUT;

int main() {
    const int N = 200000;

    // ── Kernel 1: LCG chain (each step reads previous result) ──────────
    uint64_t x = 0xDEADBEEFCAFEBABEULL;
    for (int i = 0; i < N; ++i) {
        x = x * 6364136223846793005ULL + 1442695040888963407ULL; // RAW: x→x
        x = x ^ (x >> 33);           // RAW: x→x
        x = x * 0xff51afd7ed558ccdULL; // RAW: x→x
        x = x ^ (x >> 33);           // RAW: x→x
    }
    OUTPUT = x;

    // ── Kernel 2: Pointer-chasing list (memory RAW chain) ──────────────
    const int M = 1000;
    uint64_t arr[M];
    for (int i = 0; i < M; ++i) arr[i] = (i + 1) % M;  // ring
    uint64_t idx = 0;
    for (int i = 0; i < N; ++i) {
        idx = arr[idx % M];           // MEM_RAW: load address from previous load
    }
    OUTPUT ^= idx;

    // ── Kernel 3: Serial carry-propagation sum ──────────────────────────
    uint64_t carry = 1;
    for (int i = 0; i < N; ++i) {
        carry = carry + carry + (carry & 1); // RAW: carry→carry
    }
    OUTPUT ^= carry;

    std::cout << "sequential result: " << OUTPUT << "\n";
    return 0;
}
