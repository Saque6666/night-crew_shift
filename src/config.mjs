import { resolve } from "node:path";

/** Parse CLI flags + env into a config object. No secrets are read here except
 *  presence checks; tokens stay in process.env and are never logged. */
export function parseConfig(argv = process.argv.slice(2), env = process.env) {
  const args = new Map();
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [key, inline] = a.slice(2).split("=", 2);
      args.set(key, inline ?? (argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "true"));
    }
  }
  const num = (key, envKey, fallback) => {
    const v = Number(args.get(key) ?? env[envKey] ?? fallback);
    return Number.isFinite(v) && v > 0 ? v : fallback;
  };
  const demo = args.has("demo");
  const smoke = args.has("smoke");
  return {
    demo,
    smoke,
    fresh: args.has("fresh"),
    // Total wall-clock run length. Default: 6h05m so the log genuinely covers >= 6 hours.
    durationMs: smoke ? 20_000 : num("duration-min", "NIGHT_SHIFT_DURATION_MIN", demo ? 3 : 365) * 60_000,
    // Time between work cycles. Default 10 min; demo 45s; smoke runs 2 quick cycles.
    intervalMs: smoke ? 4_000 : num("interval-sec", "NIGHT_SHIFT_INTERVAL_SEC", demo ? 45 : 600) * 1_000,
    heartbeatMs: smoke ? 2_000 : num("heartbeat-sec", "NIGHT_SHIFT_HEARTBEAT_SEC", demo ? 15 : 60) * 1_000,
    maxCycles: smoke ? 2 : num("max-cycles", "NIGHT_SHIFT_MAX_CYCLES", 10_000),
    targetDir: resolve(args.get("target") ?? env.NIGHT_SHIFT_TARGET ?? "sample-target"),
    runsDir: resolve(args.get("runs") ?? env.NIGHT_SHIFT_RUNS_DIR ?? "runs"),
    useTirion: env.NIGHT_SHIFT_TIRION === "1",
    sonarConfigured: Boolean(env.SONAR_PROJECT_KEY), // token optional for public projects
    liveModel: env.OMEGA_LIVE_MODEL ?? null,
  };
}
