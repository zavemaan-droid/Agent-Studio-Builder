import { callAI } from "@/lib/ai";
import { jarvisNavigate } from "@/lib/jarvisVoice";
import { parseBrowserIntent, parseDownloadIntent, parseWebIntent } from "@/lib/jarvisIntents";
import { retrieveFile } from "@/lib/jarvisFiles";
import { buildJarvisChatSystemPrompt, jarvisSpoken, resolveJarvisAddress } from "@/lib/jarvisPersona";
import {
  browserPathForUrl,
  fetchPage,
  formatSourcesForReply,
  latestNews,
  normalizeHttpUrl,
  searchWeb,
  type WebLookupResult,
  type WebToolSettings,
} from "@/lib/jarvisWeb";

export interface JarvisWebTurnResult {
  handled: boolean;
  reply: string;
  path?: string;
}

async function summarizeForJohn(
  question: string,
  result: WebLookupResult,
  settings: WebToolSettings & { groqKey?: string; jarvisAddress?: string; userName?: string },
): Promise<string> {
  const address = resolveJarvisAddress(settings.jarvisAddress, settings.userName);
  if (!result.ok) {
    return jarvisSpoken(`I couldn't pull that in, {address}. ${result.message ?? "The lookup came back empty."}`, address)
      + formatSourcesForReply(result.sources);
  }

  try {
    const reply = await callAI(
      [
        {
          role: "system",
          content: `${buildJarvisChatSystemPrompt({ address, userName: settings.userName })}

You just received live web results. Answer using only those sources. Be clear and useful. Mention the source names. Do not invent headlines or URLs.`,
        },
        {
          role: "user",
          content: `${question}\n\nWeb results:\n${result.digest}`,
        },
      ],
      { groqKey: settings.groqKey },
    );
    return `${reply.trim()}${formatSourcesForReply(result.sources)}`;
  } catch {
    return jarvisSpoken(`Here's what I found, {address}.`, address)
      + `\n\n${result.digest}`
      + formatSourcesForReply(result.sources);
  }
}

export async function runJarvisWebTurn(
  userText: string,
  settings: WebToolSettings & {
    groqKey?: string;
    jarvisAddress?: string;
    userName?: string;
    browserEnabled?: boolean;
  },
): Promise<JarvisWebTurnResult> {
  const address = resolveJarvisAddress(settings.jarvisAddress, settings.userName);

  const download = parseDownloadIntent(userText);
  if (download) {
    const result = await retrieveFile(download.url, download.name);
    if (result.ok) {
      jarvisNavigate("/files");
      return {
        handled: true,
        reply: jarvisSpoken(`Done, {address}. ${result.message} You'll find it on the Files page.`, address),
        path: "/files",
      };
    }
    const url = result.message.match(/https?:\/\/\S+/)?.[0];
    if (url) jarvisNavigate(`/browser?url=${encodeURIComponent(url)}`);
    return { handled: true, reply: jarvisSpoken(`I couldn't save that one myself, {address}. ${result.message}`, address) };
  }

  const browser = parseBrowserIntent(userText);
  if (browser) {
    if (settings.browserEnabled === false) {
      return { handled: true, reply: jarvisSpoken("The in-app browser is turned off in Settings, {address}.", address) };
    }
    let url = browser.url ? normalizeHttpUrl(browser.url) : null;
    if (!url && browser.query) {
      const found = await searchWeb(browser.query, settings);
      url = found.sources[0]?.url ? normalizeHttpUrl(found.sources[0].url) : null;
    }
    const path = url ? browserPathForUrl(url) : "/browser";
    jarvisNavigate(path);
    const reply = url
      ? jarvisSpoken(`On it, {address}. Opening that in the browser.`, address)
      : jarvisSpoken(`On it, {address}. Opening the browser.`, address);
    return { handled: true, reply, path };
  }

  const web = parseWebIntent(userText);
  if (!web) return { handled: false, reply: "" };

  if (settings.webResearchEnabled === false) {
    return { handled: true, reply: jarvisSpoken("Web lookups are turned off in Settings, {address}.", address) };
  }

  const result = web.kind === "news"
    ? await latestNews(web.query, settings)
    : web.kind === "fetch"
      ? await fetchPage(web.query, settings)
      : await searchWeb(web.query, settings);

  const reply = await summarizeForJohn(userText, result, settings);
  return { handled: true, reply };
}
