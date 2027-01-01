import { useState } from "react";
import { downloadSavedFile, listSavedFiles, type SavedFileRecord } from "@/lib/jarvisFiles";
import { Button } from "@/components/ui/button";
import { Download, FolderOpen } from "lucide-react";

export default function FilesPage() {
  const [files, setFiles] = useState<SavedFileRecord[]>(() => listSavedFiles());

  const refresh = () => setFiles(listSavedFiles());

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <div className="px-5 py-4 border-b border-border shrink-0">
        <h1 className="text-base font-semibold">Files</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Resources Jarvis saved on this device. Android will later use Capacitor Filesystem.
        </p>
      </div>
      <div className="p-5 space-y-3 max-w-2xl mx-auto w-full pb-24">
        {files.length === 0 && (
          <div className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
            No saved files yet. Ask Jarvis to download a URL.
          </div>
        )}
        {files.map(file => (
          <div key={file.id} className="rounded-xl border border-border bg-card p-4 flex items-start gap-3">
            <FolderOpen className="w-4 h-4 text-primary mt-0.5 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{file.name}</p>
              <p className="text-xs text-muted-foreground break-all">{file.url}</p>
              <p className="text-[11px] text-muted-foreground mt-1">
                {Math.max(1, Math.round(file.size / 1024))} KB · {file.location}
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={() => void downloadSavedFile(file.id).then(refresh)}>
              <Download className="w-3.5 h-3.5 mr-1.5" /> Save again
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
