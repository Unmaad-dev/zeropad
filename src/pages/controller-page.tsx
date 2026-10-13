import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Bluetooth,
  BatteryCharging,
  CircleAlert,
  CircleHelp,
  Gamepad2,
  X,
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
                : descriptor.transport === "wireless"
                  ? "Wireless receiver"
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
            for it yet, so it won’t read its buttons. DualSense, DualShock 4 and
            verified physical Xbox-compatible devices are implemented.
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
 * Xbox controller mode, floating in the corner of the controller plate: one switch,
 * which goes Xbox green while games see an Xbox controller, and a help button beside it.
 * Help opens a card over the plate — drawn like the plate's own annotations — with what
 * the mode does, the profile it plays with, and anything in the way. Nothing here moves
 * the layout.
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
  const [open, setOpen] = useState(false);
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

  const blocked = !on && blockers.length > 0;
  const toggle = () => {
    if (on) {
      playSound("close");
      void run(stopOutput, "Xbox controller mode is off.");
    } else
      void run(
        () => startOutput(descriptor.id, profile.id),
        "Xbox controller mode is on.",
      ).then((ok) => {
        if (ok) playSound("confirm");
      });
  };

  // The card closes on Escape or a click anywhere else
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div
      ref={root}
      role="group"
      aria-label="Xbox controller mode"
      data-selected={on ? "" : undefined}
      className="relative flex items-center gap-2 font-hud"
    >
      {open && (
        <XboxModeCard
          name={name}
          on={on}
          outputSince={outputSince}
          blockers={blockers}
          snapshot={snapshot}
          profile={profile}
          run={run}
          onEditProfile={onEditProfile}
          onOpenDiagnostics={onOpenDiagnostics}
          onClose={() => setOpen(false)}
        />
      )}

      {/* The switch: a pill with a sliding knob, Xbox green when it's on */}
      <button
        type="button"
        aria-pressed={on}
        aria-label={
          on ? "Turn off Xbox controller mode" : "Turn on Xbox controller mode"
        }
        title={
          blocked
            ? `${blockers[0].title}. Open help for details.`
            : on
              ? "Games see an Xbox 360 controller. Click to turn off."
              : `Make your ${name} work in any PC game`
        }
        disabled={busy || blocked}
        onClick={toggle}
        className={cn(
          "group/switch relative flex h-10 items-center gap-2.5 rounded-full border py-1 pr-1 pl-4 text-[11px] font-bold tracking-[0.18em] uppercase shadow-[0_10px_30px_-18px_rgba(0,0,0,.8)] backdrop-blur-md transition-[background-color,border-color,color,box-shadow] duration-300 outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed",
          on
            ? "border-[#2fbf2f]/60 bg-[#107c10] text-white shadow-[0_0_28px_-6px_#16a316]"
            : "border-foreground/25 bg-paper/85 text-foreground hover:border-foreground/45 disabled:text-muted-foreground disabled:hover:border-foreground/25",
        )}
      >
        <span className="whitespace-nowrap">Xbox mode</span>
        {on && (
          <span className="font-mono text-[10px] font-medium tracking-normal text-white/80 normal-case">
            <Elapsed since={outputSince} />
          </span>
        )}
        <span
          aria-hidden="true"
          className={cn(
            "relative h-8 w-14 rounded-full transition-colors duration-300",
            on ? "bg-white/20" : "bg-foreground/10",
          )}
        >
          <span
            className={cn(
              "absolute top-1 left-1 grid size-6 place-items-center rounded-full shadow-[0_2px_6px_rgba(0,0,0,.35)] transition-[translate,background-color,color] duration-300 ease-[cubic-bezier(.34,1.56,.64,1)]",
              on
                ? "translate-x-6 bg-white text-[#107c10]"
                : "bg-foreground/80 text-background group-disabled/switch:bg-foreground/35",
            )}
          >
            <Gamepad2 className="size-3.5" />
          </span>
        </span>
      </button>

      {/* Help, with a mark when something's in the way */}
      <button
        type="button"
        data-sound=""
        aria-label="Xbox mode help"
        aria-expanded={open}
        title="What is Xbox mode?"
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "relative grid size-10 shrink-0 place-items-center rounded-full border backdrop-blur-md transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
          open
            ? "border-foreground/50 bg-foreground text-background"
            : "border-foreground/25 bg-paper/85 text-muted-foreground hover:border-foreground/45 hover:text-foreground",
        )}
      >
        <CircleHelp className="size-[18px]" />
        {blocked && !open && (
          <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-warning ring-2 ring-stage" />
        )}
      </button>
    </div>
  );
}

/**
 * The help card: what Xbox mode does, drawn like a note on the plate — paper, an ink
 * frame with corner ticks, a leader down to the help button.
 */
