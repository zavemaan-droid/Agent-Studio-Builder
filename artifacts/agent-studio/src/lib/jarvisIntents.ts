export interface JarvisPage {
  path: string;
  label: string;
  keywords: string[];
}

export const JARVIS_PAGES: JarvisPage[] = [
  { path: "/dashboard",  label: "Dashboard",   keywords: ["dashboard", "home screen", "overview", "home"] },
  { path: "/studio",     label: "Studio",      keywords: ["studio", "start build", "build studio"] },
  { path: "/projects",   label: "Projects",    keywords: ["projects", "built apps", "my apps", "your apps", "finished app"] },
  { path: "/assistant",  label: "Assistant",   keywords: ["assistant", "chat", "jarvis chat"] },
  { path: "/memory",     label: "Memory Bank", keywords: ["memory bank", "memories", "memory"] },
  { path: "/training",   label: "Training",    keywords: ["training", "lessons", "modules"] },
  { path: "/settings",   label: "Settings",    keywords: ["settings", "groq key", "github token", "api key"] },
  { path: "/agents",     label: "Agents",      keywords: ["agents", "agent pipeline", "build pipeline"] },
  { path: "/library",    label: "Library",     keywords: ["library", "templates", "template"] },
  { path: "/video",      label: "Video",       keywords: ["video", "videos", "tutorial"] },
  { path: "/repair",     label: "Repair",      keywords: ["repair", "fix app", "upgrade app"] },
  { path: "/rebuild",    label: "Rebuild",     keywords: ["rebuild"] },
  { path: "/editor",     label: "Editor",      keywords: ["editor", "code editor"] },
  { path: "/assets",     label: "Assets",      keywords: ["assets", "asset generator"] },
  { path: "/browser",    label: "Browser",     keywords: ["browser", "in-app browser"] },
  { path: "/files",      label: "Files",       keywords: ["files", "downloads", "saved files"] },
];

const NAV_VERB = /\b(take me(?: to)?|go to|show me|navigate(?: to)?|open|bring me(?: to)?|switch to|get to)\b/i;

export function wantsNavigation(text: string): boolean {
  return NAV_VERB.test(text);
}

export function detectNavTargets(text: string): JarvisPage[] {
  const lower = text.toLowerCase();
  const found: JarvisPage[] = [];
  for (const page of JARVIS_PAGES) {
    if (page.keywords.some(k => lower.includes(k))) {
      if (!found.some(f => f.path === page.path)) found.push(page);
    }
    if (found.length >= 2) break;
  }
  return found;
}

/** If the user clearly asked to open one page, return that page. */
export function parseNavigateIntent(text: string): JarvisPage | null {
  if (!wantsNavigation(text)) return null;
  const targets = detectNavTargets(text);
  return targets.length === 1 ? targets[0]! : null;
}

export function isKnownJarvisPath(path: string): boolean {
  const base = path.split("?")[0] ?? path;
  return JARVIS_PAGES.some(p => p.path === base);
}

export interface BrowserIntent {
  url?: string;
  query?: string;
}

export interface WebIntent {
  kind: "news" | "lookup" | "fetch";
  query: string;
}

const NEWS_RE = /^(?:(?:hey |ok |okay )?jarvis[,:]?\s+)?(?:what(?:'s| is) the (?:latest )?news(?: on| about)?|latest news(?: on| about)?|news(?: on| about)|headlines(?: on| about)?|current news(?: on| about)?)\s*(.*)$/i;
const LOOKUP_RE = /^(?:(?:hey |ok |okay )?jarvis[,:]?\s+)?(?:look up|lookup|search(?: the web)?(?: for)?|find out(?: about)?|google)\s+(.+)$/i;
const FETCH_RE = /^(?:(?:hey |ok |okay )?jarvis[,:]?\s+)?(?:read|summarize|fetch|open and summarize)\s+(https?:\/\/\S+|(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/\S*)?)$/i;
const BROWSER_OPEN_RE = /^(?:(?:hey |ok |okay )?jarvis[,:]?\s+)?(?:open|browse(?: to)?|go to|launch)\s+(.+?)(?:\s+in the (?:in-app )?browser)?$/i;

export function parseNewsIntent(text: string): WebIntent | null {
  const match = text.trim().match(NEWS_RE);
  if (!match) return null;
  return { kind: "news", query: (match[1] ?? "").trim() || "top stories" };
}

export function parseLookupIntent(text: string): WebIntent | null {
  const match = text.trim().match(LOOKUP_RE);
  if (!match?.[1]) return null;
  return { kind: "lookup", query: match[1].trim() };
}

export function parseFetchIntent(text: string): WebIntent | null {
  const match = text.trim().match(FETCH_RE);
  if (!match?.[1]) return null;
  return { kind: "fetch", query: match[1].trim() };
}

export function parseWebIntent(text: string): WebIntent | null {
  return parseNewsIntent(text) ?? parseLookupIntent(text) ?? parseFetchIntent(text);
}

export interface DownloadIntent {
  url: string;
  name?: string;
}

const DOWNLOAD_RE = /^(?:(?:hey |ok |okay )?jarvis[,:]?\s+)?(?:download|save|retrieve|fetch|get|pull)\s+(?:the\s+)?(?:file|asset|image|resource)?\s*(?:from\s+)?(https?:\/\/\S+|(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/\S*)?)(?:\s+(?:as|named)\s+(.+))?$/i;

export function parseDownloadIntent(text: string): DownloadIntent | null {
  const match = text.trim().match(DOWNLOAD_RE);
  if (!match?.[1]) return null;
  return { url: match[1], name: match[2]?.trim() };
}

export function parseBrowserIntent(text: string): BrowserIntent | null {
  const trimmed = text.trim();
  if (/^(?:(?:hey |ok |okay )?jarvis[,:]?\s+)?(?:open|show|launch)(?: the)?(?: in-app)? browser\.?$/i.test(trimmed)) {
    return {};
  }
  const wantsBrowser = /\bin the (?:in-app )?browser\b/i.test(trimmed) || /^(?:browse(?: to)?|open)\s+https?:\/\//i.test(trimmed);
  if (!wantsBrowser) return null;
  const match = trimmed.match(BROWSER_OPEN_RE);
  const target = (match?.[1] ?? trimmed).replace(/\s+in the (?:in-app )?browser$/i, "").trim();
  if (!target) return {};
  if (/^https?:\/\//i.test(target) || /^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+/i.test(target)) {
    return { url: target };
  }
  return { query: target };
}

export const AGENT_ROLES = ["architect", "builder", "designer", "qa", "packager"] as const;
export type MessageAgentRole = (typeof AGENT_ROLES)[number];

export function isAgentRole(value: string): value is MessageAgentRole {
  return (AGENT_ROLES as readonly string[]).includes(value);
}
