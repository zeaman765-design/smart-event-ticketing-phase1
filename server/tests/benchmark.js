/**
 * Simple local read-only latency & concurrency benchmark script (NFR-01 / NFR-03).
 * Tests 50 concurrent read-only GET requests; does not verify 500-user load capacity.
 * Run while the backend is running on http://localhost:3000:
 *   node server/tests/benchmark.js
 */
const BASE_URL = process.env.API_URL || "http://localhost:3000";
const CONCURRENCY = 50;

async function measureRequest(url) {
  const start = performance.now();
  try {
    const res = await fetch(url);
    await res.arrayBuffer();
    const elapsedMs = Number((performance.now() - start).toFixed(1));
    return { ok: res.ok, status: res.status, elapsedMs };
  } catch (err) {
    const elapsedMs = Number((performance.now() - start).toFixed(1));
    return { ok: false, status: 0, elapsedMs, error: err.message };
  }
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(sorted.length - 1, idx))];
}

function summarize(results) {
  const times = results.map((r) => r.elapsedMs).sort((a, b) => a - b);
  const sum = times.reduce((acc, t) => acc + t, 0);
  const successCount = results.filter((r) => r.ok).length;
  const failedCount = results.length - successCount;

  return {
    total: results.length,
    successCount,
    failedCount,
    avgMs: times.length ? Number((sum / times.length).toFixed(1)) : 0,
    p50Ms: percentile(times, 50),
    p95Ms: percentile(times, 95),
    maxMs: times.length ? times[times.length - 1] : 0,
  };
}

async function main() {
  console.log(`Benchmarking ${BASE_URL} (read-only GET endpoints)...\n`);

  const health = await measureRequest(`${BASE_URL}/api/health`);
  const events = await measureRequest(`${BASE_URL}/api/events`);

  console.log("Single-Request Latencies:");
  console.log(`  GET /api/health -> status ${health.status} (${health.elapsedMs} ms)`);
  console.log(`  GET /api/events -> status ${events.status} (${events.elapsedMs} ms)\n`);

  const burstStart = performance.now();
  const burstResults = await Promise.all(
    Array.from({ length: CONCURRENCY }, () => measureRequest(`${BASE_URL}/api/events`))
  );
  const totalBurstMs = Number((performance.now() - burstStart).toFixed(1));
  const stats = summarize(burstResults);

  console.log(`Concurrent Burst Summary (${CONCURRENCY} parallel GET /api/events):`);
  console.log(`  Total wall time : ${totalBurstMs} ms`);
  console.log(`  Successful      : ${stats.successCount}/${stats.total}`);
  console.log(`  Failed          : ${stats.failedCount}/${stats.total}`);
  console.log(`  Average latency : ${stats.avgMs} ms`);
  console.log(`  Median (p50)    : ${stats.p50Ms} ms`);
  console.log(`  p95 latency     : ${stats.p95Ms} ms`);
  console.log(`  Max latency     : ${stats.maxMs} ms`);
}

main().catch((err) => {
  console.error("Benchmark failed:", err.message);
  process.exit(1);
});
