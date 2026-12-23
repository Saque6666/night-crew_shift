import { writeFileSync } from "node:fs";

/** The morning report: short, honest, regenerated after every cycle so it is
 *  useful even if the process is killed before the shift ends. */
export function writeMorningReport(state) {
  const d = state.data;
  const cycles = d.cycles;
  const totalOutdated = cycles.reduce((n, c) => n + (c.outdated ?? 0), 0);
  const totalSafe = cycles.reduce((n, c) => n + (c.safeFixes ?? 0), 0);
  const last = cycles[cycles.length - 1];
  const lines = [
    `# 🌙 Night Shift — morning report`,
    "",
    `Good morning. Here is what happened while you were asleep:`,
    "",
    `- **Shift started:** ${d.startedAt}`,
    `- **Planned end:** ${d.deadlineAt}`,
    `- **Status:** ${d.status}${d.restarts ? ` (survived ${d.restarts} restart(s) — pull-the-plug proof is in the log)` : ""}`,
    `- **Work cycles completed:** ${cycles.length}`,
    `- **Outdated packages spotted:** ${totalOutdated} sighting(s) across cycles`,
    `- **Safe fixes prepared as PR drafts:** ${totalSafe} (nothing auto-merged, ever)`,
    last ? `- **Latest tests:** ${last.tests}` : `- **Latest tests:** no cycle finished yet`,
    last ? `- **SonarQube quality gate:** ${last.qualityGate}` : `- **SonarQube quality gate:** not checked yet`,
    "",
    `## Needs you`,
    "",
    ...(last?.heldBack?.length ? last.heldBack.map((n) => `- Decide on the major update: \`${n}\``) : ["- No major updates waiting on a decision."]),
    `- Review the PR drafts in \`runs/fixes/\` and approve what looks right.`,
    "",
    `## Cycle log`,
    "",
    ...(cycles.length
      ? cycles.map((c) => `- Cycle ${c.n} · ${c.startedAt} → ${c.endedAt} · outdated ${c.outdated}, safe fixes ${c.safeFixes}, tests ${c.tests}, gate ${c.qualityGate}`)
      : ["- No cycles completed yet."]),
    "",
    `Full timestamped log: \`${d.logFile}\``,
    "",
  ];
  writeFileSync(d.reportFile, lines.join("\n"));
  return d.reportFile;
}
