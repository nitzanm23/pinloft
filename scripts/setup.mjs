/**
 * PinLoft: first-time setup.
 *
 * Creates server/.env from server/.env.example (npm run setup) so there is one place to add an AI
 * provider's keys. An existing server/.env is never touched. The app also runs without this step,
 * using the mock provider.
 */

import { copyFileSync, existsSync } from "node:fs";

const example = "server/.env.example";
const target = "server/.env";

if (existsSync(target)) {
  console.log(`${target} already exists; nothing changed.`);
} else {
  copyFileSync(example, target);
  console.log(`Created ${target} from ${example}.`);
  console.log(
    "It starts with the mock provider. For real answers, set AI_PROVIDER and its keys there.",
  );
}
console.log("Next: npm run dev, then open http://localhost:5173");
