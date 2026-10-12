use std::time::{Duration, Instant};
use zeropad_core::{FeedbackReport, FeedbackSettings, Rumble};

/// Device-independent feedback arbitration; HID encoding belongs to input adapters.
#[derive(Default)]
pub struct Effects {
    pub settings: FeedbackSettings,
    pub game: Rumble,
    pub test_until: Option<Instant>,
}
impl Effects {
    pub fn test(&mut self, now: Instant) {
        self.test_until = Some(now + Duration::from_millis(600));
    }
    pub fn stop(&mut self) {
        self.game = Rumble::default();
        self.test_until = None;
    }
    pub fn desired(&mut self, now: Instant, live: bool) -> FeedbackReport {
        if self.test_until.is_some_and(|deadline| now >= deadline) {
            self.test_until = None;
        }
        if !live {
            self.stop();
        }
        let rumble = if live && self.test_until.is_some() {
            Rumble {
                large: 160,
                small: 100,
            }
        } else {
            self.game
        };
        self.settings.report(rumble)
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn test_is_bounded_and_returns_to_latest_game_rumble() {
        let mut effects = Effects::default();
        let now = Instant::now();
        effects.test(now);
        effects.game = Rumble {
            large: 25,
            small: 50,
        };
        assert_eq!(effects.desired(now, true).rumble.large, 160);
        assert_eq!(
            effects
                .desired(now + Duration::from_millis(600), true)
                .rumble
                .large,
            25
        );
        effects.stop();
        assert_eq!(effects.desired(now, true).rumble, Rumble::default());
    }
    #[test]
    fn input_loss_cancels_game_and_test_and_does_not_resume_them() {
        let mut effects = Effects::default();
        let now = Instant::now();
        effects.game.large = 200;
        effects.test(now);
        assert_eq!(effects.desired(now, false).rumble, Rumble::default());
        assert_eq!(effects.desired(now, true).rumble, Rumble::default());
    }
    #[test]
    fn disabling_rumble_mutes_game_and_manual_test() {
        let mut effects = Effects::default();
        effects.settings.rumble_enabled = false;
        let now = Instant::now();
        effects.test(now);
        effects.game.large = 255;
        assert_eq!(effects.desired(now, true).rumble, Rumble::default());
    }
}
