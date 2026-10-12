use zeropad_core::{InputState, OutputBackend, Rumble};

pub fn probe() -> (bool, String) {
    #[cfg(windows)]
    {
        match vigem_client::Client::connect() {
            Ok(_) => (
                true,
                "ViGEmBus detected. Xbox compatibility is available.".into(),
            ),
            Err(error) => (
                false,
                format!(
                    "ViGEmBus is unavailable ({error}). Install the driver separately to enable Xbox output."
                ),
            ),
        }
    }
    #[cfg(not(windows))]
    {
        (
            false,
            "Xbox output is currently available on Windows only.".into(),
        )
    }
}

#[cfg(windows)]
pub struct XboxOutput {
    target: vigem_client::Xbox360Wired<vigem_client::Client>,
    notification: Option<std::pin::Pin<Box<vigem_client::XRequestNotification>>>,
}
#[cfg(windows)]
impl XboxOutput {
    pub fn connect() -> Result<Self, String> {
        let client = vigem_client::Client::connect().map_err(|e| e.to_string())?;
        let mut target =
            vigem_client::Xbox360Wired::new(client, vigem_client::TargetId::XBOX360_WIRED);
        target.plugin().map_err(|e| e.to_string())?;
        let deadline = std::time::Instant::now() + std::time::Duration::from_secs(2);
        loop {
            match target.update(&vigem_client::XGamepad::default()) {
                Ok(()) => break,
                Err(vigem_client::Error::TargetNotReady)
                    if std::time::Instant::now() < deadline =>
                {
                    std::thread::sleep(std::time::Duration::from_millis(10))
                }
                Err(error) => {
                    let _ = target.unplug();
                    return Err(format!("Virtual controller did not become ready: {error}"));
                }
            }
        }
        let request = match target.request_notification() {
            Ok(request) => request,
            Err(error) => {
                let _ = target.unplug();
                return Err(error.to_string());
            }
        };
        let mut notification = Box::pin(request);
        notification.as_mut().request();
        Ok(Self {
            target,
            notification: Some(notification),
        })
    }
}
#[cfg(windows)]
impl OutputBackend for XboxOutput {
    fn submit(&mut self, state: &InputState) -> Result<(), String> {
        self.target
            .update(&to_xgamepad(state))
            .map_err(|e| e.to_string())
    }
    fn poll_feedback(&mut self) -> Result<Option<Rumble>, String> {
        let Some(notification) = self.notification.as_mut() else {
            return Ok(None);
        };
        let result = notification
            .as_mut()
            .poll(false)
            .map_err(|e| e.to_string())?;
        if let Some(value) = result {
            notification.as_mut().request();
            Ok(Some(Rumble {
                large: value.large_motor,
                small: value.small_motor,
            }))
        } else {
            Ok(None)
        }
    }
    fn stop(&mut self) -> Result<(), String> {
        let _ = self.target.update(&vigem_client::XGamepad::default());
        let result = self.target.unplug().map_err(|e| e.to_string());
        self.notification = None;
        result
    }
}
#[cfg(windows)]
fn to_xgamepad(state: &InputState) -> vigem_client::XGamepad {
    use zeropad_core::Button;
    let mut flags = 0u16;
    for button in &state.buttons {
        flags |= match button {
            Button::DpadUp => 0x0001,
            Button::DpadDown => 0x0002,
            Button::DpadLeft => 0x0004,
            Button::DpadRight => 0x0008,
            Button::Start => 0x0010,
            Button::Select => 0x0020,
            Button::LeftStick => 0x0040,
            Button::RightStick => 0x0080,
            Button::LeftBumper => 0x0100,
            Button::RightBumper => 0x0200,
            Button::Guide => 0x0400,
            Button::South => 0x1000,
            Button::East => 0x2000,
            Button::West => 0x4000,
            Button::North => 0x8000,
            Button::Touchpad | Button::Mute => 0,
        };
    }
    fn axis(value: f32) -> i16 {
        (value.clamp(-1.0, 1.0) * if value < 0.0 { 32768.0 } else { 32767.0 }).round() as i16
    }
    vigem_client::XGamepad {
        buttons: vigem_client::XButtons::from(flags),
        left_trigger: (state.left_trigger.clamp(0.0, 1.0) * 255.0).round() as u8,
        right_trigger: (state.right_trigger.clamp(0.0, 1.0) * 255.0).round() as u8,
        thumb_lx: axis(state.left_stick.x),
        thumb_ly: axis(state.left_stick.y),
        thumb_rx: axis(state.right_stick.x),
        thumb_ry: axis(state.right_stick.y),
    }
}
pub fn connect() -> Result<Box<dyn OutputBackend>, String> {
    #[cfg(windows)]
    {
        Ok(Box::new(XboxOutput::connect()?))
    }
    #[cfg(not(windows))]
    {
        Err("Xbox compatibility output is available on Windows only.".into())
    }
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;
    #[test]
    fn xbox_report_uses_expected_positions_and_full_axis_range() {
        use zeropad_core::{Button, Stick};
        let report = to_xgamepad(&InputState {
            buttons: vec![Button::South, Button::DpadUp],
            left_stick: Stick { x: -1.0, y: 1.0 },
            right_trigger: 1.0,
            ..Default::default()
        });
        assert_eq!(report.thumb_lx, i16::MIN);
        assert_eq!(report.thumb_ly, i16::MAX);
        assert_eq!(report.right_trigger, 255);
        let native: &vigem_client::XGamepad = &report;
        assert_eq!(native.buttons, vigem_client::XButtons::from(0x1001));
    }
}
