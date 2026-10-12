use crate::{Family, Transport};
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Default, Deserialize, Serialize, PartialEq, Eq, ts_rs::TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub enum ChargingStatus {
    Discharging,
    Charging,
    Full,
    NotCharging,
    #[default]
    Unknown,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, ts_rs::TS)]
#[ts(export)]
#[serde(deny_unknown_fields)]
pub struct Rgb {
    pub red: u8,
    pub green: u8,
    pub blue: u8,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, ts_rs::TS)]
#[ts(export)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct FeedbackSettings {
    /// None leaves the controller's existing light unchanged.
    pub lightbar: Option<Rgb>,
    pub brightness: u8,
    pub rumble_enabled: bool,
    pub rumble_strength: u8,
}
impl Default for FeedbackSettings {
    fn default() -> Self {
        Self {
            lightbar: None,
            brightness: 100,
            rumble_enabled: true,
            rumble_strength: 100,
        }
    }
}
impl FeedbackSettings {
    pub fn validate(&self) -> Result<(), String> {
        if self.brightness > 100 || self.rumble_strength > 100 {
            return Err("Brightness and rumble strength must be between 0% and 100%.".into());
        }
        Ok(())
    }
    pub fn report(&self, rumble: Rumble) -> FeedbackReport {
        let scale = |value: u8, percent: u8| (u16::from(value) * u16::from(percent) / 100) as u8;
        FeedbackReport {
            lightbar: self.lightbar.map(|rgb| Rgb {
                red: scale(rgb.red, self.brightness),
                green: scale(rgb.green, self.brightness),
                blue: scale(rgb.blue, self.brightness),
            }),
            rumble: if self.rumble_enabled {
                Rumble {
                    large: scale(rumble.large, self.rumble_strength),
                    small: scale(rumble.small, self.rumble_strength),
                }
            } else {
                Rumble::default()
            },
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Rumble {
    pub large: u8,
    pub small: u8,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct FeedbackReport {
    pub lightbar: Option<Rgb>,
    pub rumble: Rumble,
}

pub(crate) fn crc32(seed: u8, bytes: &[u8]) -> u32 {
    let mut crc = 0xffff_ffffu32;
    for byte in std::iter::once(&seed).chain(bytes.iter()) {
        crc ^= u32::from(*byte);
        for _ in 0..8 {
            crc = (crc >> 1) ^ (0xedb8_8320u32 & (0u32.wrapping_sub(crc & 1)));
        }
    }
    !crc
}

/// Original encoder based on documented Sony HID field layouts; see THIRD_PARTY.md.
/// Unknown transports/models never receive a guessed output packet.
pub(crate) fn sony_report(
    family: Family,
    transport: Transport,
    feedback: FeedbackReport,
    sequence: u8,
) -> Result<Vec<u8>, &'static str> {
    let (length, offset, id) = match (family, transport) {
        (Family::DualSense, Transport::Usb) => (48, 1, 0x02),
        (Family::DualSense, Transport::Bluetooth) => (78, 3, 0x31),
        (Family::DualShock4, Transport::Usb) => (32, 1, 0x05),
        (Family::DualShock4, Transport::Bluetooth) => (78, 3, 0x11),
        _ => return Err("Feedback is unsupported for this controller or transport."),
    };
    let mut bytes = vec![0; length];
    bytes[0] = id;
    if transport == Transport::Bluetooth {
        if family == Family::DualSense {
            bytes[1] = (sequence & 15) << 4;
            bytes[2] = 0x10;
        } else {
            bytes[1] = 0xc4; // HID + CRC, 4 ms input interval.
        }
    }
    let data = &mut bytes[offset..];
    if family == Family::DualSense {
        // Firmware-independent classic rumble emulation. Half scale matches Xbox feel.
        data[0] = 0x03;
        data[2] = feedback.rumble.small / 2;
        data[3] = feedback.rumble.large / 2;
        if let Some(rgb) = feedback.lightbar {
            data[1] = 0x04;
            data[38] = 0x02; // Take control of the lightbar after the startup animation.
            data[41] = 0x02;
            data[44..47].copy_from_slice(&[rgb.red, rgb.green, rgb.blue]);
        }
    } else {
        data[0] = 0x01;
        data[3] = feedback.rumble.small;
        data[4] = feedback.rumble.large;
        if let Some(rgb) = feedback.lightbar {
            data[0] |= 0x06; // Update light and cancel any previous blink pattern.
            data[5..8].copy_from_slice(&[rgb.red, rgb.green, rgb.blue]);
        }
    }
    if transport == Transport::Bluetooth {
        let end = bytes.len() - 4;
        let checksum = crc32(0xa2, &bytes[..end]);
        bytes[end..].copy_from_slice(&checksum.to_le_bytes());
    }
    Ok(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn usb_layouts_keep_audio_and_triggers_untouched() {
        let effect = FeedbackReport {
            lightbar: Some(Rgb {
                red: 12,
                green: 34,
                blue: 56,
            }),
            rumble: Rumble {
                large: 240,
                small: 100,
            },
        };
        let ds5 = sony_report(Family::DualSense, Transport::Usb, effect, 0).unwrap();
        assert_eq!(ds5.len(), 48);
        assert_eq!(&ds5[..5], &[2, 3, 4, 50, 120]);
        assert!(ds5[5..39].iter().all(|byte| *byte == 0));
        assert_eq!(&ds5[45..48], &[12, 34, 56]);
        let ds4 = sony_report(Family::DualShock4, Transport::Usb, effect, 0).unwrap();
        assert_eq!(ds4.len(), 32);
        assert_eq!(&ds4[..9], &[5, 7, 0, 0, 100, 240, 12, 34, 56]);
    }
    #[test]
    fn bluetooth_headers_sequence_and_checksum_are_valid() {
        // Known standard CRC-32 vector independently checks the algorithm.
        assert_eq!(crc32(b'1', b"23456789"), 0xcbf43926);
        for family in [Family::DualSense, Family::DualShock4] {
            let report =
                sony_report(family, Transport::Bluetooth, FeedbackReport::default(), 17).unwrap();
            assert_eq!(report.len(), 78);
            assert_eq!(
                report[1],
                if family == Family::DualSense {
                    0x10
                } else {
                    0xc4
                }
            );
            assert_eq!(
                u32::from_le_bytes(report[74..].try_into().unwrap()),
                crc32(0xa2, &report[..74])
            );
            assert_ne!(crc32(0xa1, &report[..74]), crc32(0xa2, &report[..74]));
        }
    }
    #[test]
    fn stop_packet_does_not_claim_the_lightbar() {
        for (family, offset) in [(Family::DualSense, 1), (Family::DualShock4, 1)] {
            let report = sony_report(family, Transport::Usb, FeedbackReport::default(), 0).unwrap();
            assert_eq!(
                report[offset],
                if family == Family::DualSense { 3 } else { 1 }
            );
            assert_eq!(report[offset + 1], 0);
            assert!(report[offset + 2..].iter().all(|byte| *byte == 0));
        }
        assert!(sony_report(Family::Xbox, Transport::Usb, FeedbackReport::default(), 0).is_err());
        assert!(
            sony_report(
                Family::DualSense,
                Transport::Unknown,
                FeedbackReport::default(),
                0
            )
            .is_err()
        );
    }
    #[test]
    fn settings_scale_both_motors_and_rgb_and_reject_invalid_ranges() {
        let mut settings = FeedbackSettings {
            brightness: 50,
            rumble_strength: 25,
            lightbar: Some(Rgb {
                red: 200,
                green: 100,
                blue: 0,
            }),
            ..Default::default()
        };
        let report = settings.report(Rumble {
            large: 200,
            small: 100,
        });
        assert_eq!(
            report.rumble,
            Rumble {
                large: 50,
                small: 25
            }
        );
        assert_eq!(report.lightbar.unwrap().red, 100);
        settings.rumble_enabled = false;
        assert_eq!(
            settings
                .report(Rumble {
                    large: 255,
                    small: 255
                })
                .rumble,
            Rumble::default()
        );
        settings.brightness = 101;
        assert!(settings.validate().is_err());
    }
}
