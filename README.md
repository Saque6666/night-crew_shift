# 🌙 Night Shift — Dependency Night Watch + Tech-Debt Crew

**In one line:** a small team of AI agents does the boring developer chore nobody
wants — watching dependencies and tech debt — overnight, by itself, and leaves a
morning report you can trust.

Built for the WeMakeDevs **Night Shift** hackathon: **built with Tirion** (Sonar's
coding agent), **run on Omega** (Future AGI's framework for long-running agent teams).

## The crew

| Agent | Job |
|---|---|
| **Scout** | Checks the target project's packages against the npm registry (outdated? patch/minor/major?), scans for `TODO`/`FIXME` tech-debt markers, and reads open SonarQube issues via the API when configured. |
| **Fixer** | Writes safe (patch/minor) updates as a **PR draft** in `runs/fixes/`; major updates are held back for a human. With `NIGHT_SHIFT_TIRION=1` it hands the fix list to `tirion --prompt`. **Nothing is ever auto-merged or committed.** |
| **Auditor** | Runs the target's test suite and checks the SonarQube quality gate status. |
| **Reporter** | An Omega agent step that summarises the cycle; the crew also regenerates `runs/morning-report-*.md` after every cycle. |

Agents hand work to each other through an **Omega workflow**
(`input → Scout → Fixer → Auditor → Reporter → output`, built with
`defineWorkflow` / `toolStep` / `agentStep` from `@future-agi/omega-core`).

## Crash-safety (the pull-the-plug test)

Omega checkpoints after every superstep. Our checkpoint saver writes each
checkpoint to `runs/omega-checkpoint.json` (temp file + rename) **before** the next
step starts, and session state to `runs/state.json`. Kill the process mid-cycle —
even `kill -9` — restart with the same command, and the crew resumes the
interrupted cycle from the last completed step via `AgentWorkflowRunner.resume`.
Finished steps do not repeat; the log shows the resume. This follows Omega's
cookbook 39 (crash-safe workflow) pattern.

## Run it

---

### Built with Tirion

This project was reviewed and improved by Tirion, Sonar's coding agent. Code quality and security are automatically checked by SonarQube Cloud.

---

Requires Node.js ≥ 22.18.

```bash
npm install

# Fast demo (3 minutes, cycles every 45s) — for the video / pull-the-plug test
npm run demo

# Smoke test (2 quick cycles, ~20s)
npm run smoke

# The real night shift: 6h05m wall-clock, a work cycle every 10 minutes,
# heartbeat log lines every minute. Leave it alone.
npm start

# Point it at your own project
NIGHT_SHIFT_TARGET=/path/to/your/project npm start

# Start a brand-new shift instead of resuming the saved one
node src/index.mjs --fresh
```

Every run writes a genuine, timestamped, append-only log to
`runs/night-shift-<timestamp>.log` and a morning report to
`runs/morning-report-<timestamp>.md`. Logs are never backdated or synthesised —
if the crew found nothing, the log honestly says so.

## Optional integrations (need your keys/accounts)

- **Tirion** — install from the Tirion site, sign in to a model, then
  `NIGHT_SHIFT_TIRION=1 npm start`. The Fixer then calls `tirion --prompt …`
  in the target directory. Without it, Fixer still prepares PR drafts.
- **SonarQube Cloud** — import this repo at sonarcloud.io (free for public
  projects), then set `SONAR_TOKEN` + `SONAR_PROJECT_KEY` (see `.env.example`).
  Scout then reads open issues and Auditor checks the quality gate each cycle.
  `sonar-project.properties` is a template — fill in your org/project key.
- **Live model for the Reporter** — by default the Reporter runs on Omega's
  built-in free `echo` model so the project works with **no API key**. The
  deterministic agents (Scout/Fixer/Auditor) do the real work either way.

## Tests

```bash
npm test
```

## Submission checklist

- [x] Public GitHub repo (started during the hackathon) with this README: https://github.com/Saque6666/night-crew_shift
- [x] SonarQube Cloud project linked, quality gate **passing** on `main`: https://sonarcloud.io/project/overview?id=Saque6666_night-crew_shift
- [ ] `runs/` log showing ≥ 6 hours of autonomous work
- [ ] Demo video ≤ 3 min: Tirion building it, agents working, pull-the-plug test
- [ ] Feedback form on Tirion + Omega
- [ ] (Bonus) X + LinkedIn posts tagging Sonar, Future AGI, WeMakeDevs
- [x] (Bonus) Star `future-agi/omega` on GitHub for the HomeView draw


## AI tools used

- **Tirion** (Sonar's coding agent, signed in with GitHub Copilot) — reviewed
  and improved this code; see `runs/tirion-session.log`.
- **Omega** (Future AGI) — the agent framework the crew runs on.
- **Muse (Baz)**, Meta's personal AI agent — helped scaffold the project,
  set up SonarQube Cloud, and produce the demo video.
