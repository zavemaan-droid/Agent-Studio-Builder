import { loadData, saveData, KEYS } from "@/lib/storage";
import { normalizeHttpUrl } from "@/lib/jarvisWeb";

export interface SavedFileRecord {
  id: string;
  name: string;
  url: string;
  mime: string;
  size: number;
  savedAt: number;
  location: string;
}

const DB_NAME = "agent-studio-files";
const STORE = "files";
const MAX_BYTES = 8 * 1024 * 1024;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open file storage"));
  });
}

async function idbPut(id: string, blob: Blob): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Could not save file"));
  });
  db.close();
}

export async function idbGet(id: string): Promise<Blob | null> {
  const db = await openDb();
  const blob = await new Promise<Blob | null>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(id);
    req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error("Could not read file"));
  });
  db.close();
  return blob;
}

export function listSavedFiles(): SavedFileRecord[] {
  return loadData<SavedFileRecord[]>(KEYS.savedFiles, []);
}

function remember(record: SavedFileRecord): void {
  saveData(KEYS.savedFiles, [record, ...listSavedFiles().filter(item => item.id !== record.id)].slice(0, 80));
}

function filenameFromUrl(url: string, mime: string): string {
  try {
    const path = new URL(url).pathname;
    const last = decodeURIComponent(path.split("/").filter(Boolean).pop() || "download");
    if (last.includes(".")) return last.slice(0, 80);
  } catch { /* ignore */ }
  const ext = mime.split("/")[1]?.split(";")[0] || "bin";
  return `download.${ext}`;
}

function triggerBrowserDownload(blob: Blob, name: string): void {
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 1500);
}

export interface RetrieveResult {
  ok: boolean;
  message: string;
  record?: SavedFileRecord;
}

export async function retrieveFile(rawUrl: string, preferredName?: string): Promise<RetrieveResult> {
  const url = normalizeHttpUrl(rawUrl);
  if (!url) return { ok: false, message: "That doesn't look like a file URL I can fetch." };

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    if (blob.size > MAX_BYTES) {
      return { ok: false, message: `That file is ${(blob.size / 1024 / 1024).toFixed(1)} MB. I can save files up to 8 MB in the web app for now.` };
    }
    const mime = blob.type || "application/octet-stream";
    const name = (preferredName || filenameFromUrl(url, mime)).replace(/[^\w.\- ()]/g, "_");
    const id = `file-${Date.now()}`;
    await idbPut(id, blob);
    triggerBrowserDownload(blob, name);
    const record: SavedFileRecord = {
      id,
      name,
      url,
      mime,
      size: blob.size,
      savedAt: Date.now(),
      location: "Agent Studio Files (this device) and your browser downloads",
    };
    remember(record);
    return {
      ok: true,
      record,
      message: `Saved ${name} (${Math.max(1, Math.round(blob.size / 1024))} KB) to Agent Studio Files on this device, and started a browser download.`,
    };
  } catch {
    return {
      ok: false,
      message: `I couldn't read that file from inside the app. The site may block browser access. I can open it in the browser so you can save it yourself: ${url}`,
    };
  }
}

export async function downloadSavedFile(id: string): Promise<boolean> {
  const record = listSavedFiles().find(item => item.id === id);
  const blob = await idbGet(id);
  if (!record || !blob) return false;
  triggerBrowserDownload(blob, record.name);
  return true;
}
