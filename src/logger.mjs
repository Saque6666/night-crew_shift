import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

/** Append-only, timestamped log. Every line carries a real ISO timestamp taken
 *  at write time — nothing is backdated or synthesised. */
export class Logger {
  constructor(file) {
    this.file = file;
    mkdirSync(dirname(file), { recursive: true });
  }
  log(agent, message) {
    const line = `[${new Date().toISOString()}] [${agent}] ${message}`;
    appendFileSync(this.file, line + "\n");
    console.log(line);
    return line;
  }
}
