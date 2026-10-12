import { useEffect, useState, type ReactNode } from "react";
import {
  Bluetooth,
  BatteryCharging,
  CircleAlert,
  CircleHelp,
  Power,
  SlidersHorizontal,
  Usb,
} from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ControllerFeedback } from "@/components/controller-feedback";
import { ControllerThumb } from "@/components/controller-diagram";
import { lightbarLook } from "@/lib/feedback";
import { ControllerStage, type StageView } from "@/components/controller-stage";
import {
  ButtonBoard,
  StickScope,
  TriggerMeter,
  shownState,
  triggerNames,
} from "@/components/input-monitor";
import { Hud, Panel, Stat, StatusDot } from "@/components/hud";
import { activateProfile, startOutput, stopOutput } from "@/lib/bridge";
import { hex4, remapCount } from "@/lib/controls";
import { playSound } from "@/lib/sounds";
import {
  familyLabels,
  neutralInput,
  type DeviceSnapshot,
  type ChargingStatus,
  type FeedbackSettings,
  type Profile,
  type Snapshot,
} from "@/lib/types";

export type Run = (
  action: () => Promise<unknown>,
  message?: string,
) => Promise<boolean>;

export function ControllerPage({
  snapshot,
  device,
  profile,
  busy,
  run,
  outputSince,
  onEditProfile,
  onOpenDiagnostics,
}: {
  snapshot: Snapshot;
  device: DeviceSnapshot;
  profile: Profile;
  busy: boolean;
  run: Run;
  outputSince: number | null;
  onEditProfile: () => void;
  onOpenDiagnostics: () => void;
}) {
  const [view, setView] = useState<StageView>("controller");
  // Lights & vibration edits, shared with the stage so the colour previews live.
  const [feedbackDraft, setFeedbackDraft] = useState<FeedbackSettings | null>(
    null,
  );
  const descriptor = device.descriptor;
  const family = descriptor.family;
  const preview = snapshot.mode === "preview";
  const live = Boolean(device.state);
  const raw = device.state ?? neutralInput;
  const mapped = device.mappedState ?? raw;
  const [l2, r2] = triggerNames(family);
  const battery = device.state?.batteryPercent ?? null;

  return (
    <div className="space-y-5">
      {/* ── Who this is ── */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <Hud className="inline-flex items-center gap-2">
            {descriptor.transport === "bluetooth" ? (
              <Bluetooth className="size-3.5" />
            ) : (
              <Usb className="size-3.5" />
            )}
            {familyLabels[family]} ·{" "}
            {descriptor.transport === "bluetooth"
              ? "Bluetooth"
              : descriptor.transport === "usb"
                ? "USB"
                : "Unknown link"}
          </Hud>
          <h1 className="mt-1.5 truncate font-hud text-3xl leading-none font-bold tracking-[0.02em] uppercase">
            {descriptor.name}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "inline-flex h-7 items-center gap-2 rounded-md border px-2.5 font-hud text-[11px] font-semibold tracking-[0.16em] uppercase",
              live
                ? "border-success/30 bg-success/10 text-success"
                : "border-border text-muted-foreground",
            )}
          >
            <StatusDot tone={live ? "success" : "muted"} live={live} />
            {preview
              ? "Sample controller"
              : live
                ? "Receiving input"
                : descriptor.inputSupported
                  ? "Waiting for input"
                  : "Adapter needed"}
          </span>
          <BatteryChip
            percent={battery}
            status={device.state?.chargingStatus ?? "unknown"}
          />
          {!preview && live && (
            <Stat label="Rate" value={`${device.reportsPerSecond}/s`} />
          )}
        </div>
      </header>

      {device.lastError && <Notice tone="error">{device.lastError}</Notice>}

      <ControllerStage
        device={device}
        state={shownState(device.state, device.mappedState, view)}
        view={view}
        onViewChange={setView}
        preview={preview}
        profileName={profile.name}
        light={lightbarLook(feedbackDraft ?? device.feedback)}
        rumbling={device.rumbleActive}
        dock={
          descriptor.inputSupported && (
            <XboxModeDock
              snapshot={snapshot}
              device={device}
              profile={profile}
              busy={busy}
              run={run}
              outputSince={outputSince}
              onEditProfile={onEditProfile}
              onOpenDiagnostics={onOpenDiagnostics}
            />
          )
        }
      />

      {!descriptor.inputSupported && (
        <Panel title="Not supported yet" index={1}>
          <p className="text-sm leading-6 text-muted-foreground">
            ZeroPad can see this controller, but doesn’t have an input adapter
            for it yet, so it won’t read its buttons. DualSense and DualShock 4
            are supported today.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Stat label="Family" value={familyLabels[family]} />
            <Stat
              label="ID"
              value={`${hex4(descriptor.vendorId)}:${hex4(descriptor.productId)}`}
            />
          </div>
        </Panel>
      )}

      {descriptor.feedbackSupported && (
        <ControllerFeedback
          key={descriptor.id}
          draft={feedbackDraft}
          onDraftChange={setFeedbackDraft}
          device={device}
          preview={preview}
          busy={busy}
          run={run}
        />
      )}

      {/* ── Input monitor ── */}
      {descriptor.inputSupported && (
        <Panel
          title="Input monitor"
          hint="Ring: where the stick is. Dot: what the game receives."
          aside={
            <span className="inline-flex items-center gap-2 font-hud text-[11px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
              <StatusDot tone={live ? "success" : "muted"} live={live} />
              {preview ? "Sample" : live ? "Live" : "Waiting"}
            </span>
          }
          className="@container"
        >
          <div className="grid gap-6 @3xl:grid-cols-[auto_minmax(0,1fr)]">
            <div className="flex flex-wrap gap-6">
              <StickScope
                label="Left stick"
                raw={raw.leftStick}
                output={mapped.leftStick}
                deadzone={profile.leftDeadzone}
              />
              <StickScope
                label="Right stick"
                raw={raw.rightStick}
                output={mapped.rightStick}
                deadzone={profile.rightDeadzone}
              />
            </div>
            <div className="flex min-w-0 flex-col justify-center gap-4">
              <TriggerMeter label={l2} value={raw.leftTrigger} />
              <TriggerMeter label={r2} value={raw.rightTrigger} />
            </div>
          </div>
          <div className="mt-6 border-t border-border/60 pt-5">
            <ButtonBoard
              pressed={(view === "game" ? mapped : raw).buttons}
              family={family}
              mappings={profile.mappings}
            />
          </div>
        </Panel>
      )}
    </div>
  );
}

