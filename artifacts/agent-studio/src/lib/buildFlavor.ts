/**
 * Build flavor gate.
 *
 * Master builds (John's personal copy) may run the self-upgrade pipeline.
 * Distributable builds must not self-update; they only receive updates that
 * come from the master.
 *
 * Resolution order:
 * 1. VITE_AGENT_STUDIO_FLAVOR=master | distributable (explicit)
 * 2. Vite dev server defaults to master so local private testing still works
 * 3. Production / Play builds default to distributable
 */

export type BuildFlavor = "master" | "distributable";

function readFlavorEnv(): string {
  try {
    return String(import.meta.env.VITE_AGENT_STUDIO_FLAVOR ?? "").trim().toLowerCase();
  } catch {
    return "";
  }
}

export function getBuildFlavor(): BuildFlavor {
  const raw = readFlavorEnv();
  if (raw === "master") return "master";
  if (raw === "distributable") return "distributable";
  try {
    if (import.meta.env.DEV) return "master";
  } catch {
    /* non-Vite runtime */
  }
  return "distributable";
}

export function isMasterBuild(): boolean {
  return getBuildFlavor() === "master";
}

/** Self-upgrade / installer / agent-prompt mutation is master-only. */
export function canSelfUpdate(): boolean {
  return isMasterBuild();
}
