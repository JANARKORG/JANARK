// Long-running Next.js servers must resume queued work even with no new traffic.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" ||
      process.env.NEXT_PHASE === "phase-production-build") return;
  const { startNodeRuntime } = await import("./lib/start-node-runtime");
  await startNodeRuntime();
}
