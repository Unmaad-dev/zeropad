import { cn } from "cn";

/*
 * The ZeroPad mark: the Checkpoint Zero pixel board (a 5×5 grid of rounded tiles) showing
 * a controller, so the app reads as part of the same family as the website's logo.
 */

const CONTROLLER = new Set([
  "1:1",
  "1:3",
  "2:0",
  "2:1",
  "2:2",
  "2:3",
  "2:4",
  "3:0",
  "3:1",
  "3:3",
  "3:4",
]);

const CELLS = Array.from({ length: 25 }, (_, index) => {
  const row = Math.floor(index / 5);
  const col = index % 5;
  return { key: `${row}:${col}`, x: 2.75 + col * 6.5, y: 2.75 + row * 6.5 };
});

export function ZeroPadMark({
  size = 28,
  className,
}: {
  size?: number;
  className?: string;
}) {
  let lit = 0;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={cn("zeropad-mark shrink-0", className)}
    >
      <rect
        x="0.75"
        y="0.75"
        width="34.5"
        height="34.5"
        rx="4.5"
        fill="oklch(0.16 0.012 240)"
        stroke="oklch(0.62 0.12 225 / 0.35)"
        strokeWidth="1.5"
      />
      <rect
        x="3"
        y="3"
        width="30"
        height="30"
        rx="7"
        fill="oklch(0.55 0.22 225 / 0.08)"
      />
      {CELLS.map((cell) => {
        const on = CONTROLLER.has(cell.key);
        const order = on ? lit++ : 0;
        return (
          <rect
            key={cell.key}
            x={cell.x}
            y={cell.y}
            width="5.25"
            height="5.25"
            rx="1.25"
            className={on ? "mark-tile" : undefined}
            style={on ? { animationDelay: `${order * 45}ms` } : undefined}
            fill={on ? "oklch(0.93 0.04 220)" : "oklch(1 0 0 / 0.08)"}
          />
        );
      })}
    </svg>
  );
}

/** The sidebar brand: the mark in a badge, with the wordmark beside it. */
export function Brand({
  className,
  compact = false,
}: {
  className?: string;
  /** Title-bar size: a smaller mark, no badge border. */
  compact?: boolean;
}) {
  return (
    <span
      className={cn(
        "relative inline-flex items-center gap-2.5 rounded-lg border px-1.5 py-1 pr-3 transition-[border-color,background-color] duration-300 group-hover/brand:border-foreground/25 group-hover/brand:bg-accent/30",
        compact ? "border-transparent py-0.5" : "border-border",
        className,
      )}
    >
      <ZeroPadMark
        size={compact ? 26 : 30}
        className="transition-[rotate,scale] duration-500 ease-[cubic-bezier(.34,1.56,.64,1)] group-hover/brand:scale-110 group-hover/brand:-rotate-[8deg]"
      />
      {/* Left-aligned: inside a button, text would otherwise centre */}
      <span className="flex flex-col items-start text-left leading-none">
        <span className="font-hud text-[17px] font-bold tracking-[0.06em] uppercase">
          Zero
          <span className="text-muted-foreground transition-colors duration-300 group-hover/brand:text-primary">
            Pad
          </span>
        </span>
        <span className="mt-1 font-hud text-[9px] font-semibold tracking-[0.22em] text-muted-foreground uppercase">
          by Checkpoint Zero
        </span>
      </span>
    </span>
  );
}
