import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { parseConfig } from "./config.mjs";
import { Logger } from "./logger.mjs";
import { SessionState } from "./state.mjs";
import { buildCycle } from "./workflow.mjs";
import { writeMorningReport } from "./report.mjs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stamp = () => new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);

async function main() {
  const config = parseConfig();
  mkdirSync(config.runsDir, { recursive: true });
  const state = new SessionState(config.runsDir);
  const resumable = state.exists && state.data.status === "running" && !config.fresh
    && (state.data.currentCycle || Date.now() < Date.parse(state.data.deadlineAt));

  let logger;
  if (resumable) {
    state.data.restarts += 1;
    state.save();
    logger = new Logger(state.data.logFile);
    logger.log("NightShift", `RESUMED after restart #${state.data.restarts}. Shift started ${state.data.startedAt}, deadline ${state.data.deadlineAt}, ${state.data.cycles.length} cycle(s) already done — finished work will not repeat.`);
  } else {
    const logFile = join(config.runsDir, `night-shift-${stamp()}.log`);
    const reportFile = join(config.runsDir, `morning-report-${stamp()}.md`);
    state.start({ logFile, reportFile, durationMs: config.durationMs, targetDir: config.targetDir });
    logger = new Logger(logFile);
    logger.log("NightShift", `shift started. Chore: Dependency Night Watch + Tech-Debt Crew on ${config.targetDir}. Running until ${state.data.deadlineAt} (cycles every ${Math.round(config.intervalMs / 1000)}s). Tirion: ${config.useTirion ? "enabled" : "draft-only mode"}. SonarQube: ${config.sonarConfigured ? "configured" : "not configured"}.`);
  }

  const stop = (signal) => {
    logger.log("NightShift", `received ${signal}; checkpoint saved. Restart with the same command to resume exactly here.`);
    state.save();
    process.exit(0);
  };
  process.on("SIGTERM", () => stop("SIGTERM"));
  process.on("SIGINT", () => stop("SIGINT"));

  const ctx = { config, logger, state };
  const deadline = Date.parse(state.data.deadlineAt);

  while (Date.now() < deadline && state.data.cycles.length < config.maxCycles) {
    const { workflow, runner } = buildCycle(ctx);
    let cycleN;
    let run;
    if (state.data.currentCycle) {
      cycleN = state.data.currentCycle.n;
      const saved = state.readOmegaCheckpoint();
      const cp = saved?.checkpoint;
      if (cp && cp.phase !== "finished" && cp.state?.input?.cycle === cycleN) {
        logger.log("NightShift", `pull-the-plug recovery: resuming cycle ${cycleN} from Omega checkpoint (completed: ${(cp.completedNodeIds ?? []).join(", ") || "none"}; next: ${(cp.nextNodeIds ?? []).join(", ") || "none"})`);
        run = await runner.resume(workflow, { input: cp.state.input }, { checkpoint: cp });
      } else {
        logger.log("NightShift", `cycle ${cycleN} was interrupted before any checkpoint; re-running it`);
        run = await runner.run(workflow, { input: { cycle: cycleN } });
      }
    } else {
      cycleN = state.data.cycles.length + 1;
      state.data.currentCycle = { n: cycleN, startedAt: new Date().toISOString(), completedSteps: [] };
      state.save();
      logger.log("NightShift", `cycle ${cycleN} starting (Scout → Fixer → Auditor → Reporter)`);
      run = await runner.run(workflow, { input: { cycle: cycleN } });
    }

    const step = (id) => run.steps?.find((s) => s.nodeId === id)?.output?.content ?? {};
    const scout = step("scout"), fixer = step("fixer"), auditor = step("auditor");
    const summary = {
      n: cycleN,
      startedAt: state.data.currentCycle?.startedAt ?? new Date().toISOString(),
      endedAt: new Date().toISOString(),
      status: run.status,
      outdated: scout.outdated?.length ?? 0,
      safeFixes: fixer.safeCount ?? 0,
      heldBack: fixer.heldBack ?? [],
      tests: auditor.tests?.ran ? (auditor.tests.passed ? "passed" : "FAILED") : "not run",
      qualityGate: auditor.qualityGate?.status ?? "unknown",
      reporterNote: typeof run.output === "string" ? run.output.slice(0, 500) : "",
    };
    state.data.cycles.push(summary);
    state.data.currentCycle = null;
    state.save();
    writeMorningReport(state);
    logger.log("Reporter", `cycle ${cycleN} ${run.status}: ${summary.outdated} outdated, ${summary.safeFixes} safe fix(es) drafted, tests ${summary.tests}, quality gate ${summary.qualityGate}. Morning report updated: ${state.data.reportFile}`);

    // Sleep until the next cycle (or the deadline), heartbeating so the log
    // proves the crew stayed on shift the whole time.
    const wakeAt = Math.min(Date.now() + config.intervalMs, deadline);
    while (Date.now() < wakeAt && state.data.cycles.length < config.maxCycles) {
      await sleep(Math.min(config.heartbeatMs, Math.max(0, wakeAt - Date.now())));
      if (Date.now() < wakeAt) {
        state.data.lastHeartbeatAt = new Date().toISOString();
        state.save();
        logger.log("Heartbeat", `on shift; ${state.data.cycles.length} cycle(s) done, next cycle at ${new Date(wakeAt).toISOString()}, shift ends ${state.data.deadlineAt}`);
      }
    }
  }

  state.data.status = "completed";
  state.data.currentCycle = null;
  state.save();
  writeMorningReport(state);
  const elapsedMin = Math.round((Date.now() - Date.parse(state.data.startedAt)) / 60_000);
  logger.log("NightShift", `shift complete: ${state.data.cycles.length} cycle(s) over ${elapsedMin} minute(s) wall-clock, ${state.data.restarts} restart(s) survived. Morning report: ${state.data.reportFile}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
