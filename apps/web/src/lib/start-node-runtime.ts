import { assertProductionStores } from "./production-stores";
import { assertProductionSecurity } from "./security-env";

export async function startNodeRuntime() {
  try {
    assertProductionSecurity();
    assertProductionStores();
  } catch {
    // Next can keep a listener alive after a rejected instrumentation hook.
    // Do not log environment values or start workers on an invalid deployment.
    console.error("[janark] Production security configuration rejected. Startup aborted.");
    process.exit(1);
  }
  if (process.env.JANARK_PROJECTION_WORKER !== "1") return;
  const { startProjectionWorker } = await import("./projection-worker");
  startProjectionWorker();
}
