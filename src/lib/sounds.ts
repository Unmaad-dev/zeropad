import { useEffect, useSyncExternalStore } from "react";

/*
 * Interface sounds, synthesised with the Web Audio API (no files to ship or license) —
 * the same small set the Checkpoint Zero website uses: a faint tick when pointing at a
 * control, a dry tap when pressing it, and short chimes for bigger moments.
 * One switch turns them all off; the choice is remembered on this PC.
 */

export type Sound =
  | "hover"
  | "tap"
  | "tab"
  | "select"
  | "switch"
  | "confirm"
  | "close"
  | "connect"
  | "disconnect"
  // The controller preview
  | "press"
  | "dpad"
  | "bumper"
  | "thock"
  | "home"
  | "system"
  | "pad"
  | "release"
  | "ratchet"
  | "detent"
  | "flick"
  | "whoosh"
  | "slide";

/** The shortest gap between two plays of a sound, so streams of input never pile up. */
const SPACING: Partial<Record<Sound, number>> = {
  hover: 40,
  slide: 40,
  ratchet: 28,
  flick: 55,
  release: 30,
};
const lastPlayed = new Map<Sound, number>();
const CONTROLLER = new Set<Sound>([
  "press",
  "dpad",
  "bumper",
  "thock",
  "home",
  "system",
  "pad",
  "release",
  "ratchet",
  "detent",
  "flick",
]);

const STORAGE_KEY = "zeropad.sounds.v1";
let enabled = readEnabled();
const listeners = new Set<() => void>();

function readEnabled() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setSoundsEnabled(next: boolean) {
  enabled = next;
  try {
    localStorage.setItem(STORAGE_KEY, next ? "on" : "off");
  } catch {
    // Storage unavailable — keep the in-memory choice.
  }
  listeners.forEach((listener) => listener());
  if (next) playSound("select");
}

export function useSoundsEnabled() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => enabled,
    () => true,
  );
}

let context: AudioContext | null = null;
let noise: AudioBuffer | null = null;

function audio() {
  if (!context) {
    if (typeof AudioContext === "undefined") return null;
    context = new AudioContext();
  }
  if (context.state === "suspended") void context.resume().catch(() => {});
  return context;
}

function tone(
  ctx: AudioContext,
  out: AudioNode,
  {
    freq,
    to,
    type = "sine",
    start = 0,
    duration,
    gain,
  }: {
    freq: number;
    to?: number;
    type?: OscillatorType;
    start?: number;
    duration: number;
    gain: number;
  },
) {
  const at = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, at + duration);
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.008);
  env.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  osc.connect(env).connect(out);
  osc.start(at);
  osc.stop(at + duration + 0.03);
}

function sweep(
  ctx: AudioContext,
  out: AudioNode,
  {
    from,
    to,
    start = 0,
    duration,
    gain,
    q = 1.4,
  }: {
    from: number;
    to: number;
    start?: number;
    duration: number;
    gain: number;
    q?: number;
  },
) {
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const at = ctx.currentTime + start;
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const env = ctx.createGain();
  source.buffer = noise;
  filter.type = "bandpass";
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + duration);
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + duration * 0.35);
  env.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  source.connect(filter).connect(env).connect(out);
  source.start(at);
  source.stop(at + duration + 0.03);
}

const SOUNDS: Record<
  Sound,
  (ctx: AudioContext, out: AudioNode, level?: number) => void
