import { useEffect, useMemo, useState } from "react";
import { useSearch } from "wouter";
import { useStudio } from "@/contexts/StudioContext";
import { Button } from "@/components/ui/button";
import { fetchPage, normalizeHttpUrl } from "@/lib/jarvisWeb";
import { ExternalLink, Globe, Loader2, RefreshCcw } from "lucide-react";

export default function BrowserPage() {
  const search = useSearch();
  const { settings } = useStudio();
  const initialUrl = useMemo(() => {
    const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
    return params.get("url") ?? "";
  }, [search]);

  const [draft, setDraft] = useState(initialUrl);
  const [url, setUrl] = useState(initialUrl);
  const [mode, setMode] = useState<"page" | "reader">("page");
  const [reader, setReader] = useState("");
  const [readerError, setReaderError] = useState("");
  const [loadingReader, setLoadingReader] = useState(false);

  useEffect(() => {
    setDraft(initialUrl);
    setUrl(initialUrl);
  }, [initialUrl]);

  const openUrl = (next: string) => {
    const normalized = normalizeHttpUrl(next);
    if (!normalized) return;
    setUrl(normalized);
    setDraft(normalized);
    setMode("page");
  };

  const loadReader = async () => {
    if (!url) return;
    setLoadingReader(true);
    setReaderError("");
    const result = await fetchPage(url, settings);
    if (result.ok) setReader(result.sources[0]?.snippet || result.digest);
    else {
      setReader("");
      setReaderError(result.message || "Couldn't read that page.");
    }
    setLoadingReader(false);
  };

  useEffect(() => {
    if (mode === "reader" && url) void loadReader();
  }, [mode, url]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="px-4 py-3 border-b border-border shrink-0 space-y-2">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-primary" />
          <h1 className="text-sm font-semibold">Browser</h1>
          <span className="text-[11px] text-muted-foreground">In-app view · Capacitor Browser later on Android</span>
        </div>
        <form
          className="flex gap-2"
          onSubmit={e => { e.preventDefault(); openUrl(draft); }}
        >
          <input
            value={draft}
            onChange={e => setDraft(e.target.value)}
            placeholder="https://"
            className="flex-1 bg-background border border-border rounded-lg px-3 py-2 text-sm outline-none focus:border-primary/50"
          />
          <Button type="submit" size="sm">Go</Button>
        </form>
        <div className="flex gap-2">
          <Button size="sm" variant={mode === "page" ? "default" : "outline"} onClick={() => setMode("page")}>Page</Button>
          <Button size="sm" variant={mode === "reader" ? "default" : "outline"} onClick={() => setMode("reader")}>Reader</Button>
          {url && (
            <Button size="sm" variant="outline" onClick={() => window.open(url, "_blank", "noopener,noreferrer")}>
              <ExternalLink className="w-3.5 h-3.5 mr-1.5" /> Open outside
            </Button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 bg-background">
        {!url && (
          <div className="h-full flex items-center justify-center p-6 text-center text-sm text-muted-foreground">
            Ask Jarvis to open a page, or type an address above.
          </div>
        )}
        {url && mode === "page" && (
          <iframe
            title="In-app browser"
            src={url}
            className="w-full h-full border-0 bg-white"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            referrerPolicy="no-referrer"
          />
        )}
        {url && mode === "reader" && (
          <div className="h-full overflow-y-auto p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground break-all">{url}</p>
              <Button size="sm" variant="outline" onClick={() => void loadReader()} disabled={loadingReader}>
                {loadingReader ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCcw className="w-3.5 h-3.5" />}
              </Button>
            </div>
            {readerError && <p className="text-sm text-destructive">{readerError}</p>}
            {reader && <pre className="whitespace-pre-wrap text-sm leading-relaxed font-sans">{reader}</pre>}
          </div>
        )}
      </div>
    </div>
  );
}
