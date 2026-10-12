import type { ComponentProps, CSSProperties, ReactNode } from "react";
import { cn } from "cn";
import type { ControllerButton, Family } from "@/lib/types";
import { buttonName, layoutFor } from "@/lib/controls";

/*
 * Small building blocks for the Checkpoint Zero "HUD" look: condensed uppercase labels,
 * keycaps, selection frames with corner brackets, and panels with a numbered header.
 */

export function Hud({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "font-hud text-[11px] font-semibold tracking-[0.2em] text-muted-foreground uppercase",
        className,
      )}
      {...props}
    />
  );
}

export function Keycap({
  children,
  tone = "muted",
  className,
}: {
  children: ReactNode;
  tone?: "light" | "muted";
  className?: string;
}) {
  return (
    <kbd
      className={cn(
        "inline-flex h-[22px] min-w-[22px] shrink-0 items-center justify-center rounded-[4px] px-1.5 font-hud text-[10px] leading-none font-semibold tracking-normal not-italic",
        tone === "light" &&
          "border border-foreground/50 bg-foreground text-background shadow-[0_2px_0_rgba(0,0,0,.6)]",
        tone === "muted" && "border border-current/25 bg-black/20 text-current",
        className,
      )}
    >
      {children}
    </kbd>
  );
}

/**
 * Corner brackets that spring in when the parent `group/frame` is hovered, focused or
 * selected. Pass the parent's corner radius so the brackets follow its curve.
 */
export function Frame({ radius = 8 }: { radius?: number }) {
  return (
    <>
      {(["tl", "tr", "bl", "br"] as const).map((corner) => (
        <span
          key={corner}
          aria-hidden="true"
          className="frame-corner"
          data-corner={corner}
          style={{ "--frame-r": `${radius}px` } as CSSProperties}
        />
      ))}
    </>
  );
}

export function Panel({
  index,
  title,
  hint,
  aside,
  className,
  bodyClassName,
  children,
  ...props
}: Omit<ComponentProps<"section">, "title"> & {
  index?: number;
  title?: ReactNode;
  hint?: ReactNode;
  aside?: ReactNode;
  bodyClassName?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-2xl border border-border/80 bg-card/80 shadow-[0_24px_60px_-40px_rgba(0,0,0,.9)]",
        className,
      )}
      {...props}
    >
      {(title || aside) && (
        <header className="flex items-start gap-3 border-b border-border/60 px-5 py-4">
          {index !== undefined && (
            <Keycap tone="light" className="mt-0.5">
              {String(index).padStart(2, "0")}
            </Keycap>
          )}
          <div className="min-w-0 flex-1">
            {title && (
              <h2 className="font-hud text-[15px] leading-tight font-bold tracking-[0.1em] uppercase">
                {title}
              </h2>
            )}
            {hint && (
              <p className="mt-0.5 text-[13px] text-muted-foreground">{hint}</p>
            )}
          </div>
          {aside && <div className="shrink-0">{aside}</div>}
        </header>
      )}
      <div className={cn("p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

export function StatusDot({
  tone,
  live = false,
  className,
}: {
  tone: "success" | "warning" | "muted" | "primary" | "destructive";
  live?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block size-2 shrink-0 rounded-full",
        tone === "success" && "bg-success text-success",
        tone === "warning" && "bg-warning text-warning",
        tone === "muted" && "bg-muted-foreground/50 text-muted-foreground",
        tone === "primary" && "bg-primary text-primary",
        tone === "destructive" && "bg-destructive text-destructive",
        live && "signal-live",
        className,
      )}
    />
  );
}

/** A chip with a HUD label and a value, e.g. BATTERY 65%. */
export function Stat({
  label,
  value,
  className,
}: {
  label: string;
  value: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-md border border-border/70 bg-background/40 px-2 py-1",
        className,
      )}
    >
      <Hud className="text-[10px] tracking-[0.16em]">{label}</Hud>
      <span className="font-mono text-xs text-foreground/90 tabular-nums">
        {value}
      </span>
    </span>
  );
}

/** A button's mark: drawn PlayStation shapes for the face buttons, short names otherwise. */
export function ButtonGlyph({
  button,
  family,
  className,
}: {
  button: ControllerButton;
  family: Family | null | undefined;
  className?: string;
}) {
  const face = layoutFor(family) === "playstation" && FACE_SHAPES[button];
  if (face)
    return (
      <svg
        viewBox="0 0 16 16"
        className={cn("size-3.5", className)}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        role="img"
        aria-label={buttonName(button, family)}
      >
        {face}
      </svg>
    );
  if (button.startsWith("dpad"))
    return (
      <svg
        viewBox="0 0 16 16"
        className={cn("size-3.5", className)}
        fill="currentColor"
        role="img"
        aria-label={buttonName(button, family)}
      >
        <path
          d="M8 3 L13 10 H3 Z"
          transform={`rotate(${DPAD_ROTATION[button] ?? 0} 8 8)`}
        />
      </svg>
    );
  return (
    <span
      className={cn(
        "font-hud text-[11px] leading-none font-bold tracking-[0.06em] uppercase",
        className,
      )}
    >
      {buttonName(button, family)}
    </span>
  );
}

const FACE_SHAPES: Partial<Record<ControllerButton, ReactNode>> = {
  south: <path d="M4 4 L12 12 M12 4 L4 12" />,
  east: <circle cx="8" cy="8" r="4.6" />,
  west: <rect x="3.6" y="3.6" width="8.8" height="8.8" rx="0.6" />,
  north: <path d="M8 2.8 L13.2 12 H2.8 Z" />,
};

const DPAD_ROTATION: Partial<Record<ControllerButton, number>> = {
  dpadUp: 0,
  dpadRight: 90,
  dpadDown: 180,
  dpadLeft: 270,
};