> = {
  hover: (ctx, out) =>
    tone(ctx, out, {
      freq: 2300,
      type: "triangle",
      duration: 0.016,
      gain: 0.035,
    }),
  tap: (ctx, out) => {
    tone(ctx, out, { freq: 170, to: 110, duration: 0.05, gain: 0.08 });
    tone(ctx, out, {
      freq: 1500,
      to: 1100,
      type: "triangle",
      duration: 0.03,
      gain: 0.06,
    });
  },
  tab: (ctx, out) => {
    tone(ctx, out, {
      freq: 1250,
      type: "triangle",
      duration: 0.025,
      gain: 0.07,
    });
    tone(ctx, out, {
      freq: 1700,
      type: "triangle",
      start: 0.045,
      duration: 0.03,
      gain: 0.06,
    });
  },
  select: (ctx, out) => {
    tone(ctx, out, { freq: 760, type: "triangle", duration: 0.06, gain: 0.11 });
    tone(ctx, out, { freq: 1140, start: 0.045, duration: 0.14, gain: 0.09 });
  },
  switch: (ctx, out) => {
    tone(ctx, out, { freq: 640, type: "triangle", duration: 0.07, gain: 0.12 });
    tone(ctx, out, {
      freq: 960,
      type: "triangle",
      start: 0.07,
      duration: 0.09,
      gain: 0.12,
    });
  },
  confirm: (ctx, out) => {
    tone(ctx, out, { freq: 880, duration: 0.2, gain: 0.17 });
    tone(ctx, out, { freq: 1320, start: 0.055, duration: 0.26, gain: 0.13 });
    tone(ctx, out, { freq: 1760, start: 0.11, duration: 0.34, gain: 0.07 });
  },
  close: (ctx, out) => {
    sweep(ctx, out, { from: 2200, to: 320, duration: 0.16, gain: 0.2 });
    tone(ctx, out, { freq: 320, to: 150, duration: 0.11, gain: 0.13 });
  },
  // A controller arriving: air rushing in and a small lift.
  connect: (ctx, out) => {
    sweep(ctx, out, { from: 380, to: 2600, duration: 0.2, gain: 0.26 });
    tone(ctx, out, {
      freq: 880,
      to: 1320,
      type: "triangle",
      start: 0.06,
      duration: 0.12,
      gain: 0.07,
    });
  },
  disconnect: (ctx, out) => {
    tone(ctx, out, {
      freq: 660,
      to: 330,
      type: "triangle",
      duration: 0.16,
      gain: 0.1,
    });
    tone(ctx, out, {
      freq: 330,
      to: 180,
      start: 0.09,
      duration: 0.18,
      gain: 0.08,
    });
  },
  // A button going down on the preview: a soft plastic click.
  press: (ctx, out) => {
    tone(ctx, out, { freq: 240, to: 140, duration: 0.035, gain: 0.07 });
    tone(ctx, out, {
      freq: 2600,
      to: 1900,
      type: "triangle",
      duration: 0.012,
      gain: 0.045,
    });
  },
  // D-pad: a short, crisp tick.
  dpad: (ctx, out) => {
    tone(ctx, out, { freq: 320, to: 200, duration: 0.025, gain: 0.05 });
    tone(ctx, out, {
      freq: 3400,
      to: 2800,
      type: "triangle",
      duration: 0.01,
      gain: 0.05,
    });
  },
  // Bumpers: a deeper clack.
  bumper: (ctx, out) => {
    tone(ctx, out, { freq: 150, to: 90, duration: 0.05, gain: 0.09 });
    sweep(ctx, out, {
      from: 2400,
      to: 1500,
      duration: 0.025,
      gain: 0.05,
      q: 2,
    });
  },
  // Stick click: a dull thock.
  thock: (ctx, out) => {
    tone(ctx, out, { freq: 110, to: 70, duration: 0.07, gain: 0.11 });
    tone(ctx, out, {
      freq: 900,
      to: 600,
      type: "triangle",
      duration: 0.018,
      gain: 0.03,
    });
  },
  // The PlayStation / guide button: a small two-note lift.
  home: (ctx, out) => {
    tone(ctx, out, { freq: 660, type: "triangle", duration: 0.05, gain: 0.07 });
    tone(ctx, out, { freq: 990, start: 0.05, duration: 0.09, gain: 0.06 });
  },
  // Create, Options, Mute: a light pip.
  system: (ctx, out) =>
    tone(ctx, out, {
      freq: 1400,
      type: "triangle",
      duration: 0.03,
      gain: 0.05,
    }),
  // The touchpad clicking down as a whole: a soft, wide thud.
  pad: (ctx, out) => {
    tone(ctx, out, { freq: 95, to: 60, duration: 0.08, gain: 0.1 });
    sweep(ctx, out, { from: 900, to: 500, duration: 0.04, gain: 0.04, q: 0.8 });
  },
  // …and coming back up: lighter and higher.
  release: (ctx, out) =>
    tone(ctx, out, {
      freq: 1800,
      to: 2300,
      type: "triangle",
      duration: 0.014,
      gain: 0.025,
    }),
  // A trigger moving: a fine tick every step, rising with the pull.
  ratchet: (ctx, out, level = 0) =>
    tone(ctx, out, {
      freq: 700 + level * 1600,
      type: "triangle",
      duration: 0.009,
      gain: 0.028,
    }),
  // A stick pushed out or swept round: a soft tick, pitched by how far it's pushed.
  flick: (ctx, out, level = 0) =>
    tone(ctx, out, {
      freq: 420 + level * 520,
      to: 300 + level * 400,
      type: "sine",
      duration: 0.03,
      gain: 0.04,
    }),
  // A trigger reaching the end of its pull.
  detent: (ctx, out) => {
    tone(ctx, out, { freq: 120, to: 80, duration: 0.06, gain: 0.09 });
    sweep(ctx, out, { from: 3200, to: 1800, duration: 0.03, gain: 0.05, q: 3 });
  },
  // The model flicked round.
  whoosh: (ctx, out) =>
    sweep(ctx, out, {
      from: 260,
      to: 1400,
      duration: 0.22,
      gain: 0.12,
      q: 0.9,
    }),
  // The render/drawing split sliding: a fine ratchet tick.
  slide: (ctx, out) =>
    tone(ctx, out, {
      freq: 3100,
      type: "triangle",
      duration: 0.008,
      gain: 0.022,
    }),
};

