/**
 * Lightweight persona checks. Run with:
 *   pnpm --filter @workspace/agent-studio exec tsx src/lib/jarvisPersona.check.ts
 */
import {
  DEFAULT_JARVIS_ADDRESS,
  formatExampleExchanges,
  jarvisCannedReply,
  resolveJarvisAddress,
  withAddress,
} from "./jarvisPersona";
import { parseNavigateIntent } from "./jarvisIntents";
import { canSelfUpdate, getBuildFlavor } from "./buildFlavor";

function assert(cond: unknown, message: string): void {
  if (!cond) throw new Error(message);
}

assert(DEFAULT_JARVIS_ADDRESS === "John", "default address should be John");
assert(resolveJarvisAddress() === "John", "empty settings resolve to John");
assert(resolveJarvisAddress("ma'am") === "ma'am", "custom address should win");
assert(resolveJarvisAddress("", "Jane Doe") === "Jane", "blank address falls back to first name");
assert(withAddress("Right away, {address}.", "captain") === "Right away, captain.", "placeholder fill");
assert(formatExampleExchanges("John").includes("On it, John."), "examples use address");
assert(formatExampleExchanges("John").toLowerCase().includes("friend") || formatExampleExchanges("John").includes("I'm here with you"), "examples sound like a friend");
assert(jarvisCannedReply("who are you", "John")?.includes("J.A.R.V.I.S."), "canned identity");
assert(parseNavigateIntent("take me to projects")?.path === "/projects", "navigate intent");
assert(parseNavigateIntent("hello") === null, "non-nav text");
assert(typeof getBuildFlavor() === "string", "flavor resolves");
assert(typeof canSelfUpdate() === "boolean", "self-update gate resolves");

console.log("jarvis persona checks passed");
console.log(`flavor=${getBuildFlavor()} canSelfUpdate=${canSelfUpdate()}`);
