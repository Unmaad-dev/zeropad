# Profiles and controls

A profile changes the layout sent to the virtual Xbox controller. It does not change the physical controller's own native output to a game.

1. Open **Profiles** and create a profile.
2. Give it a recognizable name, such as “Kakarot” or “Precision”.
3. Remap buttons, adjust deadzones, swap sticks, or invert axes.
4. Save and choose **Use**. Turn Xbox controller mode on for the game to receive that layout.

The default layout is **Everyday**. Button labels use position: South means Cross/A, East means Circle/B, West means Square/X, and North means Triangle/Y.

Increase a deadzone just enough to stop stick drift. Large deadzones reduce fine control. Use the live input monitor to compare raw movement and your mapped result.

Profiles are stored locally and survive app updates. The active profile is selected for the current session; automatic per-game switching and per-controller assignment are planned.

Lightbar and rumble settings belong to the current controller connection; they are separate from mapping profiles and reset after reconnect or restart. [Feedback settings](Lights-and-vibration).

[Back to help](Home) · [Fix a game that ignores mappings](Troubleshooting)

## Back up or share a profile (0.2.4 development)

This feature is not in the public 0.2.3 installer yet.

- Choose **Export** on a saved profile to save one layout as a JSON file.
- Choose **Import profile** and select that file. Review the new draft, rename it
  if needed, then **Save profile**. Cancel leaves your saved layouts untouched.
- Import makes a copy with a new ID. It does not replace Everyday or another
  layout, select the profile, or start Xbox mode. Choose **Use** separately.
- Files include mappings and deadzones; lights, rumble, device identifiers and
  per-game settings are not included. Malformed, oversized (over 64 KiB), unknown
  field and future-version files are rejected without changing the original.
