import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { ChevronsLeftRight } from "lucide-react";
import * as THREE from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { cn } from "cn";
import {
  BODY,
  ControllerDiagram,
  LEFT_SHELL,
  RIGHT_SHELL,
  TOUCHPAD,
  type LightbarLook,
} from "@/components/controller-diagram";
import { ButtonGlyph } from "@/components/hud";
import { layoutFor } from "@/lib/controls";
import { playSound, type Sound } from "@/lib/sounds";
import { useTheme, type Theme } from "@/lib/theme";
import type { ControllerButton, Family, InputState } from "@/lib/types";

/*
 * The controller as a sculpted 3D object, shown like an industrial-design plate: one side
 * a soft matte render, the other a technical line drawing on paper — silhouette, part
 * edges, construction lines and dashed hidden lines. The split is a plane through the
 * camera, so the pad turns through it, and it can be dragged. Leader lines run from the
 * parts to labels with their live values.
 *
 * The body isn't extruded: it's inflated from the outline, rounding off all round, with a
 * gentle dome on the face and grips that swell out at the back. Buttons press in, sticks
 * tilt, triggers pull, the lightbar glows in its colour and it shakes while it rumbles.
 * Falls back to the flat drawing without WebGL.
 */

type Props = {
  state: InputState | null;
  muted?: boolean;
  light?: LightbarLook | null;
  rumbling?: boolean;
  family?: Family | null;
  /** Where the render gives way to the drawing, as a fraction of the width. */
  split?: number;
  onSplitChange?: (split: number) => void;
  /** Room to leave clear at the bottom of the right-hand callouts (px). */
  reserveRight?: number;
  className?: string;
};

export function Controller3D(props: Props) {
  const [webgl] = useState(supportsWebGL);
  if (!webgl)
    return (
      <ControllerDiagram
        state={props.state}
        muted={props.muted}
        light={props.light}
        className={props.className}
      />
    );
  return <Scene {...props} />;
}

function supportsWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/* ── Look ────────────────────────────────────────────────────────────────── */

type Role = "body" | "core" | "pad" | "key" | "stick" | "well";

type Palette = {
  shell: number;
  core: number;
  pad: number;
  key: number;
  stick: number;
  well: number;
  /** Face-button marks on the render side. */
  symbol: number;
  /** The drawing's lines. */
  ink: number;
  /** Held buttons, in both halves. */
  accent: number;
  /** The render side's pencil: loose strokes, and the outline. */
  sketch: number;
  outline: number;
  ground: number;
  shadow: number;
  exposure: number;
  additiveGlow: boolean;
};

const PALETTES: Record<Theme, Palette> = {
  // A graphite pad either way: chalky pencil over it on the slate, dark ink on paper
  dark: {
    shell: 0x3b4047,
    core: 0x1c1f23,
    pad: 0x2f3339,
    key: 0x17191c,
    stick: 0x1c1e22,
    well: 0x0e0f11,
    symbol: 0xa3adb7,
    ink: 0xc4cfda,
    accent: 0x5cc8ff,
    sketch: 0xd5dde5,
    outline: 0x8a96a2,
    ground: 0x14171b,
    shadow: 0.45,
    exposure: 1.05,
    additiveGlow: true,
  },
  light: {
    shell: 0x3b4047,
    core: 0x1c1f23,
    pad: 0x2f3339,
    key: 0x17191c,
    stick: 0x1c1e22,
    well: 0x0e0f11,
    symbol: 0xb3bcc5,
    ink: 0x2a2826,
    accent: 0x0a84d6,
    sketch: 0xe4e8ec,
    outline: 0x15171a,
    ground: 0x8d929a,
    shadow: 0.24,
    exposure: 1.12,
    additiveGlow: false,
  },
};

const MUTED = 0x6b7078;

/** Each kind of button clicks in its own voice; face buttons use the plain press. */
const PRESS_SOUNDS: Partial<Record<ControllerButton, Sound>> = {
  dpadUp: "dpad",
  dpadRight: "dpad",
  dpadDown: "dpad",
  dpadLeft: "dpad",
  leftBumper: "bumper",
  rightBumper: "bumper",
  leftStick: "thock",
  rightStick: "thock",
  guide: "home",
  select: "system",
  start: "system",
  mute: "system",
  touchpad: "pad",
};
const DEFAULT_LIGHT = 0x38bdf8;

/** The current theme's colours, read by the press animation every frame. */
const tone = {
  ink: new THREE.Color(),
  accent: new THREE.Color(),
  paper: new THREE.Color(),
  symbol: new THREE.Color(),
  sketch: new THREE.Color(),
  outline: new THREE.Color(),
};

/** Smooth 3D value noise, shared by the pencil shaders. */
const NOISE_GLSL = /* glsl */ `
float zpHash( vec3 p ) {
  p = fract( p * 0.3183099 + 0.1 );
  p *= 17.0;
  return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) );
}
float zpNoise( vec3 x ) {
  vec3 i = floor( x );
  vec3 f = fract( x );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix(
    mix( mix( zpHash( i ), zpHash( i + vec3( 1, 0, 0 ) ), f.x ),
         mix( zpHash( i + vec3( 0, 1, 0 ) ), zpHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( zpHash( i + vec3( 0, 0, 1 ) ), zpHash( i + vec3( 1, 0, 1 ) ), f.x ),
         mix( zpHash( i + vec3( 0, 1, 1 ) ), zpHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ),
    f.z );
}
`;

/** SVG drawing space (640×430, y down) → model space (units, y up, centred). */
const S = 0.01;
const toX = (x: number) => (x - 320) * S;
const toY = (y: number) => -(y - 230) * S;
const FLOOR_Y = -2.4;

/** How the body swells from its outline: the edge radius and the parting plane. */
const EDGE = 32;
const ZC = 0.26;

const gauss = (x: number, y: number, cx: number, cy: number, r: number) =>
  Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (r * r));
/** Face: a low dome, highest in the middle, easing down toward the grip tips. */
const frontAmp = (x: number, y: number) =>
  0.2 +
  0.07 * gauss(x, y, 320, 190, 210) -
  0.05 * (gauss(x, y, 88, 362, 56) + gauss(x, y, 552, 362, 56));
/**
 * Back: thicker, with the grips swelling out to fill a hand and the shoulders built up
 * where the triggers sit.
 */
const backAmp = (x: number, y: number) =>
  0.26 +
  0.06 * gauss(x, y, 320, 190, 220) +
  0.55 * (gauss(x, y, 104, 316, 80) + gauss(x, y, 536, 316, 80)) +
  0.2 * (gauss(x, y, 152, 104, 58) + gauss(x, y, 488, 104, 58));

/* ── Callouts ────────────────────────────────────────────────────────────── */

type CalloutId =
  | "l2"
  | "l1"
  | "light"
  | "dpad"
  | "lstick"
  | "r2"
  | "r1"
  | "pad"
  | "face"
  | "rstick";
const LEFT_IDS: CalloutId[] = ["l2", "l1", "light", "dpad", "lstick"];
const RIGHT_IDS: CalloutId[] = ["r2", "r1", "pad", "face", "rstick"];
const LABEL_W = 124;
const LABEL_INSET = 16;
const LABEL_GAP = 44;
const CALLOUTS_MIN_WIDTH = 700;

type Slot = {
  group?: SVGGElement | null;
  label?: HTMLDivElement | null;
  path?: SVGPathElement | null;
  dot?: SVGCircleElement | null;
};

type Callout = {
  id: CalloutId;
  side: "left" | "right";
  name: string;
  kind?: string;
  value: ReactNode;
  active: boolean;
  level?: number;
  /** A second line under the rule. */
  detail?: string;
};

/* ── Scene ───────────────────────────────────────────────────────────────── */

