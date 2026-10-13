import { Check, Lightbulb, Pipette, RotateCcw, Vibrate } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Hud, Panel } from "@/components/hud";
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
 * Lights & vibration for one connected controller. Changes preview right away on the
 * controller drawing above; "Apply controller settings" sends them to the hardware.
 * The draft lives in the controller page so the stage can show it.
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
    <Panel
      title={
        device.descriptor.lightbarSupported ? "Lights & vibration" : "Vibration"
      }
      hint={
        device.descriptor.lightbarSupported
          ? "Make this controller feel like yours. Changes preview on the controller above."
          : "Adjust vibration strength and try a short rumble test."
      }
      aside={<ApplyState dirty={dirty} error={Boolean(device.feedbackError)} />}
      className="@container"
      bodyClassName="p-0"
    >
      {device.feedbackError && (
        <p
          role="alert"
          className="mx-5 mt-5 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
        >
          {device.feedbackError}
        </p>
      )}

      <div
        className={cn(
          "grid divide-border/60",
          device.descriptor.lightbarSupported &&
            "@3xl:grid-cols-2 @3xl:divide-x",
        )}
      >
        {/* ── Lightbar ── */}
        {device.descriptor.lightbarSupported && (
          <section className="space-y-4 p-5" aria-label="Lightbar">
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-md bg-muted text-foreground/80">
                <Lightbulb className="size-4" />
              </span>
              <Hud className="text-foreground/90">Lightbar</Hud>
              <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                {settings.lightbar === null
                  ? "Unchanged"
                  : off
                    ? "Off"
                    : color.toUpperCase()}
              </span>
            </div>

            {/* The light itself, glowing in the chosen colour */}
            <div className="relative h-3 overflow-hidden rounded-full bg-well ring-1 ring-border/70">
              <span
                className="absolute inset-y-0 left-1/2 w-2/3 -translate-x-1/2 rounded-full transition-[background-color,opacity,box-shadow] duration-300"
                style={{
                  backgroundColor:
                    settings.lightbar === null || off ? "transparent" : color,
                  opacity: 0.3 + (0.7 * settings.brightness) / 100,
                  boxShadow:
                    settings.lightbar === null || off
                      ? "none"
                      : `0 0 18px 2px ${color}`,
                }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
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
                      "relative grid size-9 place-items-center rounded-md border border-foreground/15 transition-[scale,box-shadow] duration-200 hover:scale-105 disabled:opacity-50",
                      selected &&
                        "ring-2 ring-foreground ring-offset-2 ring-offset-card",
                    )}
                    style={{
                      backgroundColor: hex,
                      boxShadow: selected ? `0 0 16px -2px ${hex}` : undefined,
                    }}
                  >
                    {selected && (
                      <Check
                        className="size-4 text-black/70 drop-shadow-[0_1px_0_rgba(255,255,255,.4)]"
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
                  "relative grid size-9 cursor-pointer place-items-center overflow-hidden rounded-md border border-foreground/15 bg-[conic-gradient(from_0deg,#ef4444,#f59e0b,#22c55e,#38bdf8,#a855f7,#ef4444)] transition-[scale] duration-200 hover:scale-105",
                  settings.lightbar !== null &&
                    !off &&
                    !LIGHTBAR_PRESETS.some(([, hex]) => hex === color) &&
                    "ring-2 ring-foreground ring-offset-2 ring-offset-card",
                )}
              >
                <Pipette className="size-4 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,.6)]" />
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
                  "relative grid size-9 place-items-center overflow-hidden rounded-md border border-border bg-[oklch(0.14_0.006_240)] transition-[scale] duration-200 hover:scale-105 disabled:opacity-50",
                  off &&
                    "ring-2 ring-foreground ring-offset-2 ring-offset-card",
                )}
              >
                <span className="absolute h-px w-[140%] rotate-45 bg-muted-foreground/60" />
              </button>
            </div>

            <Level
              label="Lightbar brightness"
              value={settings.brightness}
              disabled={busy || settings.lightbar === null || off}
              onChange={(brightness) => patch({ brightness })}
              ends={["Dim", "Bright"]}
            />
          </section>
        )}

        {/* ── Rumble ── */}
        <section
          className={cn(
            "space-y-4 p-5",
            device.descriptor.lightbarSupported &&
              "border-t border-border/60 @3xl:border-t-0",
          )}
          aria-label="Rumble"
        >
          <div className="flex items-center gap-2.5">
            <span
              className={cn(
                "grid size-8 place-items-center rounded-md bg-muted text-foreground/80",
                device.rumbleActive && "rumble-buzz text-primary",
              )}
            >
              <Vibrate className="size-4" />
            </span>
            <label htmlFor="controller-rumble">
              <Hud className="text-foreground/90">Rumble</Hud>
            </label>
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
          </div>

          <Level
            label="Rumble strength"
            value={settings.rumbleStrength}
            disabled={busy || !settings.rumbleEnabled}
            onChange={(rumbleStrength) => patch({ rumbleStrength })}
            ends={["Soft", "Strong"]}
          />

          <p className="text-[13px] leading-5 text-muted-foreground">
            Games vibrate your controller while Xbox controller mode is on. Try
            it here any time.
          </p>

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={
                disabled ||
                dirty ||
                !device.feedback.rumbleEnabled ||
                device.feedback.rumbleStrength === 0
              }
              title={dirty ? "Apply your changes first" : undefined}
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
              Stop rumble
            </Button>
          </div>
        </section>
      </div>

      {/* ── Apply ── */}
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3.5 transition-colors",
          dirty
            ? "border-warning/25 bg-warning/[0.05]"
            : "border-border/60 bg-background/30",
        )}
      >
        <p className="max-w-lg text-xs leading-5 text-muted-foreground">
          {preview
            ? "Sample controls only. Apply and test in the desktop app."
            : dirty
              ? "Previewing. Apply to send these settings to the controller."
              : "Settings last until the controller reconnects or ZeroPad restarts."}
        </p>
        <div className="flex items-center gap-2">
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
            disabled={disabled || (!dirty && !device.feedbackError)}
            onClick={() => void apply()}
          >
            Apply controller settings
          </Button>
        </div>
      </div>
    </Panel>
  );
}

function ApplyState({ dirty, error }: { dirty: boolean; error: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-md px-2 font-hud text-[10px] font-bold tracking-[0.16em] uppercase",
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
  value,
  disabled,
  onChange,
  ends,
}: {
  label: string;
  value: number;
  disabled: boolean;
  onChange: (value: number) => void;
  ends: [string, string];
}) {
  return (
    <div className={cn("space-y-2.5", disabled && "opacity-60")}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] font-medium">{label}</span>
        <span className="font-mono text-xs tabular-nums">{value}%</span>
      </div>
      <Slider
        thumbLabel={label}
        value={[value]}
        min={0}
        max={100}
        step={5}
        disabled={disabled}
        onValueChange={(next) => onChange(Array.isArray(next) ? next[0] : next)}
      />
      <div className="flex justify-between font-hud text-[9px] font-semibold tracking-[0.18em] text-muted-foreground/70 uppercase">
        <span>{ends[0]}</span>
        <span>{ends[1]}</span>
      </div>
    </div>
  );
}
