import { Channel, invoke } from "@tauri-apps/api/core";
import { desktop } from "./bridge";
import type { UpdateInfo } from "./generated/UpdateInfo";
import type { UpdateStatus } from "./generated/UpdateStatus";
import type { DownloadProgress } from "./generated/DownloadProgress";
export type { UpdateInfo, UpdateStatus, DownloadProgress };
export {
  repository as releaseRepository,
  channel as updateChannel,
} from "../../release.config.json";
function requireDesktop() {
  if (!desktop)
    throw new Error("Updates are available in the Windows desktop app.");
}
export async function getUpdateState(): Promise<UpdateStatus> {
  if (!desktop) return { info: null, downloaded: false };
  return invoke("get_update_state");
}
let checking: Promise<UpdateInfo | null> | null = null;
export async function checkUpdate(): Promise<UpdateInfo | null> {
  requireDesktop();
  checking ??= invoke<UpdateInfo | null>("check_update").finally(() => {
    checking = null;
  });
  return checking;
}
export async function downloadUpdate(
  onProgress: (progress: DownloadProgress) => void,
) {
  requireDesktop();
  const progress = new Channel<DownloadProgress>();
  progress.onmessage = onProgress;
  await invoke("download_update", { progress });
}
export async function installUpdate() {
  requireDesktop();
  await invoke("install_update");
}