function Scene({
  state,
  muted = false,
  light = null,
  rumbling = false,
  family = null,
  split = 0.5,
  onSplitChange,
  reserveRight = 0,
  className,
}: Props) {
  const { theme } = useTheme();
  const host = useRef<HTMLDivElement>(null);
  const mount = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const slots = useRef(new Map<CalloutId, Slot>());
  const resizeRef = useRef<(() => void) | null>(null);
  const slot = (id: CalloutId) => {
    let entry = slots.current.get(id);
    if (!entry) slots.current.set(id, (entry = {}));
    return entry;
  };
  // The render loop reads the latest props from here, so the scene is built once.
  const live = useRef({
    state,
    muted,
    light,
    rumbling,
    theme,
    split,
    reserveRight,
  });
  live.current = {
    state,
    muted,
    light,
    rumbling,
    theme,
    split,
    reserveRight,
  };

  // Re-frame when the room the title block needs changes
  useEffect(() => resizeRef.current?.(), [reserveRight]);

  useEffect(() => {
    const element = host.current;
    const canvasHost = mount.current;
    if (!element || !canvasHost) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;
    canvasHost.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";

    const disposables: Array<{ dispose: () => void }> = [renderer];
    const track = <T extends { dispose: () => void }>(item: T) => {
      disposables.push(item);
      return item;
    };

    const scene = new THREE.Scene();
    // A soft studio for gentle, matte reflections
    const pmrem = track(new THREE.PMREMGenerator(renderer));
    scene.environment = track(
      pmrem.fromScene(new RoomEnvironment(), 0.04).texture,
    );
    scene.environmentIntensity = 0.16;

    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

    // Light: sky/ground, a soft key from above-front that casts the floor shadow,
    // a pale rim from behind for the silhouette, and a weak fill.
    const hemisphere = new THREE.HemisphereLight(0xe6eaee, 0x14171b, 0.65);
    scene.add(hemisphere);
    const key = new THREE.DirectionalLight(0xfff6ec, 2);
    key.position.set(-2.5, 8, 3);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -5;
    key.shadow.camera.right = 5;
    key.shadow.camera.top = 5;
    key.shadow.camera.bottom = -5;
    key.shadow.radius = 8;
    key.shadow.bias = -0.0005;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xc9dcec, 2.1);
    rim.position.set(-4, 3, -6);
    scene.add(rim);
    const fill = new THREE.DirectionalLight(0xdde8f5, 0.5);
    fill.position.set(5, 1, 6);
    scene.add(fill);

    const rig = new THREE.Group(); // pointer lean + drag spin
    const model = new THREE.Group(); // float, rumble
    rig.add(model);
    scene.add(rig);
    model.rotation.x = -0.3; // resting tilted back a little

    const kit = makeKit(track);
    const glowTexture = track(makeGlowTexture());
    const parts = buildController(model, kit, glowTexture);

    // The lightbar's colour, cast onto the face
    const barLight = new THREE.PointLight(DEFAULT_LIGHT, 0, 4.5, 1.6);
    barLight.position.set(0, toY(128), 1.1);
    model.add(barLight);

    // Floor: a soft contact shadow, and a faint pool of the lightbar's colour
    const shadowMaterial = track(new THREE.ShadowMaterial({ opacity: 0.42 }));
    const shadowFloor = new THREE.Mesh(
      track(new THREE.PlaneGeometry(16, 10)),
      shadowMaterial,
    );
    shadowFloor.rotation.x = -Math.PI / 2;
    shadowFloor.position.y = FLOOR_Y;
    shadowFloor.receiveShadow = true;
    scene.add(shadowFloor);

    const floorGlowMaterial = track(
      new THREE.MeshBasicMaterial({
        map: glowTexture,
        color: DEFAULT_LIGHT,
        transparent: true,
        opacity: 0.12,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const floorGlow = new THREE.Mesh(
      track(new THREE.PlaneGeometry(8, 4)),
      floorGlowMaterial,
    );
    floorGlow.rotation.x = -Math.PI / 2;
    floorGlow.position.set(0, FLOOR_Y + 0.01, 0.4);
    scene.add(floorGlow);

    /* Sizing: leave room either side for the callouts when there's space for them */
    const size = { w: 0, h: 0, callouts: false };
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = element;
      if (!w || !h) return;
      size.w = w;
      size.h = h;
      size.callouts = w >= CALLOUTS_MIN_WIDTH;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = `${w}px`;
      renderer.domElement.style.height = `${h}px`;
      camera.aspect = w / h;
      const reserved = size.callouts ? 2 * (LABEL_INSET + LABEL_W + 30) : 32;
      const across = Math.max(0.3, (w - reserved) / w);
      const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      let distance = Math.max(10.4, 6.1 / (2 * tan * camera.aspect * across));
      const place = () => {
        camera.position.set(0, 1.7 * (distance / 10.4), distance);
        camera.lookAt(0, -0.2, 0);
        camera.clearViewOffset();
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
      };
      place();

      // With the title block over the bottom-right corner, fit the pad (trigger tips to
      // grip ends) into the band above it, and centre it there.
      const band = h - (size.callouts ? live.current.reserveRight : 0);
      if (band < h) {
        const point = new THREE.Vector3();
        const rowOf = (y: number, z: number) =>
          ((1 - point.set(0, y, z).project(camera).y) / 2) * h;
        let top = rowOf(2.1, 0);
        let bottom = rowOf(-1.9, 0.4);
        for (let i = 0; i < 30 && bottom - top > band - 28; i++) {
          distance += 0.3;
          place();
          top = rowOf(2.1, 0);
          bottom = rowOf(-1.9, 0.4);
        }
        camera.setViewOffset(w, h, 0, (top + bottom) / 2 - band / 2, w, h);
        camera.updateMatrixWorld();
      }
    };
    resizeRef.current = resize;
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();

    /* Pointer: lean toward it; drag to spin; double-click to reset */
    const pointer = { x: 0, y: 0, inside: false };
    const spin = { yaw: 0, velocity: 0, dragging: false, lastX: 0 };
    const onMove = (event: PointerEvent) => {
      const rect = element.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
      pointer.inside = true;
      if (spin.dragging) {
        const dx = event.clientX - spin.lastX;
        spin.lastX = event.clientX;
        spin.yaw += dx * 0.01;
        spin.velocity = dx * 0.01;
      }
    };
    const onLeave = () => {
      pointer.inside = false;
    };
    const onDown = (event: PointerEvent) => {
      // The split handle drags itself
      if ((event.target as Element).closest("[data-split]")) return;
      spin.dragging = true;
      spin.lastX = event.clientX;
      element.setPointerCapture(event.pointerId);
    };
    const onUp = (event: PointerEvent) => {
      if (spin.dragging && Math.abs(spin.velocity) > 0.07) playSound("whoosh");
      spin.dragging = false;
      if (element.hasPointerCapture(event.pointerId))
        element.releasePointerCapture(event.pointerId);
    };
    const onDouble = (event: MouseEvent) => {
      if ((event.target as Element).closest("[data-split]")) return;
      spin.velocity = 0;
      spin.yaw = 0;
    };
    element.addEventListener("pointermove", onMove);
    element.addEventListener("pointerleave", onLeave);
    element.addEventListener("pointerdown", onDown);
    element.addEventListener("pointerup", onUp);
    element.addEventListener("pointercancel", onUp);
    element.addEventListener("dblclick", onDouble);

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    /* Theme and muting */
    let applied = "";
    const applyLook = () => {
      const { theme: current, muted: isMuted } = live.current;
      const signature = `${current}:${isMuted}`;
      if (signature === applied) return;
      applied = signature;
      const palette = PALETTES[current];
      kit.apply(palette, isMuted, cssColor(element, "--paper", "#f6f1e6"));
      parts.paint(palette);
      renderer.toneMappingExposure = palette.exposure;
      hemisphere.groundColor.setHex(palette.ground);
      shadowMaterial.opacity = palette.shadow;
      floorGlowMaterial.blending = palette.additiveGlow
        ? THREE.AdditiveBlending
        : THREE.NormalBlending;
      floorGlowMaterial.needsUpdate = true;
    };

    /* The split: a plane through the camera and a vertical line on screen */
    const near = new THREE.Vector3();
    const far = new THREE.Vector3();
    const probe = new THREE.Vector3();
    const placeSplit = (fraction: number) => {
      const x = fraction * 2 - 1;
      near.set(x, -1, 0.5).unproject(camera);
      far.set(x, 1, 0.5).unproject(camera);
      kit.keepRight.setFromCoplanarPoints(camera.position, near, far);
      probe.set(Math.min(1, x + 0.2), 0, 0.5).unproject(camera);
      if (kit.keepRight.distanceToPoint(probe) < 0) kit.keepRight.negate();
      kit.keepLeft.copy(kit.keepRight).negate();
    };

    /* Callouts: project each anchor, stack the labels down each side */
    const anchorWorld = new THREE.Vector3();
    const normalWorld = new THREE.Vector3();
    const toCamera = new THREE.Vector3();
    const modelQuaternion = new THREE.Quaternion();
    const placeCallouts = () => {
      const layer = overlay.current;
      if (!layer) return;
      layer.style.display = size.callouts ? "block" : "none";
      // Out of the way while the pad is being turned
      layer.style.opacity = spin.dragging ? "0.2" : "1";
      if (!size.callouts) return;
      model.getWorldQuaternion(modelQuaternion);
      for (const [ids, side] of [
        [LEFT_IDS, "left"],
        [RIGHT_IDS, "right"],
      ] as const) {
        const column = ids.map((id) => {
          const anchor = parts.anchors[id];
          anchorWorld.copy(anchor.position).applyMatrix4(model.matrixWorld);
          normalWorld.copy(anchor.normal).applyQuaternion(modelQuaternion);
          toCamera.copy(camera.position).sub(anchorWorld).normalize();
          const facing =
            anchor.normal.lengthSq() === 0 || normalWorld.dot(toCamera) > -0.1;
          anchorWorld.project(camera);
          return {
            id,
            x: ((anchorWorld.x + 1) / 2) * size.w,
            y: ((1 - anchorWorld.y) / 2) * size.h,
            facing,
            labelY: 0,
          };
        });
        const sorted = [...column].sort((a, b) => a.y - b.y);
        let next = 26;
        for (const item of sorted) {
          item.labelY = Math.max(item.y, next);
          next = item.labelY + LABEL_GAP;
        }
        let limit =
          size.h - 26 - (side === "right" ? live.current.reserveRight : 0);
        for (let i = sorted.length - 1; i >= 0; i--) {
          sorted[i].labelY = Math.min(sorted[i].labelY, limit);
          limit = sorted[i].labelY - LABEL_GAP;
        }
        const edge =
          side === "left"
            ? LABEL_INSET + LABEL_W
            : size.w - LABEL_INSET - LABEL_W;
        const elbow = side === "left" ? edge + 20 : edge - 20;
        for (const item of column) {
          const entry = slots.current.get(item.id);
          if (!entry?.label || !entry.path || !entry.dot || !entry.group)
            continue;
          const opacity = item.facing ? "1" : "0.35";
          entry.label.style.transform = `translateY(${item.labelY - 18}px)`;
          entry.label.style.opacity = opacity;
          entry.group.style.opacity = opacity;
          entry.path.setAttribute(
            "d",
            `M${item.x.toFixed(1)} ${item.y.toFixed(1)} L${elbow} ${item.labelY.toFixed(1)} L${edge} ${item.labelY.toFixed(1)}`,
          );
          entry.path.style.strokeDasharray = item.facing ? "" : "3 3";
          entry.dot.setAttribute("cx", item.x.toFixed(1));
          entry.dot.setAttribute("cy", item.y.toFixed(1));
        }
      }
    };

    /* Frame loop */
    const lightColor = new THREE.Color();
    const mutedColor = new THREE.Color(MUTED);
    let frame = 0;
    let last = performance.now();
    const tilt = { x: 0, y: 0 };
    // Last frame's input, for the sounds
    let heard: Set<ControllerButton> | null = null;
    const gate = {
      left: { ring: 0, octant: -1, ready: false },
      right: { ring: 0, octant: -1, ready: false },
    };
    const notches: Record<"left" | "right", number | null> = {
      left: null,
      right: null,
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      const {
        state: input,
        muted: isMuted,
        light: look,
        rumbling: shaking,
        split: fraction,
      } = live.current;
      const ease = 1 - Math.exp(-dt * 7);
      applyLook();
      const palette = PALETTES[live.current.theme];

      // Lean toward the pointer; the drag spin keeps some momentum, then settles back.
      const targetX = pointer.inside ? pointer.y * 0.16 : 0;
      const targetY = pointer.inside ? pointer.x * 0.3 : 0;
      tilt.x += (targetX - tilt.x) * ease;
      tilt.y += (targetY - tilt.y) * ease;
      if (!spin.dragging) {
        spin.yaw += spin.velocity;
        spin.velocity *= Math.pow(0.02, dt);
        spin.yaw += (0 - spin.yaw) * (1 - Math.exp(-dt * 2.6));
      }
      const sway = reduceMotion ? 0 : Math.sin(t * 0.4) * 0.14;
      rig.rotation.set(tilt.x, tilt.y + spin.yaw + sway, 0);

      // A slow float, and a shake while rumbling
      const bob = reduceMotion ? 0 : Math.sin(t * 1.05) * 0.06;
      const jitter = shaking && !reduceMotion ? 0.035 : 0;
      model.position.set(
        (Math.random() - 0.5) * jitter,
        bob + (Math.random() - 0.5) * jitter,
        0,
      );

      // Lightbar colour
      const off = Boolean(look?.off) || (look ? look.brightness <= 0 : false);
      const level = look ? 0.3 + (0.7 * look.brightness) / 100 : 1;
      const dark = off || isMuted;
      lightColor.set(look && !off ? look.color : DEFAULT_LIGHT);
      const breathe = 0.9 + Math.sin(t * 1.8) * 0.1;
      for (const bar of parts.lightbars) {
        bar.material.color.copy(dark ? mutedColor : lightColor);
        bar.material.opacity = dark ? 0.5 : 1;
      }
      const glowScale = palette.additiveGlow ? 0.32 : 0.22;
      for (const glow of parts.lightGlows) {
        glow.material.color.copy(lightColor);
        glow.material.opacity = dark ? 0 : glowScale * level * breathe;
      }
      barLight.color.copy(lightColor);
      barLight.intensity = dark ? 0 : 1.3 * level * breathe;
      floorGlowMaterial.color.copy(lightColor);
      floorGlowMaterial.opacity = dark ? 0.02 : 0.12 * level;

      // Sounds only while ZeroPad is in front, never over a game
      const audible =
        document.visibilityState === "visible" && document.hasFocus();

      // Buttons snap in on a stiff spring (a touch of bounce), take the accent outright
      // and ping a ring as they go down
      const held = new Set(isMuted ? [] : (input?.buttons ?? []));
      const substeps = Math.max(1, Math.ceil(dt * 240));
      const step = dt / substeps;
      for (const [button, part] of parts.buttons) {
        const on = held.has(button);
        if (on && heard && !heard.has(button)) part.pingAge = 0;
        let velocity = part.velocity ?? 0;
        for (let i = 0; i < substeps; i++) {
          velocity +=
            (SPRING * ((on ? 1 : 0) - part.amount) - DAMPING * velocity) * step;
          part.amount += velocity * step;
        }
        part.velocity = velocity;
        applyPress(part, part.amount);
        runPing(part, dt);
      }
      // Every button has its own click going down; anything coming up, a light tick
      if (heard && audible) {
        const played = new Set<Sound>();
        for (const button of held)
          if (!heard.has(button)) played.add(PRESS_SOUNDS[button] ?? "press");
        for (const sound of played) playSound(sound);
        if (!played.size)
          for (const button of heard)
            if (!held.has(button)) {
              playSound("release");
              break;
            }
      }
      heard = held;

      // Sticks tilt toward their direction, ticking as they're pushed out or swept
      // round the gate
      const follow = 1 - Math.exp(-dt * 45);
      for (const [side, stick] of Object.entries(parts.sticks)) {
        const value = side === "left" ? input?.leftStick : input?.rightStick;
        const tx = isMuted ? 0 : (value?.x ?? 0);
        const ty = isMuted ? 0 : (value?.y ?? 0);
        stick.rotation.y += (tx * 0.4 - stick.rotation.y) * follow;
        stick.rotation.x += (-ty * 0.4 - stick.rotation.x) * follow;
        const reach = Math.hypot(tx, ty);
        // The direction arc: points where the stick's pushed, grows with how far
        const gauge = parts.gauges[side as "left" | "right"];
        const shown = Math.min(1, Math.max(0, (reach - 0.1) / 0.5));
        gauge.material.color.copy(tone.accent);
        gauge.material.opacity +=
          (shown - gauge.material.opacity) * (1 - Math.exp(-dt * 40));
        if (reach > 0.05) gauge.arc.rotation.z = Math.atan2(ty, tx);
        gauge.arc.scale.setScalar(0.92 + 0.12 * Math.min(1, reach));
        // Ticks as it's pushed out, and every 30° as it sweeps round the gate
        const ring = reach >= 0.95 ? 2 : reach >= 0.5 ? 1 : 0;
        const octant = ring
          ? (Math.round(Math.atan2(ty, tx) / (Math.PI / 6)) + 12) % 12
          : -1;
        const last = gate[side as "left" | "right"];
        if (
          audible &&
          last.ready &&
          (ring > last.ring || (ring && octant !== last.octant))
        )
          playSound("flick", reach);
        gate[side as "left" | "right"] = { ring, octant, ready: true };
      }

      // Triggers pull with pressure, ratcheting as they move and clicking at the end
      const pull = 1 - Math.exp(-dt * 40);
      for (const [side, trigger] of Object.entries(parts.triggers)) {
        const value = isMuted
          ? 0
          : side === "left"
            ? (input?.leftTrigger ?? 0)
            : (input?.rightTrigger ?? 0);
        const notch = value >= 0.98 ? 11 : Math.floor(value * 10);
        const last = notches[side as "left" | "right"];
        if (last !== null && notch !== last) {
          // The end of the pull pings, like a press
          if (notch === 11) trigger.pingAge = 0;
          if (audible)
            if (notch === 11) playSound("detent");
            else playSound("ratchet", value);
        }
        notches[side as "left" | "right"] = notch;
        trigger.amount += (value - trigger.amount) * pull;
        trigger.pivot.rotation.x = trigger.amount * 0.45;
        applyPress(trigger, trigger.amount);
        runPing(trigger, dt);
      }

      placeSplit(fraction);
      renderer.render(scene, camera);
      placeCallouts();
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      element.removeEventListener("pointermove", onMove);
      element.removeEventListener("pointerleave", onLeave);
      element.removeEventListener("pointerdown", onDown);
      element.removeEventListener("pointerup", onUp);
      element.removeEventListener("pointercancel", onUp);
      element.removeEventListener("dblclick", onDouble);
      disposables.forEach((item) => item.dispose());
      renderer.domElement.remove();
    };
  }, []);

  const callouts = describeCallouts(state, light, family, muted);
  // Leader lines stay out of the drawing until a part is in use, or its label is
  // pointed at; otherwise each part just keeps a small dot
  const [hovered, setHovered] = useState<CalloutId | null>(null);

  return (
    <div
      ref={host}
      className={cn(
        "relative h-full w-full cursor-grab touch-none active:cursor-grabbing",
        className,
      )}
    >
      <div
        ref={mount}
        role="img"
        aria-label={
          state ? "Live 3D controller input visualization" : "3D controller"
        }
        className="absolute inset-0"
      />
      {onSplitChange && <SplitHandle split={split} onChange={onSplitChange} />}
      <div
        ref={overlay}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
      >
        <svg className="absolute inset-0 size-full overflow-visible">
          {callouts.map((item) => {
            const shown = item.active || hovered === item.id;
            return (
              <g
                key={item.id}
                ref={(el) => {
                  slot(item.id).group = el;
                }}
                className={cn(
                  "transition-colors duration-150",
                  item.active ? "text-primary" : "text-foreground/55",
                )}
              >
                <path
                  ref={(el) => {
                    slot(item.id).path = el;
                  }}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1"
                  className={cn(
                    "transition-opacity duration-150",
                    shown ? "opacity-100" : "opacity-0",
                  )}
                />
                <circle
                  ref={(el) => {
                    slot(item.id).dot = el;
                  }}
                  r={shown ? 2.5 : 1.6}
                  fill="currentColor"
                  className={shown ? "opacity-100" : "opacity-50"}
                />
              </g>
            );
          })}
        </svg>
        {callouts.map((item) => (
          <CalloutLabel
            key={item.id}
            item={item}
            onHover={(on) =>
              setHovered((current) =>
                on ? item.id : current === item.id ? null : current,
              )
            }
            labelRef={(el) => {
              slot(item.id).label = el;
            }}
          />
        ))}
      </div>
    </div>
  );
}

function CalloutLabel({
  item,
  labelRef,
  onHover,
}: {
  item: Callout;
  labelRef: (element: HTMLDivElement | null) => void;
  onHover: (on: boolean) => void;
}) {
  return (
    <div
      ref={labelRef}
      onPointerEnter={() => onHover(true)}
      onPointerLeave={() => onHover(false)}
      className="pointer-events-auto absolute top-0 transition-opacity duration-200"
      style={{ width: LABEL_W, [item.side]: LABEL_INSET }}
    >
      <div
        className={cn(
          "flex h-[18px] items-end justify-between gap-2 border-b pb-[3px] transition-colors duration-150",
          item.active ? "border-primary/70" : "border-foreground/25",
        )}
      >
        <span className="truncate font-hud text-[10.5px] leading-none font-semibold tracking-[0.14em] uppercase">
          <span className={item.active ? "text-primary" : "text-foreground/85"}>
            {item.name}
          </span>
          {item.kind && (
            <span className="text-muted-foreground"> {item.kind}</span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-1 font-mono text-[11px] leading-none text-foreground tabular-nums">
          {item.value}
        </span>
      </div>
      {item.detail && (
        <div className="mt-1 font-mono text-[10.5px] leading-none whitespace-pre text-muted-foreground tabular-nums">
          {item.detail}
        </div>
      )}
      {item.level !== undefined && (
        <div className="mt-1 h-[3px] overflow-hidden rounded-full bg-foreground/10">
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-75"
            style={{ width: `${Math.round(item.level * 100)}%` }}
          />
        </div>
      )}
    </div>
  );
}

/** What each callout says right now. */
function describeCallouts(
  state: InputState | null,
  light: LightbarLook | null,
  family: Family | null,
  muted: boolean,
): Callout[] {
  const ps = layoutFor(family) === "playstation";
  const held = new Set(muted ? [] : (state?.buttons ?? []));
  const lt = muted ? 0 : (state?.leftTrigger ?? 0);
  const rt = muted ? 0 : (state?.rightTrigger ?? 0);
  const glyphs = (buttons: ControllerButton[]) => {
    const on = buttons.filter((button) => held.has(button));
    return on.length
      ? on.map((button) => (
          <ButtonGlyph
            key={button}
            button={button}
            family={family}
            className="size-3 text-primary"
          />
        ))
      : "—";
  };
  const stick = (value: InputState["leftStick"] | undefined) =>
    muted || !value ? "X —  Y —" : `X ${signed(value.x)}  Y ${signed(value.y)}`;
  const moved = (value: InputState["leftStick"] | undefined) =>
    !muted && Boolean(value) && Math.hypot(value!.x, value!.y) > 0.12;
  const lightValue =
    light === null ? (
      "Default"
    ) : light.off ? (
      "Off"
    ) : (
      <>
        <span
          className="size-2 rounded-full ring-1 ring-foreground/20"
          style={{ backgroundColor: light.color }}
        />
        {light.color.toUpperCase()}
      </>
    );

  return [
    {
      id: "l2",
      side: "left",
      name: ps ? "L2" : "LT",
      kind: "trigger",
      value: `${Math.round(lt * 100)}%`,
      active: lt > 0.02,
      level: lt,
    },
    {
      id: "l1",
      side: "left",
      name: ps ? "L1" : "LB",
      kind: "bumper",
      value: held.has("leftBumper") ? "Held" : "—",
      active: held.has("leftBumper"),
    },
    {
      id: "light",
      side: "left",
      name: "Lightbar",
      value: lightValue,
      active: false,
    },
    {
      id: "dpad",
      side: "left",
      name: "D-pad",
      value: glyphs(["dpadUp", "dpadRight", "dpadDown", "dpadLeft"]),
      active: ["dpadUp", "dpadRight", "dpadDown", "dpadLeft"].some((button) =>
        held.has(button as ControllerButton),
      ),
    },
    {
      id: "lstick",
      side: "left",
      name: ps ? "L stick" : "Left stick",
      value: held.has("leftStick") ? "L3" : "",
      detail: stick(state?.leftStick),
      active: moved(state?.leftStick) || held.has("leftStick"),
    },
    {
      id: "r2",
      side: "right",
      name: ps ? "R2" : "RT",
      kind: "trigger",
      value: `${Math.round(rt * 100)}%`,
      active: rt > 0.02,
      level: rt,
    },
    {
      id: "r1",
      side: "right",
      name: ps ? "R1" : "RB",
      kind: "bumper",
      value: held.has("rightBumper") ? "Held" : "—",
      active: held.has("rightBumper"),
    },
    {
      id: "pad",
      side: "right",
      name: "Touchpad",
      value: held.has("touchpad") ? "Click" : "—",
      active: held.has("touchpad"),
    },
    {
      id: "face",
      side: "right",
      name: "Buttons",
      value: glyphs(["north", "east", "south", "west"]),
      active: ["north", "east", "south", "west"].some((button) =>
        held.has(button as ControllerButton),
      ),
    },
    {
      id: "rstick",
      side: "right",
      name: ps ? "R stick" : "Right stick",
      value: held.has("rightStick") ? "R3" : "",
      detail: stick(state?.rightStick),
      active: moved(state?.rightStick) || held.has("rightStick"),
    },
  ];
}

function signed(value: number) {
  return `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(2)}`;
}

/** The seam between render and drawing, with a grip to slide it. */
function SplitHandle({
  split,
  onChange,
}: {
  split: number;
  onChange: (split: number) => void;
}) {
  const clamp = (value: number) => Math.min(0.9, Math.max(0.1, value));
  const ticked = useRef(split);
  const move = (next: number) => {
    // A ratchet tick every few percent
    if (Math.abs(next - ticked.current) >= 0.025) {
      ticked.current = next;
      playSound("slide");
    }
    onChange(next);
  };
  const fromPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    const frame = event.currentTarget.closest("[data-split-frame]");
    if (!frame) return;
    const rect = frame.getBoundingClientRect();
    move(clamp((event.clientX - rect.left) / rect.width));
  };
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 0.1 : 0.03;
    if (event.key === "ArrowLeft") move(clamp(split - step));
    else if (event.key === "ArrowRight") move(clamp(split + step));
    else if (event.key === "Home") move(0.1);
    else if (event.key === "End") move(0.9);
    else return;
    event.preventDefault();
  };
  return (
    <div
      data-split-frame=""
      className="pointer-events-none absolute inset-0 z-10"
    >
      <div
        className="absolute inset-y-0 -translate-x-1/2"
        style={{ left: `${split * 100}%` }}
      >
        <div className="absolute inset-y-4 left-0 w-px bg-[linear-gradient(to_bottom,transparent,color-mix(in_oklch,var(--foreground)_24%,transparent)_18%,color-mix(in_oklch,var(--foreground)_24%,transparent)_82%,transparent)]" />
        <div className="absolute top-2 left-0 flex -translate-x-1/2 items-center gap-2.5">
          <span className="w-16 text-right font-hud text-[9px] font-semibold tracking-[0.22em] text-muted-foreground uppercase">
            Render
          </span>
          <div
            data-split=""
            role="slider"
            tabIndex={0}
            aria-label="Split between render and drawing"
            aria-valuemin={10}
            aria-valuemax={90}
            aria-valuenow={Math.round(split * 100)}
            aria-orientation="horizontal"
            title="Drag to compare. Double-click to centre."
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              fromPointer(event);
            }}
            onPointerMove={(event) => {
              if (event.currentTarget.hasPointerCapture(event.pointerId))
                fromPointer(event);
            }}
            onDoubleClick={() => move(0.5)}
            onKeyDown={onKey}
            className="pointer-events-auto grid h-6 w-9 cursor-ew-resize place-items-center rounded-full border border-border bg-card text-muted-foreground shadow-sm transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <ChevronsLeftRight className="size-3.5" />
          </div>
          <span className="w-16 font-hud text-[9px] font-semibold tracking-[0.22em] text-muted-foreground uppercase">
            Drawing
          </span>
        </div>
      </div>
    </div>
  );
}

