import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/** Atomic JSON write: temp file + rename, so a kill mid-write keeps the
 *  previous checkpoint intact (same pattern as Omega cookbook 39). */
export function writeJsonAtomic(file, value) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 2));
  renameSync(tmp, file);
}

export function readJson(file, fallback = null) {
  try {
    return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback;
  } catch {
    return fallback;
  }
}

export class SessionState {
  constructor(runsDir) {
    this.file = join(runsDir, "state.json");
    this.omegaCheckpointFile = join(runsDir, "omega-checkpoint.json");
    this.data = readJson(this.file);
  }
  get exists() { return Boolean(this.data); }
  start({ logFile, reportFile, durationMs, targetDir }) {
    const now = Date.now();
    this.data = {
      sessionId: `night-shift-${new Date(now).toISOString().replace(/[:.]/g, "-")}`,
      startedAt: new Date(now).toISOString(),
      deadlineAt: new Date(now + durationMs).toISOString(),
      logFile, reportFile, targetDir,
      status: "running",
      restarts: 0,
      cycles: [],          // completed cycle summaries
      currentCycle: null,  // { n, startedAt, completedSteps: [] } while a cycle runs
      lastHeartbeatAt: null,
    };
    this.save();
    return this.data;
  }
  save() { writeJsonAtomic(this.file, this.data); }
  saveOmegaCheckpoint(workflowRunId, checkpoint) {
    writeJsonAtomic(this.omegaCheckpointFile, { workflowRunId, checkpoint, savedAt: new Date().toISOString() });
  }
  readOmegaCheckpoint() { return readJson(this.omegaCheckpointFile); }
}