function XboxModeCard({
  name,
  on,
  outputSince,
  blockers,
  snapshot,
  profile,
  run,
  onEditProfile,
  onOpenDiagnostics,
  onClose,
}: {
  name: string;
  on: boolean;
  outputSince: number | null;
  blockers: Array<{ title: string; fix: ReactNode }>;
  snapshot: Snapshot;
  profile: Profile;
  run: Run;
  onEditProfile: () => void;
  onOpenDiagnostics: () => void;
  onClose: () => void;
}) {
  const rule = "border-foreground/15";
  return (
    <div
      role="dialog"
      aria-label="Xbox mode help"
      className="paper-grain absolute right-0 bottom-full z-30 mb-4 w-[21rem] origin-bottom-right overflow-visible rounded-md border border-foreground/30 bg-paper/95 shadow-[0_24px_60px_-30px_rgba(0,0,0,.75)] backdrop-blur-md duration-200 animate-in fade-in-0 zoom-in-95 slide-in-from-bottom-1"
    >
      {/* Corner ticks, like registration marks on a drawing */}
      {[
        "-top-1 -left-1 border-t border-l",
        "-top-1 -right-1 border-t border-r",
        "-bottom-1 -left-1 border-b border-l",
      ].map((place) => (
        <span
          key={place}
          aria-hidden="true"
          className={cn("absolute size-2 border-foreground/50", place)}
        />
      ))}
      {/* Leader down to the help button */}
      <span
        aria-hidden="true"
        className="absolute top-full right-[19px] h-4 w-px bg-foreground/40"
      />

      <div className="relative z-10">
        <header
          className={cn(
            "flex items-start gap-3 border-b px-4 pt-3 pb-2.5",
            rule,
          )}
        >
          <div className="min-w-0 flex-1">
            <Hud className="block text-[9px] tracking-[0.24em]">
              Fig. — what games see
            </Hud>
            <h2 className="mt-0.5 text-[14px] leading-tight font-bold tracking-[0.08em] uppercase">
              Xbox controller mode
            </h2>
          </div>
          <span
            className={cn(
              "mt-0.5 inline-flex items-center gap-1.5 text-[10px] font-bold tracking-[0.2em] uppercase",
              on ? "text-[#2fbf2f]" : "text-muted-foreground",
            )}
          >
            <StatusDot tone={on ? "success" : "muted"} live={on} />
            {on ? "On" : "Off"}
            {on && <Elapsed since={outputSince} />}
          </span>
          <button
            type="button"
            data-sound=""
            aria-label="Close help"
            onClick={onClose}
            className="-mt-0.5 -mr-1.5 grid size-6 place-items-center rounded text-muted-foreground transition-colors hover:bg-foreground/[0.08] hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        </header>

        {/* The idea, as a little diagram */}
        <div className={cn("flex items-center gap-3 border-b px-4 py-3", rule)}>
          <div aria-hidden="true" className="flex shrink-0 items-center gap-1">
            <ControllerThumb className="h-6 w-auto" live />
            <Relay on={on} />
            <XboxPad lit={on} />
          </div>
          <p className="font-sans text-[12px] leading-[1.4] text-muted-foreground">
            Games expect an Xbox controller. This makes your {name} look like
            one.
          </p>
        </div>

        {/* Profile */}
        <div
          className={cn(
            "flex items-center gap-1 border-b py-1.5 pr-2 pl-4",
            rule,
          )}
        >
          <div className="min-w-0 flex-1">
            <Hud className="block text-[9px] tracking-[0.24em]">Plays with</Hud>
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
                className="-ml-0.5 h-6 w-full border-0 bg-transparent px-0.5 font-mono text-[12px] font-semibold shadow-none dark:bg-transparent"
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
            <span className="block font-mono text-[10px] text-muted-foreground">
              Deadzone {Math.round(profile.leftDeadzone * 100)}/
              {Math.round(profile.rightDeadzone * 100)}% ·{" "}
              {remapCount(profile.mappings)} remaps
            </span>
          </div>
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

        {/* Notes: what's in the way, then when it's worth it */}
        {!on && blockers.length > 0 && (
          <ol
            aria-label="Before you can turn it on"
            className={cn("space-y-1.5 border-b px-4 py-2.5 font-sans", rule)}
          >
            {blockers.map((blocker, index) => (
              <li
                key={blocker.title}
                className="flex gap-2.5 text-[12px] leading-[1.4]"
              >
                <span className="mt-px inline-flex shrink-0 items-center gap-1 font-hud text-[9px] font-bold tracking-[0.18em] text-warning uppercase">
                  <CircleAlert className="size-3" />
                  Note {index + 1}
                </span>
                <span className="min-w-0">
                  <span className="font-medium">{blocker.title}.</span>{" "}
                  <span className="text-muted-foreground">{blocker.fix}</span>
                </span>
              </li>
            ))}
          </ol>
        )}
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 px-4 py-2.5 text-[12px] leading-[1.4]">
          <dt className="pt-px text-[9px] font-bold tracking-[0.2em] text-foreground uppercase">
            On
          </dt>
          <dd className="font-sans text-muted-foreground">
            if a game ignores your controller, or shows the wrong prompts.
          </dd>
          <dt className="pt-px text-[9px] font-bold tracking-[0.2em] text-foreground uppercase">
            Off
          </dt>
          <dd className="font-sans text-muted-foreground">
            for games that already support PlayStation controllers.
          </dd>
          <dd className="col-span-2 pt-0.5 font-sans text-[11px] text-muted-foreground/80">
            Double input? Hide the real controller with HidHide.{" "}
            <InlineLink onClick={onOpenDiagnostics}>Setup help</InlineLink>
          </dd>
        </dl>
      </div>
    </div>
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
