use crate::{Button, ChargingStatus, Family, FeedbackReport, InputState, Stick, Transport};

pub trait InputAdapter: Send {
    fn name(&self) -> &'static str;
    fn decode(&self, report: &[u8]) -> Result<InputState, &'static str>;
    fn feedback_supported(&self) -> bool {
        false
    }
    fn encode_feedback(
        &self,
        _transport: Transport,
        _feedback: FeedbackReport,
        _sequence: u8,
    ) -> Result<Vec<u8>, &'static str> {
        Err("Controller feedback is unsupported.")
    }
    fn telemetry_feature(&self) -> Option<Vec<u8>> {
        None
    }
}
pub fn identify(vendor: u16, product: u16) -> Family {
    match (vendor, product) {
        (0x054c, 0x0ce6 | 0x0df2) => Family::DualSense,
        (0x054c, 0x05c4 | 0x09cc) => Family::DualShock4,
        (0x045e, _) => Family::Xbox,
        (0x057e, _) => Family::Nintendo,
        _ => Family::Generic,
    }
}

pub fn adapter_for(family: Family) -> Option<Box<dyn InputAdapter>> {
    match family {
        Family::DualSense => Some(Box::new(PlayStationAdapter { dualsense: true })),
        Family::DualShock4 => Some(Box::new(PlayStationAdapter { dualsense: false })),
        _ => None,
    }
}

struct PlayStationAdapter {
    dualsense: bool,
}

fn axis(value: u8) -> f32 {
    // Both central byte values are neutral, and both endpoints remain reachable.
    if value < 128 {
        (value as f32 - 127.0) / 127.0
    } else {
        (value as f32 - 128.0) / 127.0
    }
}

fn buttons(first: u8, second: u8, third: u8, dualsense: bool) -> Vec<Button> {
    let mut result = Vec::new();
    for (mask, button) in [
        (0x10, Button::West),
        (0x20, Button::South),
        (0x40, Button::East),
        (0x80, Button::North),
    ] {
        if first & mask != 0 {
            result.push(button);
        }
    }
    for (mask, button) in [
        (1, Button::LeftBumper),
        (2, Button::RightBumper),
        (0x10, Button::Select),
        (0x20, Button::Start),
        (0x40, Button::LeftStick),
        (0x80, Button::RightStick),
    ] {
        if second & mask != 0 {
            result.push(button);
        }
    }
    if third & 1 != 0 {
        result.push(Button::Guide);
    }
    if third & 2 != 0 {
        result.push(Button::Touchpad);
    }
    if dualsense && third & 4 != 0 {
        result.push(Button::Mute);
    }
    let hat = first & 0x0f;
    if matches!(hat, 0 | 1 | 7) {
        result.push(Button::DpadUp);
    }
    if matches!(hat, 1..=3) {
        result.push(Button::DpadRight);
    }
    if matches!(hat, 3..=5) {
        result.push(Button::DpadDown);
    }
    if matches!(hat, 5..=7) {
        result.push(Button::DpadLeft);
    }
    result.sort();
    result
}

