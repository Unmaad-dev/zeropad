import { invoke, isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { serializeProfile } from "./profile-transfer";
import { applyProfile, validateProfile } from "./profile";
import {
  defaultProfile,
  type Profile,
  type FeedbackSettings,
  type Snapshot,
  type DeviceSnapshot,
} from "./types";
export const desktop = isTauri();
let previewEnabled = false;
let activeProfileId = "default";
const storageKey = "zeropad.preview.profiles.v1";
function readProfiles(): Profile[] {
  const stored = localStorage.getItem(storageKey);
  if (!stored) return [structuredClone(defaultProfile)];
  const data: unknown = JSON.parse(stored);
  if (
    !Array.isArray(data) ||
    data.length < 1 ||
    data.length > 100 ||
    !data.some((p) => p.id === "default")
  )
    throw new Error("Preview profile storage is invalid.");
  for (const item of data) {
    if (
      !item ||
      typeof item !== "object" ||
      typeof item.name !== "string" ||
      typeof item.description !== "string" ||
      typeof item.mappings !== "object" ||
      item.mappings === null ||
      typeof item.swapSticks !== "boolean" ||
      typeof item.invertLeftY !== "boolean" ||
      typeof item.invertRightY !== "boolean"
    )
      throw new Error("Preview profile storage is invalid.");
    const error = validateProfile(item as Profile);
    if (error) throw new Error(error);
  }
  if (new Set(data.map((p) => p.id)).size !== data.length)
    throw new Error("Preview profiles have duplicate IDs.");
  return data as Profile[];
}
const sample: DeviceSnapshot = {
  descriptor: {
    id: "sample-dualsense",
    name: "DualSense Wireless Controller",
    family: "dualSense",
    transport: "bluetooth",
    vendorId: 0x054c,
    productId: 0x0ce6,
    inputSupported: true,
    feedbackSupported: true,
    lightbarSupported: true,
    adapter: "Sample input",
  },
  state: {
    leftStick: { x: 0.24, y: -0.13 },
    rightStick: { x: 0, y: 0 },
    leftTrigger: 0.35,
    rightTrigger: 0,
    buttons: ["south"],
    batteryPercent: 75,
    chargingStatus: "discharging",
  },
  mappedState: null,
  reportsPerSecond: 0,
  lastError: null,
  feedback: {
    lightbar: null,
    brightness: 100,
    rumbleEnabled: true,
    rumbleStrength: 100,
  },
  feedbackError: null,
  rumbleActive: false,
};
export async function getSnapshot(): Promise<Snapshot> {
  if (desktop)
    return {
      ...(await invoke<Omit<Snapshot, "mode">>("get_snapshot")),
      mode: "desktop",
    };
  const profiles = readProfiles();
  const profile = profiles.find((p) => p.id === activeProfileId) ?? profiles[0];
  activeProfileId = profile.id;
  const device = structuredClone(sample);
  device.mappedState = applyProfile(device.state!, profile);
  return {
    devices: previewEnabled ? [device] : [],
    outputAvailable: false,
    outputDetail: "Hardware input and Xbox output run in the desktop app.",
    inputBackendDetail:
      "Xbox-compatible input runs through Windows GameInput in the desktop app.",
    outputDeviceId: null,
    activeProfileId,
    profiles,
    engineError: null,
    scanning: false,
    mode: "preview",
  };
}
export function setPreview(enabled: boolean) {
  previewEnabled = enabled;
}
export async function refreshDevices() {
  if (desktop) await invoke("refresh_devices");
}
export async function saveProfile(profile: Profile): Promise<Profile[]> {
  const error = validateProfile(profile);
  if (error) throw new Error(error);
  if (desktop) return invoke("save_profile", { profile });
  const profiles = readProfiles();
  const index = profiles.findIndex((p) => p.id === profile.id);
  if (index >= 0) profiles[index] = profile;
  else {
    if (profiles.length >= 100)
      throw new Error("Maximum of 100 profiles reached.");
    profiles.push(profile);
  }
  localStorage.setItem(storageKey, JSON.stringify(profiles));
  return profiles;
}
export async function deleteProfile(profileId: string) {
  if (desktop) return invoke<Profile[]>("delete_profile", { profileId });
  if (profileId === "default" || profileId === activeProfileId)
    throw new Error("Select another profile before deleting this one.");
  const profiles = readProfiles().filter((p) => p.id !== profileId);
  localStorage.setItem(storageKey, JSON.stringify(profiles));
  return profiles;
}
export async function activateProfile(profileId: string) {
  if (desktop) await invoke("set_active_profile", { profileId });
  else {
    if (!readProfiles().some((p) => p.id === profileId))
      throw new Error("Profile no longer exists.");
    activeProfileId = profileId;
  }
}
export async function startOutput(deviceId: string, profileId: string) {
  if (!desktop)
    throw new Error("Xbox output is available in the Windows desktop app.");
  await invoke("start_output", { deviceId, profileId });
}
export async function stopOutput() {
  if (desktop) await invoke("stop_output");
}
export async function openLink(url: string) {
  if (desktop) await openUrl(url);
  else window.open(url, "_blank", "noopener,noreferrer");
}

export async function configureFeedback(
  deviceId: string,
  settings: FeedbackSettings,
) {
  if (!desktop)
    throw new Error("Controller feedback is available in the desktop app.");
  await invoke("configure_feedback", { deviceId, settings });
}
export async function testRumble(deviceId: string) {
  if (!desktop)
    throw new Error("Controller feedback is available in the desktop app.");
  await invoke("test_rumble", { deviceId });
}
export async function stopRumble(deviceId: string) {
  if (!desktop)
    throw new Error("Controller feedback is available in the desktop app.");
  await invoke("stop_rumble", { deviceId });
}

export async function importProfile(): Promise<Profile | null> {
  if (!desktop)
    throw new Error("Choose a profile file in the browser preview.");
  return invoke("import_profile");
}
export async function exportProfile(profile: Profile): Promise<boolean> {
  if (desktop) return invoke("export_profile", { profile });
  const url = URL.createObjectURL(
    new Blob([serializeProfile(profile)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "zeropad-" + profile.id + ".json";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