/* ── Materials: every part drawn twice ───────────────────────────────────── */

type Track = <T extends { dispose: () => void }>(item: T) => T;
type Tintable = { color: THREE.Color };
type Kit = ReturnType<typeof makeKit>;

/**
 * Each part is drawn twice. On the render side: a matte solid with a pencil outline and
 * pencil creases over it, like a white pencil drawing over a render. On the drawing side: a paper fill (so lines behind it hide) with
 * a clean ink outline round its silhouette and its creases.
 */
function makeKit(track: Track) {
  const keepLeft = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
  const keepRight = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
  const solids: Array<{ material: THREE.MeshStandardMaterial; role: Role }> =
    [];
  const fills: THREE.MeshBasicMaterial[] = [];
  const inks: Tintable[] = [];
  const sketches: Tintable[] = [];
  const outlines: Tintable[] = [];
  const marks: THREE.LineBasicMaterial[] = [];
  const glows: THREE.SpriteMaterial[] = [];

  function lineMaterial(
    opacity: number,
    side: "drawing" | "render" = "drawing",
    offset = 0,
  ) {
    const material = track(
      new THREE.LineBasicMaterial({
        transparent: true,
        opacity,
        depthWrite: false,
        clippingPlanes: [side === "drawing" ? keepRight : keepLeft],
        toneMapped: false,
      }),
    );
    if (side === "render") pencil(material, offset);
    (side === "drawing" ? inks : sketches).push(material);
    return material;
  }

  /**
   * A pencil line: grain along its length where the lead skips, and nudged a fraction of
   * a pixel on screen so a second pass doubles it like a retraced stroke.
   */
  function pencil(material: THREE.LineBasicMaterial, offset: number) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.strokeOffset = {
        value: new THREE.Vector2(offset, -offset * 0.7),
      };
      shader.vertexShader =
        "uniform vec2 strokeOffset;\nvarying vec3 vStroke;\n" +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          "#include <project_vertex>\n\tvStroke = position;\n\tgl_Position.xy += strokeOffset * gl_Position.w;",
        );
      shader.fragmentShader =
        `${NOISE_GLSL}\nvarying vec3 vStroke;\n` +
        shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          "#include <opaque_fragment>\n\tgl_FragColor.a *= 0.3 + 0.7 * smoothstep( 0.28, 0.68, zpNoise( vStroke * 48.0 ) );",
        );
    };
    material.customProgramCacheKey = () => "zeropad-pencil";
  }

  /**
   * An outline: the back faces, pushed out along the normals. Its weight swells and
   * thins along the edge like a pen under changing pressure (fixed to the part, so it
   * holds still as it turns); on the render side the pencil also skips here and there.
   */
  function hullMaterial(width: number, side: "drawing" | "render") {
    const material = track(
      new THREE.MeshBasicMaterial({
        side: THREE.BackSide,
        clippingPlanes: [side === "drawing" ? keepRight : keepLeft],
        toneMapped: false,
      }),
    );
    const [thin, thick] = side === "drawing" ? [0.7, 1.25] : [0.3, 1.6];
    material.onBeforeCompile = (shader) => {
      shader.uniforms.hullWidth = { value: width };
      shader.vertexShader =
        `uniform float hullWidth;\nvarying vec3 vHull;\n${NOISE_GLSL}\n` +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
\tfloat pressure = mix( ${thin.toFixed(2)}, ${thick.toFixed(2)}, zpNoise( position * 5.0 ) );
\ttransformed += normalize( normal ) * hullWidth * pressure;
\tvHull = position;`,
        );
      if (side === "render")
        shader.fragmentShader =
          `varying vec3 vHull;\n${NOISE_GLSL}\n` +
          shader.fragmentShader.replace(
            "void main() {",
            "void main() {\n\tif ( zpNoise( vHull * 26.0 ) < 0.2 ) discard;",
          );
    };
    material.customProgramCacheKey = () => `zeropad-hull-${side}`;
    (side === "drawing" ? inks : outlines).push(material);
    return material;
  }

  /** A line in pencil: two passes over the same path, the second a touch off. */
  function sketch(
    parent: THREE.Object3D,
    points: THREE.Vector3[],
    opacity: number,
  ) {
    const geometry = track(new THREE.BufferGeometry().setFromPoints(points));
    const strokes: Tintable[] = [];
    for (const [offset, fade] of [
      [0, 1],
      [0.0016, 0.45],
    ]) {
      const material = lineMaterial(opacity * fade, "render", offset);
      parent.add(new THREE.LineSegments(geometry, material));
      strokes.push(material);
    }
    return strokes;
  }

  return {
    track,
    keepLeft,
    keepRight,
    glows,

    /** A part: matte solid, sketch outline and creases, paper fill, ink lines. */
    solid(
      geometry: THREE.BufferGeometry,
      role: Role,
      {
        roughness = 0.7,
        hull = 0.016 as number | false,
        edges = 38 as number | false,
        map = null as THREE.Texture | null,
      } = {},
    ) {
      track(geometry);
      const group = new THREE.Group();
      const solid = track(
        new THREE.MeshStandardMaterial({
          roughness,
          metalness: 0,
          map,
          clippingPlanes: [keepLeft],
        }),
      );
      solids.push({ material: solid, role });
      const solidMesh = new THREE.Mesh(geometry, solid);
      solidMesh.castShadow = true;
      solidMesh.receiveShadow = true;
      const paper = track(
        new THREE.MeshBasicMaterial({
          clippingPlanes: [keepRight],
          toneMapped: false,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
        }),
      );
      fills.push(paper);
      group.add(solidMesh, new THREE.Mesh(geometry, paper));
      const lines: Tintable[] = [];
      const sketched: Tintable[] = [];
      const outlined: Tintable[] = [];
      if (hull) {
        const welded = track(hullGeometry(geometry));
        const ink = hullMaterial(hull, "drawing");
        const outline = hullMaterial(hull * 0.7, "render");
        group.add(new THREE.Mesh(welded, ink), new THREE.Mesh(welded, outline));
        lines.push(ink);
        outlined.push(outline);
      }
      if (edges) {
        const creases = track(new THREE.EdgesGeometry(geometry, edges));
        const material = lineMaterial(0.9);
        group.add(new THREE.LineSegments(creases, material));
        lines.push(material);
        sketched.push(...sketch(group, pointsOf(creases), 0.5));
      }
      return {
        group,
        solids: [solid],
        fills: [paper],
        inks: lines,
        sketches: sketched,
        outlines: outlined,
      };
    },

    /**
     * Lines as segment pairs: clean ink on the drawing side, where features also show
     * hidden (dashed and faint, like a technical drawing), and loose pencil strokes on
     * the render side.
     */
    lines(
      parent: THREE.Object3D,
      points: THREE.Vector3[],
      kind: "feature" | "detail" | "wire",
    ) {
      const geometry = track(new THREE.BufferGeometry().setFromPoints(points));
      const material = lineMaterial(
        kind === "feature" ? 0.85 : kind === "detail" ? 0.45 : 0.13,
      );
      parent.add(new THREE.LineSegments(geometry, material));
      sketch(
        parent,
        points,
        kind === "feature" ? 0.42 : kind === "detail" ? 0.22 : 0.07,
      );
      if (kind === "feature") {
        const hidden = track(
          new THREE.LineDashedMaterial({
            transparent: true,
            opacity: 0.16,
            dashSize: 0.045,
            gapSize: 0.04,
            depthFunc: THREE.GreaterDepth,
            depthWrite: false,
            clippingPlanes: [keepRight],
            toneMapped: false,
          }),
        );
        inks.push(hidden);
        const dashed = new THREE.LineSegments(geometry, hidden);
        dashed.computeLineDistances();
        parent.add(dashed);
      }
      return material;
    },

    /** A face-button mark: light on the render side, ink on the drawing side. */
    mark(points: THREE.Vector3[]) {
      const geometry = track(new THREE.BufferGeometry().setFromPoints(points));
      const left = track(
        new THREE.LineBasicMaterial({
          transparent: true,
          opacity: 0.85,
          clippingPlanes: [keepLeft],
        }),
      );
      marks.push(left);
      const right = lineMaterial(0.9);
      const group = new THREE.Group();
      group.add(
        new THREE.LineSegments(geometry, left),
        new THREE.LineSegments(geometry, right),
      );
      return { group, mark: left, ink: right };
    },

    apply(palette: Palette, muted: boolean, paper: THREE.Color) {
      tone.ink.setHex(palette.ink);
      tone.accent.setHex(palette.accent);
      tone.paper.copy(paper);
      tone.symbol.setHex(palette.symbol);
      tone.sketch.setHex(palette.sketch);
      tone.outline.setHex(palette.outline);
      if (muted) tone.ink.lerp(paper, 0.45);
      const grey = new THREE.Color(MUTED);
      for (const { material, role } of solids) {
        const base = role === "body" ? 0xffffff : palette[role];
        material.color.setHex(base).lerp(grey, muted ? 0.6 : 0);
        material.userData.base = material.color.clone();
      }
      for (const material of fills) material.color.copy(paper);
      for (const material of inks) material.color.copy(tone.ink);
      for (const material of sketches) material.color.copy(tone.sketch);
      for (const material of outlines) material.color.copy(tone.outline);
      for (const material of marks) material.color.copy(tone.symbol);
      for (const material of glows) {
        material.blending = palette.additiveGlow
          ? THREE.AdditiveBlending
          : THREE.NormalBlending;
        material.needsUpdate = true;
      }
    },
  };
}

/* ── Building the controller ─────────────────────────────────────────────── */

type Pressable = {
  group: THREE.Object3D;
  solids: THREE.MeshStandardMaterial[];
  fills: THREE.MeshBasicMaterial[];
  inks: Tintable[];
  sketches: Tintable[];
  outlines: Tintable[];
  marks: THREE.LineBasicMaterial[];
  /** A crisp ring that pings out from the part when it's pressed. */
  glow: Ping | null;
  glowSize: number;
  /** Seconds since the last press (the ping's clock). */
  pingAge?: number;
  /** For the press spring. */
  velocity?: number;
  baseZ: number;
  /** How far it sinks in (model units). */
  depth: number;
  /** Bumpers press down rather than in. */
  pressY?: number;
  baseY?: number;
  amount: number;
};

type Ping = THREE.LineLoop<THREE.BufferGeometry, THREE.LineBasicMaterial>;
const WHITE = new THREE.Color(0xffffff);
/** The press spring: stiff, a little under-damped, so a press lands with a snap. */
const SPRING = 1700;
const DAMPING = 2 * Math.sqrt(SPRING) * 0.52;

/**
 * A press, sharp rather than soft: the part sinks (overshooting a touch, it's on a
 * spring), takes the accent colour outright, and its lines and marks go accent and white.
 */
function applyPress(part: Pressable, amount: number) {
  const a = Math.min(1, Math.max(0, amount));
  if (part.depth) part.group.position.z = part.baseZ - part.depth * amount;
  if (part.pressY !== undefined)
    part.group.position.y = (part.baseY ?? 0) - part.pressY * amount;
  for (const surface of part.solids) {
    surface.color
      .copy((surface.userData.base as THREE.Color | undefined) ?? WHITE)
      .lerp(tone.accent, a * 0.85);
    surface.emissive.copy(tone.accent).multiplyScalar(a * 0.3);
  }
  for (const paper of part.fills)
    paper.color.copy(tone.paper).lerp(tone.accent, a * 0.5);
  for (const ink of part.inks) ink.color.copy(tone.ink).lerp(tone.accent, a);
  for (const line of part.sketches)
    line.color.copy(tone.sketch).lerp(tone.accent, a);
  for (const line of part.outlines)
    line.color.copy(tone.outline).lerp(tone.accent, a);
  for (const mark of part.marks) mark.color.copy(tone.symbol).lerp(WHITE, a);
}

/** Run a part's ping ring: out and gone in a third of a second. */
function runPing(part: Pressable, dt: number) {
  if (!part.glow) return;
  part.pingAge = (part.pingAge ?? Infinity) + dt;
  const t = part.pingAge / 0.34;
  const material = part.glow.material;
  if (t >= 1) {
    material.opacity = 0;
    return;
  }
  material.color.copy(tone.accent);
  material.opacity = (1 - t) ** 1.6;
  part.glow.scale.setScalar(
    part.glowSize * 0.34 * (1 + 1.5 * (1 - (1 - t) ** 3)),
  );
}

type Anchor = { position: THREE.Vector3; normal: THREE.Vector3 };

function buildController(
  model: THREE.Group,
  kit: Kit,
  glowTexture: THREE.Texture,
) {
  const { track } = kit;
  const FRONT = new THREE.Vector3(0, 0, 1);
  // The shoulders are on the top edge, seen from front and back alike
  const ANYWHERE = new THREE.Vector3();

  // The body's outline as a distance field: how far in from the edge any point is
  const bodyOutline = outlineOf(BODY, 28);
  const field = fieldOf(bodyOutline);
  // The shells stand a little proud of the core, like the wings on a DualSense
  const shellFields = [LEFT_SHELL, RIGHT_SHELL].map((d) =>
    fieldOf(outlineOf(d, 16)),
  );
  const wing = (x: number, y: number) =>
    0.04 *
    smoothstep(
      -1.5,
      4.5,
      Math.max(shellFields[0](x, y).sd, shellFields[1](x, y).sd),
    );
  const front = bodySurface(1, (x, y) => frontAmp(x, y) + wing(x, y));
  const back = bodySurface(-1, backAmp);
  const surface = (x: number, y: number, side: 1 | -1 = 1) => {
    const f = field(x, y);
    return (side > 0 ? front : back)(x, y, Math.max(0, f.sd), f.gx, f.gy);
  };
  const frontZ = (x: number, y: number) => surface(x, y).z;
  const onSurface =
    (side: 1 | -1, lift = 0.006) =>
    (p: THREE.Vector2) =>
      new THREE.Vector3(
        toX(p.x),
        toY(p.y),
        surface(p.x, p.y, side).z + side * lift,
      );

  // Body: shells and core painted on, so the shell edges stay crisp on the curves
  const bodyCanvas = document.createElement("canvas");
  bodyCanvas.width = 1920;
  bodyCanvas.height = 2580; // the face above, the back below
  const bodyMap = track(new THREE.CanvasTexture(bodyCanvas));
  bodyMap.colorSpace = THREE.SRGBColorSpace;
  bodyMap.anisotropy = 4;
  const body = kit.solid(
    gridGeometry(field, bodyOutline, 5, [
      { surface: front, flip: false, band: 0 },
      { surface: back, flip: true, band: 1 },
    ]),
    "body",
    { roughness: 0.84, hull: 0.03, edges: false, map: bodyMap },
  );
  model.add(body.group);

  // The drawing: the parting line, the shells front and back, the button pods, and a
  // light construction wireframe of contour rings and ribs.
  kit.lines(
    model,
    loop(bodyOutline.map((p) => new THREE.Vector3(toX(p.x), toY(p.y), ZC))),
    "feature",
  );
  for (const d of [LEFT_SHELL, RIGHT_SHELL]) {
    const outline = outlineOf(d, 20);
    kit.lines(model, loop(outline.map(onSurface(1))), "feature");
    kit.lines(model, loop(outline.map(onSurface(-1))), "detail");
  }
  for (const [cx, cy, r] of [
    [132, 178, 50],
    [508, 178, 54],
  ]) {
    const ring = Array.from({ length: 64 }, (_, i) => {
      const a = (i / 64) * Math.PI * 2;
      return new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    });
    kit.lines(model, loop(ring.map(onSurface(1))), "detail");
  }
  for (const side of [1, -1] as const) {
    for (const inset of [9, 22])
      kit.lines(
        model,
        insetRing(bodyOutline, inset).map(
          (p) =>
            new THREE.Vector3(
              toX(p.x),
              toY(p.y),
              surface(p.x, p.y, side).z + side * 0.006,
            ),
        ),
        "wire",
      );
    kit.lines(model, ribs(field, bodyOutline, side, surface), "wire");
  }

  // Speaker grille, in ink on the drawing side
  const grille: number[] = [];
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 7 - (row % 2); col++) {
      const x = 296 + (row % 2) * 4 + col * 8;
      const y = 198 + row * 7;
      grille.push(toX(x), toY(y), frontZ(x, y) + 0.006);
    }
  const grilleGeometry = track(new THREE.BufferGeometry());
  grilleGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(grille, 3),
  );
  const grilleMaterial = track(
    new THREE.PointsMaterial({
      size: 2.4,
      sizeAttenuation: false,
      clippingPlanes: [kit.keepRight],
      toneMapped: false,
    }),
  );
  model.add(new THREE.Points(grilleGeometry, grilleMaterial));

  // A USB-C port in the top edge and a headphone socket in the bottom one
  const port = kit.solid(new THREE.BoxGeometry(0.3, 0.05, 0.075), "well", {
    roughness: 0.9,
    hull: 0.006,
    edges: 30,
  });
  port.group.position.set(0, toY(85.5), ZC);
  model.add(port.group);
  const jack = kit.solid(
    new THREE.CylinderGeometry(0.042, 0.042, 0.06, 20),
    "well",
    { roughness: 0.9, hull: 0.006, edges: 30 },
  );
  jack.group.position.set(0, toY(300.5), ZC);
  model.add(jack.group);

  // Touchpad: a plate lying on the face, easing down to it at the edges
  const padOutline = outlineOf(TOUCHPAD, 16);
  const pad = kit.solid(
    gridGeometry(fieldOf(padOutline), padOutline, 4, [
      {
        surface: (x, y, sd) => {
          const s = surface(x, y);
          return { ...s, z: s.z + 0.018 * (0.3 + 0.7 * smoothstep(0, 5, sd)) };
        },
        flip: false,
      },
    ]),
    "pad",
    { roughness: 0.9, hull: false, edges: false },
  );
  const padGroup = new THREE.Group();
  padGroup.add(pad.group);
  const padInk = kit.lines(
    padGroup,
    loop(
      padOutline.map(
        (p) => new THREE.Vector3(toX(p.x), toY(p.y), frontZ(p.x, p.y) + 0.02),
      ),
    ),
    "feature",
  );
  model.add(padGroup);

  // Light bars: lit strips down the touchpad's sides, with a soft halo
  const lightbars: THREE.Mesh<THREE.TubeGeometry, THREE.MeshBasicMaterial>[] =
    [];
  const lightGlows: THREE.Sprite[] = [];
  for (const [x1, y1, x2, y2] of [
    [217, 97, 231, 161],
    [423, 97, 409, 161],
  ]) {
    const from = new THREE.Vector3(toX(x1), toY(y1), frontZ(x1, y1) + 0.04);
    const to = new THREE.Vector3(toX(x2), toY(y2), frontZ(x2, y2) + 0.04);
    const tube = new THREE.Mesh(
      track(
        new THREE.TubeGeometry(new THREE.LineCurve3(from, to), 8, 0.024, 10),
      ),
      track(
        new THREE.MeshBasicMaterial({
          color: DEFAULT_LIGHT,
          transparent: true,
          toneMapped: false,
        }),
      ),
    );
    model.add(tube);
    lightbars.push(tube);
    for (let i = 0; i <= 3; i++) {
      const at = from.clone().lerp(to, i / 3);
      const sprite = glowSprite(at.x, at.y, at.z + 0.02, 0.5, DEFAULT_LIGHT);
      model.add(sprite);
      lightGlows.push(sprite);
    }
  }

  function glowSprite(
    x: number,
    y: number,
    z: number,
    size: number,
    color: number,
  ) {
    const material = track(
      new THREE.SpriteMaterial({
        map: glowTexture,
        color,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    kit.glows.push(material);
    const sprite = new THREE.Sprite(material);
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(size);
    return sprite;
  }

  // A unit circle, shared by every ping ring
  const ringGeometry = track(
    new THREE.BufferGeometry().setFromPoints(
      Array.from({ length: 72 }, (_, i) => {
        const a = (i / 72) * Math.PI * 2;
        return new THREE.Vector3(Math.cos(a), Math.sin(a), 0);
      }),
    ),
  );
  function pingRing(x: number, y: number, z: number, size: number): Ping {
    const ring = new THREE.LineLoop(
      ringGeometry,
      track(
        new THREE.LineBasicMaterial({
          transparent: true,
          opacity: 0,
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
        }),
      ),
    );
    ring.position.set(x, y, z);
    ring.scale.setScalar(size * 0.34);
    ring.renderOrder = 10;
    model.add(ring);
    return ring;
  }

  // Everything you can press
  const buttons = new Map<ControllerButton, Pressable>();
  type Built = ReturnType<Kit["solid"]>;
  function pressable(
    button: ControllerButton,
    parts: Built[],
    x: number,
    y: number,
    z: number,
    {
      depth = 0.05,
      rotation = 0,
      glowSize = 0.75,
      extra = new THREE.Group() as THREE.Object3D,
      inks = [] as Tintable[],
      marks = [] as THREE.LineBasicMaterial[],
    } = {},
  ) {
    const group = new THREE.Group();
    for (const part of parts) group.add(part.group);
    group.add(extra);
    group.position.set(x, y, z);
    group.rotation.z = rotation;
    model.add(group);
    const glow = pingRing(x, y, z + 0.1, glowSize);
    const part: Pressable = {
      group,
      solids: parts.flatMap((p) => p.solids),
      fills: parts.flatMap((p) => p.fills),
      inks: [...parts.flatMap((p) => p.inks), ...inks],
      sketches: parts.flatMap((p) => p.sketches),
      outlines: parts.flatMap((p) => p.outlines),
      marks,
      glow,
      glowSize,
      baseZ: z,
      depth,
      amount: 0,
    };
    buttons.set(button, part);
    return part;
  }

  /** A key: a soft dome turned on a lathe, facing the player. */
  function dome(radius: number, height: number) {
    const geometry = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(radius, 0),
        new THREE.Vector2(radius * 1.02, height * 0.4),
        new THREE.Vector2(radius * 0.9, height * 0.82),
        new THREE.Vector2(radius * 0.55, height * 0.98),
        new THREE.Vector2(0, height),
      ],
      40,
    );
    geometry.rotateX(Math.PI / 2);
    return ensureOutward(geometry);
  }
  const circle = (radius: number, z: number) =>
    Array.from({ length: 40 }, (_, i) => {
      const a = (i / 40) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, z);
    });

  // Face buttons with their marks
  const top = 0.094;
  const face = (
    button: ControllerButton,
    sx: number,
    sy: number,
    mark: THREE.Vector3[],
  ) => {
    const key = kit.solid(dome(0.15, 0.09), "key", { roughness: 0.45 });
    const ink = kit.mark(mark);
    pressable(button, [key], toX(sx), toY(sy), frontZ(sx, sy), {
      extra: ink.group,
      inks: [ink.ink],
      marks: [ink.mark],
    });
  };
  face(
    "north",
    508,
    148,
    loop([
      new THREE.Vector3(0, 0.07, top),
      new THREE.Vector3(0.062, -0.04, top),
      new THREE.Vector3(-0.062, -0.04, top),
    ]),
  );
  face("east", 538, 178, loop(circle(0.062, top)));
  face("south", 508, 208, [
    new THREE.Vector3(-0.05, -0.05, top),
    new THREE.Vector3(0.05, 0.05, top),
    new THREE.Vector3(-0.05, 0.05, top),
    new THREE.Vector3(0.05, -0.05, top),
  ]);
  face(
    "west",
    478,
    178,
    loop([
      new THREE.Vector3(-0.052, -0.052, top),
      new THREE.Vector3(0.052, -0.052, top),
      new THREE.Vector3(0.052, 0.052, top),
      new THREE.Vector3(-0.052, 0.052, top),
    ]),
  );

  // D-pad: four soft arrow keys
  (["dpadUp", "dpadRight", "dpadDown", "dpadLeft"] as const).forEach(
    (button, index) => {
      const shape = new THREE.Shape();
      shape.moveTo(-0.09, 0.38);
      shape.lineTo(0.09, 0.38);
      shape.lineTo(0.09, 0.16);
      shape.lineTo(0, 0.08);
      shape.lineTo(-0.09, 0.16);
      shape.closePath();
      const key = kit.solid(
        new THREE.ExtrudeGeometry(shape, {
          depth: 0.03,
          bevelEnabled: true,
          bevelThickness: 0.025,
          bevelSize: 0.02,
          bevelSegments: 4,
        }),
        "key",
        { roughness: 0.5 },
      );
      pressable(button, [key], toX(132), toY(178), frontZ(132, 178), {
        rotation: (-index * Math.PI) / 2,
        glowSize: 0.55,
      });
    },
  );

  // Create / Options, Home, Mute
  for (const [button, sx, angle] of [
    ["select", 196, 18],
    ["start", 444, -18],
  ] as const) {
    pressable(
      button,
      [
        kit.solid(new RoundedBoxGeometry(0.08, 0.2, 0.06, 4, 0.03), "key", {
          roughness: 0.5,
        }),
      ],
      toX(sx),
      toY(110),
      frontZ(sx, 110) + 0.01,
      { rotation: (angle * Math.PI) / 180, glowSize: 0.45, depth: 0.03 },
    );
  }
  {
    const mark = kit.mark(loop(circle(0.045, 0.075)));
    pressable(
      "guide",
      [kit.solid(dome(0.12, 0.07), "key", { roughness: 0.4 })],
      toX(320),
      toY(258),
      frontZ(320, 258),
      {
        glowSize: 0.55,
        depth: 0.03,
        extra: mark.group,
        inks: [mark.ink],
        marks: [mark.mark],
      },
    );
  }
  pressable(
    "mute",
    [
      kit.solid(new RoundedBoxGeometry(0.24, 0.08, 0.05, 4, 0.025), "key", {
        roughness: 0.5,
      }),
    ],
    toX(320),
    toY(288),
    frontZ(320, 288),
    { glowSize: 0.45, depth: 0.025 },
  );

  // The touchpad clicks as a whole
  buttons.set("touchpad", {
    group: padGroup,
    solids: pad.solids,
    fills: pad.fills,
    inks: [padInk],
    sketches: [],
    outlines: [],
    marks: [],
    glow: pingRing(0, toY(128), frontZ(320, 128) + 0.04, 2.6),
    glowSize: 2.6,
    baseZ: 0,
    depth: 0.02,
    amount: 0,
  });

  // Bumpers: rounded bars swept along the shoulder edge, with a groove down their
  // length; they press down when held
  for (const [button, mirror] of [
    ["leftBumper", false],
    ["rightBumper", true],
  ] as const) {
    const { geometry, groove } = bumperGeometry(mirror);
    const lines = new THREE.Group();
    const grooveInk = kit.lines(lines, groove, "feature");
    const bumper = pressable(
      button,
      [kit.solid(geometry, "key", { roughness: 0.5, hull: 0.012 })],
      0,
      0,
      0,
      { depth: 0, glowSize: 1, extra: lines, inks: [grooveInk] },
    );
    bumper.pressY = 0.05;
    bumper.baseY = 0;
    bumper.glow?.position.set(toX(mirror ? 482 : 158), toY(74), 0.55);
  }

  // Triggers: curved blades behind the shoulders, rising above the bumpers so they're
  // visible from the front without cutting into the body. They pull with pressure.
  const triggers: Record<"left" | "right", Pressable & { pivot: THREE.Group }> =
    {} as never;
  for (const [side, sx, angle] of [
    ["left", 162, -8],
    ["right", 478, 8],
  ] as const) {
    // A cupped blade with ribs for the finger, turning on a hinge barrel
    const parts = [
      kit.solid(triggerGeometry(), "key", { roughness: 0.55 }),
      ...TRIGGER_RIBS.map(([y, z]) =>
        kit.solid(triggerRib(y, z), "key", {
          roughness: 0.5,
          hull: 0.006,
          edges: false,
        }),
      ),
      kit.solid(
        new THREE.CylinderGeometry(0.055, 0.055, 0.6, 20).rotateZ(Math.PI / 2),
        "well",
        { roughness: 0.7, hull: 0.008, edges: 30 },
      ),
    ];
    const blade = {
      group: new THREE.Group(),
      solids: parts.flatMap((part) => part.solids),
      fills: parts.flatMap((part) => part.fills),
      inks: parts.flatMap((part) => part.inks),
      sketches: parts.flatMap((part) => part.sketches),
      outlines: parts.flatMap((part) => part.outlines),
    };
    for (const part of parts) blade.group.add(part.group);
    const shoulder = new THREE.Group(); // follows the shoulder's slope
    shoulder.position.set(toX(sx), toY(86), -0.12);
    shoulder.rotation.z = (angle * Math.PI) / 180;
    const pivot = new THREE.Group(); // the hinge, at the blade's lower front
    pivot.add(blade.group);
    shoulder.add(pivot);
    // The housing the trigger swings out of, built onto the back of the shoulder
    const housing = kit.solid(
      new RoundedBoxGeometry(0.68, 0.2, 0.34, 4, 0.08),
      "core",
      { roughness: 0.8, hull: 0.014, edges: false },
    );
    housing.group.position.set(0, -0.07, -0.09);
    shoulder.add(housing.group);
    model.add(shoulder);
    const glow = pingRing(toX(sx), toY(52), -0.1, 1.1);
    triggers[side] = {
      pivot,
      group: blade.group,
      solids: blade.solids,
      fills: blade.fills,
      inks: blade.inks,
      sketches: blade.sketches,
      outlines: blade.outlines,
      marks: [],
      glow,
      glowSize: 1.1,
      baseZ: 0,
      depth: 0,
      amount: 0,
    };
  }

  // Sticks: a dark recess, and a dished cap on a short shaft that tilts
  const sticks: Record<"left" | "right", THREE.Group> = {} as never;
  // Round each stick, an arc pointing where it's pushed, longer and brighter the
  // further it goes
  const gauges: Record<
    "left" | "right",
    { arc: THREE.Group; material: THREE.LineBasicMaterial }
  > = {} as never;
  for (const [side, button, sx] of [
    ["left", "leftStick", 240],
    ["right", "rightStick", 400],
  ] as const) {
    const z = frontZ(sx, 256);
    const well = kit.solid(
      new THREE.TorusGeometry(0.34, 0.05, 16, 64),
      "well",
      {
        roughness: 0.8,
        edges: false,
      },
    );
    well.group.position.set(toX(sx), toY(256), z);
    model.add(well.group);

    const tiltGroup = new THREE.Group();
    tiltGroup.position.set(toX(sx), toY(256), z - 0.03);
    model.add(tiltGroup);

    const shaft = new THREE.CylinderGeometry(0.11, 0.13, 0.2, 24);
    shaft.rotateX(Math.PI / 2);
    shaft.translate(0, 0, 0.1);
    // Cap: a rounded body with a flat top, its profile listed bottom-up so the faces
    // point outward, and a raised grip ring round the top
    const cap = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0, 0.15),
        new THREE.Vector2(0.22, 0.15),
        new THREE.Vector2(0.27, 0.18),
        new THREE.Vector2(0.285, 0.23),
        new THREE.Vector2(0.272, 0.272),
        new THREE.Vector2(0.24, 0.288),
        new THREE.Vector2(0, 0.288),
      ],
      48,
    );
    cap.rotateX(Math.PI / 2);
    ensureOutward(cap);
    const grip = new THREE.TorusGeometry(0.236, 0.03, 12, 48);
    grip.translate(0, 0, 0.29);
    // The top's centre ring, so the stick reads from any angle in the drawing
    const crown = new THREE.Group();
    const centre = kit.lines(crown, loop(circle(0.11, 0.292)), "detail");
    const part = pressable(
      button,
      [
        kit.solid(shaft, "stick", { roughness: 0.6, edges: false }),
        kit.solid(cap, "stick", { roughness: 0.6, edges: false }),
        kit.solid(grip, "stick", { roughness: 0.5, edges: false, hull: 0.012 }),
      ],
      0,
      0,
      0,
      { depth: 0.05, glowSize: 1, extra: crown, inks: [centre] },
    );
    // pressable() put it on the model; it belongs on the tilting group
    model.remove(part.group);
    tiltGroup.add(part.group);
    part.glow?.position.set(toX(sx), toY(256), z + 0.4);
    sticks[side] = tiltGroup;

    const material = track(
      new THREE.LineBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    const arc = new THREE.Group();
    for (const radius of [0.43, 0.45, 0.47])
      arc.add(
        new THREE.Line(
          track(
            new THREE.BufferGeometry().setFromPoints(
              Array.from({ length: 25 }, (_, i) => {
                const a = ((i / 24 - 0.5) * Math.PI) / 3.2;
                return new THREE.Vector3(
                  Math.cos(a) * radius,
                  Math.sin(a) * radius,
                  0,
                );
              }),
            ),
          ),
          material,
        ),
      );
    arc.position.set(toX(sx), toY(256), z + 0.02);
    model.add(arc);
    gauges[side] = { arc, material };
  }

  const anchor = (x: number, y: number, z: number, normal = FRONT): Anchor => ({
    position: new THREE.Vector3(toX(x), toY(y), z),
    normal,
  });
  const anchors: Record<CalloutId, Anchor> = {
    l2: anchor(152, 40, -0.24, ANYWHERE),
    l1: anchor(150, 74, 0.36, ANYWHERE),
    light: anchor(224, 128, frontZ(224, 128) + 0.04),
    dpad: anchor(108, 178, frontZ(108, 178) + 0.06),
    lstick: anchor(240, 256, frontZ(240, 256) + 0.28),
    r2: anchor(488, 40, -0.24, ANYWHERE),
    r1: anchor(490, 74, 0.36, ANYWHERE),
    pad: anchor(370, 124, frontZ(370, 124) + 0.02),
    face: anchor(538, 178, frontZ(538, 178) + 0.09),
    rstick: anchor(400, 256, frontZ(400, 256) + 0.28),
  };

  return {
    buttons,
    sticks,
    gauges,
    triggers,
    lightbars,
    lightGlows,
    anchors,
    /** Repaint the body's shells and core, and the grille, for this theme. */
    paint(palette: Palette) {
      paintBody(bodyCanvas, palette);
      bodyMap.needsUpdate = true;
      grilleMaterial.color.copy(tone.ink);
    },
  };
}

function paintBody(canvas: HTMLCanvasElement, palette: Palette) {
  const context = canvas.getContext("2d")!;
  const k = canvas.width / 640;
  const hex = (value: number) => `#${value.toString(16).padStart(6, "0")}`;
  const shells = [new Path2D(LEFT_SHELL), new Path2D(RIGHT_SHELL)];
  // The back (lower half): shells and core, with a fine texture of the four
  // PlayStation symbols over the grips
  context.setTransform(k, 0, 0, k, 0, 430 * k);
  context.fillStyle = hex(palette.core);
  context.fillRect(0, 0, 640, 430);
  context.fillStyle = hex(palette.shell);
  for (const shell of shells) context.fill(shell);
  context.save();
  context.clip(new Path2D(`${LEFT_SHELL} ${RIGHT_SHELL}`));
  context.beginPath();
  context.rect(0, 232, 640, 200);
  context.clip();
  context.strokeStyle = "rgba(255,255,255,0.1)";
  context.lineWidth = 0.6;
  for (let row = 0; row * 6.5 < 200; row++)
    for (let col = 0; col * 7 < 640; col++) {
      const x = col * 7 + (row % 2) * 3.5;
      const y = 234 + row * 6.5;
      const r = 1.5;
      context.beginPath();
      switch ((row + col * 3) % 4) {
        case 0: // triangle
          context.moveTo(x, y - r);
          context.lineTo(x + r, y + r * 0.8);
          context.lineTo(x - r, y + r * 0.8);
          context.closePath();
          break;
        case 1: // circle
          context.arc(x, y, r, 0, Math.PI * 2);
          break;
        case 2: // cross
          context.moveTo(x - r, y - r);
          context.lineTo(x + r, y + r);
          context.moveTo(x + r, y - r);
          context.lineTo(x - r, y + r);
          break;
        default: // square
          context.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7);
      }
      context.stroke();
    }
  context.restore();
  // The face (upper half)
  context.setTransform(k, 0, 0, k, 0, 0);
  context.fillStyle = hex(palette.core);
  context.fillRect(0, 0, 640, 430);
  context.fillStyle = hex(palette.shell);
  for (const shell of shells) context.fill(shell);
  // A fine parting line where shell meets core
  context.strokeStyle = "rgba(0,0,0,0.32)";
  context.lineWidth = 1.1;
  for (const shell of shells) context.stroke(shell);
  // Soft pods round the d-pad and face buttons
  context.strokeStyle = "rgba(0,0,0,0.1)";
  context.lineWidth = 1.6;
  for (const [x, y, r] of [
    [132, 178, 50],
    [508, 178, 54],
  ]) {
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.stroke();
  }
  // Speaker grille
  context.fillStyle = "rgba(0,0,0,0.65)";
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 7 - (row % 2); col++) {
      context.beginPath();
      context.arc(
        296 + (row % 2) * 4 + col * 8,
        198 + row * 7,
        1.6,
        0,
        Math.PI * 2,
      );
      context.fill();
    }
}

