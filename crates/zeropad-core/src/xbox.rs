//! Normalized Xbox-compatible readings from Windows GameInput.
//! Hardware discovery and native I/O stay in the desktop input provider.
use crate::{Button, ChargingStatus, InputState, Stick};

#[derive(Clone, Copy, Debug, Default)]
pub struct XboxReading {
    pub buttons: u32,
    pub left_trigger: f32,
    pub right_trigger: f32,
    pub left_x: f32,
    pub left_y: f32,
    pub right_x: f32,
    pub right_y: f32,
    pub battery_percent: Option<u8>,
    pub charging_status: ChargingStatus,
}
pub fn decode_xbox(reading: XboxReading) -> Result<InputState, &'static str> {
    if [
        reading.left_x,
        reading.left_y,
        reading.right_x,
        reading.right_y,
    ]
    .iter()
    .any(|v| !v.is_finite() || !(-1.0..=1.0).contains(v))
        || [reading.left_trigger, reading.right_trigger]
            .iter()
            .any(|v| !v.is_finite() || !(0.0..=1.0).contains(v))
        || reading.battery_percent.is_some_and(|v| v > 100)
    {
        return Err("Invalid Xbox-compatible input reading");
    }
    let mut buttons = Vec::new();
    // GameInputGamepadButtons, independent of XInput's native bit positions.
    for (mask, button) in [
        (0x0001, Button::Start),
        (0x0002, Button::Select),
        (0x0004, Button::South),
        (0x0008, Button::East),
        (0x0010, Button::West),
        (0x0020, Button::North),
        (0x0040, Button::DpadUp),
        (0x0080, Button::DpadDown),
        (0x0100, Button::DpadLeft),
        (0x0200, Button::DpadRight),
        (0x0400, Button::LeftBumper),
        (0x0800, Button::RightBumper),
        (0x1000, Button::LeftStick),
        (0x2000, Button::RightStick),
    ] {
        if reading.buttons & mask != 0 {
            buttons.push(button);
        }
    }
    buttons.sort();
    Ok(InputState {
        left_stick: Stick {
            x: reading.left_x,
            y: reading.left_y,
        },
        right_stick: Stick {
            x: reading.right_x,
            y: reading.right_y,
        },
        left_trigger: reading.left_trigger,
        right_trigger: reading.right_trigger,
        buttons,
        battery_percent: reading.battery_percent,
        charging_status: reading.charging_status,
    })
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn simultaneous_triggers_axes_and_diagonal_buttons_are_independent() {
        let state = decode_xbox(XboxReading {
            buttons: 0x0004 | 0x0040 | 0x0200 | 0x1000,
            left_x: -1.0,
            left_y: 1.0,
            right_x: 0.25,
            right_y: -0.25,
            left_trigger: 1.0,
            right_trigger: 0.75,
            battery_percent: Some(60),
            charging_status: ChargingStatus::Discharging,
        })
        .unwrap();
        assert_eq!(state.left_stick, Stick { x: -1.0, y: 1.0 });
        assert_eq!((state.left_trigger, state.right_trigger), (1.0, 0.75));
        assert_eq!(
            state.buttons,
            vec![
                Button::South,
                Button::LeftStick,
                Button::DpadUp,
                Button::DpadRight
            ]
        );
        assert_eq!(state.battery_percent, Some(60));
    }
    #[test]
    fn idle_is_neutral_and_reserved_bits_are_not_invented_controls() {
        assert_eq!(
            decode_xbox(XboxReading::default()).unwrap(),
            InputState::default()
        );
        let state = decode_xbox(XboxReading {
            buttons: 0xffffc000,
            ..Default::default()
        })
        .unwrap();
        assert!(state.buttons.is_empty());
    }
    #[test]
    fn nonfinite_and_out_of_range_readings_cannot_reach_output() {
        for value in [f32::NAN, f32::INFINITY, -1.1, 1.1] {
            assert!(
                decode_xbox(XboxReading {
                    left_x: value,
                    ..Default::default()
                })
                .is_err()
            );
        }
        for value in [f32::NAN, -0.01, 1.01] {
            assert!(
                decode_xbox(XboxReading {
                    right_trigger: value,
                    ..Default::default()
                })
                .is_err()
            );
        }
        assert!(
            decode_xbox(XboxReading {
                battery_percent: Some(101),
                ..Default::default()
            })
            .is_err()
        );
    }
}