/** Play a sound; `level` (0–1) pitches the ones that follow a value, like a trigger. */
export function playSound(sound: Sound, level?: number) {
  if (!enabled) return;
  const spacing = SPACING[sound];
  if (spacing) {
    const now = performance.now();
    if (now - (lastPlayed.get(sound) ?? 0) < spacing) return;
    lastPlayed.set(sound, now);
  }
  try {
    const ctx = audio();
    if (!ctx) return;
    const out = ctx.createGain();
    // The controller preview speaks up: its clicks are feedback, not decoration
    out.gain.value = CONTROLLER.has(sound) ? 0.8 : 0.35;
    out.connect(ctx.destination);
    SOUNDS[sound](ctx, out, level);
  } catch {
    // Sounds are optional; never let audio errors interrupt the app.
  }
}

const TARGET = "[data-sound]";

/** One listener for the whole app: a tick when pointing at a control, a tap on press. */
export function useSoundLayer() {
  // Browsers only let audio start after a click or key press; wake it on the first
  // one, so the controller preview can click even before any button is pressed
  useEffect(() => {
    const unlock = () => void audio();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);
  useEffect(() => {
    let hovered: Element | null = null;
    const find = (event: Event) => {
      const target = event.target instanceof Element ? event.target : null;
      const element = target?.closest(TARGET);
      if (!element || element.getAttribute("data-sound") === "off") return null;
      if (element.matches(":disabled, [aria-disabled='true'], [data-disabled]"))
        return null;
      return element;
    };
    const onOver = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const element = find(event);
      if (element === hovered) return;
      hovered = element;
      if (element) playSound("hover");
    };
    const onDown = (event: PointerEvent) => {
      const element = find(event);
      if (!element) return;
      const kind = element.getAttribute("data-sound");
      playSound(kind === "tab" ? "tab" : "tap");
    };
    document.addEventListener("pointerover", onOver);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerdown", onDown);
    };
  }, []);
}