/* ── Geometry helpers ────────────────────────────────────────────────────── */

const svgLoader = new SVGLoader();
function shapesFrom(d: string) {
  const data = svgLoader.parse(
    `<svg xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`,
  );
  return data.paths.flatMap((path) => SVGLoader.createShapes(path));
}

/** A path's outline as points, in drawing coordinates. */
function outlineOf(d: string, divisions: number) {
  return dedupe(shapesFrom(d)[0].getPoints(divisions));
}

type Sample = { sd: number; gx: number; gy: number; cx: number; cy: number };

/**
 * Signed distance to a closed outline (positive inside), with the inward direction and
 * the nearest point on the edge.
 */
function fieldOf(points: THREE.Vector2[]) {
  const n = points.length;
  const xs = Float64Array.from(points, (p) => p.x);
  const ys = Float64Array.from(points, (p) => p.y);
  return (x: number, y: number): Sample => {
    let best = Infinity;
    let cx = 0;
    let cy = 0;
    let inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = xs[j];
      const ay = ys[j];
      const bx = xs[i];
      const by = ys[i];
      if (by > y !== ay > y && x < ((ax - bx) * (y - by)) / (ay - by) + bx)
        inside = !inside;
      const dx = bx - ax;
      const dy = by - ay;
      const t = Math.min(
        1,
        Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)),
      );
      const px = ax + t * dx;
      const py = ay + t * dy;
      const d = (x - px) ** 2 + (y - py) ** 2;
      if (d < best) {
        best = d;
        cx = px;
        cy = py;
      }
    }
    const dist = Math.sqrt(best);
    let gx = 0;
    let gy = 0;
    if (dist > 1e-6) {
      gx = ((x - cx) / dist) * (inside ? 1 : -1);
      gy = ((y - cy) / dist) * (inside ? 1 : -1);
    }
    return { sd: inside ? dist : -dist, gx, gy, cx, cy };
  };
}
type Field = ReturnType<typeof fieldOf>;

