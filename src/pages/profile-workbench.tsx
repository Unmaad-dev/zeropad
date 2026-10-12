import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Radio, RotateCcw, Save } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ControllerDiagram } from "@/components/controller-diagram";
import { StickScope } from "@/components/input-monitor";
import { ButtonGlyph, Frame, Hud, Keycap, Panel } from "@/components/hud";
import { Segmented, type Run } from "@/pages/controller-page";
import { activateProfile, saveProfile } from "@/lib/bridge";
import { buttonGroups, buttonName, remapCount } from "@/lib/controls";
import { applyProfile, validateProfile } from "@/lib/profile";
import { playSound } from "@/lib/sounds";
import {
  buttonLabels,
  buttons,
  neutralInput,
  type ControllerButton,
  type DeviceSnapshot,
  type Profile,
} from "@/lib/types";

/*
 * The profile workbench. Everything you change is previewed live on the connected
 * controller before saving: stick scopes show the new deadzones, the drawing shows what
 * a game will receive, and buttons can be remapped by pressing them.
 */

export function ProfileWorkbench({
  profile,
  isNew,
  device,
  activeId,
  run,
  busy,
  onClose,
}: {
  profile: Profile;
  isNew: boolean;
  device: DeviceSnapshot | null;
  activeId: string;
  run: Run;
  busy: boolean;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(() => structuredClone(profile));
  const [source, setSource] = useState<ControllerButton>("south");
  const [listening, setListening] = useState(false);
  const [view, setView] = useState<"controller" | "game">("game");
  const [error, setError] = useState<string | null>(null);
  const family = device?.descriptor.family ?? "dualSense";
  const raw = device?.state ?? null;
  const applied = raw ? applyProfile(raw, draft) : null;
  const dirty = JSON.stringify(draft) !== JSON.stringify(profile);

  function update<K extends keyof Profile>(key: K, value: Profile[K]) {
    setDraft((previous) => ({ ...previous, [key]: value }));
  }

  function assign(from: ControllerButton, to: ControllerButton) {
    setDraft((previous) => {
      const mappings = { ...previous.mappings };
      if (from === to) delete mappings[from];
      else mappings[from] = to;
      return { ...previous, mappings };
    });
  }

  function pick(button: ControllerButton) {
    setSource(button);
    setListening(true);
    playSound("select");
  }

  // Press-to-assign: while listening, the next button pressed on the controller becomes
  // what the selected position sends.
  const previous = useRef<ControllerButton[]>([]);
  const pressedKey = raw?.buttons.join(",") ?? "";
  useEffect(() => {
    const now = raw?.buttons ?? [];
    const fresh = now.find((button) => !previous.current.includes(button));
    previous.current = now;
    if (listening && fresh) {
      assign(source, fresh);
      setListening(false);
      playSound("confirm");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pressedKey]);

  useEffect(() => {
    if (!listening) return;
    const timer = setTimeout(() => setListening(false), 8000);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setListening(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [listening, source]);

  async function save() {
    const cleaned: Profile = {
      ...draft,
      name: draft.name.trim(),
      mappings: Object.fromEntries(
        Object.entries(draft.mappings).filter(([from, to]) => from !== to),
      ),
    };
    const invalid = validateProfile(cleaned);
    if (invalid) {
      setError(invalid);
      return;
    }
    setError(null);
    const ok = await run(
      async () => {
        await saveProfile(cleaned);
        // The engine keeps its own copy of the active profile; re-select it so edits
        // apply right away, including to running output.
        if (cleaned.id === activeId) await activateProfile(cleaned.id);
      },
      isNew ? "Profile created." : "Profile saved.",
    );
    if (ok) {
      playSound("confirm");
      onClose();
    }
  }

  // Ctrl+S saves
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const target = draft.mappings[source] ?? source;

  return (
    <div className="space-y-5 pb-20">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <button
            type="button"
            data-sound=""
            onClick={onClose}
            className="-ml-1 inline-flex items-center gap-1.5 rounded-md px-1 py-0.5 font-hud text-[11px] font-semibold tracking-[0.2em] text-muted-foreground uppercase transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            Profiles
          </button>
          <h1 className="mt-1.5 font-hud text-3xl leading-none font-bold tracking-[0.02em] uppercase">
            {isNew ? "New profile" : "Edit profile"}
          </h1>
        </div>
        {draft.id === activeId && (
          <span className="text-xs text-muted-foreground">
            Active profile · changes apply when you save
          </span>
        )}
      </header>

      <div className="grid gap-5 @4xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0 space-y-5">
          <Panel>
            <div className="grid gap-4 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
              <div className="space-y-1.5">
                <Label htmlFor="profile-name">Profile name</Label>
                <Input
                  id="profile-name"
                  value={draft.name}
                  maxLength={48}
                  className="h-10"
                  onChange={(event) => update("name", event.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="profile-description">Description</Label>
                <Input
                  id="profile-description"
                  value={draft.description}
                  maxLength={240}
                  className="h-10"
                  placeholder="What is this layout for?"
                  onChange={(event) =>
                    update("description", event.target.value)
                  }
                />
              </div>
            </div>
          </Panel>

          <Panel
            index={1}
            title="Sticks"
            hint="Deadzones ignore tiny movements around the centre. Move a stick to see it."
          >
            <div className="grid gap-6 @2xl:grid-cols-2">
              {(
                [
                  ["left", "leftDeadzone", "invertLeftY", "leftStick"],
                  ["right", "rightDeadzone", "invertRightY", "rightStick"],
                ] as const
              ).map(([side, deadzoneKey, invertKey, stickKey]) => (
                <div key={side} className="space-y-4">
                  <StickScope
                    label={`${side === "left" ? "Left" : "Right"} stick`}
                    raw={(raw ?? neutralInput)[stickKey]}
                    output={
                      (applied ?? neutralInput)[
                        draft.swapSticks
                          ? stickKey === "leftStick"
                            ? "rightStick"
                            : "leftStick"
                          : stickKey
                      ]
                    }
                    deadzone={draft[deadzoneKey]}
                    size={112}
                  />
                  <div className="space-y-2">
                    <Label
                      id={`${deadzoneKey}-label`}
                      className="flex items-center justify-between"
                    >
                      {side === "left" ? "Left" : "Right"} stick deadzone
                      <span className="font-mono text-xs text-muted-foreground tabular-nums">
                        {Math.round(draft[deadzoneKey] * 100)}%
                      </span>
                    </Label>
                    <Slider
                      aria-labelledby={`${deadzoneKey}-label`}
                      value={[Math.round(draft[deadzoneKey] * 100)]}
                      min={0}
                      max={50}
                      step={1}
                      onValueChange={(value) =>
                        update(
                          deadzoneKey,
                          (Array.isArray(value) ? value[0] : value) / 100,
                        )
                      }
                    />
                  </div>
                  <ToggleRow
                    id={invertKey}
                    label={`Invert ${side} stick Y`}
                    checked={draft[invertKey]}
                    onChange={(value) => update(invertKey, value)}
                  />
                </div>
              ))}
            </div>
            <div className="mt-5 border-t border-border/60 pt-4">
              <ToggleRow
                id="swapSticks"
                label="Swap left and right sticks"
                hint="Southpaw: aim with the left, move with the right."
                checked={draft.swapSticks}
                onChange={(value) => update("swapSticks", value)}
              />
            </div>
          </Panel>

          <Panel
            index={2}
            title="Buttons"
            hint="Pick a button, then press what it should become on your controller — or choose it from the list."
            aside={
              remapCount(draft.mappings) > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => update("mappings", {})}
                >
                  <RotateCcw />
                  Reset all
                </Button>
              )
            }
          >
            <div className="grid gap-x-6 gap-y-5 @2xl:grid-cols-2">
              {buttonGroups.map((group) => (
                <div key={group.label}>
                  <Hud className="mb-2 block text-[10px] tracking-[0.18em]">
                    {group.label}
                  </Hud>
                  <div className="grid grid-cols-2 gap-1.5">
                    {group.buttons.map((button) => {
                      const mappedTo = draft.mappings[button];
                      const remapped = mappedTo && mappedTo !== button;
                      const selected = source === button;
                      return (
                        <button
                          key={button}
                          type="button"
                          data-sound="off"
                          aria-label={`Remap ${buttonName(button, family)}`}
                          aria-pressed={selected}
                          data-selected={selected ? "" : undefined}
                          data-pressed={
                            raw?.buttons.includes(button) ? "" : undefined
                          }
                          onClick={() => pick(button)}
                          className={cn(
                            "key-tile group/frame relative flex h-10 min-w-0 items-center gap-1.5 rounded-lg border px-2 text-left",
                            selected
                              ? "border-foreground/40 bg-muted/70"
                              : "border-border/80 bg-background/40 hover:border-foreground/20",
                            selected && listening && "key-listening",
                          )}
                        >
                          <span className="flex min-w-0 flex-1 items-center">
                            <ButtonGlyph
                              button={button}
                              family={family}
                              className="block truncate"
                            />
                          </span>
                          {remapped && (
                            <>
                              <ArrowRight className="size-3 shrink-0 text-primary" />
                              <span className="flex min-w-0 max-w-[45%] items-center text-[oklch(0.8_0.12_225)]">
                                <ButtonGlyph
                                  button={mappedTo}
                                  family={family}
                                  className="block truncate"
                                />
                              </span>
                            </>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* The selected position: choose from the list or press to assign */}
            <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-border/70 bg-background/40 p-3">
              <span className="inline-flex items-center gap-2">
                <span className="grid h-8 min-w-8 place-items-center rounded-md border border-border bg-muted px-2">
                  <ButtonGlyph button={source} family={family} />
                </span>
                <span className="text-sm font-medium">
                  {buttonName(source, family)}
                </span>
                <ArrowRight className="size-4 text-muted-foreground" />
              </span>
              <Select
                value={target}
                onValueChange={(value) => {
                  if (value) {
                    assign(source, value as ControllerButton);
                    setListening(false);
                  }
                }}
              >
                <SelectTrigger
                  aria-label={`Map ${source} button`}
                  className="h-8 min-w-48"
                >
                  <SelectValue>{buttonLabels[target]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {buttons.map((item) => (
                    <SelectItem key={item} value={item}>
                      {buttonLabels[item]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="flex-1" />
              {device?.state && (
                <Button
                  variant={listening ? "default" : "outline"}
                  size="sm"
                  onClick={() => setListening((value) => !value)}
                >
                  <Radio className={listening ? "animate-pulse" : undefined} />
                  {listening ? "Press a button…" : "Press to assign"}
                </Button>
              )}
              {target !== source && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => assign(source, source)}
                >
                  Reset
                </Button>
              )}
            </div>
          </Panel>
        </div>

        {/* ── Live preview ── */}
        <div className="@4xl:sticky @4xl:top-0 @4xl:self-start">
          <Panel
            title="Try it"
            hint={
              device?.state
                ? "Your controller, through this layout."
                : "Connect a controller to try it live."
            }
            bodyClassName="p-4"
          >
            <Segmented
              value={view}
              onChange={setView}
              options={[
                { value: "controller", label: "Controller" },
                { value: "game", label: "Game sees" },
              ]}
            />
            <div className="group/frame relative mt-3">
              <ControllerDiagram
                state={view === "game" ? applied : raw}
                highlight={source}
                onSelect={pick}
              />
            </div>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              Click a button on the drawing to edit it.{" "}
              <span className="whitespace-nowrap">
                <Keycap>Esc</Keycap> stops listening.
              </span>
            </p>
          </Panel>
        </div>
      </div>

      {/* ── Save bar ── */}
      <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center gap-3 rounded-2xl border border-border/80 bg-popover/90 px-4 py-3 shadow-[0_-12px_40px_-20px_rgba(0,0,0,.8)] backdrop-blur-md">
        <span className="inline-flex items-center gap-2 text-[13px] text-muted-foreground">
          <span
            className={cn(
              "size-2 rounded-full",
              dirty ? "bg-warning" : "bg-muted-foreground/40",
            )}
          />
          {dirty ? "Unsaved changes" : "No changes"}
        </span>
        {error && (
          <p role="alert" className="text-[13px] text-destructive">
            {error}
          </p>
        )}
        <span className="flex-1" />
        <span className="hidden items-center gap-1.5 text-[11px] text-muted-foreground @2xl:flex">
          <Keycap>Ctrl</Keycap>
          <Keycap>S</Keycap>
          save
        </span>
        {dirty && (
          <Button
            variant="ghost"
            onClick={() => setDraft(structuredClone(profile))}
          >
            <RotateCcw />
            Revert
          </Button>
        )}
        <Button variant="ghost" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button onClick={() => void save()} disabled={busy}>
          <Save />
          {busy ? "Saving…" : "Save profile"}
        </Button>
      </div>
    </div>
  );
}

function ToggleRow({
  id,
  label,
  hint,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="group/frame relative flex items-center justify-between gap-4 rounded-lg">
      <div className="min-w-0">
        <Label htmlFor={id}>{label}</Label>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={(value) => {
          playSound(value ? "select" : "tap");
          onChange(value);
        }}
      />
      <Frame radius={6} />
    </div>
  );
}