/// Independently implemented report decoder. Protocol references are in THIRD_PARTY.md.
impl InputAdapter for PlayStationAdapter {
    fn name(&self) -> &'static str {
        if self.dualsense {
            "DualSense HID"
        } else {
            "DualShock 4 HID"
        }
    }
    fn feedback_supported(&self) -> bool {
        true
    }
    fn encode_feedback(
        &self,
        transport: Transport,
        feedback: FeedbackReport,
        sequence: u8,
    ) -> Result<Vec<u8>, &'static str> {
        crate::feedback::sony_report(
            if self.dualsense {
                Family::DualSense
            } else {
                Family::DualShock4
            },
            transport,
            feedback,
            sequence,
        )
    }
    fn telemetry_feature(&self) -> Option<Vec<u8>> {
        // Sony feature reads enable full Bluetooth telemetry without motor/LED changes.
        let mut report = vec![0; if self.dualsense { 20 } else { 37 }];
        report[0] = if self.dualsense { 0x09 } else { 0x02 };
        Some(report)
    }
    fn decode(&self, report: &[u8]) -> Result<InputState, &'static str> {
        let id = *report.first().ok_or("Empty input report")?;
        let (offset, extended, _bluetooth) = if self.dualsense {
            match (id, report.len()) {
                (0x31, 78) => {
                    verify_bluetooth_crc(report)?;
                    (2, true, true)
                }
                (0x01, 64) => (1, true, false),
                (0x01, 10 | 78) => (1, false, true),
                _ => return Err("Unsupported DualSense report"),
            }
        } else {
            match (id, report.len()) {
                (0x01, 64) => (1, false, false),
                (0x01, 10 | 78) => (1, false, true),
                (0x11..=0x19, 78) => {
                    verify_bluetooth_crc(report)?;
                    (3, false, true)
                }
                _ => return Err("Unsupported DualShock 4 report"),
            }
        };
        let data = report.get(offset..).ok_or("Truncated report")?;
        if data.len() < 9 {
            return Err("Truncated input state");
        }
        let (button_offset, trigger_offset) = if extended { (7, 4) } else { (4, 7) };
        let mut state = InputState {
            left_stick: Stick {
                x: axis(data[0]),
                y: -axis(data[1]),
            },
            right_stick: Stick {
                x: axis(data[2]),
                y: -axis(data[3]),
            },
            left_trigger: data[trigger_offset] as f32 / 255.0,
            right_trigger: data[trigger_offset + 1] as f32 / 255.0,
            buttons: buttons(
                data[button_offset],
                data[button_offset + 1],
                data[button_offset + 2],
                self.dualsense,
            ),
            battery_percent: None,
            charging_status: ChargingStatus::Unknown,
        };
        if extended {
            if let Some(&battery) = data.get(52) {
                let level = battery & 15;
                state.charging_status = match battery >> 4 {
                    0 => ChargingStatus::Discharging,
                    1 => ChargingStatus::Charging,
                    2 => ChargingStatus::Full,
                    10 | 11 => ChargingStatus::NotCharging,
                    _ => ChargingStatus::Unknown,
                };
                state.battery_percent = match state.charging_status {
                    ChargingStatus::Full => Some(100),
                    ChargingStatus::Discharging | ChargingStatus::Charging if level <= 10 => {
                        Some((u16::from(level) * 10 + 5).min(100) as u8)
                    }
                    _ => None,
                };
            }
        } else if !self.dualsense
            && (id != 1 || report.len() == 64)
            && let Some(&battery) = data.get(29)
        {
            let level = battery & 15;
            let cable = battery & 0x10 != 0;
            state.charging_status = if cable {
                match level {
                    0..=10 => ChargingStatus::Charging,
                    11 => ChargingStatus::Full,
                    _ => ChargingStatus::Unknown,
                }
            } else if level <= 10 {
                ChargingStatus::Discharging
            } else {
                ChargingStatus::Unknown
            };
            state.battery_percent = match state.charging_status {
                ChargingStatus::Full => Some(100),
                ChargingStatus::Charging | ChargingStatus::Discharging => {
                    Some((u16::from(level) * 10 + 5).min(100) as u8)
                }
                _ => None,
            };
        }
        Ok(state)
    }
}