type Surface = (
  x: number,
  y: number,
  sd: number,
  gx: number,
  gy: number,
) => { z: number; nx: number; ny: number; nz: number };

/**
 * The body's front (+1) or back (−1): a quarter-round rising from the outline over EDGE
 * units, times a height that varies over the pad. Normals are worked out from the height
 * itself, so the shading stays smooth whatever the triangles look like.
 */
function bodySurface(
  side: 1 | -1,
  amp: (x: number, y: number) => number,
): Surface {
  return (x, y, sd, gx, gy) => {
    const u = Math.min(1, Math.max(0, sd) / EDGE);
    const p = Math.sqrt(Math.max(0, 1 - (1 - u) * (1 - u)));
    const F = amp(x, y);
    const Fx = (amp(x + 1, y) - amp(x - 1, y)) / 2;
    const Fy = (amp(x, y + 1) - amp(x, y - 1)) / 2;
    const k = (F * (1 - u)) / EDGE;
    // The slope (times p, which keeps it finite at the very edge), in model units
    const dx = (k * gx + p * p * Fx) / S;
    const dy = -(k * gy + p * p * Fy) / S;
    let nx = -dx;
    let ny = -dy;
    let nz = side * p;
    const length = Math.hypot(nx, ny, nz) || 1;
    nx /= length;
    ny /= length;
    nz /= length;
    return { z: ZC + side * p * F, nx, ny, nz };
  };
}

