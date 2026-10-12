import type { ReactNode } from "react";
import {
  Activity,
  CircleHelp,
  Layers2,
  Plus,
  RefreshCw,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { cn } from "cn";
import { ControllerThumb } from "@/components/controller-diagram";
import { Frame, Hud } from "@/components/hud";
import { lightbarLook } from "@/lib/feedback";
import { appVersion, releaseChannel } from "@/lib/version";
import { setSoundsEnabled, useSoundsEnabled } from "@/lib/sounds";
import { familyLabels, type DeviceSnapshot, type Snapshot } from "@/lib/types";

export type Page = "controller" | "profiles" | "diagnostics" | "about";

/** "DualSense", or "DualSense 2" when two of the same kind are connected. */
export function deviceTitle(device: DeviceSnapshot, devices: DeviceSnapshot[]) {
  const { family } = device.descriptor;
  if (family === "generic") return device.descriptor.name;
  const same = devices.filter((item) => item.descriptor.family === family);
  const label = familyLabels[family];
  if (same.length < 2) return label;
  return `${label} ${same.indexOf(device) + 1}`;
}

export function AppSidebar({
  snapshot,
  page,
  selectedId,
  busy,
  onSelectDevice,
  onNavigate,
  onScan,
}: {
  snapshot: Snapshot | null;
  page: Page;
  selectedId: string | null;
  busy: boolean;
  onSelectDevice: (id: string) => void;
  onNavigate: (page: Page) => void;
  onScan: () => void;
}) {
  const devices = snapshot?.devices ?? [];
  const supported = devices.filter(
    (device) => device.descriptor.inputSupported,
  );
  const unsupported = devices.filter(
    (device) => !device.descriptor.inputSupported,
  );
  const preview = snapshot?.mode === "preview";
  const scanning = busy || Boolean(snapshot?.scanning);
  const sounds = useSoundsEnabled();

  return (
    <aside className="flex w-[15.5rem] shrink-0 flex-col border-r border-sidebar-border bg-sidebar">
      <nav
        aria-label="Main navigation"
        className="flex-1 space-y-6 overflow-y-auto px-3 pt-4 pb-3"
      >
        <div>
          <div className="mb-2.5 flex items-center justify-between pr-1 pl-2">
            <button
              type="button"
              data-sound=""
              onClick={() => onNavigate("controller")}
              className="flex items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <Hud
                className={cn(
                  "text-[10px] tracking-[0.22em] transition-colors hover:text-foreground",
                  page === "controller" && "text-foreground/90",
                )}
              >
                Controllers
              </Hud>
              {devices.length > 0 && (
                <span
                  aria-hidden="true"
                  className="rounded-[4px] bg-muted px-1 font-mono text-[10px] text-muted-foreground"
                >
                  {devices.length}
                </span>
              )}
            </button>
            <button
              type="button"
              data-sound=""
              onClick={onScan}
              disabled={busy || preview}
              aria-label="Scan for controllers"
              title={scanning ? "Scanning…" : "Scan for controllers"}
              className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
            >
              <RefreshCw className={cn("size-3.5", scanning && "spin")} />
            </button>
          </div>
          {snapshot?.scanning && (
            <div
              aria-live="polite"
              className="mb-2 flex items-center gap-2 px-2 text-[11px] text-muted-foreground"
            >
              <span className="relative h-[2px] flex-1 overflow-hidden rounded-full bg-foreground/[0.07]">
                <span className="scan-sweep absolute inset-y-0 w-1/3 rounded-full bg-[oklch(0.74_0.16_225)]" />
              </span>
              Scanning
            </div>
          )}

          {devices.length === 0 ? (
            <button
              type="button"
              data-sound=""
              onClick={() => onNavigate("controller")}
              className="group/frame relative flex w-full items-center gap-3 rounded-lg border border-dashed border-border px-3 py-3.5 text-left transition-colors hover:border-foreground/25"
            >
              <Frame radius={6} />
              <span className="grid size-10 shrink-0 place-items-center rounded-md border border-border bg-background/40 text-muted-foreground">
                <Plus className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-semibold">
                  Connect a controller
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  USB or Bluetooth
                </span>
              </span>
            </button>
          ) : (
            <div className="space-y-2">
              {supported.map((device) => (
                <DeviceCard
                  key={device.descriptor.id}
                  device={device}
                  title={deviceTitle(device, devices)}
                  selected={
                    page === "controller" && selectedId === device.descriptor.id
                  }
                  output={snapshot?.outputDeviceId === device.descriptor.id}
                  onSelect={() => onSelectDevice(device.descriptor.id)}
                />
              ))}
              {unsupported.length > 0 && (
                <>
                  <Hud className="block px-2 pt-2 text-[9px] tracking-[0.2em] text-muted-foreground/70">
                    Not supported yet
                  </Hud>
                  {unsupported.map((device) => (
                    <DeviceCard
                      key={device.descriptor.id}
                      device={device}
                      title={deviceTitle(device, devices)}
                      selected={
                        page === "controller" &&
                        selectedId === device.descriptor.id
                      }
                      output={false}
                      onSelect={() => onSelectDevice(device.descriptor.id)}
                    />
                  ))}
                </>
              )}
            </div>
          )}
        </div>

        <div>
          <Hud className="mb-2 block px-2 text-[10px] tracking-[0.22em]">
            Setup
          </Hud>
          <div className="space-y-0.5">
            <NavItem
              icon={<Layers2 />}
              label="Profiles"
              count={snapshot?.profiles.length}
              active={page === "profiles"}
              onClick={() => onNavigate("profiles")}
            />
            <NavItem
              icon={<Activity />}
              label="Diagnostics"
              active={page === "diagnostics"}
              onClick={() => onNavigate("diagnostics")}
            />
          </div>
        </div>
      </nav>

      <div className="space-y-1 border-t border-sidebar-border px-3 py-3">
        <NavItem
          icon={<CircleHelp />}
          label="About ZeroPad"
          active={page === "about"}
          onClick={() => onNavigate("about")}
        />
        <div className="flex items-center justify-between px-2 pt-1.5">
          <span className="font-mono text-[10px] text-muted-foreground">
            v{appVersion} {releaseChannel}
          </span>
          <button
            type="button"
            data-sound=""
            onClick={() => setSoundsEnabled(!sounds)}
            aria-pressed={sounds}
            aria-label={
              sounds ? "Turn interface sounds off" : "Turn interface sounds on"
            }
            title={sounds ? "Sounds on" : "Sounds off"}
            className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            {sounds ? (
              <Volume2 className="size-4" />
            ) : (
              <VolumeX className="size-4" />
            )}
          </button>
        </div>
      </div>
    </aside>
  );
}

/** A controller as a card: thumbnail lit in its lightbar colour, name, status and battery. */
function DeviceCard({
  device,
  title,
  selected,
  output,
  onSelect,
}: {
  device: DeviceSnapshot;
  title: string;
  selected: boolean;
  output: boolean;
  onSelect: () => void;
}) {
  const { descriptor, state } = device;
  const battery = state?.batteryPercent ?? null;
  const charging = state?.chargingStatus === "charging";
  const supported = descriptor.inputSupported;
  const live = Boolean(state);
  const low = battery !== null && battery <= 20 && !charging;

  return (
    <button
      type="button"
      data-sound=""
      onClick={onSelect}
      aria-current={selected ? "page" : undefined}
      data-selected={selected ? "" : undefined}
      className={cn(
        "group/frame relative block w-full rounded-lg border text-left transition-[background-color,border-color] duration-200",
        selected
          ? "border-foreground/20 bg-sidebar-accent"
          : "border-sidebar-border bg-background/20 hover:border-foreground/15 hover:bg-sidebar-accent/50",
        !supported && "opacity-60",
      )}
    >
      <Frame radius={6} />
      <span className="flex items-center gap-2.5 px-2.5 pt-2.5 pb-2">
        <span
          className={cn(
            "relative grid h-10 w-12 shrink-0 place-items-center rounded-md border",
            selected
              ? "border-foreground/10 bg-[radial-gradient(circle_at_50%_30%,color-mix(in_oklch,var(--primary)_22%,var(--well)),var(--well))]"
              : "border-border/60 bg-well",
          )}
        >
          <ControllerThumb
            className={cn(
              "h-6 w-auto transition-transform duration-300 ease-[cubic-bezier(.34,1.56,.64,1)] group-hover/frame:-rotate-3 group-hover/frame:scale-110",
              !supported && "grayscale",
            )}
            live={live}
            light={lightbarLook(device.feedback)}
          />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2">
            <span className="truncate text-[13px] font-semibold">{title}</span>
            {battery !== null && (
              <span
                className={cn(
                  "inline-flex shrink-0 items-center gap-0.5 font-mono text-[11px] tabular-nums",
                  low ? "text-destructive" : "text-muted-foreground",
                  charging && "text-success",
                )}
                title={charging ? "Charging" : "Battery"}
              >
                {charging && <Zap className="size-3 fill-current" />}
                {battery}%
              </span>
            )}
          </span>
          <span className="mt-1 flex items-center gap-1">
            <Chip tone={live ? "success" : "muted"}>
              {!supported ? "No adapter" : live ? "Live" : "Idle"}
            </Chip>
            <Chip tone="muted">
              {descriptor.transport === "bluetooth"
                ? "BT"
                : descriptor.transport === "usb"
                  ? "USB"
                  : "?"}
            </Chip>
            {output && <Chip tone="primary">Xbox</Chip>}
          </span>
        </span>
      </span>

      {/* Battery gauge along the bottom edge */}
      <span
        aria-hidden="true"
        className="mx-2.5 mb-2 block h-[3px] overflow-hidden rounded-full bg-foreground/[0.07]"
      >
        {battery !== null && (
          <span
            className={cn(
              "block h-full rounded-full transition-[width] duration-500",
              low
                ? "bg-destructive"
                : charging
                  ? "bg-success"
                  : "bg-foreground/45",
            )}
            style={{ width: `${battery}%` }}
          />
        )}
      </span>
    </button>
  );
}

function Chip({
  tone,
  children,
}: {
  tone: "success" | "muted" | "primary";
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-4 items-center rounded-[3px] px-1 font-hud text-[9px] leading-none font-bold tracking-[0.14em] uppercase",
        tone === "success" && "bg-success/15 text-success",
        tone === "muted" && "bg-muted text-muted-foreground",
        tone === "primary" && "bg-primary text-primary-foreground",
      )}
    >
      {children}
    </span>
  );
}

function NavItem({
  icon,
  label,
  count,
  active,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  count?: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-sound=""
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-colors [&_svg]:size-4",
        active
          ? "bg-sidebar-accent text-foreground"
          : "text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "-ml-2.5 h-4 w-[3px] rounded-r-full transition-colors",
          active ? "bg-foreground" : "bg-transparent",
        )}
      />
      {icon}
      <span className="flex-1 text-left">{label}</span>
      {count !== undefined && (
        <span
          aria-hidden="true"
          className="rounded-md bg-muted px-1.5 font-mono text-[10px] text-muted-foreground"
        >
          {count}
        </span>
      )}
    </button>
  );
}
