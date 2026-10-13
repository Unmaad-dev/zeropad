import { UpdatePanel } from "@/components/update-panel";
import {
  Activity,
  BookOpen,
  Bug,
  ChevronDown,
  ExternalLink,
  Gamepad2,
  Code2,
  History,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ZeroPadMark } from "@/components/brand";
import { Hud, Panel } from "@/components/hud";
import { openLink } from "@/lib/bridge";
import { appVersion, releaseChannel } from "@/lib/version";
import type { Snapshot } from "@/lib/types";
import type { Run } from "@/pages/controller-page";

const repository = "https://git.checkpointzero.net/coldweather/zeropad";
const compatibility = [
  {
    name: "DualSense",
    connection: "USB · Bluetooth",
    features: "Input, profiles, lightbar & rumble",
    status: "Hardware tested",
    detail: "Live input and Xbox output verified. Game compatibility varies.",
  },
  {
    name: "DualSense Edge",
    connection: "USB · Bluetooth",
    features: "Standard DualSense controls",
    status: "Testing needed",
    detail: "Extra paddles and function buttons are not mapped.",
  },
  {
    name: "DualShock 4 · v1 / v2",
    connection: "USB · Bluetooth",
    features: "Input, profiles, lightbar & rumble",
    status: "Testing needed",
    detail:
      "Official Sony models recognized; dedicated hardware testing pending.",
  },
  {
    name: "Xbox & XInput-compatible",
    connection: "USB · Bluetooth · Wireless receiver",
    features: "Input, profiles & supported rumble",
    status: "Testing needed",
    detail:
      "Windows GameInput must recognize it as an Xbox gamepad. Physical identity is checked; unverified and virtual devices are excluded.",
  },
];
const questions = [
  {
    question: "My game does not see the controller.",
    answer:
      "For a PlayStation controller, turn on Xbox controller mode before launching the game. If the game was already open, restart it. Check Diagnostics if output cannot start. Xbox controllers normally work with XInput games directly; use virtual output when you want ZeroPad's mappings.",
  },
  {
    question: "Buttons are pressed twice in a game.",
    answer:
      "The game may see both the physical and virtual controllers. Close other remappers and check the game's Steam Input override. If you use HidHide, allow ZeroPad before hiding the physical device. Hiding a controller without allowing ZeroPad also blocks its input.",
  },
  {
    question: "My controller is missing or waiting for input.",
    answer:
      "Try a USB cable that carries data, or pair the controller in Windows Bluetooth settings. Close other controller tools, then scan again. Xbox-compatible devices need the Windows GameInput runtime. Share the model and USB/Bluetooth connection when reporting a compatibility issue.",
  },
  {
    question: "How do lights and vibration work?",
    answer:
      "On a supported controller, edit the settings and choose Apply controller settings. The short rumble test stops automatically. Lightbar controls appear only on controllers with RGB support. Settings reset after reconnecting; advanced DualSense haptics and adaptive triggers are not implemented.",
  },
  {
    question: "Is ZeroPad free? Do I need an account?",
    answer:
      "ZeroPad is free and MIT licensed. No account is needed to use it or download releases. Profiles are stored on your PC. Update checks and downloads contact Checkpoint Zero Forge and its Cloudflare download host when you choose those actions. GitHub sign-in is only needed to join the issue tracker.",
  },
];
export function AboutPage({
  run,
  snapshot,
  onOpenDiagnostics,
}: {
  run: Run;
  snapshot: Snapshot | null;
  onOpenDiagnostics: () => void;
}) {
  const visit = (path: string) => void run(() => openLink(path));
  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-2xl border border-border/80 bg-card/70 px-6 py-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_100%_at_0%_0%,oklch(0.55_0.22_225/0.12),transparent_70%)]"
        />
        <div className="relative flex flex-wrap items-start gap-5">
          <ZeroPadMark size={64} />
          <div className="min-w-0 flex-1 basis-64">
            <Hud>Checkpoint Zero · Free & open source</Hud>
            <h1 className="mt-2 font-hud text-3xl leading-none font-bold tracking-[0.02em] uppercase">
              About ZeroPad
            </h1>
            <p className="mt-2 font-medium">Your controller. Your way.</p>
            <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
              Bring your controller into the game. Check its inputs, shape your
              layout, and make it feel like yours.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {[
                appVersion,
                releaseChannel + " channel",
                "Windows x64",
                "MIT license",
              ].map((label) => (
                <span
                  key={label}
                  className="rounded-md border border-border/70 bg-background/40 px-2.5 py-1 font-mono text-[11px] text-muted-foreground"
                >
                  {label}
                </span>
              ))}
            </div>
          </div>
          <Button
            variant="outline"
            onClick={() => visit("https://www.checkpointzero.net/")}
          >
            <ExternalLink />
            Checkpoint Zero
          </Button>
        </div>
        <div className="relative mt-6 flex flex-wrap gap-2 border-t border-border/60 pt-4">
          <Button variant="ghost" size="sm" onClick={() => visit(repository)}>
            <Code2 />
            Source code
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => visit(repository + "/wiki")}
          >
            <BookOpen />
            User guide
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              visit(repository + "/src/branch/codex/foundation/CHANGELOG.md")
            }
          >
            <History />
            Changelog
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              visit(repository + "/src/branch/codex/foundation/LICENSE")
            }
          >
            <ShieldCheck />
            License & credits
          </Button>
        </div>
      </section>

      <div className="grid gap-5 @4xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Panel
          title="Need a hand?"
          hint="Start here if something gets in the way."
        >
          <div className="grid gap-3">
            <button
              type="button"
              onClick={onOpenDiagnostics}
              className="group flex items-center gap-4 rounded-xl border border-border/70 bg-background/30 p-4 text-left transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Activity className="size-5 shrink-0 text-primary" />
              <span className="min-w-0 flex-1">
                <strong className="block text-sm">Check your connection</strong>
                <span className="mt-1 block text-[13px] leading-5 text-muted-foreground">
                  See what is connected, what ZeroPad can read, and whether Xbox
                  output is ready.
                </span>
              </span>
              <span aria-hidden="true">→</span>
            </button>
            <button
              type="button"
              onClick={() => visit(repository + "/wiki/Getting-started")}
              className="flex items-center gap-4 rounded-xl border border-border/70 bg-background/30 p-4 text-left transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <BookOpen className="size-5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <strong className="block text-sm">
                  Get playing in a few steps
                </strong>
                <span className="mt-1 block text-[13px] leading-5 text-muted-foreground">
                  Installation, pairing, Xbox mode, and your first profile.
                </span>
              </span>
              <span aria-hidden="true">↗</span>
            </button>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button onClick={() => visit(repository + "/issues/new")}>
              <Bug />
              Report a problem
            </Button>
            <p className="flex-1 basis-48 text-xs leading-5 text-muted-foreground">
              Include your controller, connection, game, and steps to reproduce.
              Copy a report from Diagnostics and review it before posting.
            </p>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            GitHub sign-in lets you file issues. Reading the guide and
            downloading ZeroPad needs no account.
          </p>
        </Panel>
        <UpdatePanel />
      </div>

      <Panel
        title="Controller compatibility"
        hint="Implemented support and actual hardware testing are shown separately."
        bodyClassName="p-0"
      >
        <div className="divide-y divide-border/60">
          {compatibility.map((controller) => (
            <article
              key={controller.name}
              className="grid gap-3 px-5 py-4 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
            >
              <div>
                <div className="flex items-center gap-2">
                  <Gamepad2 className="size-4 shrink-0 text-muted-foreground" />
                  <h3 className="text-sm font-semibold">{controller.name}</h3>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {controller.connection}
                </p>
                <p className="mt-2 text-[13px]">{controller.features}</p>
              </div>
              <div>
                <span
                  className={
                    "inline-flex rounded-md px-2 py-1 font-mono text-[10px] " +
                    (controller.status === "Hardware tested"
                      ? "bg-success/10 text-success"
                      : "bg-muted text-muted-foreground")
                  }
                >
                  {controller.status}
                </span>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">
                  {controller.detail}
                </p>
              </div>
            </article>
          ))}
        </div>
        <div className="border-t border-border/60 px-5 py-4 text-xs leading-5 text-muted-foreground">
          {snapshot?.inputBackendDetail && (
            <p className="mb-2">{snapshot.inputBackendDetail}</p>
          )}
          <p>
            Nintendo, unrecognized generic controllers, adaptive triggers and
            gyro aiming are planned. Xbox mode uses the retired ViGEmBus driver;
            setup offers its wizard explicitly. A maintained output backend is
            planned before a stable release.
          </p>
        </div>
      </Panel>

      <Panel
        title="Quick answers"
        hint="A few checks before you reach for another app."
        bodyClassName="p-0"
      >
        <div className="divide-y divide-border/60">
          {questions.map((item) => (
            <details key={item.question} className="group px-5 py-4">
              <summary className="flex cursor-pointer list-none items-center gap-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                <span className="flex-1">{item.question}</span>
                <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-3 max-w-3xl text-[13px] leading-6 text-muted-foreground">
                {item.answer}
              </p>
            </details>
          ))}
        </div>
      </Panel>
      <footer className="flex flex-wrap justify-between gap-3 px-1 text-xs leading-5 text-muted-foreground">
        <p>Built by Checkpoint Zero. Profiles stay on your PC. No telemetry.</p>
        <button
          type="button"
          className="underline underline-offset-4 hover:text-foreground"
          onClick={() =>
            visit(repository + "/src/branch/codex/foundation/THIRD_PARTY.md")
          }
        >
          Third-party notices ↗
        </button>
      </footer>
    </div>
  );
}
