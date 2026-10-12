import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  ChevronRight,
  Copy,
  Minus,
  Monitor,
  Moon,
  Power,
  Square,
  Sun,
  X,
} from "lucide-react";
import { cn } from "cn";
import { Brand } from "@/components/brand";
import { Hud, StatusDot } from "@/components/hud";
import { desktop, openLink } from "@/lib/bridge";
import { useTheme, type ThemePreference } from "@/lib/theme";
import type { Snapshot } from "@/lib/types";

/*
 * ZeroPad draws its own window frame (decorations are off in tauri.conf.json). The bar
 * holds the brand, where you are, the Xbox-mode status with a Stop always in reach, and
 * the light/dark switch and the window buttons. Empty space drags the window;
 * double-click maximises.
 */

const INTERACTIVE =
  "button, a, input, select, textarea, [role='tab'], [role='combobox']";

export function TitleBar({
  crumbs,
  snapshot,
  outputName,
  busy,
  onStop,
  onShowOutput,
}: {
  crumbs: string[];
  snapshot: Snapshot | null;
  outputName: string | null;
  busy: boolean;
  onStop: () => void;
  onShowOutput: () => void;
}) {
  const running = Boolean(snapshot?.outputDeviceId);
  const maximized = useMaximized();

  function onMouseDown(event: MouseEvent<HTMLElement>) {
    if (!desktop || event.button !== 0) return;
    if ((event.target as HTMLElement).closest(INTERACTIVE)) return;
    const win = getCurrentWindow();
    if (event.detail === 2) void win.toggleMaximize();
    else void win.startDragging();
  }

  return (
    <header
      onMouseDown={onMouseDown}
      className="relative z-20 flex h-12 shrink-0 items-stretch border-b border-border/70 bg-chrome"
    >
      {/* Brand, over the sidebar */}
      <div className="flex w-[15.5rem] shrink-0 items-center border-r border-sidebar-border px-3">
        <a
          href="https://checkpointzero.net"
          data-sound=""
          title="Checkpoint Zero"
          className="group/brand inline-flex rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          onClick={(event) => {
            event.preventDefault();
            void openLink("https://checkpointzero.net");
          }}
        >
          <Brand compact />
        </a>
      </div>

      {/* Where you are */}
      <nav
        aria-label="Breadcrumb"
        className="flex min-w-0 flex-1 items-center gap-2 px-5"
      >
        {crumbs.map((crumb, index) => (
          <span
            key={`${crumb}-${index}`}
            className="flex min-w-0 items-center gap-2"
          >
            {index > 0 && (
              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/50" />
            )}
            <Hud
              className={cn(
                "truncate",
                index === crumbs.length - 1 && "text-foreground",
              )}
            >
              {crumb}
            </Hud>
          </span>
        ))}
      </nav>

      {/* Xbox controller mode */}
      <div className="flex items-center px-3">
        <div
          className={cn(
            "flex h-8 items-center gap-1 rounded-lg border pr-1 pl-2.5 transition-colors",
            running
              ? "border-primary/40 bg-primary/10"
              : "border-border/70 bg-card/50",
          )}
        >
          <button
            type="button"
            data-sound=""
            onClick={onShowOutput}
            disabled={!running}
            title={running ? "Show the controller in Xbox mode" : undefined}
            className="flex items-center gap-2 pr-1.5"
          >
            <StatusDot tone={running ? "primary" : "muted"} live={running} />
            <Hud className={cn("text-[10px]", running && "text-foreground")}>
              {running ? "Xbox mode on" : "Xbox mode off"}
            </Hud>
            {running && outputName && (
              <span className="text-xs text-muted-foreground">
                · {outputName}
              </span>
            )}
          </button>
          {running && (
            <button
              type="button"
              data-sound=""
              onClick={onStop}
              disabled={busy}
              aria-label="Turn off Xbox mode"
              title="Turn off Xbox controller mode"
              className="grid size-6 place-items-center rounded-md bg-foreground text-background shadow-[0_2px_0_rgba(0,0,0,.45)] transition-[translate,opacity] active:translate-y-px disabled:opacity-50"
            >
              <Power className="size-3" />
            </button>
          )}
        </div>
      </div>

      <ThemeButton />

      {/* Window buttons */}
      {desktop && (
        <div className="flex items-stretch">
          <WindowButton
            label="Minimize"
            onClick={() => void getCurrentWindow().minimize()}
          >
            <Minus className="size-4" />
          </WindowButton>
          <WindowButton
            label={maximized ? "Restore" : "Maximize"}
            onClick={() => void getCurrentWindow().toggleMaximize()}
          >
            {maximized ? (
              <Copy className="size-3.5 -scale-x-100" />
            ) : (
              <Square className="size-3.5" />
            )}
          </WindowButton>
          <WindowButton
            label="Close"
            danger
            onClick={() => void getCurrentWindow().close()}
          >
            <X className="size-4" />
          </WindowButton>
        </div>
      )}
    </header>
  );
}

const THEME_ORDER: ThemePreference[] = ["system", "light", "dark"];
const THEME_LABEL: Record<ThemePreference, string> = {
  system: "Theme: match system",
  light: "Theme: light",
  dark: "Theme: dark",
};

/** Cycles system → light → dark. */
function ThemeButton() {
  const { preference, setPreference } = useTheme();
  const next =
    THEME_ORDER[(THEME_ORDER.indexOf(preference) + 1) % THEME_ORDER.length];
  const Icon =
    preference === "system" ? Monitor : preference === "light" ? Sun : Moon;
  return (
    <div className="flex items-center pr-2">
      <button
        type="button"
        data-sound=""
        aria-label={`${THEME_LABEL[preference]}. Switch to ${next}.`}
        title={THEME_LABEL[preference]}
        onClick={() => setPreference(next)}
        className="grid size-8 place-items-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-foreground/[0.08] hover:text-foreground"
      >
        <Icon
          key={preference}
          className="size-4 duration-300 animate-in fade-in spin-in-45"
        />
      </button>
    </div>
  );
}

function WindowButton({
  label,
  danger = false,
  onClick,
  children,
}: {
  label: string;
  danger?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        "grid w-12 place-items-center text-muted-foreground transition-colors duration-150",
        danger
          ? "hover:bg-[oklch(0.58_0.21_25)] hover:text-white"
          : "hover:bg-foreground/[0.08] hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function useMaximized() {
  const [maximized, setMaximized] = useState(false);
  useEffect(() => {
    if (!desktop) return;
    const win = getCurrentWindow();
    let disposed = false;
    let unlisten: (() => void) | undefined;
    const sync = () =>
      void win.isMaximized().then((value) => {
        if (!disposed) setMaximized(value);
      });
    sync();
    void win.onResized(sync).then((stop) => {
      if (disposed) stop();
      else unlisten = stop;
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);
  return maximized;
}
