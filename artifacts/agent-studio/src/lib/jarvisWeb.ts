/**
 * Client-side web tools for Jarvis.
 *
 * CORS choice: call providers that already allow browser requests.
 * No public CORS proxy. A later api-server proxy can wrap key-only APIs.
 *
 * Free / no key:
 * - Wikipedia Action + REST APIs (`origin=*`)
 * - DuckDuckGo Instant Answer (`access-control-allow-origin: *`)
 * - Google News RSS via rss2json
 *
 * Optional only:
 * - Self-hosted SearXNG URL for broader search
 * - Jina / rss2json keys if John later wants higher limits
 * The default path needs no account and no paid API.
 */

export interface WebSource {
  title: string;
  url: string;
  snippet: string;
  source: string;
}

export interface WebLookupResult {
  ok: boolean;
  query: string;
  sources: WebSource[];
  digest: string;
  message?: string;
}

export interface WebToolSettings {
  webResearchEnabled?: boolean;
  jinaKey?: string;
  rss2jsonKey?: string;
  searxngUrl?: string;
}

function envValue(name: "VITE_JINA_API_KEY" | "VITE_RSS2JSON_API_KEY"): string {
  try {
    return String(import.meta.env[name] ?? "").trim();
  } catch {
    return "";
  }
}

export function resolveJinaKey(settings?: WebToolSettings): string {
  return (settings?.jinaKey ?? "").trim() || envValue("VITE_JINA_API_KEY");
}

export function resolveRss2JsonKey(settings?: WebToolSettings): string {
  return (settings?.rss2jsonKey ?? "").trim() || envValue("VITE_RSS2JSON_API_KEY");
}

function stripHtml(value: string): string {
  return value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

async function fetchJson<T>(url: string, headers?: HeadersInit, timeoutMs = 12000): Promise<T> {
  const ctrl = new AbortController();
  const tid = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: "GET", headers, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json() as T;
  } finally {
    clearTimeout(tid);
  }
}

async function fetchText(url: string, headers?: HeadersInit, timeoutMs = 20000): Promise<string> {
  const ctrl = new AbortController();
  const tid = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: "GET", headers, signal: ctrl.signal });
    const text = await res.text();
    if (!res.ok) throw new Error(text.slice(0, 180) || `HTTP ${res.status}`);
    return text;
  } finally {
    clearTimeout(tid);
  }
}

