export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.WORKER_INPROCESS === "1" && process.env.NEXT_PHASE !== "phase-production-build") {
    const { startWorker } = await import("./lib/jobs/queue");
    const { handlers } = await import("./lib/jobs/handlers");
    startWorker(handlers);
    console.log(JSON.stringify({ level: "info", at: "worker", msg: "in-process worker started" }));
  }
}
