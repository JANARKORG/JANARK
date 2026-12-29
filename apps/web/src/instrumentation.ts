// Long-running Next.js servers must resume queued work even with no new traffic.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" ||
      process.env.NEXT_PHASE === "phase-production-build" ||
      process.env.JANARK_PROJECTION_WORKER !== "1") return;
  const { startProjectionWorker } = await import("./lib/projection-worker");
  startProjectionWorker();
}