/**
 * Mesh the inside of an outline on a regular grid, snapping the points nearest the edge
 * onto it, then lift each face onto its surface.
 */
function gridGeometry(
  field: Field,
  outline: THREE.Vector2[],
  spacing: number,
  faces: Array<{ surface: Surface; flip: boolean; band?: 0 | 1 }>,
) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of outline) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  minX -= spacing;
  minY -= spacing;
  const cols = Math.ceil((maxX + spacing - minX) / spacing) + 1;
  const rows = Math.ceil((maxY + spacing - minY) / spacing) + 1;
  const samples: Array<(Sample & { x: number; y: number }) | null> = [];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const x = minX + i * spacing;
      const y = minY + j * spacing;
      const f = field(x, y);
      if (f.sd < -1.6 * spacing) samples.push(null);
      else if (f.sd < 0.35 * spacing)
        samples.push({ ...f, x: f.cx, y: f.cy, sd: 0 });
      else samples.push({ ...f, x, y });
    }

  // Which triangles of each cell are really inside the outline
  const keep = (a: number, b: number, c: number) => {
    const p = samples[a]!;
    const q = samples[b]!;
    const r = samples[c]!;
    const area = Math.abs(
      (q.x - p.x) * (r.y - p.y) - (r.x - p.x) * (q.y - p.y),
    );
    if (area < 0.05) return false;
    return field((p.x + q.x + r.x) / 3, (p.y + q.y + r.y) / 3).sd > -0.3;
  };
  const triangles: number[] = [];
  for (let j = 0; j < rows - 1; j++)
    for (let i = 0; i < cols - 1; i++) {
      const a = j * cols + i;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      if (!samples[a] || !samples[b] || !samples[c] || !samples[d]) continue;
      if (keep(a, c, b)) triangles.push(a, c, b);
      if (keep(b, c, d)) triangles.push(b, c, d);
    }

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  for (const face of faces) {
    const ids = new Int32Array(samples.length).fill(-1);
    samples.forEach((s, i) => {
      if (!s) return;
      const v = face.surface(s.x, s.y, s.sd, s.gx, s.gy);
      ids[i] = positions.length / 3;
      positions.push(toX(s.x), toY(s.y), v.z);
      normals.push(v.nx, v.ny, v.nz);
      // Faces with a band share one texture: the face in its top half, the back below
      uvs.push(
        s.x / 640,
        face.band === undefined
          ? 1 - s.y / 430
          : 1 - (s.y + face.band * 430) / 860,
      );
    });
    for (let t = 0; t < triangles.length; t += 3) {
      const a = ids[triangles[t]];
      const b = ids[triangles[t + 1]];
      const c = ids[triangles[t + 2]];
      if (face.flip) index.push(a, c, b);
      else index.push(a, b, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  return geometry;
}

/** The same shape, with its seams welded so the outline pushes out evenly. */
function hullGeometry(geometry: THREE.BufferGeometry) {
  const bare = new THREE.BufferGeometry();
  bare.setAttribute("position", geometry.attributes.position);
  if (geometry.index) bare.setIndex(geometry.index);
  const welded = mergeVertices(bare, 1e-4);
  welded.computeVertexNormals();
  bare.dispose();
  return welded;
}

/** Construction ribs across the surface: lines of constant x and of constant y. */
function ribs(
  field: Field,
  outline: THREE.Vector2[],
  side: 1 | -1,
  surface: (x: number, y: number, side: 1 | -1) => { z: number },
) {
  const xs = outline.map((p) => p.x);
  const ys = outline.map((p) => p.y);
  const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
  const [minY, maxY] = [Math.min(...ys), Math.max(...ys)];
  const points: THREE.Vector3[] = [];
  const run = (
    at: (t: number) => [number, number],
    from: number,
    to: number,
  ) => {
    let previous: THREE.Vector3 | null = null;
    for (let t = from; t <= to; t += 3) {
      const [x, y] = at(t);
      if (field(x, y).sd < 1.5) {
        previous = null;
        continue;
      }
      const point = new THREE.Vector3(
        toX(x),
        toY(y),
        surface(x, y, side).z + side * 0.006,
      );
      if (previous) points.push(previous, point);
      previous = point;
    }
  };
  for (let x = 96; x <= 544; x += 64) run((t) => [x, t], minY, maxY);
  for (let y = 125; y <= 385; y += 65) run((t) => [t, y], minX, maxX);
  return points;
}

/** An outline pulled in by a distance, skipping stretches where it would cross itself. */
function insetRing(outline: THREE.Vector2[], inset: number) {
  const ring = offsetOutline(outline, -inset);
  const keep = ring.map((p) =>
    outline.every((q) => q.distanceTo(p) > inset * 0.92),
  );
  const points: THREE.Vector2[] = [];
  ring.forEach((p, i) => {
    const next = (i + 1) % ring.length;
    if (keep[i] && keep[next]) points.push(p, ring[next]);
  });
  return points;
}

function pointsOf(geometry: THREE.BufferGeometry) {
  const position = geometry.attributes.position;
  return Array.from({ length: position.count }, (_, i) =>
    new THREE.Vector3().fromBufferAttribute(position, i),
  );
}

/** A closed loop of points as segment pairs. */
function loop(points: THREE.Vector3[]) {
  return points.flatMap((point, i) => [point, points[(i + 1) % points.length]]);
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Read a colour token off the page (e.g. the stage's paper) as a three.js colour. */
function cssColor(element: Element, name: string, fallback: string) {
  const value = getComputedStyle(element).getPropertyValue(name).trim();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context || !value) return new THREE.Color(fallback);
  context.fillStyle = fallback;
  context.fillStyle = value;
  context.fillRect(0, 0, 1, 1);
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
  return new THREE.Color().setRGB(
    r / 255,
    g / 255,
    b / 255,
    THREE.SRGBColorSpace,
  );
}

/** Reverse each triangle of a non-indexed geometry, so its faces point the other way. */
function flipWinding(geometry: THREE.BufferGeometry) {
  for (const attribute of Object.values(geometry.attributes)) {
    const { array, itemSize } = attribute as THREE.BufferAttribute;
    for (let start = 0; start < array.length; start += itemSize * 3)
      for (let k = 0; k < itemSize; k++) {
        const b = start + itemSize + k;
        const c = start + itemSize * 2 + k;
        [array[b], array[c]] = [array[c], array[b]];
      }
  }
}

/** Drop a closing point that repeats the first. */
function dedupe(points: THREE.Vector2[]) {
  const first = points[0];
  const last = points[points.length - 1];
  return points.length > 1 && first.distanceTo(last) < 1e-6
    ? points.slice(0, -1)
    : points;
}

/**
 * Push a closed outline outward by a distance (negative: inward), smoothing the
 * direction over a few neighbours so tight bends don't kink.
 */
function offsetOutline(points: THREE.Vector2[], distance: number) {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    area += a.x * b.y - b.x * a.y;
  }
  const sign = area > 0 ? 1 : -1;
  const n = points.length;
  return points.map((point, i) => {
    const prev = points[(i - 2 + n) % n];
    const next = points[(i + 2) % n];
    const tangent = next.clone().sub(prev).normalize();
    return point
      .clone()
      .add(
        new THREE.Vector2(tangent.y, -tangent.x).multiplyScalar(
          sign * distance,
        ),
      );
  });
}

/**
 * A bumper: a rounded bar swept along the shoulder's top edge, plus the groove line down
 * its outer face (as segment pairs).
 */
function bumperGeometry(mirror: boolean) {
  const flip = (x: number) => (mirror ? 640 - x : x);
  const curve = new THREE.CatmullRomCurve3(
    [
      [100, 116],
      [109, 95],
      [130, 80],
      [164, 73],
      [206, 74],
    ].map(([x, y]) => new THREE.Vector3(toX(flip(x)), toY(y), 0)),
  );
  // Across the bar: thickness out from the edge (x) by depth front to back (y)
  const section = new THREE.Shape();
  const [w, d, r] = [0.06, 0.17, 0.05];
  section.moveTo(-w + r, -d);
  section.lineTo(w - r, -d);
  section.absarc(w - r, -d + r, r, -Math.PI / 2, 0, false);
  section.lineTo(w, d - r);
  section.absarc(w - r, d - r, r, 0, Math.PI / 2, false);
  section.lineTo(-w + r, d);
  section.absarc(-w + r, d - r, r, Math.PI / 2, Math.PI, false);
  section.lineTo(-w, -d + r);
  section.absarc(-w + r, -d + r, r, Math.PI, Math.PI * 1.5, false);
  const z = ZC + 0.07;
  const geometry = new THREE.ExtrudeGeometry(section, {
    steps: 48,
    extrudePath: curve,
    bevelEnabled: false,
    curveSegments: 6,
  });
  geometry.translate(0, 0, z);
  ensureOutward(geometry);

  // The groove: along the bar's outer face, away from the shoulder
  const centre = new THREE.Vector2(toX(flip(165)), toY(150));
  const along = curve.getSpacedPoints(40).map((point, i, all) => {
    const prev = all[Math.max(0, i - 1)];
    const next = all[Math.min(all.length - 1, i + 1)];
    const normal = new THREE.Vector2(
      next.y - prev.y,
      prev.x - next.x,
    ).normalize();
    const away = new THREE.Vector2(point.x, point.y).sub(centre);
    if (normal.dot(away) < 0) normal.negate();
    return new THREE.Vector3(
      point.x + normal.x * (w + 0.003),
      point.y + normal.y * (w + 0.003),
      z,
    );
  });
  const groove = along
    .slice(2, -2)
    .flatMap((point, i, all) => (i ? [all[i - 1], point] : []));
  return { geometry, groove };
}

/** Where the finger ribs sit on the trigger's face: (height, depth) in its profile. */
const TRIGGER_RIBS: Array<[number, number]> = [
  [0.16, 0.135],
  [0.24, 0.127],
  [0.32, 0.127],
];
/** How far the blade's edges come forward, so the face cups the finger. */
const cup = (x: number) => 0.07 * (x / 0.3) ** 2;

function triggerRib(y: number, z: number) {
  const curve = new THREE.CatmullRomCurve3(
    [-0.25, -0.12, 0, 0.12, 0.25].map(
      (x) => new THREE.Vector3(x, y, z + cup(x) + 0.008),
    ),
  );
  return new THREE.TubeGeometry(curve, 16, 0.013, 8, false);
}

/**
 * A trigger paddle seen from the side, extruded across its width. The hinge is at the
 * origin; the paddle rises from the shoulder with a cupped finger face, thinning as it
 * curls back into a rounded tip.
 */
function triggerGeometry() {
  const profile = new THREE.Shape();
  profile.moveTo(0.13, -0.05);
  // Finger face, up to the tip
  profile.splineThru([
    new THREE.Vector2(0.11, 0.12),
    new THREE.Vector2(0.095, 0.27),
    new THREE.Vector2(0.1, 0.39),
    new THREE.Vector2(0.05, 0.48),
    new THREE.Vector2(-0.04, 0.5),
  ]);
  // Back face, down to the hinge
  profile.splineThru([
    new THREE.Vector2(-0.06, 0.44),
    new THREE.Vector2(-0.04, 0.3),
    new THREE.Vector2(-0.06, 0.15),
    new THREE.Vector2(-0.09, 0.02),
    new THREE.Vector2(-0.06, -0.05),
  ]);
  profile.closePath();
  const width = 0.6;
  const geometry = new THREE.ExtrudeGeometry(profile, {
    depth: width - 0.08,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 5,
    curveSegments: 24,
  });
  geometry.translate(0, 0, -(width - 0.08) / 2);
  // Profile x runs front-to-back (world z); the extrusion runs across (world x)
  geometry.rotateY(-Math.PI / 2);
  // Cupped across its width, and narrowing as it curls back to the tip
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const reach = Math.hypot(position.getY(i), Math.min(0, position.getZ(i)));
    position.setX(i, x * (1 - 0.32 * smoothstep(0.2, 0.55, reach)));
    position.setZ(i, position.getZ(i) + cup(x));
  }
  return ensureOutward(smoothed(geometry));
}

/** Weld a geometry's seams and give it smooth normals. */
function smoothed(geometry: THREE.BufferGeometry) {
  geometry.deleteAttribute("normal");
  geometry.deleteAttribute("uv");
  const welded = mergeVertices(geometry, 1e-4);
  geometry.dispose();
  welded.computeVertexNormals();
  return welded;
}

/**
 * Make sure a closed shape's faces point outward (swept and turned shapes can come out
 * inside-out, which shows as a solid fill instead of an outline in the drawing).
 */
function ensureOutward(geometry: THREE.BufferGeometry) {
  const position = geometry.attributes.position;
  const index = geometry.index;
  const count = index ? index.count : position.count;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const at = (target: THREE.Vector3, i: number) =>
    target.fromBufferAttribute(position, index ? index.getX(i) : i);
  let volume = 0;
  for (let i = 0; i + 2 < count; i += 3) {
    at(a, i);
    at(b, i + 1);
    at(c, i + 2);
    volume += a.dot(b.cross(c));
  }
  if (volume >= 0) return geometry;
  if (index) {
    const array = index.array;
    for (let i = 0; i + 2 < array.length; i += 3)
      [array[i + 1], array[i + 2]] = [array[i + 2], array[i + 1]];
    index.needsUpdate = true;
  } else flipWinding(geometry);
  geometry.computeVertexNormals();
  return geometry;
}

function makeGlowTexture() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d")!;
  const gradient = context.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2,
  );
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.3, "rgba(255,255,255,0.45)");
  gradient.addColorStop(0.65, "rgba(255,255,255,0.08)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
