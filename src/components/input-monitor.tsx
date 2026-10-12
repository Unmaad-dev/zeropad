import { cn } from "cn";
import type { ControllerButton, Family, InputState, Stick } from "@/lib/types";
import { buttonGroups, buttonName, layoutFor } from "@/lib/controls";
import { ButtonGlyph, Hud } from "@/components/hud";

/*
 * Live input, readable at a glance: each stick scope shows where the stick really is
 * (hollow ring) and what a game will receive after the profile (filled dot), with the
 * deadzone drawn in. Triggers fill; every button has a key that lights while held.
 */

export function StickScope({
  label,
  raw,
  output,
  deadzone,
  size = 132,
}: {
  label: string;
  raw: Stick;
  output: Stick;
  deadzone: number;
  size?: number;
}) {
  const r = 46;
  const at = (stick: Stick) => ({ x: 60 + stick.x * r, y: 60 - stick.y * r });
  const rawPoint = at(raw);
  const outPoint = at(output);
  const moving = Math.hypot(output.x, output.y) > 0.001;
  return (
    <figure className="flex items-center gap-4">
      <svg
        viewBox="0 0 120 120"
        width={size}
        height={size}
        className="shrink-0"
        role="img"
        aria-label={`${label}: X ${output.x.toFixed(2)}, Y ${output.y.toFixed(2)}`}
      >
        <circle cx="60" cy="60" r={r + 8} fill="var(--well)" />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke="color-mix(in oklch, var(--foreground) 12%, transparent)"
        />
        <circle
          cx="60"
          cy="60"
          r={r / 2}
          fill="none"
          stroke="color-mix(in oklch, var(--foreground) 5%, transparent)"
        />
        <path
          d="M60 8 V112 M8 60 H112"
          stroke="color-mix(in oklch, var(--foreground) 7%, transparent)"
          strokeWidth="1"
        />
        {/* Deadzone */}
        <circle
          cx="60"
          cy="60"
          r={Math.max(0.5, deadzone * r)}
          fill="oklch(0.55 0.22 225 / 0.1)"
          stroke="oklch(0.62 0.18 225 / 0.6)"
          strokeDasharray="2.5 2.5"
        />
        {/* What the game receives */}
        {moving && (
          <line
            x1="60"
            y1="60"
            x2={outPoint.x}
            y2={outPoint.y}
            stroke="oklch(0.72 0.16 225 / 0.7)"
            strokeWidth="1.5"
          />
        )}
        <circle
          cx={rawPoint.x}
          cy={rawPoint.y}
          r="6"
          fill="none"
          stroke="color-mix(in oklch, var(--foreground) 55%, transparent)"
          strokeWidth="1.5"
        />
        <circle
          cx={outPoint.x}
          cy={outPoint.y}
          r="4"
          fill="oklch(0.78 0.14 225)"
        />
      </svg>
      <figcaption className="min-w-0 space-y-1.5">
        <Hud className="block text-foreground/90">{label}</Hud>
        <div className="font-mono text-xs leading-5 text-muted-foreground tabular-nums">
          <div>
            X <span className="text-foreground">{fmt(output.x)}</span>
          </div>
          <div>
            Y <span className="text-foreground">{fmt(output.y)}</span>
          </div>
        </div>
        <div className="font-mono text-[10px] text-muted-foreground/80">
          DZ {Math.round(deadzone * 100)}%
        </div>
      </figcaption>
    </figure>
  );
}

function fmt(value: number) {
  return (value >= 0 ? " " : "") + value.toFixed(2);
}

export function TriggerMeter({
  label,
  value,
}: {
  label: string;
  value: number;
}) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div className="grid grid-cols-[2.5rem_minmax(0,1fr)_2.75rem] items-center gap-3">
      <Hud className="text-foreground/90">{label}</Hud>
      <div className="relative h-2.5 overflow-hidden rounded-full bg-background/70 ring-1 ring-border/70">
        {[25, 50, 75].map((tick) => (
          <span
            key={tick}
            className="absolute inset-y-0 w-px bg-foreground/10"
            style={{ left: `${tick}%` }}
          />
        ))}
        <span
          className="absolute inset-y-0 left-0 rounded-full bg-[oklch(0.72_0.16_225)] shadow-[0_0_12px_oklch(0.72_0.16_225/0.6)] transition-[width] duration-75"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-right font-mono text-xs text-muted-foreground tabular-nums">
        {pct}%
      </span>
    </div>
  );
}

export function ButtonBoard({
  pressed,
  family,
  mappings,
  compact = false,
}: {
  pressed: ControllerButton[];
  family: Family | null | undefined;
  /** When given, remapped keys show where they now point. */
  mappings?: Partial<Record<ControllerButton, ControllerButton>>;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "grid gap-x-6 gap-y-4",
        compact ? "grid-cols-2" : "grid-cols-2 @3xl:grid-cols-4",
      )}
    >
      {buttonGroups.map((group) => (
        <div key={group.label} className="min-w-0">
          <Hud className="mb-2 block text-[10px] tracking-[0.18em]">
            {group.label}
          </Hud>
          <div className="flex flex-wrap gap-1.5">
            {group.buttons.map((button) => {
              const target = mappings?.[button];
              const remapped = target && target !== button;
              return (
                <span
                  key={button}
                  title={buttonName(button, family)}
                  data-pressed={pressed.includes(button) ? "" : undefined}
                  className="key-tile relative inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-md border border-border/80 bg-background/50 px-2 text-foreground/80 shadow-[inset_0_-2px_0_rgba(0,0,0,.35)]"
                >
                  <ButtonGlyph button={button} family={family} />
                  {remapped && (
                    <span className="font-hud text-[9px] font-bold tracking-wide text-primary uppercase">
                      →{shortTarget(target, family)}
                    </span>
                  )}
                </span>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function shortTarget(
  button: ControllerButton,
  family: Family | null | undefined,
) {
  const name = buttonName(button, family);
  return layoutFor(family) === "playstation" && name.length > 3
    ? name.slice(0, 3)
    : name;
}

export function triggerNames(family: Family | null | undefined) {
  return layoutFor(family) === "playstation" ? ["L2", "R2"] : ["LT", "RT"];
}

export function shownState(
  raw: InputState | null,
  mapped: InputState | null,
  view: "controller" | "game",
) {
  return view === "game" ? (mapped ?? raw) : raw;
}
