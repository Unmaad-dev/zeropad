use crate::{Button, InputState, Stick};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, ts_rs::TS)]
#[ts(export)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Profile {
    pub id: String,
    pub name: String,
    pub description: String,
    pub left_deadzone: f32,
    pub right_deadzone: f32,
    pub swap_sticks: bool,
    pub invert_left_y: bool,
    pub invert_right_y: bool,
    pub mappings: BTreeMap<Button, Button>,
}
impl Default for Profile {
    fn default() -> Self {
        Self {
            id: "default".into(),
            name: "Everyday".into(),
            description: "A clean starting point for any controller.".into(),
            left_deadzone: 0.08,
            right_deadzone: 0.08,
            swap_sticks: false,
            invert_left_y: false,
            invert_right_y: false,
            mappings: BTreeMap::new(),
        }
    }
}
impl Profile {
    pub fn validate(&self) -> Result<(), String> {
        if self.id.is_empty()
            || self.id.len() > 64
            || !self
                .id
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || c == b'-')
        {
            return Err("Profile ID must contain 1–64 letters, digits, or hyphens.".into());
        }
        if self.name.trim().is_empty() || self.name.chars().count() > 48 {
            return Err("Use a profile name between 1 and 48 characters.".into());
        }
        if self.description.chars().count() > 240 {
            return Err("Description must be 240 characters or fewer.".into());
        }
        for value in [self.left_deadzone, self.right_deadzone] {
            if !value.is_finite() || !(0.0..=0.5).contains(&value) {
                return Err("Stick deadzones must be between 0% and 50%.".into());
            }
        }
        Ok(())
    }
    pub fn apply(&self, input: &InputState) -> InputState {
        let mut output = input.clone();
        output.left_stick = radial_deadzone(input.left_stick, self.left_deadzone);
        output.right_stick = radial_deadzone(input.right_stick, self.right_deadzone);
        if self.invert_left_y {
            output.left_stick.y *= -1.0;
        }
        if self.invert_right_y {
            output.right_stick.y *= -1.0;
        }
        if self.swap_sticks {
            std::mem::swap(&mut output.left_stick, &mut output.right_stick);
        }
        output.buttons = input
            .buttons
            .iter()
            .map(|button| *self.mappings.get(button).unwrap_or(button))
            .collect();
        output.buttons.sort();
        output.buttons.dedup();
        output
    }
}
pub fn radial_deadzone(stick: Stick, deadzone: f32) -> Stick {
    let length = stick.x.hypot(stick.y);
    if !length.is_finite() || length <= deadzone || length == 0.0 {
        return Stick::default();
    }
    let scale = ((length.min(1.0) - deadzone) / (1.0 - deadzone)) / length;
    Stick {
        x: stick.x * scale,
        y: stick.y * scale,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn radial_deadzone_preserves_direction_and_rescales() {
        assert_eq!(
            radial_deadzone(Stick { x: 0.04, y: 0.03 }, 0.08),
            Stick::default()
        );
        let value = radial_deadzone(Stick { x: 0.6, y: 0.8 }, 0.1);
        assert!((value.x - 0.6).abs() < 0.0001 && (value.y - 0.8).abs() < 0.0001);
        let diagonal = radial_deadzone(Stick { x: 1.0, y: 1.0 }, 0.1);
        assert!((diagonal.x.hypot(diagonal.y) - 1.0).abs() < 0.0001);
    }
    #[test]
    fn remaps_are_simultaneous_not_chained() {
        let mut profile = Profile::default();
        profile.mappings.insert(Button::South, Button::East);
        profile.mappings.insert(Button::East, Button::South);
        let state = InputState {
            buttons: vec![Button::South],
            ..Default::default()
        };
        assert_eq!(profile.apply(&state).buttons, vec![Button::East]);
    }
    #[test]
    fn invalid_profiles_never_enter_pipeline() {
        let mut profile = Profile {
            left_deadzone: f32::NAN,
            ..Profile::default()
        };
        assert!(profile.validate().is_err());
        profile.left_deadzone = 0.1;
        profile.id = "../escape".into();
        assert!(profile.validate().is_err());
    }
    #[test]
    fn inversion_precedes_stick_swap() {
        let profile = Profile {
            left_deadzone: 0.0,
            right_deadzone: 0.0,
            invert_left_y: true,
            swap_sticks: true,
            ..Profile::default()
        };
        let output = profile.apply(&InputState {
            left_stick: Stick { x: 0.0, y: 1.0 },
            ..Default::default()
        });
        assert_eq!(output.right_stick.y, -1.0);
    }
}
