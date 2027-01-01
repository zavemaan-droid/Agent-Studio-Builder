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
import { parseBrowserIntent, parseDownloadIntent, parseLookupIntent, parseNavigateIntent, parseNewsIntent } from "./jarvisIntents";
import { normalizeHttpUrl } from "./jarvisWeb";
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
assert(parseNewsIntent("what's the news on android")?.query === "android", "news intent");
assert(parseLookupIntent("look up samsung galaxy s20")?.query === "samsung galaxy s20", "lookup intent");
assert(parseBrowserIntent("open example.com in the browser")?.url === "example.com", "browser intent");
assert(parseDownloadIntent("download https://example.com/icon.png")?.url.includes("example.com"), "download intent");
assert(normalizeHttpUrl("example.com") === "https://example.com/", "url normalize");
assert(parseNavigateIntent("hello") === null, "non-nav text");
assert(typeof getBuildFlavor() === "string", "flavor resolves");
assert(typeof canSelfUpdate() === "boolean", "self-update gate resolves");

console.log("jarvis persona checks passed");
console.log(`flavor=${getBuildFlavor()} canSelfUpdate=${canSelfUpdate()}`);
