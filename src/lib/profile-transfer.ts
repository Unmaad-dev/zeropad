import { validateProfile } from "./profile";
import type { Profile } from "./types";
const maxBytes = 65_536;
export function serializeProfile(profile: Profile): string {
  const error = validateProfile(profile);
  if (error) throw new Error(error);
  return JSON.stringify(
    { format: "zeropad.profile", schemaVersion: 1, profile },
    null,
    2,
  );
}
export function parseProfile(text: string): Profile {
  if (new TextEncoder().encode(text).length > maxBytes)
    throw new Error("Profile files must be 64 KiB or smaller.");
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch {
    throw new Error("This is not a valid ZeroPad profile file.");
  }
  if (!doc || typeof doc !== "object" || Array.isArray(doc))
    throw new Error("Invalid profile file.");
  const document = doc as Record<string, unknown>;
  if (document.format !== "zeropad.profile" || document.schemaVersion !== 1)
    throw new Error(
      "Unsupported profile format or version. Original file preserved.",
    );
  if (
    Object.keys(document).some(
      (key) => !["format", "schemaVersion", "profile"].includes(key),
    )
  )
    throw new Error("Unknown profile file fields.");
  const value = document.profile;
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid profile data.");
  const p = value as Record<string, unknown>;
  const fields = [
    "id",
    "name",
    "description",
    "leftDeadzone",
    "rightDeadzone",
    "swapSticks",
    "invertLeftY",
    "invertRightY",
    "mappings",
  ];
  if (
    Object.keys(p).some((key) => !fields.includes(key)) ||
    ["id", "name", "description"].some((key) => typeof p[key] !== "string") ||
    ["leftDeadzone", "rightDeadzone"].some(
      (key) => typeof p[key] !== "number",
    ) ||
    ["swapSticks", "invertLeftY", "invertRightY"].some(
      (key) => typeof p[key] !== "boolean",
    ) ||
    !p.mappings ||
    typeof p.mappings !== "object" ||
    Array.isArray(p.mappings)
  )
    throw new Error("Invalid profile data.");
  const profile = p as Profile;
  const error = validateProfile(profile);
  if (error) throw new Error(error);
  return structuredClone(profile);
}
export async function readProfileFile(file: File): Promise<Profile> {
  if (file.size > maxBytes)
    throw new Error("Profile files must be 64 KiB or smaller.");
  return parseProfile(await file.text());
}
