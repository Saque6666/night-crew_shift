import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { promisify } from "node:util";
import { tool } from "@future-agi/omega-core";

const run = promisify(execFile);
const obj = { type: "object", additionalProperties: true };

function parseVersion(version) {
  return String(version).replace(/^[^0-9]*/, "").split("-")[0].split(".").map((n) => Number(n) || 0);
}
export function updateKind(current, latest) {
  const [a, b, c] = parseVersion(current);
  const [x, y, z] = parseVersion(latest);
  if (x !== a) return "major";
  if (y !== b) return "minor";
  if (z !== c) return "patch";
  return "none";
}

async function latestVersion(pkg) {
  const res = await fetch(`https://registry.npmjs.org/${encodeURIComponent(pkg)}/latest`, {
    headers: { accept: "application/json" }, signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`registry ${res.status}`);
  return (await res.json()).version;
}

function scanTechDebt(dir, root = dir, hits = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) scanTechDebt(p, root, hits);
    else if (/\.(m?js|ts|json|md)$/.test(name)) {
      readFileSync(p, "utf8").split("\n").forEach((line, i) => {
        const m = line.match(/\b(TODO|FIXME|HACK|XXX)\b[: ]?(.*)/);
        if (m) hits.push({ file: relative(root, p), line: i + 1, kind: m[1], note: m[2].trim().slice(0, 100) });
      });
    }
  }
  return hits;
}