/* ── Xbox controller mode ─────────────────────────────────────────────────── */

/**
 * Xbox controller mode, docked along the bottom of the controller stage: what it does,
 * the profile it plays with, and the switch. Anything in the way, and the "when do I
 * need this" help, open as a strip just above it.
 */
function XboxModeDock({
  snapshot,
  device,
  profile,
  busy,
  run,
  outputSince,
  onEditProfile,
  onOpenDiagnostics,
}: {
  snapshot: Snapshot;
  device: DeviceSnapshot;
  profile: Profile;
  busy: boolean;
  run: Run;
  outputSince: number | null;
  onEditProfile: () => void;
  onOpenDiagnostics: () => void;
}) {
  const [explain, setExplain] = useState(false);
  const descriptor = device.descriptor;
  const name = familyLabels[descriptor.family];
  const preview = snapshot.mode === "preview";
  const on = snapshot.outputDeviceId === descriptor.id;
  const elsewhere =
    snapshot.outputDeviceId !== null &&
    snapshot.outputDeviceId !== descriptor.id;
  const other = snapshot.devices.find(
    (item) => item.descriptor.id === snapshot.outputDeviceId,
  );

  // Only what's in the way, in plain words — nothing when it's ready.
  const blockers: Array<{ title: string; fix: ReactNode }> = [];
  if (preview)
    blockers.push({
      title: "Runs in the Windows desktop app",
      fix: "The browser preview can’t create controllers.",
    });
  else {
    if (!device.state)
      blockers.push({
        title: "No input yet",
        fix: "Press any button on the controller to wake it.",
      });
    if (!snapshot.outputAvailable)
      blockers.push({
        title: "Needs the ViGEmBus driver",
        fix: (
          <>
            ZeroPad doesn’t install drivers for you.{" "}
            <InlineLink onClick={onOpenDiagnostics}>See setup</InlineLink>
          </>
        ),
      });
    if (elsewhere)
      blockers.push({
        title: `Already on for ${other ? familyLabels[other.descriptor.family] : "another controller"}`,
        fix: "Turn it off there first — one controller at a time.",
      });
  }

  return (
    <section
      aria-label="Xbox controller mode"
      data-selected={on ? "" : undefined}
      className={cn(
        "relative border-t backdrop-blur-sm transition-colors",
        on
          ? "output-running border-primary/40 bg-primary/[0.07]"
          : "border-border/60 bg-card/70",
      )}
    >
      {!on && blockers.length > 0 && (
        <ul
          aria-label="Before you can turn it on"
          className="flex flex-wrap gap-x-6 gap-y-1.5 border-b border-warning/20 bg-warning/[0.06] px-4 py-2"
        >
          {blockers.map((blocker) => (
            <li
              key={blocker.title}
              className="flex min-w-0 items-center gap-2 text-[12.5px] leading-5"
            >
              <CircleAlert className="size-3.5 shrink-0 text-warning" />
              <span className="font-medium">{blocker.title}</span>
              <span className="text-muted-foreground">{blocker.fix}</span>
            </li>
          ))}
        </ul>
      )}

      {explain && (
        <div className="grid gap-x-6 gap-y-1.5 border-b border-border/60 px-4 py-2.5 text-[12.5px] leading-5 text-muted-foreground duration-200 animate-in fade-in-0 slide-in-from-bottom-1 @3xl/stage:grid-cols-3">
          <p>
            <span className="font-medium text-foreground">Turn it on</span> if a
            game ignores your controller, or shows the wrong button prompts.
          </p>
          <p>
            <span className="font-medium text-foreground">Leave it off</span>{" "}
            for games that already support PlayStation controllers.
          </p>
          <p>
            Seeing double input? Hide the real controller with HidHide.{" "}
            <InlineLink onClick={onOpenDiagnostics}>Setup help</InlineLink>
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
        {/* What it does, as a picture: your controller becomes an Xbox controller */}
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div
            aria-hidden="true"
            className="hidden shrink-0 items-center gap-1 rounded-lg border border-border/70 bg-background/40 px-2 py-1.5 @xl/stage:flex"
          >
            <ControllerThumb className="h-6 w-auto" live />
            <Relay on={on} />
            <XboxPad lit={on} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-hud text-[13px] leading-tight font-bold tracking-[0.1em] whitespace-nowrap uppercase">
                Xbox controller mode
              </h2>
              <span
                className={cn(
                  "inline-flex h-5 shrink-0 items-center gap-1.5 rounded px-1.5 font-hud text-[10px] font-bold tracking-[0.18em] uppercase",
                  on
                    ? "bg-primary/15 text-primary"
                    : "bg-muted text-muted-foreground",
                )}
              >
                <StatusDot tone={on ? "primary" : "muted"} live={on} />
                {on ? "On" : "Off"}
              </span>
              {on && <Elapsed since={outputSince} />}
            </div>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {on
                ? `Games see an Xbox 360 controller driven by your ${name}.`
                : `Makes your ${name} work in any PC game.`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Profile */}
          <div className="flex h-9 items-center gap-1 rounded-lg border border-border/70 bg-background/50 pr-1 pl-2.5">
            <Hud className="text-[9px] whitespace-nowrap">Profile</Hud>
            <Select
              value={profile.id}
              onValueChange={(value) => {
                if (value && value !== profile.id) {
                  playSound("switch");
                  void run(
                    () => activateProfile(value),
                    on ? "Profile switched — live." : "Active profile changed.",
                  );
                }
              }}
            >
              <SelectTrigger
                aria-label="Active profile"
                title={`Deadzone ${Math.round(profile.leftDeadzone * 100)}/${Math.round(profile.rightDeadzone * 100)}% · ${remapCount(profile.mappings)} remaps`}
                className="h-7 w-36 border-0 bg-transparent px-1.5 text-sm font-semibold shadow-none dark:bg-transparent"
              >
                <SelectValue>{profile.name}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {snapshot.profiles.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Edit active profile"
              title="Edit profile"
              onClick={onEditProfile}
            >
              <SlidersHorizontal />
            </Button>
          </div>

          <Button
            variant="ghost"
            size="icon"
            aria-label="When do I need this?"
            aria-expanded={explain}
            title="When do I need this?"
            onClick={() => setExplain((value) => !value)}
            className={cn(explain && "bg-foreground/[0.08] text-foreground")}
          >
            <CircleHelp />
          </Button>

          {on ? (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                playSound("close");
                void run(stopOutput, "Xbox controller mode is off.");
              }}
            >
              <Power />
              Turn off Xbox controller mode
            </Button>
          ) : (
            <Button
              disabled={busy || blockers.length > 0}
              onClick={() =>
                void run(
                  () => startOutput(descriptor.id, profile.id),
                  "Xbox controller mode is on.",
                ).then((ok) => {
                  if (ok) playSound("confirm");
                })
              }
            >
              <Power />
              Turn on Xbox controller mode
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}

/** The link between the two: dashes that run while the mode is on. */
function Relay({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 48 12" className="-mt-5 w-10 shrink-0" aria-hidden="true">
      <line
        x1="2"
        y1="6"
        x2="40"
        y2="6"
        stroke={
          on
            ? "oklch(0.74 0.16 225)"
            : "color-mix(in oklch, var(--foreground) 20%, transparent)"
        }
        strokeWidth="2"
        strokeDasharray="4 4"
        strokeLinecap="round"
        className={on ? "relay-run" : undefined}
      />
      <path
        d="M38 2 L44 6 L38 10"
        fill="none"
        stroke={
          on
            ? "oklch(0.74 0.16 225)"
            : "color-mix(in oklch, var(--foreground) 30%, transparent)"
        }
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** A generic Xbox-style pad: dark body, four coloured-free face buttons. */
function XboxPad({ lit }: { lit: boolean }) {
  return (
    <svg viewBox="0 0 64 40" className="h-7 w-auto" aria-hidden="true">
      <path
        d="M14 6 C20 4 44 4 50 6 C56 8 60 18 62 28 C63 35 58 39 53 35 L46 29 C38 31 26 31 18 29 L11 35 C6 39 1 35 2 28 C4 18 8 8 14 6 Z"
        fill={lit ? "oklch(0.3 0.03 225)" : "oklch(0.28 0.008 240)"}
        stroke={lit ? "oklch(0.74 0.16 225)" : "oklch(1 0 0 / 0.25)"}
        strokeWidth="1.5"
      />
      <circle cx="19" cy="15" r="4" fill="oklch(0.16 0.008 240)" />
      <circle cx="39" cy="22" r="4" fill="oklch(0.16 0.008 240)" />
      <g fill={lit ? "oklch(0.8 0.14 225)" : "oklch(0.6 0.01 240)"}>
        <circle cx="47" cy="11" r="1.8" />
        <circle cx="51" cy="15" r="1.8" />
        <circle cx="43" cy="15" r="1.8" />
        <circle cx="47" cy="19" r="1.8" />
      </g>
      <circle
        cx="32"
        cy="11"
        r="3"
        fill={lit ? "oklch(0.74 0.16 225)" : "oklch(0.45 0.01 240)"}
      />
    </svg>
  );
}

function InlineLink({
  onClick,
  children,
}: {
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      data-sound=""
      onClick={onClick}
      className="font-medium text-foreground/90 underline-offset-2 hover:underline"
    >
      {children}
    </button>
  );
}

function Elapsed({ since }: { since: number | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (!since) return null;
  const seconds = Math.max(0, Math.floor((now - since) / 1000));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return (
    <span className="font-mono text-xs text-muted-foreground tabular-nums">
      {h > 0 ? `${h}:` : ""}
      {pad(m)}:{pad(s)}
    </span>
  );
}

/* ── Bits ────────────────────────────────────────────────────────────────── */

export function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (value: T) => void;
  options: Array<{ value: T; label: string }>;
}) {
  return (
    <div
      role="tablist"
      className="inline-flex items-center gap-0.5 rounded-lg border border-border/80 bg-background/60 p-0.5"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          data-sound="tab"
          aria-selected={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            "h-7 rounded-md px-3 font-hud text-[11px] font-semibold tracking-[0.14em] whitespace-nowrap uppercase transition-colors",
            value === option.value
              ? "bg-foreground text-background shadow-[0_2px_0_rgba(0,0,0,.45)]"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function BatteryChip({
  percent,
  status,
}: {
  percent: number | null;
  status: ChargingStatus;
}) {
  const label =
    status === "charging"
      ? "Charging"
      : status === "full"
        ? "Fully charged"
        : status === "notCharging"
          ? "Not charging"
          : "Battery";
  if (percent === null) return <Stat label={label} value="—" />;
  const low = percent <= 20;
  return (
    <span className="inline-flex items-center gap-2 rounded-md border border-border/70 bg-background/40 px-2 py-1">
      <Hud className="text-[10px] tracking-[0.16em]">{label}</Hud>
      {status === "charging" && (
        <BatteryCharging
          aria-label="Charging"
          className="size-4 text-success"
        />
      )}
      <span className="relative h-2.5 w-6 rounded-[3px] ring-1 ring-foreground/40">
        <span
          className={cn(
            "absolute inset-y-0.5 left-0.5 rounded-[1px]",
            low ? "bg-destructive" : "bg-success",
          )}
          style={{ width: `calc(${Math.max(0, percent)}% * 0.8)` }}
        />
        <span className="absolute top-1/2 -right-[3px] h-1 w-[2px] -translate-y-1/2 rounded-r-sm bg-foreground/40" />
      </span>
      <span
        className={cn(
          "font-mono text-xs tabular-nums",
          low ? "text-destructive" : "text-foreground/90",
        )}
      >
        {percent}%
      </span>
    </span>
  );
}

export function Notice({
  tone = "info",
  children,
}: {
  tone?: "info" | "error";
  children: ReactNode;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm ring-1",
        tone === "error"
          ? "bg-destructive/10 text-destructive ring-destructive/25"
          : "bg-muted/50 text-foreground/90 ring-border",
      )}
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0" />
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </div>
  );
}
