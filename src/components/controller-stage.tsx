import { cn } from "cn";
import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ControllerDiagram,
  type LightbarLook,
} from "@/components/controller-diagram";

// three.js is sizeable: load the 3D view on demand, with the flat drawing meanwhile.
const Controller3D = lazy(() =>
  import("@/components/controller-3d").then((module) => ({
    default: module.Controller3D,
  })),
);
import { ButtonGlyph, Hud, StatusDot } from "@/components/hud";
import { buttonName, hex4 } from "@/lib/controls";
import type { ControllerButton, DeviceSnapshot, InputState } from "@/lib/types";

/*
 * The controller on a stage, like a design plate: rendered on one side, drawn on paper on
 * the other, with labelled callouts to its parts and their live values, and a strip
 * along the bottom of whatever is being held.
 */

export type StageView = "controller" | "game";

export function ControllerStage({
  device,
  state,
  view,
  onViewChange,
  preview,
  profileName,
  light = null,
  rumbling = false,
  dock,
}: {
  device: DeviceSnapshot;
  /** What to draw: raw input, or input after the profile. */
  state: InputState | null;
  view: StageView;
  onViewChange: (view: StageView) => void;
  preview: boolean;
  profileName: string;
  /** The lightbar as configured (or being previewed). */
  light?: LightbarLook | null;
  /** The controller is vibrating right now: the drawing shakes with it. */
  rumbling?: boolean;
  /** Xbox controller mode, floating in the plate's bottom-right corner. */
  dock?: ReactNode;
}) {
  const { descriptor } = device;
  const family = descriptor.family;
  const supported = descriptor.inputSupported;
  const live = Boolean(device.state);
  const held = state?.buttons ?? [];
  const [split, setSplit] = useState(0.5);

  // While the block sits over the plate, the callouts on that side stack above it
  const dockRef = useRef<HTMLDivElement>(null);
  const [reserve, setReserve] = useState(0);
  const docked = Boolean(dock);
  useEffect(() => {
    const element = dockRef.current;
    if (!element) return;
    const measure = () =>
      setReserve(
        getComputedStyle(element).position === "absolute"
          ? element.offsetHeight + 12
          : 0,
      );
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    if (element.parentElement) observer.observe(element.parentElement);
    measure();
    return () => observer.disconnect();
  }, [docked]);

  return (
    <section
      aria-label="Controller"
      className="@container/stage relative isolate flex flex-col overflow-hidden rounded-2xl border border-border/80 bg-stage"
    >
      {/* The drawing's paper, a soft overhead light, and a vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
      >
        {supported && (
          <div
            className="paper-grain absolute inset-y-0 right-0 bg-paper"
            style={{ left: `${split * 100}%` }}
          />
        )}
        <div className="absolute inset-x-[15%] -top-1/4 h-[85%] rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklch,var(--foreground)_7%,transparent),transparent)] blur-2xl" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_58%,color-mix(in_oklch,var(--stage),black_45%))] opacity-60 dark:opacity-100" />
      </div>

      <header className="flex items-center justify-between gap-3 px-4 pt-4">
        <ViewSwitch view={view} onChange={onViewChange} />
        <span className="inline-flex items-center gap-2 text-right">
          <Hud className="hidden text-[10px] @2xl/stage:inline">
            {view === "game" ? `Through “${profileName}”` : "Raw input"}
          </Hud>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-border/70 bg-background/50 px-2 py-1 font-hud text-[10px] font-bold tracking-[0.18em] uppercase">
            <StatusDot tone={live ? "success" : "muted"} live={live} />
            {preview ? "Sample" : live ? "Live" : "Idle"}
          </span>
        </span>
      </header>

      {/* As tall as the window allows, keeping Xbox mode in view */}
      <div className="relative h-[clamp(13rem,calc(100dvh_-_24rem),38rem)] shrink-0">
        <Suspense
          fallback={
            <div className="absolute inset-0 grid place-items-center px-10">
              <ControllerDiagram
                state={supported ? state : null}
                muted={!supported}
                light={light}
                className="max-w-[34rem] opacity-60"
              />
            </div>
          }
        >
          <Controller3D
            state={supported ? state : null}
            muted={!supported}
            light={light}
            rumbling={rumbling}
            family={family}
            split={supported ? split : 1}
            onSplitChange={supported ? setSplit : undefined}
            reserveRight={reserve}
            className="absolute inset-0"
          />
        </Suspense>
      </div>

      {dock && (
        <div ref={dockRef} className="absolute right-4 bottom-[3.75rem] z-20">
          {dock}
        </div>
      )}

      <footer className="flex items-center gap-3 border-t border-border/60 bg-background/40 px-4 py-2.5 backdrop-blur-sm">
        <Hud className="text-[10px]">Held</Hud>
        <div className="flex min-h-7 min-w-0 flex-1 flex-wrap items-center gap-1">
          {held.length ? (
            held.map((button) => (
              <HeldKey key={button} button={button} family={family} />
            ))
          ) : (
            <span className="text-xs text-muted-foreground">
              {supported
                ? "Nothing — press a button"
                : "Input not supported yet"}
            </span>
          )}
        </div>
        <span className="hidden text-xs text-muted-foreground @xl/stage:inline">
          {preview ? "Sample input" : (descriptor.adapter ?? "No adapter")}
        </span>
        <code className="font-mono text-[11px] text-muted-foreground">
          {hex4(descriptor.vendorId)}:{hex4(descriptor.productId)}
        </code>
      </footer>
    </section>
  );
}

function ViewSwitch({
  view,
  onChange,
}: {
  view: StageView;
  onChange: (view: StageView) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Show"
      className="relative inline-grid grid-cols-2 rounded-lg border border-border/80 bg-background/70 p-0.5"
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-y-0.5 left-0.5 w-[calc(50%-2px)] rounded-md bg-foreground shadow-[0_2px_0_rgba(0,0,0,.45)] transition-transform duration-300 ease-[cubic-bezier(.34,1.56,.64,1)]",
          view === "game" && "translate-x-full",
        )}
      />
      {(
        [
          ["controller", "Controller"],
          ["game", "Game sees"],
        ] as const
      ).map(([value, label]) => (
        <button
          key={value}
          type="button"
          role="tab"
          data-sound="tab"
          aria-selected={view === value}
          onClick={() => onChange(value)}
          className={cn(
            "relative z-10 h-7 px-3 font-hud text-[11px] font-semibold tracking-[0.14em] whitespace-nowrap uppercase transition-colors duration-200",
            view === value
              ? "text-background"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function HeldKey({
  button,
  family,
}: {
  button: ControllerButton;
  family: DeviceSnapshot["descriptor"]["family"];
}) {
  return (
    <span
      title={buttonName(button, family)}
      className="inline-flex h-7 min-w-7 items-center justify-center rounded-md bg-foreground px-1.5 text-background shadow-[0_0_14px_-2px_oklch(1_0_0/0.4)] duration-150 animate-in zoom-in-75"
    >
      <ButtonGlyph button={button} family={family} />
    </span>
  );
}
