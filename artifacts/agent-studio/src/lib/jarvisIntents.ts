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
  return JARVIS_PAGES.some(p => p.path === path);
}

export const AGENT_ROLES = ["architect", "builder", "designer", "qa", "packager"] as const;
export type MessageAgentRole = (typeof AGENT_ROLES)[number];

export function isAgentRole(value: string): value is MessageAgentRole {
  return (AGENT_ROLES as readonly string[]).includes(value);
}
