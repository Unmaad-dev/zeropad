import { useId } from "react";
import { cn } from "cn";
import type { ControllerButton, InputState } from "@/lib/types";

/*
 * A live, front-on drawing of a two-tone PlayStation-style controller: white shells over
 * a dark core, lit from above. Held buttons glow in the brand blue, the sticks move,
 * L2/R2 fill with pressure. `highlight` rings one position (the mapping editor) and
 * `onSelect` makes positions clickable.
 */

const LIT = "oklch(0.74 0.16 225)";
const LIT_SOFT = "oklch(0.74 0.16 225 / 0.55)";
const INK = "oklch(0.86 0.01 240)";

/** The whole controller outline (dark core shows wherever the shells don't cover it). */
export const BODY =
  "M320 86 C372 86 426 82 464 84 C500 86 528 96 542 118 C558 142 574 196 586 252 C598 308 600 352 574 376 C550 398 514 388 494 360 C478 338 464 318 436 306 C400 292 356 300 320 300 C284 300 240 292 204 306 C176 318 162 338 146 360 C126 388 90 398 66 376 C40 352 42 308 54 252 C66 196 82 142 98 118 C112 96 140 86 176 84 C214 82 268 86 320 86 Z";
export const LEFT_SHELL =
  "M212 85 C200 84 188 84 176 84 C140 86 112 96 98 118 C82 142 66 196 54 252 C42 308 40 352 66 376 C90 398 126 388 146 360 C156 346 166 330 180 318 C170 296 166 266 174 238 C182 210 200 190 222 178 L228 168 L212 90 Z";
export const RIGHT_SHELL =
  "M428 85 C440 84 452 84 464 84 C500 86 528 96 542 118 C558 142 574 196 586 252 C598 308 600 352 574 376 C550 398 514 388 494 360 C484 346 474 330 460 318 C470 296 474 266 466 238 C458 210 440 190 418 178 L412 168 L428 90 Z";
export const TOUCHPAD = "M212 90 Q320 80 428 90 L412 168 Q320 176 228 168 Z";

const DPAD = { x: 132, y: 178 };
const FACE = { x: 508, y: 178 };
const STICKS = { left: { x: 240, y: 256 }, right: { x: 400, y: 256 } };

/** Where each position sits, for the highlight ring and click targets. */
const ANCHORS: Record<ControllerButton, { x: number; y: number; r: number }> = {
  north: { x: FACE.x, y: FACE.y - 30, r: 19 },
  east: { x: FACE.x + 30, y: FACE.y, r: 19 },
  south: { x: FACE.x, y: FACE.y + 30, r: 19 },
  west: { x: FACE.x - 30, y: FACE.y, r: 19 },
  dpadUp: { x: DPAD.x, y: DPAD.y - 24, r: 15 },
  dpadRight: { x: DPAD.x + 24, y: DPAD.y, r: 15 },
  dpadDown: { x: DPAD.x, y: DPAD.y + 24, r: 15 },
  dpadLeft: { x: DPAD.x - 24, y: DPAD.y, r: 15 },
  leftBumper: { x: 156, y: 70, r: 22 },
  rightBumper: { x: 484, y: 70, r: 22 },
  leftStick: { x: STICKS.left.x, y: STICKS.left.y, r: 38 },
  rightStick: { x: STICKS.right.x, y: STICKS.right.y, r: 38 },
  select: { x: 196, y: 110, r: 12 },
  start: { x: 444, y: 110, r: 12 },
  guide: { x: 320, y: 258, r: 16 },
  touchpad: { x: 320, y: 128, r: 46 },
  mute: { x: 320, y: 288, r: 12 },
};

