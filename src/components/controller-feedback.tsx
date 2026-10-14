import type { ReactNode } from "react";
import { Check, Lightbulb, Pipette, RotateCcw, Vibrate } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Hud } from "@/components/hud";
import { configureFeedback, stopRumble, testRumble } from "@/lib/bridge";
import {
  LIGHTBAR_PRESETS,
  hexToRgb,
  isLightsOff,
  rgbToHex,
} from "@/lib/feedback";
import { playSound } from "@/lib/sounds";
import type { DeviceSnapshot, FeedbackSettings } from "@/lib/types";
import type { Run } from "@/pages/controller-page";

/*
 * Lights & vibration for one connected controller, as a tray along the bottom of the
 * controller stage. Changes preview right away on the controller above; "Apply" sends
 * them to the hardware. The draft lives in the controller page so the stage can show it.
 */

export function ControllerFeedback({
  device,
  preview,
  busy,
  run,
  draft,
  onDraftChange,
}: {
  device: DeviceSnapshot;
  preview: boolean;
  busy: boolean;
  run: Run;
  draft: FeedbackSettings | null;
  onDraftChange: (draft: FeedbackSettings | null) => void;
}) {
  const settings = draft ?? device.feedback;
  const color = rgbToHex(settings.lightbar);
  const off = isLightsOff(settings.lightbar);
  const lightbar = device.descriptor.lightbarSupported;
  const disabled = preview || !device.state || busy;
  const dirty =
    draft !== null && JSON.stringify(draft) !== JSON.stringify(device.feedback);
  const patch = (change: Partial<FeedbackSettings>) =>
    onDraftChange({ ...settings, ...change });

  async function apply() {
    if (
      await run(
        () => configureFeedback(device.descriptor.id, settings),
        "Controller settings applied.",
      )
    ) {
      playSound("confirm");
      // Keep the applied draft visible while the next native snapshot arrives.
      onDraftChange(settings);
    }
  }

  return (
    <section
      aria-labelledby="controller-feedback-title"
      className="@container/tray relative border-t border-border/60 bg-card"
    >
      {/* ── Title, state and apply ── */}
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border/50 px-4 py-2.5">
        <h2
          id="controller-feedback-title"
          className="font-hud text-[12px] font-bold tracking-[0.18em] uppercase"
        >
          {lightbar ? "Lights & vibration" : "Vibration"}
        </h2>
        <ApplyState dirty={dirty} error={Boolean(device.feedbackError)} />
        <p className="mr-auto hidden min-w-0 truncate text-xs text-muted-foreground @2xl/tray:block">
          {preview
            ? "Sample controls only. Apply and test in the desktop app."
            : dirty
              ? "Previewing on the controller above. Apply to send it to the controller."
              : "Settings last until the controller reconnects or ZeroPad restarts."}
        </p>
        <div className="ml-auto flex items-center gap-1.5">
          {dirty && (
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => onDraftChange(null)}
            >
              <RotateCcw />
              Revert
            </Button>
          )}
          <Button
            size="sm"
            aria-label="Apply controller settings"
            disabled={disabled || (!dirty && !device.feedbackError)}
            onClick={() => void apply()}
          >
            Apply
          </Button>
        </div>
      </header>

      {device.feedbackError && (
        <p
          role="alert"
          className="mx-4 mt-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {device.feedbackError}
        </p>
      )}

      <div
        className={cn(
          "grid divide-border/50",
          lightbar &&
            "divide-y @3xl/tray:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] @3xl/tray:divide-x @3xl/tray:divide-y-0",
        )}
      >
        {/* ── Lightbar ── */}
        {lightbar && (
          <div
            role="group"
            aria-label="Lightbar"
            className="flex flex-col gap-3 px-4 py-3.5"
          >
            <GroupTitle icon={<Lightbulb />} title="Lightbar">
              <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                {settings.lightbar === null
                  ? "Unchanged"
                  : off
                    ? "Off"
                    : color.toUpperCase()}
              </span>
            </GroupTitle>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {LIGHTBAR_PRESETS.map(([name, hex]) => {
                  const selected = settings.lightbar !== null && color === hex;
                  return (
                    <button
                      key={name}
                      type="button"
                      data-sound=""
                      aria-label={`${name} lightbar`}
                      aria-pressed={selected}
                      title={name}
                      disabled={busy}
                      onClick={() => patch({ lightbar: hexToRgb(hex) })}
                      className={cn(
                        "relative grid size-8 place-items-center rounded-full border border-foreground/15 transition-[scale,box-shadow] duration-200 hover:scale-110 disabled:opacity-50",
                        selected &&
                          "ring-2 ring-foreground ring-offset-2 ring-offset-card",
                      )}
                      style={{
                        backgroundColor: hex,
                        boxShadow: selected
                          ? `0 0 16px -2px ${hex}`
                          : undefined,
                      }}
                    >
                      {selected && (
                        <Check
                          className="size-3.5 text-black/70 drop-shadow-[0_1px_0_rgba(255,255,255,.4)]"
                          strokeWidth={3}
                        />
                      )}
                    </button>
                  );
                })}

                {/* Custom: a rainbow swatch wrapping the native colour picker */}
                <label
                  title="Custom colour"
                  className={cn(
                    "relative grid size-8 cursor-pointer place-items-center overflow-hidden rounded-full border border-foreground/15 bg-[conic-gradient(from_0deg,#ef4444,#f59e0b,#22c55e,#38bdf8,#a855f7,#ef4444)] transition-[scale] duration-200 hover:scale-110",
                    settings.lightbar !== null &&
                      !off &&
                      !LIGHTBAR_PRESETS.some(([, hex]) => hex === color) &&
                      "ring-2 ring-foreground ring-offset-2 ring-offset-card",
                  )}
                >
                  <Pipette className="size-3.5 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,.6)]" />
                  <input
                    aria-label="Custom lightbar color"
                    type="color"
                    value={color}
                    disabled={busy}
                    onChange={(event) =>
                      patch({ lightbar: hexToRgb(event.target.value) })
                    }
                    className="absolute inset-0 cursor-pointer opacity-0"
                  />
                </label>

                <button
                  type="button"
                  data-sound=""
                  aria-label="Lights off"
                  aria-pressed={off}
                  title="Lights off"
                  disabled={busy}
                  onClick={() =>
                    patch({ lightbar: { red: 0, green: 0, blue: 0 } })
                  }
                  className={cn(
                    "relative grid size-8 place-items-center overflow-hidden rounded-full border border-border bg-[oklch(0.14_0.006_240)] transition-[scale] duration-200 hover:scale-110 disabled:opacity-50",
                    off &&
                      "ring-2 ring-foreground ring-offset-2 ring-offset-card",
                  )}
                >
                  <span className="absolute h-px w-[140%] rotate-45 bg-muted-foreground/60" />
                </button>
              </div>

              <Level
                label="Lightbar brightness"
                short="Brightness"
                value={settings.brightness}
                disabled={busy || settings.lightbar === null || off}
                onChange={(brightness) => patch({ brightness })}
                className="min-w-44 flex-1"
              />
            </div>
          </div>
        )}

        {/* ── Rumble ── */}
        <div
          role="group"
          aria-label="Rumble"
          className="flex flex-col gap-3 px-4 py-3.5"
        >
          <GroupTitle
            icon={<Vibrate />}
            title={<label htmlFor="controller-rumble">Rumble</label>}
            buzzing={device.rumbleActive}
          >
            {device.rumbleActive && (
              <span className="font-hud text-[10px] font-bold tracking-[0.16em] text-primary uppercase">
                Vibrating
              </span>
            )}
            <Switch
              id="controller-rumble"
              aria-label="Enable controller rumble"
              className="ml-auto"
              checked={settings.rumbleEnabled}
              disabled={busy}
              onCheckedChange={(rumbleEnabled) => {
                playSound(rumbleEnabled ? "select" : "tap");
                patch({ rumbleEnabled });
              }}
            />
          </GroupTitle>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <Level
              label="Rumble strength"
              short="Strength"
              value={settings.rumbleStrength}
              disabled={busy || !settings.rumbleEnabled}
              onChange={(rumbleStrength) => patch({ rumbleStrength })}
              className="min-w-44 flex-1"
            />
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                disabled={
                  disabled ||
                  dirty ||
                  !device.feedback.rumbleEnabled ||
                  device.feedback.rumbleStrength === 0
                }
                title={
                  dirty
                    ? "Apply your changes first"
                    : "A short buzz, so you can feel the strength"
                }
                onClick={() =>
                  void run(
                    () => testRumble(device.descriptor.id),
                    "Rumble test started. It stops after 0.6 seconds.",
                  )
                }
              >
                <Vibrate />
                Test rumble
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={disabled}
                onClick={() =>
                  void run(
                    () => stopRumble(device.descriptor.id),
                    "Rumble stopped.",
                  )
                }
              >
                Stop
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function GroupTitle({
  icon,
  title,
  buzzing = false,
  children,
}: {
  icon: ReactNode;
  title: ReactNode;
  buzzing?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-6 items-center gap-2">
      <span
        className={cn(
          "grid size-6 place-items-center rounded-md bg-muted text-foreground/80 [&_svg]:size-3.5",
          buzzing && "rumble-buzz text-primary",
        )}
      >
        {icon}
      </span>
      <Hud className="text-[10px] text-foreground/90">{title}</Hud>
      {children}
    </div>
  );
}

function ApplyState({ dirty, error }: { dirty: boolean; error: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1.5 rounded px-1.5 font-hud text-[9px] font-bold tracking-[0.16em] uppercase",
        error
          ? "bg-destructive/15 text-destructive"
          : dirty
            ? "bg-warning/15 text-warning"
            : "bg-muted text-muted-foreground",
      )}
    >
      {error ? "Needs reapply" : dirty ? "Not applied" : "In sync"}
    </span>
  );
}

function Level({
  label,
  short,
  value,
  disabled,
  onChange,
  className,
}: {
  label: string;
  short: string;
  value: number;
  disabled: boolean;
  onChange: (value: number) => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-3",
        disabled && "opacity-60",
        className,
      )}
    >
      <span className="shrink-0 text-xs text-muted-foreground">{short}</span>
      <Slider
        thumbLabel={label}
        value={[value]}
        min={0}
        max={100}
        step={5}
        disabled={disabled}
        onValueChange={(next) => onChange(Array.isArray(next) ? next[0] : next)}
        className="flex-1"
      />
      <span className="w-9 shrink-0 text-right font-mono text-xs tabular-nums">
        {value}%
      </span>
    </div>
  );
}
