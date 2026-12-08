/**
 * PinLoft: development runner.
 *
 * Starts the API server and the Vite client together (npm run dev), prefixes each line with the
 * part it came from, and stops both when either one exits or Ctrl+C is pressed.
 */

import { spawn } from "node:child_process";

const parts = [
  { name: "server", color: 36, workspace: "@pinloft/server" },
  { name: "client", color: 35, workspace: "@pinloft/client" },
];

// --- Processes ---
const children = parts.map(({ name, color, workspace }) => {
  const child = spawn("npm", ["run", "dev", "-w", workspace], {
    stdio: ["inherit", "pipe", "pipe"],
    shell: process.platform === "win32",
  });
  const label = `\x1b[${color}m[${name}]\x1b[0m `;
  /** @param {NodeJS.WriteStream} target */
  const relay = (target) => (/** @type {Buffer} */ chunk) => {
    for (const line of chunk.toString().split(/\r?\n/))
      if (line) target.write(label + line + "\n");
  };
  child.stdout.on("data", relay(process.stdout));
  child.stderr.on("data", relay(process.stderr));
  child.on("exit", (code) => stop(code ?? 0));
  return child;
});

// --- Shutdown ---
let stopping = false;
/** @param {number} code */
function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) if (!child.killed) child.kill("SIGTERM");
  process.exitCode = code;
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
