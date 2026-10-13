use serde::{Deserialize, Serialize};

/// Canonical positions, independent of the labels printed on a controller.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, PartialOrd, Ord, ts_rs::TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub enum Button {
    South,
    East,
    West,
    North,
    LeftBumper,
    RightBumper,
    LeftStick,
    RightStick,
    Start,
    Select,
    Guide,
    DpadUp,
    DpadRight,
    DpadDown,
    DpadLeft,
    Touchpad,
    Mute,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, ts_rs::TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub enum Family {
    DualSense,
    DualShock4,
    Xbox,
    Nintendo,
    Generic,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, ts_rs::TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub enum Transport {
    Usb,
    Bluetooth,
    Wireless,
    Unknown,
}

#[derive(Clone, Copy, Debug, Default, Deserialize, Serialize, PartialEq, ts_rs::TS)]
#[ts(export)]
pub struct Stick {
    pub x: f32,
    pub y: f32,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize, PartialEq, ts_rs::TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct InputState {
    pub left_stick: Stick,
    pub right_stick: Stick,
    pub left_trigger: f32,
    pub right_trigger: f32,
    pub buttons: Vec<Button>,
    pub battery_percent: Option<u8>,
    pub charging_status: crate::ChargingStatus,
}

/// Output implementations consume this model; they never parse physical reports.
pub trait OutputBackend {
    fn submit(&mut self, state: &InputState) -> Result<(), String>;
    fn stop(&mut self) -> Result<(), String>;
    fn poll_feedback(&mut self) -> Result<Option<crate::Rumble>, String> {
        Ok(None)
    }
}

#[derive(Clone, Debug, Deserialize, Serialize, ts_rs::TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct DeviceDescriptor {
    pub id: String,
    pub name: String,
    pub family: Family,
    pub transport: Transport,
    pub vendor_id: u16,
    pub product_id: u16,
    pub input_supported: bool,
    pub feedback_supported: bool,
    pub lightbar_supported: bool,
    pub adapter: Option<String>,
}
