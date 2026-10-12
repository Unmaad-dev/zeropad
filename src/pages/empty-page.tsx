import { ArrowRight, Bluetooth, RefreshCw, Usb } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ControllerDiagram } from "@/components/controller-diagram";
import { Frame, Hud, Keycap } from "@/components/hud";

/** No controller yet: how to connect one, in two moves. */
export function EmptyPage({
  preview,
  busy,
  onScan,
  onSample,
}: {
  preview: boolean;
  busy: boolean;
  onScan: () => void;
  onSample: () => void;
}) {
  return (
    <section className="relative overflow-hidden rounded-2xl border border-border/80 bg-card/60 px-6 py-10 text-center">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_60%_at_50%_30%,oklch(0.55_0.22_225/0.1),transparent_70%)]"
      />
      <div className="relative mx-auto max-w-sm">
        <ControllerDiagram state={null} muted />
      </div>
      <div className="relative">
        <Hud>Your next checkpoint</Hud>
        <h1 className="mt-2 font-hud text-4xl leading-none font-bold tracking-[0.02em] uppercase">
          Plug in. Pair up. Play.
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-muted-foreground">
          Connect a controller and it shows up here, live. Your profiles stay on
          this PC.
        </p>

        <div className="mx-auto mt-8 grid max-w-xl gap-3 text-left sm:grid-cols-2">
          {[
            {
              index: 1,
              icon: <Usb className="size-[18px]" />,
              title: "USB",
              body: "Plug the controller into your PC.",
            },
            {
              index: 2,
              icon: <Bluetooth className="size-[18px]" />,
              title: "Bluetooth",
              body: "Pair it in Windows Bluetooth settings.",
            },
          ].map((step) => (
            <div
              key={step.title}
              className="group/frame relative flex items-start gap-3 rounded-xl border border-border/70 bg-background/40 p-4"
            >
              <Frame radius={8} />
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-foreground text-background shadow-[0_3px_0_rgba(0,0,0,.45)]">
                {step.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between">
                  <span className="font-hud text-sm font-bold tracking-[0.12em] uppercase">
                    {step.title}
                  </span>
                  <Keycap>{step.index}</Keycap>
                </span>
                <span className="mt-1 block text-[13px] leading-5 text-muted-foreground">
                  {step.body}
                </span>
              </span>
            </div>
          ))}
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Button variant="outline" disabled={busy || preview} onClick={onScan}>
            <RefreshCw className={busy ? "spin" : undefined} />
            Check for controllers
          </Button>
          {preview && (
            <Button onClick={onSample}>
              Explore a sample
              <ArrowRight />
            </Button>
          )}
        </div>

        <div className="mt-8 inline-flex flex-wrap items-center justify-center gap-2">
          <Hud className="text-[10px]">Supported</Hud>
          {["DualSense", "DualSense Edge", "DualShock 4"].map((name) => (
            <span
              key={name}
              className="rounded-md border border-border/70 bg-background/40 px-2 py-0.5 text-xs text-foreground/85"
            >
              {name}
            </span>
          ))}
          <span className="text-xs text-muted-foreground">More coming</span>
        </div>
      </div>
    </section>
  );
}