export function normalizeHttpUrl(raw: string): string | null {
  let value = raw.trim().replace(/[),.;]+$/, "");
  if (!value) return null;
  if (!/^https?:\/\//i.test(value)) {
    if (/^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+([/:?#].*)?$/i.test(value)) {
      value = `https://${value}`;
    } else {
      return null;
    }
  }
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function browserPathForUrl(url: string): string {
  return `/browser?url=${encodeURIComponent(url)}`;
}

function formatDigest(query: string, sources: WebSource[]): string {
  if (sources.length === 0) return `No sources found for "${query}".`;
  return sources.map((item, index) =>
    `${index + 1}. ${item.title}\n${item.snippet}\nSource: ${item.source} — ${item.url}`
  ).join("\n\n");
}

async function searchWikipedia(query: string): Promise<WebSource[]> {
  const params = new URLSearchParams({
    action: "query",
    list: "search",
    srsearch: query,
    srlimit: "4",
    format: "json",
    origin: "*",
  });
  const data = await fetchJson<{ query?: { search?: { title: string; snippet: string }[] } }>(
    `https://en.wikipedia.org/w/api.php?${params.toString()}`
  );
  return (data.query?.search ?? []).map(hit => ({
    title: hit.title,
    url: `https://en.wikipedia.org/wiki/${encodeURIComponent(hit.title.replace(/ /g, "_"))}`,
    snippet: stripHtml(hit.snippet),
    source: "Wikipedia",
  }));
}

async function searchDuckDuckGo(query: string): Promise<WebSource[]> {
  const data = await fetchJson<{
    AbstractText?: string;
    AbstractURL?: string;
    Heading?: string;
    Answer?: string;
    RelatedTopics?: { Text?: string; FirstURL?: string }[];
  }>(`https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`);

  const sources: WebSource[] = [];
  if (data.AbstractText) {
    sources.push({
      title: data.Heading || query,
      url: data.AbstractURL || `https://duckduckgo.com/?q=${encodeURIComponent(query)}`,
      snippet: data.AbstractText,
      source: "DuckDuckGo",
    });
  } else if (data.Answer) {
    sources.push({
      title: query,
      url: `https://duckduckgo.com/?q=${encodeURIComponent(query)}`,
      snippet: data.Answer,
      source: "DuckDuckGo",
    });
  }
  for (const topic of data.RelatedTopics ?? []) {
    if (topic.Text && topic.FirstURL) {
      sources.push({
        title: topic.Text.slice(0, 80),
        url: topic.FirstURL,
        snippet: topic.Text,
        source: "DuckDuckGo",
      });
    }
    if (sources.length >= 4) break;
  }
  return sources;
}

async function searchJina(query: string, apiKey: string): Promise<WebSource[]> {
  const text = await fetchText(`https://s.jina.ai/?q=${encodeURIComponent(query)}`, {
    Authorization: `Bearer ${apiKey}`,
    Accept: "application/json",
    "X-Return-Format": "markdown",
  }, 20000);
  try {
    const json = JSON.parse(text) as { data?: { title?: string; url?: string; description?: string; content?: string }[] };
    return (json.data ?? []).slice(0, 5).map(item => ({
      title: item.title || query,
      url: item.url || "",
      snippet: (item.description || item.content || "").slice(0, 280),
      source: "Jina Search",
    })).filter(item => item.url);
  } catch {
    return [{
      title: `Jina search: ${query}`,
      url: `https://s.jina.ai/?q=${encodeURIComponent(query)}`,
      snippet: text.slice(0, 500),
      source: "Jina Search",
    }];
  }
}

export async function searchWeb(query: string, settings?: WebToolSettings): Promise<WebLookupResult> {
  const q = query.trim();
  if (!q) return { ok: false, query: q, sources: [], digest: "", message: "Tell me what to look up." };

  const sources: WebSource[] = [];
  const searx = (settings?.searxngUrl ?? "").trim().replace(/\/$/, "");
  if (searx) {
    try {
      const data = await fetchJson<{ results?: { title?: string; url?: string; content?: string }[] }>(
        `${searx}/search?q=${encodeURIComponent(q)}&format=json`
      );
      sources.push(...(data.results ?? []).slice(0, 5).map(item => ({
        title: item.title || q,
        url: item.url || "",
        snippet: item.content || "",
        source: "SearXNG",
      })).filter(item => item.url));
    } catch (err) { console.warn("[web] SearXNG failed:", (err as Error).message); }
  }

  const jinaKey = resolveJinaKey(settings);
  if (jinaKey) {
    try { sources.push(...await searchJina(q, jinaKey)); }
    catch (err) { console.warn("[web] Jina search failed:", (err as Error).message); }
  }

  try { sources.push(...await searchDuckDuckGo(q)); }
  catch (err) { console.warn("[web] DuckDuckGo failed:", (err as Error).message); }

  try { sources.push(...await searchWikipedia(q)); }
  catch (err) { console.warn("[web] Wikipedia search failed:", (err as Error).message); }

  const unique = sources.filter((item, index, all) =>
    item.snippet && all.findIndex(other => other.url === item.url) === index
  ).slice(0, 6);

  if (unique.length === 0) {
    return {
      ok: false,
      query: q,
      sources: [],
      digest: "",
      message: "I couldn't find a usable result from Wikipedia, DuckDuckGo, or the news feeds just now.",
    };
  }

  return { ok: true, query: q, sources: unique, digest: formatDigest(q, unique) };
}

export async function latestNews(topic: string, settings?: WebToolSettings): Promise<WebLookupResult> {
  const q = topic.trim() || "top stories";
  const feed = `https://news.google.com/rss/search?q=${encodeURIComponent(q === "top stories" ? "when:1d" : `${q} when:7d`)}&hl=en-US&gl=US&ceid=US:en`;
  const key = resolveRss2JsonKey(settings);
  const endpoint = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feed)}`;
  const headers: HeadersInit = key ? { "X-Api-Key": key } : {};

  try {
    const data = await fetchJson<{
      status?: string;
      items?: { title?: string; link?: string; pubDate?: string; author?: string }[];
      message?: string;
    }>(endpoint, headers, 15000);

    const sources = (data.items ?? []).slice(0, 6).map(item => {
      const title = item.title || "Untitled story";
      const publisher = title.includes(" - ") ? title.slice(title.lastIndexOf(" - ") + 3) : "Google News";
      return {
        title: title.replace(/\s+-\s+[^-]+$/, ""),
        url: item.link || feed,
        snippet: [publisher, item.pubDate].filter(Boolean).join(" · "),
        source: publisher,
      };
    });

    if (sources.length === 0) {
      return { ok: false, query: q, sources: [], digest: "", message: data.message || "No headlines came back for that topic." };
    }
    return { ok: true, query: q, sources, digest: formatDigest(q, sources) };
  } catch (err) {
    const fallback = await searchWeb(`${q} news`, settings);
    if (fallback.ok) return fallback;
    return {
      ok: false,
      query: q,
      sources: [],
      digest: "",
      message: `News lookup failed: ${(err as Error).message}`,
    };
  }
}

function wikipediaTitleFromUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (!parsed.hostname.endsWith("wikipedia.org")) return null;
    const match = parsed.pathname.match(/\/wiki\/([^/]+)/);
    return match ? decodeURIComponent(match[1]!) : null;
  } catch {
    return null;
  }
}

export async function fetchPage(url: string, settings?: WebToolSettings): Promise<WebLookupResult> {
  const normalized = normalizeHttpUrl(url);
  if (!normalized) {
    return { ok: false, query: url, sources: [], digest: "", message: "That doesn't look like a web address I can open." };
  }

  const wikiTitle = wikipediaTitleFromUrl(normalized);
  if (wikiTitle) {
    try {
      const data = await fetchJson<{ title?: string; extract?: string; content_urls?: { desktop?: { page?: string } } }>(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikiTitle)}`
      );
      const source: WebSource = {
        title: data.title || wikiTitle,
        url: data.content_urls?.desktop?.page || normalized,
        snippet: data.extract || "",
        source: "Wikipedia",
      };
      return { ok: true, query: normalized, sources: [source], digest: formatDigest(normalized, [source]) };
    } catch { /* fall through to Jina */ }
  }

  const jinaKey = resolveJinaKey(settings);
  const headers: Record<string, string> = {
    Accept: "text/plain",
    "X-Return-Format": "text",
  };
  if (jinaKey) headers.Authorization = `Bearer ${jinaKey}`;

  try {
    const text = await fetchText(`https://r.jina.ai/${normalized}`, headers, 25000);
    if (/AuthenticationRequiredError|blocked from performing anonymous/i.test(text)) {
      throw new Error("reader unavailable");
    }
    const snippet = text.replace(/\s+/g, " ").trim().slice(0, 1800);
    const source: WebSource = {
      title: normalized,
      url: normalized,
      snippet,
      source: "Jina Reader",
    };
    return { ok: true, query: normalized, sources: [source], digest: formatDigest(normalized, [source]) };
  } catch (err) {
    return {
      ok: false,
      query: normalized,
      sources: [{ title: normalized, url: normalized, snippet: "Open this page in the browser.", source: "Direct link" }],
      digest: "",
      message: "I couldn't read that page from here. I can still open it in the browser.",
    };
  }
}

export function formatSourcesForReply(sources: WebSource[]): string {
  if (sources.length === 0) return "";
  return `\n\nSources:\n${sources.map(item => `- ${item.title} (${item.source}): ${item.url}`).join("\n")}`;
}