fn verify_bluetooth_crc(report: &[u8]) -> Result<(), &'static str> {
    let split = report
        .len()
        .checked_sub(4)
        .ok_or("Truncated Bluetooth report")?;
    let expected = u32::from_le_bytes(report[split..].try_into().map_err(|_| "Invalid CRC")?);
    let checksum = crate::feedback::crc32(0xa1, &report[..split]);
    if checksum == expected {
        Ok(())
    } else {
        Err("Bluetooth input checksum failed")
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn usb_dualsense_positions_triggers_and_buttons() {
        let mut bytes = [0u8; 64];
        bytes[0] = 1;
        bytes[1..5].copy_from_slice(&[128, 128, 255, 0]);
        bytes[5] = 255;
        bytes[8] = 0x21;
        bytes[9] = 0x10;
        bytes[53] = 7;
        let decoded = adapter_for(Family::DualSense)
            .unwrap()
            .decode(&bytes)
            .unwrap();
        assert_eq!(decoded.left_stick, Stick::default());
        assert_eq!(decoded.right_stick, Stick { x: 1.0, y: 1.0 });
        assert_eq!(decoded.left_trigger, 1.0);
        assert!(decoded.buttons.contains(&Button::South));
        assert!(decoded.buttons.contains(&Button::DpadUp));
        assert!(decoded.buttons.contains(&Button::DpadRight));
        assert!(decoded.buttons.contains(&Button::Select));
        assert_eq!(decoded.battery_percent, Some(75));
    }
    #[test]
    fn bluetooth_simple_uses_different_layout() {
        let bytes = [1, 128, 128, 128, 128, 0x48, 0, 0, 0, 255];
        let state = adapter_for(Family::DualSense)
            .unwrap()
            .decode(&bytes)
            .unwrap();
        assert_eq!(state.buttons, vec![Button::East]);
        assert_eq!(state.right_trigger, 1.0);
        assert_eq!(state.battery_percent, None);
    }
    #[test]
    fn unknown_truncated_and_bad_crc_are_rejected() {
        for family in [Family::DualSense, Family::DualShock4] {
            let adapter = adapter_for(family).unwrap();
            for report in [vec![], vec![1; 4], vec![0xff; 64], vec![0x31; 78]] {
                assert!(adapter.decode(&report).is_err());
            }
        }
    }
    #[test]
    fn ds4_usb_decodes_without_dualsense_layout() {
        let mut report = [0u8; 64];
        report[0] = 1;
        report[1..5].fill(127);
        report[5] = 0x88;
        report[8] = 255;
        let state = adapter_for(Family::DualShock4)
            .unwrap()
            .decode(&report)
            .unwrap();
        assert_eq!(state.buttons, vec![Button::North]);
        assert_eq!(state.left_trigger, 1.0);
    }
    #[test]
    fn unknown_sony_models_are_not_guessed() {
        assert_eq!(identify(0x054c, 0xffff), Family::Generic);
        assert!(adapter_for(Family::Nintendo).is_none());
    }
    #[test]
    fn battery_states_cover_charge_full_errors_and_ds4_cable_on_bluetooth() {
        let ds5 = adapter_for(Family::DualSense).unwrap();
        for (byte, percent, status) in [
            (0x07, Some(75), ChargingStatus::Discharging),
            (0x17, Some(75), ChargingStatus::Charging),
            (0x20, Some(100), ChargingStatus::Full),
            (0xa7, None, ChargingStatus::NotCharging),
            (0xf7, None, ChargingStatus::Unknown),
            (0x1f, None, ChargingStatus::Charging),
        ] {
            let mut report = [0; 64];
            report[0] = 1;
            report[53] = byte;
            let state = ds5.decode(&report).unwrap();
            assert_eq!(
                (state.battery_percent, state.charging_status),
                (percent, status)
            );
        }
        let ds4 = adapter_for(Family::DualShock4).unwrap();
        for (byte, percent, status) in [
            (0x07, Some(75), ChargingStatus::Discharging),
            (0x17, Some(75), ChargingStatus::Charging),
            (0x1a, Some(100), ChargingStatus::Charging),
            (0x1b, Some(100), ChargingStatus::Full),
            (0x1f, None, ChargingStatus::Unknown),
        ] {
            let mut report = [0; 78];
            report[0] = 0x11;
            report[32] = byte;
            let crc = crate::feedback::crc32(0xa1, &report[..74]);
            report[74..].copy_from_slice(&crc.to_le_bytes());
            let state = ds4.decode(&report).unwrap();
            assert_eq!(
                (state.battery_percent, state.charging_status),
                (percent, status)
            );
            report[32] ^= 1;
            assert!(ds4.decode(&report).is_err());
        }
    }
}
