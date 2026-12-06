/** Standalone worker entrypoint: `npm run worker`. The same loop can run in-process via WORKER_INPROCESS=1. */
import { startWorker } from "../src/lib/jobs/queue";
import { handlers } from "../src/lib/jobs/handlers";

console.log(JSON.stringify({ level: "info", at: "worker", msg: "starting" }));
startWorker(handlers);
