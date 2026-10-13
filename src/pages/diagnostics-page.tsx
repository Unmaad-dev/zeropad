import { Check, Copy, ExternalLink, Minus, X } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Hud, Keycap, Panel, StatusDot } from "@/components/hud";
import { PageHeader } from "@/components/page-header";
import { deviceTitle } from "@/components/app-sidebar";
import { desktop, openLink } from "@/lib/bridge";
import { hex4 } from "@/lib/controls";
import { appVersion, releaseChannel } from "@/lib/version";
import { familyLabels, type Profile, type Snapshot } from "@/lib/types";
import type { Run } from "@/pages/controller-page";

type CheckState = "pass" | "fail" | "idle";

export function DiagnosticsPage({
  snapshot,
  profile,
  busy,
  run,
}: {
  snapshot: Snapshot;
  profile: Profile;
  busy: boolean;
  run: Run;
}) {
  const preview = snapshot.mode === "preview";
  const supported = snapshot.devices.filter((d) => d.descriptor.inputSupported);
  const live = supported.filter((d) => d.state);

  const checks: Array<{ state: CheckState; title: string; detail: string }> = [
    {
      state: snapshot.engineError ? "fail" : "pass",
      title: "Controller engine",
      detail:
        snapshot.engineError ??
        (desktop ? "Running · native HID" : "Browser preview"),
    },
    {
      state: supported.length ? "pass" : "fail",
      title: "Supported controller connected",
      detail: supported.length
        ? supported.map((d) => familyLabels[d.descriptor.family]).join(", ")
        : "Plug in or pair a supported PlayStation or Xbox-compatible controller",
    },
    {
      state: live.length ? "pass" : supported.length ? "fail" : "idle",
      title: "Input is flowing",
      detail: live.length
        ? `${live.map((d) => `${d.reportsPerSecond}/s`).join(", ")} reports`
        : "Move a stick. Close other controller tools if nothing arrives.",
    },
    {
      state: preview ? "idle" : snapshot.outputAvailable ? "pass" : "fail",
      title: "Xbox output driver",
      detail: snapshot.outputDetail,
    },
    {
      state: snapshot.outputDeviceId ? "pass" : "idle",
      title: "Xbox output running",
      detail: snapshot.outputDeviceId
        ? `From ${deviceName(snapshot, snapshot.outputDeviceId)} · ${profile.name}`
        : "Off — enable it from a controller's page",
    },
  ];

  async function copyDiagnostics() {
    const report = JSON.stringify(
      {
        app: "ZeroPad",
        version: appVersion,
        mode: snapshot.mode,
        output: snapshot.outputDetail,
        inputBackend: snapshot.inputBackendDetail,
        devices: snapshot.devices.map((d) => ({
          family: d.descriptor.family,
          name: d.descriptor.name,
          transport: d.descriptor.transport,
          vendorId: d.descriptor.vendorId,
          productId: d.descriptor.productId,
          inputSupported: d.descriptor.inputSupported,
          feedbackSupported: d.descriptor.feedbackSupported,
          lightbarSupported: d.descriptor.lightbarSupported,
          adapter: d.descriptor.adapter,
          reportsPerSecond: d.reportsPerSecond,
          lastError: d.lastError,
        })),
        engineError: snapshot.engineError,
      },
      null,
      2,
    );
    await navigator.clipboard.writeText(report);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Diagnostics"
        title="Connection check"
        description="Every step from your hands to the game, checked live."
        actions={
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void run(copyDiagnostics, "Diagnostics copied.")}
          >
            <Copy />
            Copy diagnostics
          </Button>
        }
      />

      <div className="grid gap-5 @4xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Panel
          title="Engine status"
          hint="Updates as things change."
          aside={
            <Keycap>
              {appVersion} {releaseChannel}
            </Keycap>
          }
          bodyClassName="p-2"
        >
          <ol className="divide-y divide-border/50">
            {checks.map((check, index) => (
              <li
                key={check.title}
                className="flex items-start gap-3 px-3 py-3"
              >
                <span
                  className={cn(
                    "mt-0.5 grid size-6 shrink-0 place-items-center rounded-full",
                    check.state === "pass" && "bg-success/15 text-success",
                    check.state === "fail" && "bg-warning/15 text-warning",
                    check.state === "idle" && "bg-muted text-muted-foreground",
                  )}
                >
                  {check.state === "pass" ? (
                    <Check className="size-3.5" strokeWidth={3} />
                  ) : check.state === "fail" ? (
                    <X className="size-3.5" strokeWidth={3} />
                  ) : (
                    <Minus className="size-3.5" strokeWidth={3} />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="text-sm font-semibold">{check.title}</span>
                  </div>
                  <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground [overflow-wrap:anywhere]">
                    {check.detail}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </Panel>

        <Panel title="If a game doesn’t respond" hint="Work down the list.">
          <ol className="space-y-4">
            {[
              {
                title: "Use one controller tool at a time",
                body: "Close DSX, DS4Windows and other remappers before starting ZeroPad.",
              },
              {
                title: "Enable Xbox mode, then restart the game",
                body: "Confirm live input and turn on Xbox controller mode before launching the game. Xbox controllers may also work directly in XInput games.",
              },
              {
                title: "If input is doubled, check Steam Input or HidHide",
                body: "Use one mapping path. If you need to hide the physical device, allow ZeroPad in HidHide first; hiding is optional and can block input if configured incorrectly.",
              },
            ].map((step, index) => (
              <li key={step.title} className="flex gap-3">
                <Keycap tone="light" className="mt-0.5">
                  {String(index + 1).padStart(2, "0")}
                </Keycap>
                <div>
                  <p className="text-sm font-semibold">{step.title}</p>
                  <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">
                    {step.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>
          <Button
            variant="outline"
            size="sm"
            className="mt-5"
            onClick={() =>
              void run(() =>
                openLink(
                  "https://docs.nefarius.at/projects/HidHide/Simple-Setup-Guide/",
                ),
              )
            }
          >
            HidHide setup guide
            <ExternalLink />
          </Button>
        </Panel>
      </div>

      <Panel title="Controller details" bodyClassName="p-0">
        {snapshot.devices.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-border/60">
                  {[
                    "Controller",
                    "Link",
                    "Adapter",
                    "Rate",
                    "Battery",
                    "ID",
                  ].map((heading) => (
                    <th key={heading} className="px-5 py-2.5 font-normal">
                      <Hud className="text-[10px]">{heading}</Hud>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {snapshot.devices.map((d) => (
                  <tr key={d.descriptor.id} className="align-top">
                    <td className="px-5 py-3">
                      <span className="flex items-center gap-2 font-medium">
                        <StatusDot
                          tone={d.state ? "success" : "muted"}
                          live={Boolean(d.state)}
                        />
                        {deviceTitle(d, snapshot.devices)}
                      </span>
                      <span className="mt-0.5 block pl-4 text-xs text-muted-foreground">
                        {d.descriptor.name}
                      </span>
                      {d.lastError && (
                        <span className="mt-1 block pl-4 text-xs text-destructive [overflow-wrap:anywhere]">
                          {d.lastError}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 capitalize">
                      {d.descriptor.transport}
                    </td>
                    <td className="px-5 py-3 text-muted-foreground">
                      {d.descriptor.adapter ?? "Not available"}
                    </td>
                    <td className="px-5 py-3 font-mono tabular-nums">
                      {d.reportsPerSecond}/s
                    </td>
                    <td className="px-5 py-3 font-mono tabular-nums">
                      {d.state?.batteryPercent != null
                        ? `${d.state.batteryPercent}%`
                        : "—"}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-muted-foreground">
                      {hex4(d.descriptor.vendorId)}:
                      {hex4(d.descriptor.productId)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-6 text-sm text-muted-foreground">
            No controller data yet. Connect a controller to see its details.
          </p>
        )}
      </Panel>
    </div>
  );
}

function deviceName(snapshot: Snapshot, id: string) {
  const device = snapshot.devices.find((d) => d.descriptor.id === id);
  return device ? deviceTitle(device, snapshot.devices) : "a controller";
}
