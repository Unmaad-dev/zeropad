import { useEffect, useRef, useState } from "react";
import { Download, ExternalLink, RefreshCw } from "lucide-react";
import { Panel, Stat } from "@/components/hud";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { desktop, openLink } from "@/lib/bridge";
import { appVersion } from "@/lib/version";
import {
  checkUpdate,
  downloadUpdate,
  getUpdateState,
  installUpdate,
  releaseRepository,
  updateChannel,
  type DownloadProgress,
  type UpdateInfo,
} from "@/lib/updates";

type Phase =
  | "idle"
  | "checking"
  | "current"
  | "available"
  | "downloading"
  | "ready"
  | "installing";
export function UpdatePanel() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [progress, setProgress] = useState<DownloadProgress>({
    downloaded: 0,
    total: null,
  });
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const operation = useRef(false);
  useEffect(() => {
    let active = true;
    void getUpdateState()
      .then(async (state) => {
        if (!active || operation.current) return;
        setUpdate(state.info);
        if (state.info) {
          setPhase(state.downloaded ? "ready" : "available");
          return;
        }
        if (!desktop) return;
        setPhase("checking");
        const result = await checkUpdate();
        if (!active || operation.current) return;
        setUpdate(result);
        setPhase(result ? "available" : "current");
      })
      .catch((cause) => {
        if (active) {
          setError(String(cause));
          setPhase("idle");
        }
      });
    return () => {
      active = false;
    };
  }, []);
  const busy =
    phase === "checking" || phase === "downloading" || phase === "installing";
  async function check() {
    if (operation.current) return;
    operation.current = true;
    setError(null);
    setPhase("checking");
    try {
      const result = await checkUpdate();
      setUpdate(result);
      const state = await getUpdateState();
      setPhase(result ? (state.downloaded ? "ready" : "available") : "current");
    } catch (cause) {
      setError(String(cause).replace(/^Error:\s*/, ""));
      setPhase("idle");
    } finally {
      operation.current = false;
    }
  }
  async function download() {
    if (operation.current) return;
    operation.current = true;
    setError(null);
    setPhase("downloading");
    setProgress({ downloaded: 0, total: null });
    try {
      await downloadUpdate(setProgress);
      setPhase("ready");
    } catch (cause) {
      setError(String(cause).replace(/^Error:\s*/, ""));
      setPhase("available");
    } finally {
      operation.current = false;
    }
  }
  async function install() {
    if (operation.current) return;
    operation.current = true;
    setConfirm(false);
    setError(null);
    setPhase("installing");
    try {
      await installUpdate();
    } catch (cause) {
      setError(String(cause).replace(/^Error:\s*/, ""));
      setPhase("ready");
    } finally {
      operation.current = false;
    }
  }
  const percent = progress.total
    ? Math.min(100, Math.floor((progress.downloaded / progress.total) * 100))
    : null;
  return (
    <>
      <Panel
        title="Updates"
        hint="New versions from Checkpoint Zero."
        aside={<Stat label={updateChannel} value={appVersion} />}
      >
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {!desktop
              ? "Check and install updates in the Windows desktop app."
              : phase === "current"
                ? "You have the latest published version on this channel."
                : phase === "checking"
                  ? "Checking for a new version..."
                  : phase === "downloading"
                    ? "Downloading and verifying your update..."
                    : phase === "ready"
                      ? "Your update is verified and ready to install."
                      : phase === "installing"
                        ? "Stopping controller output and starting setup..."
                        : update
                          ? `ZeroPad ${update.version} is available.`
                          : "Updates are checked automatically. You choose when to download and install."}
          </p>
          {update && (
            <div className="rounded-xl border border-border/70 bg-background/40 p-4">
              <h3 className="mb-2 font-semibold">
                What's new in {update.version}
              </h3>
              <p className="max-h-60 overflow-y-auto text-sm whitespace-pre-wrap text-muted-foreground">
                {update.notes || "Read the release notes for this version."}
              </p>
            </div>
          )}
          {phase === "downloading" && (
            <div className="space-y-2">
              <progress
                className="h-2 w-full accent-primary"
                aria-label="Update download"
                max={100}
                {...(percent === null ? {} : { value: percent })}
              />
              <p className="font-mono text-xs text-muted-foreground">
                {(progress.downloaded / 1048576).toFixed(1)} MB
                {progress.total
                  ? ` / ${(progress.total / 1048576).toFixed(1)} MB · ${percent}%`
                  : ""}
              </p>
            </div>
          )}
          {error && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
            >
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {phase !== "ready" && (
              <Button
                variant="outline"
                disabled={!desktop || busy}
                onClick={() => void check()}
              >
                <RefreshCw
                  className={phase === "checking" ? "animate-spin" : ""}
                />
                Check for updates
              </Button>
            )}
            {phase === "available" && (
              <Button onClick={() => void download()}>
                <Download />
                Download update
              </Button>
            )}
            {phase === "ready" && (
              <Button onClick={() => setConfirm(true)}>
                Install and restart
              </Button>
            )}
            <Button
              variant="ghost"
              onClick={() => {
                void openLink(
                  update?.releaseUrl ?? `${releaseRepository}/releases`,
                ).catch((cause) => setError(String(cause)));
              }}
            >
              <ExternalLink />
              View releases
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Downloads are verified with Checkpoint Zero's update signing key.
            Your saved profiles are kept.
          </p>
        </div>
      </Panel>
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Install ZeroPad {update?.version}?</DialogTitle>
            <DialogDescription>
              Finish your game first. ZeroPad will stop Xbox output and
              vibration, close for setup, then restart with Xbox mode off. Your
              saved profiles are kept.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirm(false)}>
              Later
            </Button>
            <Button onClick={() => void install()}>Install and restart</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
