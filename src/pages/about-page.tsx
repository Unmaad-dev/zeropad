import { UpdatePanel } from "@/components/update-panel";
import { ArrowRight, Check, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ZeroPadMark } from "@/components/brand";
import { Hud, Panel } from "@/components/hud";
import { Notice } from "@/pages/controller-page";
import { openLink } from "@/lib/bridge";
import type { Run } from "@/pages/controller-page";

export function AboutPage({ run }: { run: Run }) {
  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-2xl border border-border/80 bg-card/70 px-6 py-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_80%_at_15%_0%,oklch(0.55_0.22_225/0.14),transparent_70%)]"
        />
        <div className="relative flex flex-wrap items-center gap-6">
          <ZeroPadMark size={72} />
          <div className="min-w-0 flex-1">
            <Hud>Free · open source · MIT</Hud>
            <h1 className="mt-1.5 font-hud text-3xl leading-none font-bold tracking-[0.02em] uppercase">
              Your controller. Your way.
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
              ZeroPad is a controller app by Checkpoint Zero: clear, quick, and
              built in the open. No accounts, no telemetry. Your layouts stay on
              your PC.
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() =>
              void run(() => openLink("https://checkpointzero.net"))
            }
          >
            Checkpoint Zero
            <ExternalLink />
          </Button>
        </div>
      </section>

      <UpdatePanel />

      <div className="grid gap-5 @3xl:grid-cols-2">
        <Panel title="In this alpha" hint="A working foundation.">
          <ul className="space-y-2.5">
            {[
              "DualSense, DualSense Edge and DualShock 4 over USB and Bluetooth",
              "Live input monitor, battery and charging status",
              "RGB lightbar, brightness and adjustable game rumble",
              "Profiles: deadzones, inversion, stick swap, full button remapping",
              "Optional Xbox 360 output through an installed ViGEmBus",
            ].map((item) => (
              <li key={item} className="flex gap-2.5 text-sm">
                <Check className="mt-0.5 size-4 shrink-0 text-success" />
                {item}
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="What comes next" hint="On the roadmap.">
          <ul className="space-y-2.5">
            {[
              "Xbox, Nintendo and generic controller adapters",
              "Adaptive triggers and advanced DualSense haptics",
              "A maintained output backend and guided HidHide setup",
              "Gyro, per-game profiles and tray controls",
            ].map((item) => (
              <li
                key={item}
                className="flex gap-2.5 text-sm text-muted-foreground"
              >
                <ArrowRight className="mt-0.5 size-4 shrink-0" />
                {item}
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Notice>
        ViGEmBus is retired. This alpha can use an existing installation; a
        maintained backend is planned for a stable release. ZeroPad never
        installs or configures drivers on its own.
      </Notice>
    </div>
  );
}