async function sonarIssues(env) {
  if (!env.SONAR_PROJECT_KEY) return { configured: false, issues: [] }; // public SonarQube Cloud projects are readable without a token
  const host = env.SONAR_HOST_URL ?? "https://sonarcloud.io";
  const auth = Buffer.from(`${env.SONAR_TOKEN}:`).toString("base64");
  const url = `${host}/api/issues/search?componentKeys=${encodeURIComponent(env.SONAR_PROJECT_KEY)}&resolved=false&ps=50`;
  const res = await fetch(url, { headers: env.SONAR_TOKEN ? { authorization: `Basic ${auth}` } : {}, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) return { configured: true, error: `SonarQube API ${res.status}`, issues: [] };
  const body = await res.json();
  return {
    configured: true, total: body.total ?? 0,
    issues: (body.issues ?? []).slice(0, 20).map((i) => ({
      rule: i.rule, severity: i.severity, type: i.type, message: i.message, component: i.component, line: i.line ?? null,
    })),
  };
}

/** The crew. Each agent is an Omega tool with a clear role; outputs are handed
 *  to the next agent through the workflow graph (see workflow.mjs). */
export function createCrew(ctx) {
  const { config, logger, env = process.env } = ctx;

  const scout = tool({
    name: "scout",
    description: "Scout: check outdated packages, tech-debt markers and SonarQube issues in the target project.",
    inputSchema: { type: "object", properties: { cycle: { type: "number" } }, required: ["cycle"] },
    execute: async ({ cycle }) => {
      logger.log("Scout", `cycle ${cycle}: inspecting ${config.targetDir}`);
      const pkgFile = join(config.targetDir, "package.json");
      const pkg = existsSync(pkgFile) ? JSON.parse(readFileSync(pkgFile, "utf8")) : {};
      const deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
      const outdated = [];
      for (const [name, range] of Object.entries(deps)) {
        try {
          const latest = await latestVersion(name);
          const kind = updateKind(range, latest);
          if (kind !== "none") outdated.push({ name, current: range, latest, kind, safe: kind !== "major" });
        } catch (e) {
          logger.log("Scout", `could not check ${name}: ${e.message}`);
        }
      }
      const techDebt = scanTechDebt(config.targetDir);
      const sonar = await sonarIssues(env).catch((e) => ({ configured: true, error: e.message, issues: [] }));
      logger.log("Scout", `found ${outdated.length} outdated package(s) (${outdated.filter((o) => o.safe).length} safe), ${techDebt.length} tech-debt marker(s), SonarQube ${sonar.configured ? `${sonar.total ?? sonar.issues.length} open issue(s)` : "not configured"}`);
      return { cycle, target: pkg.name ?? config.targetDir, outdated, techDebt, sonar };
    },
  });

  const fixer = tool({
    name: "fixer",
    description: "Fixer: prepare safe dependency fixes as a PR draft; hand code fixes to Tirion when enabled. Never auto-merges.",
    inputSchema: { type: "object", properties: { scout: obj }, required: ["scout"] },
    execute: async ({ scout: found }) => {
      const safe = (found.outdated ?? []).filter((o) => o.safe);
      const risky = (found.outdated ?? []).filter((o) => !o.safe);
      const dir = join(config.runsDir, "fixes");
      mkdirSync(dir, { recursive: true });
      const draftFile = join(dir, `cycle-${found.cycle}-pr-draft.md`);
      const lines = [
        `# PR draft — dependency updates (cycle ${found.cycle}, ${new Date().toISOString()})`,
        "", "Prepared by the Night Shift Fixer agent. **Not applied, not merged — needs human approval.**", "",
        "## Safe updates (patch/minor)", "",
        ...(safe.length ? safe.map((o) => `- \`${o.name}\` ${o.current} → ${o.latest} (${o.kind}) — \`npm install ${o.name}@${o.latest}\``) : ["- none"]),
        "", "## Held back (major — needs a human decision)", "",
        ...(risky.length ? risky.map((o) => `- \`${o.name}\` ${o.current} → ${o.latest} (major)`) : ["- none"]),
        "", "## Tech-debt markers for Tirion / a human", "",
        ...((found.techDebt ?? []).length ? found.techDebt.map((t) => `- ${t.kind} ${t.file}:${t.line} ${t.note}`) : ["- none"]),
        "",
      ];
      writeFileSync(draftFile, lines.join("\n"));
      logger.log("Fixer", `wrote PR draft ${draftFile} (${safe.length} safe, ${risky.length} held back)`);

      let tirion = { attempted: false, reason: "NIGHT_SHIFT_TIRION not set to 1" };
      if (config.useTirion) {
        const prompt = `In this project, fix only these safe dependency updates and tech-debt markers, then run the tests. Do not commit. Safe updates: ${safe.map((o) => `${o.name} to ${o.latest}`).join(", ") || "none"}. Markers: ${(found.techDebt ?? []).map((t) => `${t.file}:${t.line}`).join(", ") || "none"}.`;
        try {
          const { stdout } = await run("tirion", ["--prompt", prompt], { cwd: config.targetDir, timeout: 10 * 60_000, maxBuffer: 4 * 1024 * 1024 });
          tirion = { attempted: true, ok: true, outputTail: stdout.slice(-2000) };
          logger.log("Fixer", "Tirion completed a fix pass (uncommitted; awaiting human review)");
        } catch (e) {
          tirion = { attempted: true, ok: false, error: String(e.message).slice(0, 500) };
          logger.log("Fixer", `Tirion pass failed: ${tirion.error}`);
        }
      }
      return { draftFile, safeCount: safe.length, heldBack: risky.map((o) => o.name), tirion };
    },
  });

  const auditor = tool({
    name: "auditor",
    description: "Auditor: run the target's tests and check the SonarQube quality gate. Nothing ships without this.",
    inputSchema: { type: "object", properties: { scout: obj, fixer: obj }, required: ["scout", "fixer"] },
    execute: async () => {
      const demoDelay = Number(env.NIGHT_SHIFT_DEMO_DELAY_SEC ?? 0);
      if (demoDelay > 0) { // demo aid: widens the pull-the-plug window on camera
        logger.log("Auditor", `demo delay ${demoDelay}s (kill the process now to test crash-resume)`);
        await new Promise((r) => setTimeout(r, demoDelay * 1000));
      }
      let tests = { ran: false, reason: "no test script in target package.json" };
      const pkgFile = join(config.targetDir, "package.json");
      const pkg = existsSync(pkgFile) ? JSON.parse(readFileSync(pkgFile, "utf8")) : {};
      if (pkg.scripts?.test) {
        try {
          const { stdout } = await run("npm", ["test", "--silent"], { cwd: config.targetDir, timeout: 5 * 60_000, maxBuffer: 4 * 1024 * 1024 });
          tests = { ran: true, passed: true, outputTail: stdout.slice(-1000) };
        } catch (e) {
          tests = { ran: true, passed: false, outputTail: String(e.stdout ?? e.message).slice(-1000) };
        }
      }
      let qualityGate = { configured: config.sonarConfigured, status: config.sonarConfigured ? "unknown" : "not configured (set SONAR_PROJECT_KEY)" };
      if (config.sonarConfigured) {
        try {
          const host = env.SONAR_HOST_URL ?? "https://sonarcloud.io";
          const auth = Buffer.from(`${env.SONAR_TOKEN}:`).toString("base64");
          const res = await fetch(`${host}/api/qualitygates/project_status?projectKey=${encodeURIComponent(env.SONAR_PROJECT_KEY)}`,
            { headers: env.SONAR_TOKEN ? { authorization: `Basic ${auth}` } : {}, signal: AbortSignal.timeout(20_000) });
          qualityGate.status = res.ok ? (await res.json()).projectStatus?.status ?? "unknown" : `API ${res.status}`;
        } catch (e) { qualityGate.status = `error: ${e.message}`; }
      }
      logger.log("Auditor", `tests ${tests.ran ? (tests.passed ? "passed" : "FAILED") : "not run"}; SonarQube quality gate: ${qualityGate.status}`);
      return { tests, qualityGate };
    },
  });

  return { scout, fixer, auditor };
}

export const reporterSpec = (modelId) => ({
  id: "reporter",
  name: "Reporter",
  instructions: "You are the Night Shift Reporter. Write a short, honest morning-report summary from the facts you are given: what was found, what was prepared, what passed, and what needs a human. Never invent numbers.",
  model: modelId,
  tools: [], // strict allowlist: the reporter can never call scout/fixer/auditor itself
});
