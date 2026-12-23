# Night Shift submission kit — deadline Wed 23 Dec 2026, 11:59 PM IST

Project: Dependency Night Watch + Tech-Debt Crew (Omega agents, Tirion-ready fixer, SonarQube gate check)
6-hour run: started 09:41 IST, ends ~15:47 IST. Log: runs/night-shift-2026-12-23T04-11-52.log

## Checklist
- [ ] Public GitHub repo pushed (main branch)
- [x] SonarQube Cloud imported, quality gate PASSED on main: https://sonarcloud.io/project/overview?id=Saque6666_night-crew_shift
- [ ] Tirion installed + signed in; used visibly in demo
- [ ] Final runs/ log + morning report committed after 15:47 IST
- [ ] Demo video ≤3:00 uploaded (YouTube unlisted / Loom), link copied
- [ ] Feedback form filled
- [ ] Optional: X + LinkedIn posts (tag Sonar, Future AGI, WeMakeDevs), links added
- [ ] Star future-agi/omega on GitHub (HomeView draw)
- [ ] Submit on WeMakeDevs project page before 23:59 IST

## Demo video script (≤3 min)
0:00–0:20 Hook: "Every team has boring chores: outdated packages, tech debt. Our crew does them overnight."
Show morning report headline.
0:20–0:50 Tirion: open project in Tirion, show it reviewing/improving a file (e.g. ask it to add a test or fix a Sonar issue), show SonarQube checks passing.
0:50–1:40 Agents at work: run `npm run demo`, narrate Scout → Fixer → Auditor → Reporter log lines; show PR draft in runs/fixes/ and morning report.
1:40–2:30 Pull-the-plug: with NIGHT_SHIFT_DEMO_DELAY_SEC=10, start demo, kill terminal mid-cycle, restart, show "RESUMED / resuming from checkpoint" and that Scout/Fixer do not repeat.
2:30–3:00 Proof: show 6-hour log timestamps (first/last lines), SonarQube quality gate Passed, GitHub repo. End with morning report "Needs you" line.

## Feedback form draft (edit to match your real experience)
What worked: Omega checkpoints made crash-resume straightforward; cookbook 39 pattern mapped cleanly to a real workflow. Tirion's built-in Sonar checks kept generated code clean.
What broke / friction: Omega tool-journal warning on resume was confusing at first; docs for long-running scheduled agents could show a full 6-hour example.
What's missing: A first-class "morning report" template and easier SonarQube issue → agent task handoff.

## Social post draft (X + LinkedIn)
Built for the Night Shift hackathon 🌙 Our Omega agent crew watches dependencies + tech debt overnight, drafts safe fixes for Tirion to apply, and only wakes us with a morning report. Crash-tested: pull the plug, it resumes from checkpoint.
@SonarSource @FutureAGI_ @WeMakeDevs
[repo link] [demo link]
LinkedIn: tag Sonar, Future AGI, WeMakeDevs pages instead of handles.

## Submission description draft
Dependency Night Watch + Tech-Debt Crew: a team of Omega agents (Scout, Fixer, Auditor, Reporter) that runs unattended for 6+ hours. Scout checks packages against the npm registry, scans TODO/FIXME debt, and reads SonarQube issues; Fixer drafts safe patch/minor updates as PR drafts (majors held back, nothing auto-merged) and can hand fixes to Tirion via `tirion --prompt`; Auditor runs tests and checks the SonarQube quality gate; Reporter writes an honest morning report. Omega checkpoints after every step, so a crash mid-cycle resumes without repeating finished work — shown live in the demo.
