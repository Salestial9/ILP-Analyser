/*
 * parallel.cpp — High ILP Testbench (Parallelised)
 * ==================================================
 * Performs the SAME total amount of arithmetic as sequential.cpp but
 * split across 8 completely independent streams. A superscalar OOO CPU
 * can issue all 8 streams simultaneously — 8× the throughput.
 *
 * Design principle: no variable is read before it is written in the
 * SAME stream, and streams NEVER share variables → zero cross-stream deps.
 *
 * Expected metrics:
 *   SW ILP  ≈ 3–4   (compiler list scheduler, 4-wide issue)
 *   HW ILP  ≈ 6–8   (OOO with infinite units — nearly 8× sequential)
 *   dep_density  LOWER than sequential
 *
 * Build:
 *   g++ -O2 -std=c++17 -o parallel parallel.cpp
 *
 * Compare trace output against sequential.cpp — same instruction count,
 * very different ILP numbers.
 */

#include <iostream>
#include <cstdint>

volatile uint64_t OUTPUT;

int main() {
    const int N = 200000;

    // ── Kernel 1: 8 independent LCG streams ────────────────────────────
    // Same LCG math as sequential.cpp but spread across 8 variables.
    // No stream reads any other stream's variable.
    uint64_t x0=0x111, x1=0x222, x2=0x333, x3=0x444,
             x4=0x555, x5=0x666, x6=0x777, x7=0x888;

    for (int i = 0; i < N; ++i) {
        x0 = x0 * 6364136223846793005ULL + 1442695040888963407ULL;
        x1 = x1 * 6364136223846793005ULL + 1442695040888963407ULL;
        x2 = x2 * 6364136223846793005ULL + 1442695040888963407ULL;
        x3 = x3 * 6364136223846793005ULL + 1442695040888963407ULL;
        x4 = x4 * 6364136223846793005ULL + 1442695040888963407ULL;
        x5 = x5 * 6364136223846793005ULL + 1442695040888963407ULL;
        x6 = x6 * 6364136223846793005ULL + 1442695040888963407ULL;
        x7 = x7 * 6364136223846793005ULL + 1442695040888963407ULL;

        x0 ^= (x0 >> 33); x1 ^= (x1 >> 33);
        x2 ^= (x2 >> 33); x3 ^= (x3 >> 33);
        x4 ^= (x4 >> 33); x5 ^= (x5 >> 33);
        x6 ^= (x6 >> 33); x7 ^= (x7 >> 33);
    }
    OUTPUT = x0^x1^x2^x3^x4^x5^x6^x7;

    // ── Kernel 2: 8 independent array accumulations ─────────────────────
    // Each stream accumulates into a distinct array slot → no MEM deps.
    uint64_t acc[8] = {1,2,3,4,5,6,7,8};
    for (int i = 0; i < N; ++i) {
        acc[0] += (uint64_t)i * 31;
        acc[1] += (uint64_t)i * 37;
        acc[2] += (uint64_t)i * 41;
        acc[3] += (uint64_t)i * 43;
        acc[4] += (uint64_t)i * 47;
        acc[5] += (uint64_t)i * 53;
        acc[6] += (uint64_t)i * 59;
        acc[7] += (uint64_t)i * 61;
    }
    for (int j = 0; j < 8; ++j) OUTPUT ^= acc[j];

    // ── Kernel 3: 8 independent carry chains ────────────────────────────
    uint64_t c0=1,c1=2,c2=3,c3=4,c4=5,c5=6,c6=7,c7=8;
    for (int i = 0; i < N; ++i) {
        c0 = c0 + c0 + (c0 & 1);
        c1 = c1 + c1 + (c1 & 1);
        c2 = c2 + c2 + (c2 & 1);
        c3 = c3 + c3 + (c3 & 1);
        c4 = c4 + c4 + (c4 & 1);
        c5 = c5 + c5 + (c5 & 1);
        c6 = c6 + c6 + (c6 & 1);
        c7 = c7 + c7 + (c7 & 1);
    }
    OUTPUT ^= c0^c1^c2^c3^c4^c5^c6^c7;

    std::cout << "parallel result: " << OUTPUT << "\n";
    return 0;
}
