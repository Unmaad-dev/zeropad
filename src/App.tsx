import { useEffect, useRef, useState } from "react";
import { Monitor } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSidebar, deviceTitle, type Page } from "@/components/app-sidebar";
import { TitleBar } from "@/components/title-bar";
import { Toasts, useToasts } from "@/components/toasts";
import { ControllerPage, Notice } from "@/pages/controller-page";
import { ZeroPadMark } from "@/components/brand";
import { EmptyPage } from "@/pages/empty-page";
import { ProfilesPage } from "@/pages/profiles-page";
import { ProfileWorkbench } from "@/pages/profile-workbench";
import { DiagnosticsPage } from "@/pages/diagnostics-page";
import { AboutPage } from "@/pages/about-page";
import { useEngine } from "@/hooks/use-engine";
import {
  deleteProfile,
  desktop,
  refreshDevices,
  setPreview,
  stopOutput,
} from "@/lib/bridge";
import { checkUpdate } from "@/lib/updates";
import { playSound, useSoundLayer } from "@/lib/sounds";
import {
  defaultProfile,
  familyLabels,
  type DeviceSnapshot,
  type Profile,
} from "@/lib/types";

export default function App() {
  const { snapshot, error: engineError, refresh } = useEngine();
  const [page, setPage] = useState<Page>("controller");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{
    profile: Profile;
    isNew: boolean;
  } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Profile | null>(null);
  const [busy, setBusy] = useState(false);
  const [sampleEnabled, setSampleEnabled] = useState(false);
  const [outputSince, setOutputSince] = useState<number | null>(null);
  const { toasts, push, dismiss } = useToasts();
  useSoundLayer();
  useEffect(() => {
    if (!desktop) return;
    let active = true;
    void checkUpdate()
      .then((update) => {
        if (active && update)
          push(
            "success",
            <>
              <strong>ZeroPad {update.version} is available.</strong>{" "}
              <Button
                type="button"
                variant="link"
                className="h-auto p-0"
                onClick={() => setPage("about")}
              >
                Open updates
              </Button>
            </>,
          );
      })
      .catch(() => {
        /* About keeps the retry action and displays connection errors. */
      });
    return () => {
      active = false;
    };
  }, [push]);

  const devices = snapshot?.devices ?? [];
  const device: DeviceSnapshot | undefined =
    devices.find((item) => item.descriptor.id === selectedId) ??
    devices.find((item) => item.descriptor.id === snapshot?.outputDeviceId) ??
    devices.find((item) => item.descriptor.inputSupported) ??
    devices[0];
  const profile =
    snapshot?.profiles.find((item) => item.id === snapshot.activeProfileId) ??
    defaultProfile;
  const outputDevice = devices.find(
    (item) => item.descriptor.id === snapshot?.outputDeviceId,
  );

  async function run(action: () => Promise<unknown>, message?: string) {
    setBusy(true);
    try {
      await action();
      if (message) push("success", message);
      refresh();
      return true;
    } catch (cause) {
      push("error", String(cause).replace(/^Error:\s*/, ""));
      return false;
    } finally {
      setBusy(false);
    }
  }

  // Controllers coming and going: a toast and a sound, like plugging in a console pad.
  const known = useRef<Map<string, DeviceSnapshot> | null>(null);
  useEffect(() => {
    if (!snapshot) return;
    const current = new Map(snapshot.devices.map((d) => [d.descriptor.id, d]));
    const before = known.current;
    known.current = current;
    if (!before) return;
    for (const [id, d] of current) {
      if (!before.has(id)) {
        push(
          "device",
          <>
            <strong className="font-semibold">
              {familyLabels[d.descriptor.family]}
            </strong>{" "}
            connected
            {d.descriptor.transport === "bluetooth"
              ? " over Bluetooth"
              : " with USB"}
            .{!d.descriptor.inputSupported && " It isn’t supported yet."}
          </>,
        );
        playSound("connect");
      }
    }
    for (const [id, d] of before) {
      if (!current.has(id)) {
        push(
          "device",
          <>
            <strong className="font-semibold">
              {familyLabels[d.descriptor.family]}
            </strong>{" "}
            disconnected.
          </>,
        );
        playSound("disconnect");
      }
    }
  }, [snapshot, push]);

  // How long output has been running (client-side, from when we first saw it on).
  const outputId = snapshot?.outputDeviceId ?? null;
  const [trackedOutput, setTrackedOutput] = useState<string | null>(null);
  if (outputId !== trackedOutput) {
    setTrackedOutput(outputId);
    setOutputSince(outputId ? Date.now() : null);
  }

  function toggleSample() {
    const next = !sampleEnabled;
    setSampleEnabled(next);
    setPreview(next);
    refresh();
  }

  function scan() {
    void run(refreshDevices, "Scanning for controllers.");
  }

  function navigate(next: Page) {
    if (next !== page) playSound("tab");
    setPage(next);
    if (next !== "profiles") setEditing(null);
  }

  function editProfile(target: Profile, isNew = false) {
    setEditing({ profile: target, isNew });
    setPage("profiles");
  }

  function newProfile() {
    editProfile(
      {
        ...structuredClone(profile),
        id: crypto.randomUUID(),
        name: "New profile",
        description: "",
      },
      true,
    );
  }

  const crumbs =
    page === "controller"
      ? ["Controllers", device ? deviceTitle(device, devices) : "Connect"]
      : page === "profiles"
        ? editing
          ? ["Profiles", editing.isNew ? "New" : editing.profile.name]
          : ["Profiles"]
        : page === "diagnostics"
          ? ["Diagnostics"]
          : ["About"];

  return (
    <TooltipProvider>
      <div className="flex h-dvh min-h-0 flex-col bg-background text-foreground">
        <TitleBar
          onHome={() => navigate("controller")}
          crumbs={crumbs}
          snapshot={snapshot}
          outputName={outputDevice ? deviceTitle(outputDevice, devices) : null}
          busy={busy}
          onStop={() => {
            playSound("close");
            void run(stopOutput, "Xbox controller mode is off.");
          }}
          onShowOutput={() => {
            if (!outputDevice) return;
            setSelectedId(outputDevice.descriptor.id);
            navigate("controller");
          }}
        />

        <div className="flex min-h-0 flex-1">
          <AppSidebar
            snapshot={snapshot}
            page={page}
            selectedId={device?.descriptor.id ?? null}
            busy={busy}
            onSelectDevice={(id) => {
              setSelectedId(id);
              navigate("controller");
            }}
            onNavigate={navigate}
            onScan={scan}
          />

          <div className="flex min-w-0 flex-1 flex-col">
            <main className="@container min-h-0 flex-1 overflow-y-auto">
              <div
                key={
                  page === "controller"
                    ? `controller-${device?.descriptor.id ?? "none"}`
                    : page
                }
                className="mx-auto w-full max-w-[90rem] space-y-5 px-6 py-6 duration-300 animate-in fade-in-0 slide-in-from-bottom-1"
              >
                {!desktop && (
                  <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-card/60 px-4 py-2.5 text-[13px]">
                    <Monitor className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 text-muted-foreground">
                      Browser preview · hardware and Xbox output run in the
                      desktop app.
                    </span>
                    <Button variant="ghost" size="sm" onClick={toggleSample}>
                      {sampleEnabled ? "Clear sample" : "Use sample controller"}
                    </Button>
                  </div>
                )}

                {(engineError || snapshot?.engineError) && (
                  <Notice tone="error">
                    {engineError || snapshot?.engineError}
                  </Notice>
                )}

                {!snapshot && !engineError && (
                  <div className="grid place-items-center gap-4 rounded-2xl border border-border/70 bg-card/60 py-24 text-sm text-muted-foreground">
                    <ZeroPadMark size={56} className="mark-boot" />
                    Starting the controller engine…
                  </div>
                )}

                {snapshot &&
                  page === "controller" &&
                  (device ? (
                    <ControllerPage
                      key={device.descriptor.id}
                      snapshot={snapshot}
                      device={device}
                      profile={profile}
                      busy={busy}
                      run={run}
                      outputSince={outputSince}
                      onEditProfile={() => editProfile(profile)}
                      onOpenDiagnostics={() => navigate("diagnostics")}
                    />
                  ) : (
                    <EmptyPage
                      preview={!desktop}
                      busy={busy}
                      onScan={scan}
                      onSample={toggleSample}
                    />
                  ))}

                {snapshot &&
                  page === "profiles" &&
                  (editing ? (
                    <ProfileWorkbench
                      key={editing.profile.id}
                      profile={editing.profile}
                      isNew={editing.isNew}
                      device={device?.descriptor.inputSupported ? device : null}
                      activeId={snapshot.activeProfileId}
                      run={run}
                      busy={busy}
                      onClose={() => setEditing(null)}
                    />
                  ) : (
                    <ProfilesPage
                      snapshot={snapshot}
                      activeId={snapshot.activeProfileId}
                      busy={busy}
                      run={run}
                      onEdit={(item) =>
                        editProfile(
                          item,
                          !snapshot.profiles.some(
                            (saved) => saved.id === item.id,
                          ),
                        )
                      }
                      onNew={newProfile}
                      onDelete={setPendingDelete}
                    />
                  ))}

                {snapshot && page === "diagnostics" && (
                  <DiagnosticsPage
                    snapshot={snapshot}
                    profile={profile}
                    busy={busy}
                    run={run}
                  />
                )}

                {page === "about" && (
                  <AboutPage
                    run={run}
                    snapshot={snapshot}
                    onOpenDiagnostics={() => navigate("diagnostics")}
                  />
                )}
              </div>
            </main>
          </div>
        </div>

        <Toasts toasts={toasts} onDismiss={dismiss} />

        {pendingDelete && (
          <Dialog
            open
            onOpenChange={(open) => {
              if (!open) setPendingDelete(null);
            }}
          >
            <DialogContent>
              <DialogHeader>
                <DialogTitle className="font-hud text-xl font-bold tracking-[0.04em] uppercase">
                  Delete {pendingDelete.name}?
                </DialogTitle>
                <DialogDescription>
                  This removes the saved profile from this{" "}
                  {desktop ? "PC" : "browser"}. It can’t be undone.
                </DialogDescription>
              </DialogHeader>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="ghost" onClick={() => setPendingDelete(null)}>
                  Keep profile
                </Button>
                <Button
                  variant="destructive"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await deleteProfile(pendingDelete.id);
                      setPendingDelete(null);
                    }, "Profile deleted.").then((ok) => {
                      if (ok) playSound("close");
                    })
                  }
                >
                  Delete profile
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>
    </TooltipProvider>
  );
}