export function ControllerDiagram({
  state,
  muted = false,
  highlight = null,
  onSelect,
  light = null,
  className,
}: {
  state: InputState | null;
  muted?: boolean;
  highlight?: ControllerButton | null;
  onSelect?: (button: ControllerButton) => void;
  /** The lightbar as the controller shows it; null draws the default blue. */
  light?: LightbarLook | null;
  className?: string;
}) {
  const id = useId().replace(/:/g, "");
  const bar = lightbarStyle(light, Boolean(state) && !muted);
  const ref = (name: string) => `url(#${id}-${name})`;
  const on = (button: ControllerButton) =>
    Boolean(state?.buttons.includes(button));
  const l2 = clamp(state?.leftTrigger ?? 0);
  const r2 = clamp(state?.rightTrigger ?? 0);

  return (
    <svg
      viewBox="0 0 640 430"
      className={cn(
        "h-auto w-full select-none",
        muted && "opacity-50 saturate-0",
        className,
      )}
      role="img"
      aria-label={
        state
          ? "Live controller input visualization"
          : "Controller illustration"
      }
    >
      <defs>
        <linearGradient id={`${id}-shell`} x1="0" y1="0" x2="0.2" y2="1">
          <stop offset="0" stopColor="oklch(0.97 0.004 240)" />
          <stop offset="0.55" stopColor="oklch(0.9 0.006 240)" />
          <stop offset="1" stopColor="oklch(0.76 0.01 240)" />
        </linearGradient>
        <linearGradient id={`${id}-core`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="oklch(0.27 0.008 240)" />
          <stop offset="1" stopColor="oklch(0.15 0.008 240)" />
        </linearGradient>
        <linearGradient id={`${id}-pad`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="oklch(0.95 0.004 240)" />
          <stop offset="1" stopColor="oklch(0.84 0.008 240)" />
        </linearGradient>
        <linearGradient id={`${id}-rim`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="white" stopOpacity="0.55" />
          <stop offset="0.5" stopColor="white" stopOpacity="0.08" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`${id}-key`} cx="0.4" cy="0.3" r="0.8">
          <stop offset="0" stopColor="oklch(0.42 0.01 240)" />
          <stop offset="1" stopColor="oklch(0.2 0.008 240)" />
        </radialGradient>
        <radialGradient id={`${id}-keylit`} cx="0.4" cy="0.3" r="0.8">
          <stop offset="0" stopColor="oklch(0.86 0.1 225)" />
          <stop offset="1" stopColor="oklch(0.6 0.18 228)" />
        </radialGradient>
        <radialGradient id={`${id}-cap`} cx="0.42" cy="0.35" r="0.75">
          <stop offset="0" stopColor="oklch(0.36 0.01 240)" />
          <stop offset="0.7" stopColor="oklch(0.22 0.008 240)" />
          <stop offset="1" stopColor="oklch(0.16 0.008 240)" />
        </radialGradient>
        <radialGradient id={`${id}-well`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0.7" stopColor="oklch(0.1 0.006 240)" />
          <stop offset="1" stopColor="oklch(0.2 0.008 240)" />
        </radialGradient>
        <filter id={`${id}-cast`} x="-10%" y="-10%" width="120%" height="125%">
          <feDropShadow
            dx="0"
            dy="3"
            stdDeviation="3.5"
            floodColor="black"
            floodOpacity="0.55"
          />
        </filter>
        <filter id={`${id}-glow`} x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id={`${id}-soft`} x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
        <clipPath id={`${id}-l2`}>
          <rect x="124" y="50" width="70" height="24" rx="10" />
        </clipPath>
        <clipPath id={`${id}-r2`}>
          <rect x="446" y="50" width="70" height="24" rx="10" />
        </clipPath>
      </defs>

      {/* Floor shadow */}
      <ellipse
        cx="320"
        cy="404"
        rx="236"
        ry="16"
        fill="black"
        opacity="0.55"
        filter={ref("soft")}
      />

      {/* L2 / R2 — the triggers behind, filling with pressure */}
      {(
        [
          ["l2", 124, l2, -9, 159],
          ["r2", 446, r2, 9, 481],
        ] as const
      ).map(([key, x, value, angle, cx]) => (
        <g key={key} transform={`rotate(${angle} ${cx} 62)`}>
          <rect
            x={x}
            y="50"
            width="70"
            height="24"
            rx="10"
            fill="oklch(0.19 0.008 240)"
            stroke="oklch(0.3 0.01 240)"
          />
          <g clipPath={ref(key)}>
            <rect
              x={key === "l2" ? x : x + 70 * (1 - value)}
              y="50"
              width={70 * value}
              height="24"
              fill={LIT}
              filter={value > 0.04 ? ref("glow") : undefined}
            />
          </g>
          <rect
            x={x + 6}
            y="53"
            width="58"
            height="3"
            rx="2"
            fill="white"
            opacity="0.08"
          />
        </g>
      ))}

      {/* L1 / R1 */}
      {(
        [
          ["leftBumper", 112, -7, 158],
          ["rightBumper", 440, 7, 482],
        ] as const
      ).map(([button, x, angle, cx]) => (
        <g key={button} transform={`rotate(${angle} ${cx} 76)`}>
          <rect
            x={x}
            y="70"
            width="92"
            height="20"
            rx="9"
            fill={on(button) ? ref("keylit") : "oklch(0.3 0.008 240)"}
            stroke={on(button) ? LIT : "oklch(0.4 0.01 240)"}
            filter={on(button) ? ref("glow") : undefined}
          />
        </g>
      ))}

      {/* Core */}
      <path d={BODY} fill={ref("core")} />
      <path d={BODY} fill="none" stroke={ref("rim")} strokeWidth="1.5" />

      {/* Speaker grille */}
      <g fill="oklch(0.1 0.006 240)">
        {[0, 1, 2].map((row) =>
          Array.from({ length: 7 - (row % 2) }, (_, col) => (
            <circle
              key={`${row}-${col}`}
              cx={296 + (row % 2) * 4 + col * 8}
              cy={198 + row * 7}
              r="1.6"
            />
          )),
        )}
      </g>

      {/* Shells, casting onto the core */}
      <g filter={ref("cast")}>
        <path d={LEFT_SHELL} fill={ref("shell")} />
        <path d={RIGHT_SHELL} fill={ref("shell")} />
      </g>
      {/* Top-edge highlights */}
      <g
        fill="none"
        stroke="white"
        strokeLinecap="round"
        strokeWidth="2"
        opacity="0.85"
      >
        <path d="M200 87 C168 86 132 92 108 112" />
        <path d="M440 87 C472 86 508 92 532 112" />
      </g>

      {/* Touchpad and light bars */}
      <path
        d={TOUCHPAD}
        fill={on("touchpad") ? ref("keylit") : ref("pad")}
        stroke="oklch(0.7 0.01 240)"
        strokeWidth="1"
      />
      <path
        d="M226 160 Q320 168 414 160"
        stroke="black"
        strokeOpacity="0.08"
        strokeWidth="6"
        fill="none"
      />
      {["M217 97 L231 161", "M423 97 L409 161"].map((d) => (
        <path
          key={d}
          d={d}
          stroke={bar.color}
          strokeOpacity={bar.opacity}
          strokeWidth="3.5"
          strokeLinecap="round"
          filter={bar.glow ? ref("glow") : undefined}
          style={{ transition: "stroke 300ms ease, stroke-opacity 300ms ease" }}
        />
      ))}

      {/* Create / Options */}
      {(
        [
          ["select", 196, 110, -18],
          ["start", 444, 110, 18],
        ] as const
      ).map(([button, x, y, angle]) => (
        <rect
          key={button}
          x={x - 4}
          y={y - 10}
          width="8"
          height="20"
          rx="4"
          transform={`rotate(${angle} ${x} ${y})`}
          fill={on(button) ? LIT : "oklch(0.38 0.01 240)"}
          filter={on(button) ? ref("glow") : undefined}
        />
      ))}

      {/* D-pad: four separate arrow keys */}
      {(["dpadUp", "dpadRight", "dpadDown", "dpadLeft"] as const).map(
        (button, index) => (
          <path
            key={button}
            d={`M${DPAD.x - 10} ${DPAD.y - 36} Q${DPAD.x - 10} ${DPAD.y - 40} ${DPAD.x - 6} ${DPAD.y - 40} H${DPAD.x + 6} Q${DPAD.x + 10} ${DPAD.y - 40} ${DPAD.x + 10} ${DPAD.y - 36} V${DPAD.y - 16} L${DPAD.x} ${DPAD.y - 7} L${DPAD.x - 10} ${DPAD.y - 16} Z`}
            transform={`rotate(${index * 90} ${DPAD.x} ${DPAD.y})`}
            fill={on(button) ? ref("keylit") : ref("key")}
            stroke={on(button) ? LIT : "oklch(0.16 0.008 240)"}
            strokeWidth="1"
            filter={on(button) ? ref("glow") : undefined}
          />
        ),
      )}

      {/* Face buttons */}
      {(
        [
          ["north", 0, -30],
          ["east", 30, 0],
          ["south", 0, 30],
          ["west", -30, 0],
        ] as const
      ).map(([button, dx, dy]) => {
        const cx = FACE.x + dx;
        const cy = FACE.y + dy;
        const lit = on(button);
        const ink = lit ? "oklch(0.2 0.03 230)" : INK;
        return (
          <g key={button}>
            <circle cx={cx} cy={cy + 1.5} r="15" fill="black" opacity="0.35" />
            <circle
              cx={cx}
              cy={cy}
              r="15"
              fill={lit ? ref("keylit") : ref("key")}
              stroke={lit ? LIT : "oklch(0.14 0.008 240)"}
              filter={lit ? ref("glow") : undefined}
            />
            <g
              fill="none"
              stroke={ink}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {button === "north" && (
                <path
                  d={`M${cx - 6.5} ${cy + 5} L${cx} ${cy - 6.5} L${cx + 6.5} ${cy + 5} Z`}
                />
              )}
              {button === "east" && <circle cx={cx} cy={cy} r="6.5" />}
              {button === "south" && (
                <path
                  d={`M${cx - 5.5} ${cy - 5.5} L${cx + 5.5} ${cy + 5.5} M${cx + 5.5} ${cy - 5.5} L${cx - 5.5} ${cy + 5.5}`}
                />
              )}
              {button === "west" && (
                <rect x={cx - 5.5} y={cy - 5.5} width="11" height="11" rx="1" />
              )}
            </g>
          </g>
        );
      })}

      {/* Sticks: a recess, and a cap that moves */}
      {(
        [
          ["leftStick", STICKS.left, state?.leftStick],
          ["rightStick", STICKS.right, state?.rightStick],
        ] as const
      ).map(([button, at, value]) => {
        const cx = at.x + (value?.x ?? 0) * 11;
        const cy = at.y - (value?.y ?? 0) * 11;
        const lit = on(button);
        return (
          <g key={button}>
            <circle cx={at.x} cy={at.y} r="36" fill={ref("well")} />
            <circle
              cx={at.x}
              cy={at.y}
              r="36"
              fill="none"
              stroke="oklch(0.34 0.01 240)"
              strokeWidth="1"
            />
            <circle cx={cx} cy={cy + 3} r="27" fill="black" opacity="0.5" />
            <circle
              cx={cx}
              cy={cy}
              r="27"
              fill={ref("cap")}
              stroke={lit ? LIT : "oklch(0.4 0.01 240)"}
              strokeWidth={lit ? 2.5 : 1.2}
              filter={lit ? ref("glow") : undefined}
            />
            {/* Knurled grip ring and concave top */}
            <circle
              cx={cx}
              cy={cy}
              r="23.5"
              fill="none"
              stroke="oklch(0.5 0.01 240)"
              strokeWidth="2"
              strokeDasharray="1.2 2.6"
              opacity="0.5"
            />
            <circle
              cx={cx}
              cy={cy}
              r="17"
              fill="oklch(0.17 0.008 240)"
              stroke="oklch(0.3 0.01 240)"
            />
            <ellipse
              cx={cx - 5}
              cy={cy - 7}
              rx="8"
              ry="4"
              fill="white"
              opacity="0.06"
            />
          </g>
        );
      })}

      {/* Home and mute */}
      <circle
        cx="320"
        cy="258"
        r="12"
        fill={on("guide") ? ref("keylit") : ref("key")}
        stroke={on("guide") ? LIT : "oklch(0.36 0.01 240)"}
        filter={on("guide") ? ref("glow") : undefined}
      />
      <circle
        cx="320"
        cy="258"
        r="5"
        fill="none"
        stroke={on("guide") ? "oklch(0.2 0.03 230)" : INK}
        strokeWidth="1.6"
      />
      <rect
        x="308"
        y="284"
        width="24"
        height="8"
        rx="4"
        fill={on("mute") ? LIT : "oklch(0.32 0.01 240)"}
        filter={on("mute") ? ref("glow") : undefined}
      />

      {/* Mapping editor: ring the position being edited */}
      {highlight && (
        <circle
          cx={ANCHORS[highlight].x}
          cy={ANCHORS[highlight].y}
          r={ANCHORS[highlight].r + 4}
          fill="none"
          stroke="white"
          strokeWidth="2.5"
          strokeDasharray="6 5"
          className="diagram-highlight"
        />
      )}

      {/* A soft glow around anything held */}
      {state?.buttons.map((button) => {
        const anchor = ANCHORS[button];
        return anchor ? (
          <circle
            key={`glow-${button}`}
            cx={anchor.x}
            cy={anchor.y}
            r={anchor.r + 6}
            fill={LIT_SOFT}
            opacity="0.25"
            filter={ref("soft")}
          />
        ) : null;
      })}

      {/* Click targets */}
      {onSelect &&
        (Object.keys(ANCHORS) as ControllerButton[]).map((button) => (
          <circle
            key={`hit-${button}`}
            cx={ANCHORS[button].x}
            cy={ANCHORS[button].y}
            r={ANCHORS[button].r}
            fill="transparent"
            className="cursor-pointer"
            onClick={() => onSelect(button)}
          />
        ))}
    </svg>
  );
}

/** A small two-tone controller silhouette, for lists and tiles. */
export function ControllerThumb({
  className,
  live = false,
  light = null,
}: {
  className?: string;
  live?: boolean;
  light?: LightbarLook | null;
}) {
  const id = useId().replace(/:/g, "");
  const bar = lightbarStyle(light, live);
  return (
    <svg viewBox="24 60 592 350" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-shell`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="oklch(0.96 0.004 240)" />
          <stop offset="1" stopColor="oklch(0.78 0.01 240)" />
        </linearGradient>
      </defs>
      <path d={BODY} fill="oklch(0.22 0.008 240)" />
      <path d={LEFT_SHELL} fill={`url(#${id}-shell)`} />
      <path d={RIGHT_SHELL} fill={`url(#${id}-shell)`} />
      <path d={TOUCHPAD} fill="oklch(0.88 0.006 240)" />
      <path
        d="M217 97 L231 161 M423 97 L409 161"
        stroke={bar.color}
        strokeOpacity={bar.opacity}
        strokeWidth="12"
        strokeLinecap="round"
      />
      <circle cx="240" cy="256" r="34" fill="oklch(0.12 0.006 240)" />
      <circle cx="400" cy="256" r="34" fill="oklch(0.12 0.006 240)" />
      <circle cx="240" cy="256" r="22" fill="oklch(0.32 0.01 240)" />
      <circle cx="400" cy="256" r="22" fill="oklch(0.32 0.01 240)" />
    </svg>
  );
}

/** A lightbar colour (any CSS colour) and brightness 0–100. Black means lights off. */
export type LightbarLook = { color: string; brightness: number; off?: boolean };

function lightbarStyle(light: LightbarLook | null, live: boolean) {
  if (!light)
    return {
      color: live ? "oklch(0.7 0.17 225)" : "oklch(0.55 0.05 225)",
      opacity: 1,
      glow: live,
    };
  if (light.off || light.brightness <= 0)
    return { color: "oklch(0.3 0.01 240)", opacity: 1, glow: false };
  return {
    color: light.color,
    opacity: 0.35 + (0.65 * light.brightness) / 100,
    glow: live,
  };
}

function clamp(value: number) {
  return Math.min(1, Math.max(0, value));
}
