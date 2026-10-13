use crate::{effects::Effects, native_input, output, profiles::ProfileStore};
use hidapi::{BusType, DeviceInfo, HidApi, HidDevice};
use serde::Serialize;
use std::{
    collections::BTreeMap,
    sync::{Arc, Mutex, mpsc},
    thread,
    time::{Duration, Instant},
};
use zeropad_core::{
    DeviceDescriptor, FeedbackReport, FeedbackSettings, InputAdapter, InputState, OutputBackend,
    Profile, Rumble, Transport, adapter_for, identify,
};

#[derive(Clone, Serialize, ts_rs::TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct DeviceSnapshot {
    pub descriptor: DeviceDescriptor,
    pub state: Option<InputState>,
    pub mapped_state: Option<InputState>,
    pub reports_per_second: u32,
    pub last_error: Option<String>,
    pub feedback: FeedbackSettings,
    pub feedback_error: Option<String>,
    pub rumble_active: bool,
}
#[derive(Clone, Serialize, ts_rs::TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub devices: Vec<DeviceSnapshot>,
    pub output_available: bool,
    pub output_detail: String,
    pub output_device_id: Option<String>,
    pub active_profile_id: String,
    pub profiles: Vec<Profile>,
    pub engine_error: Option<String>,
    pub input_backend_detail: String,
    // Startup and requested scans only; periodic hot-plug discovery stays quiet.
    pub scanning: bool,
}
pub struct Engine {
    pub snapshot: Arc<Mutex<Snapshot>>,
    pub profiles: Arc<Mutex<ProfileStore>>,
    sender: mpsc::Sender<Command>,
    worker: Mutex<Option<thread::JoinHandle<()>>>,
}
enum Command {
    Feedback {
        id: String,
        action: FeedbackAction,
        expires: Instant,
        reply: mpsc::Sender<Result<(), String>>,
    },
    Start {
        id: String,
        profile_id: String,
        reply: mpsc::Sender<Result<(), String>>,
    },
    Stop {
        reply: mpsc::Sender<Result<(), String>>,
    },
    Profile {
        id: String,
        reply: mpsc::Sender<Result<(), String>>,
    },
    Refresh,
    PrepareUpdate {
        reply: mpsc::Sender<Result<(), String>>,
    },
    CancelUpdate,
    Shutdown,
}
struct DeviceSession {
    descriptor: DeviceDescriptor,
    handle: Option<HidDevice>,
    native: Option<native_input::Device>,
    adapter: Option<Box<dyn InputAdapter>>,
    state: Option<InputState>,
    last_report: Instant,
    report_count: u32,
    report_rate: u32,
    last_error: Option<String>,
    effects: Effects,
    last_feedback: Option<FeedbackReport>,
    feedback_at: Instant,
    feedback_sequence: u8,
    feedback_error: Option<String>,
}
struct ActiveOutput {
    id: String,
    backend: Box<dyn OutputBackend>,
    neutralized: bool,
}

enum FeedbackAction {
    Settings(FeedbackSettings),
    Test,
    StopTest,
}

impl DeviceSession {
    fn has_input(&self) -> bool {
        self.handle.is_some() || self.native.is_some()
    }
    fn write_feedback(&mut self, report: FeedbackReport) -> Result<(), String> {
        if let Some(native) = self.native.as_mut() {
            match native.write(report) {
                Ok(()) => {
                    self.last_feedback = Some(report);
                    self.feedback_at = Instant::now();
                    self.feedback_error = None;
                    return Ok(());
                }
                Err(error) => {
                    self.effects.stop();
                    let _ = native.write(FeedbackReport::default());
                    self.feedback_error = Some(format!(
                        "Controller vibration failed: {error}. Apply settings to retry."
                    ));
                    return Err(error);
                }
            }
        }
        let handle = self.handle.as_ref().ok_or("Controller is disconnected.")?;
        let adapter = self
            .adapter
            .as_ref()
            .ok_or("Controller feedback is unsupported.")?;
        let bytes = adapter
            .encode_feedback(self.descriptor.transport, report, self.feedback_sequence)
            .map_err(str::to_owned)?;
        self.feedback_sequence = self.feedback_sequence.wrapping_add(1) & 15;
        match handle.write(&bytes) {
            Ok(length) if output_write_complete(length, bytes.len()) => {
                self.last_feedback = Some(report);
                self.feedback_at = Instant::now();
                self.feedback_error = None;
                Ok(())
            }
            result => {
                let message = match result {
                    Err(error) => error.to_string(),
                    Ok(length) => format!(
                        "Incomplete HID output report: {length} bytes written for {} requested.",
                        bytes.len()
                    ),
                };
                self.feedback_error = Some(format!(
                    "Controller feedback failed: {message}. Apply settings to retry."
                ));
                self.effects.stop();
                // A failed write may still have reached the device. Attempt a zero-motor
                // packet once; retain the original error and require explicit retry.
                if let Ok(stop) = adapter.encode_feedback(
                    self.descriptor.transport,
                    FeedbackReport::default(),
                    self.feedback_sequence,
                ) {
                    self.feedback_sequence = self.feedback_sequence.wrapping_add(1) & 15;
                    if handle
                        .write(&stop)
                        .is_ok_and(|length| output_write_complete(length, stop.len()))
                    {
                        self.last_feedback = Some(FeedbackReport::default());
                    }
                }
                Err(message)
            }
        }
    }
    fn stop_effects(&mut self) {
        self.effects.stop();
        if self.last_feedback.is_some() {
            // Stop both motors without claiming or changing the current lightbar.
            let _ = self.write_feedback(FeedbackReport::default());
        }
    }
}
impl Drop for DeviceSession {
    fn drop(&mut self) {
        self.stop_effects();
    }
}
impl Engine {
    pub fn new(store: ProfileStore) -> Self {
        let profiles = Arc::new(Mutex::new(store));
        let snapshot = Arc::new(Mutex::new(Snapshot {
            devices: Vec::new(),
            output_available: false,
            output_detail: "Checking output backend…".into(),
            output_device_id: None,
            active_profile_id: "default".into(),
            profiles: profiles
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .profiles
                .clone(),
            engine_error: None,
            input_backend_detail: "Checking Xbox-compatible input…".into(),
            scanning: true,
        }));
        let (sender, receiver) = mpsc::channel();
        let public = snapshot.clone();
        let storage = profiles.clone();
        let worker = thread::spawn(move || run(public, storage, receiver));
        Self {
            snapshot,
            profiles,
            sender,
            worker: Mutex::new(Some(worker)),
        }
    }
    pub fn get_snapshot(&self) -> Snapshot {
        self.snapshot
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone()
    }
    pub fn refresh(&self) -> Result<(), String> {
        self.sender
            .send(Command::Refresh)
            .map_err(|_| "Controller engine is unavailable.".into())
    }
    pub fn start(&self, id: String, profile_id: String) -> Result<(), String> {
        let (reply, result) = mpsc::channel();
        self.sender
            .send(Command::Start {
                id,
                profile_id,
                reply,
            })
            .map_err(|_| "Controller engine is unavailable.")?;
        result
            .recv_timeout(Duration::from_secs(5))
            .map_err(|_| "Controller engine did not respond.")?
    }
    pub fn stop(&self) -> Result<(), String> {
        let (reply, result) = mpsc::channel();
        self.sender
            .send(Command::Stop { reply })
            .map_err(|_| "Controller engine is unavailable.")?;
        result
            .recv_timeout(Duration::from_secs(5))
            .map_err(|_| "Controller engine did not respond.")?
    }
    pub fn set_profile(&self, id: String) -> Result<(), String> {
        let (reply, result) = mpsc::channel();
        self.sender
            .send(Command::Profile { id, reply })
            .map_err(|_| "Controller engine is unavailable.")?;
        result
            .recv_timeout(Duration::from_secs(5))
            .map_err(|_| "Controller engine did not respond.")?
    }
    pub fn configure_feedback(&self, id: String, settings: FeedbackSettings) -> Result<(), String> {
        settings.validate()?;
        self.feedback_command(id, FeedbackAction::Settings(settings))
    }
    pub fn test_rumble(&self, id: String) -> Result<(), String> {
        self.feedback_command(id, FeedbackAction::Test)
    }
    pub fn stop_rumble(&self, id: String) -> Result<(), String> {
        self.feedback_command(id, FeedbackAction::StopTest)
    }
    fn feedback_command(&self, id: String, action: FeedbackAction) -> Result<(), String> {
        let (reply, result) = mpsc::channel();
        self.sender
            .send(Command::Feedback {
                id,
                action,
                expires: Instant::now() + Duration::from_secs(4),
                reply,
            })
            .map_err(|_| "Controller engine is unavailable.")?;
        result
            .recv_timeout(Duration::from_secs(5))
            .map_err(|_| "Controller engine did not respond.")?
    }
    pub fn prepare_update(&self) -> Result<(), String> {
        let (reply, result) = mpsc::channel();
        self.sender
            .send(Command::PrepareUpdate { reply })
            .map_err(|_| "Controller engine is unavailable.")?;
        result
            .recv_timeout(Duration::from_secs(5))
            .map_err(|_| "Controller engine did not stop in time.")?
    }
    pub fn cancel_update(&self) {
        let _ = self.sender.send(Command::CancelUpdate);
    }
    pub fn shutdown(&self) {
        let _ = self.sender.send(Command::Shutdown);
        if let Some(worker) = self.worker.lock().unwrap_or_else(|e| e.into_inner()).take() {
            let _ = worker.join();
        }
    }
}
fn device_id(info: &DeviceInfo) -> String {
    let mut hash = 0xcbf29ce484222325u64;
    for byte in info.path().to_bytes() {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(0x100000001b3);
    }
    format!("hid-{hash:016x}")
}
fn discover(
    api: &HidApi,
    infos: &[DeviceInfo],
    devices: &mut BTreeMap<String, DeviceSession>,
    native: Vec<native_input::Device>,
) -> Result<(), String> {
    let mut present = std::collections::HashSet::new();
    let native_paths: std::collections::HashSet<_> = native
        .iter()
        .map(|d| d.hid_path.to_ascii_lowercase())
        .collect();
    for native_device in native {
        let descriptor = native_device.descriptor.clone();
        let id = descriptor.id.clone();
        present.insert(id.clone());
        if devices.get(&id).is_some_and(DeviceSession::has_input) {
            continue;
        }
        devices.insert(
            id,
            DeviceSession {
                descriptor,
                handle: None,
                native: Some(native_device),
                adapter: None,
                state: None,
                last_report: Instant::now(),
                report_count: 0,
                report_rate: 0,
                last_error: None,
                effects: Effects::default(),
                last_feedback: None,
                feedback_at: Instant::now(),
                feedback_sequence: 0,
                feedback_error: None,
            },
        );
    }
    for info in infos
        .iter()
        .filter(|d| d.usage_page() == 1 && matches!(d.usage(), 4 | 5 | 8))
    {
        // XInput interfaces belong to the device-aware provider, including virtual
        // Xbox devices that must be excluded by its physical-ancestry checks.
        let path = info.path().to_string_lossy().to_ascii_lowercase();
        if path.contains("ig_") || native_paths.contains(&path) {
            continue;
        }
        // Never open unknown devices or infer a protocol from their friendly name.
        let id = device_id(info);
        present.insert(id.clone());
        if devices.contains_key(&id) {
            continue;
        }
        let family = identify(info.vendor_id(), info.product_id());
        let adapter = adapter_for(family);
        let transport = match info.bus_type() {
            BusType::Usb => Transport::Usb,
            BusType::Bluetooth => Transport::Bluetooth,
            _ => Transport::Unknown,
        };
        let descriptor = DeviceDescriptor {
            id: id.clone(),
            name: info.product_string().unwrap_or("Unknown controller").into(),
            family,
            transport,
            vendor_id: info.vendor_id(),
            product_id: info.product_id(),
            input_supported: adapter.is_some(),
            feedback_supported: adapter.as_ref().is_some_and(|a| a.feedback_supported())
                && transport != Transport::Unknown,
            lightbar_supported: adapter.as_ref().is_some_and(|a| a.feedback_supported())
                && transport != Transport::Unknown,
            adapter: adapter.as_ref().map(|a| a.name().into()),
        };
        let (handle, error) = if adapter.is_some() {
            match info.open_device(api) {
                Ok(device) => match device.set_blocking_mode(false) {
                    Ok(()) => {
                        if transport == Transport::Bluetooth
                            && let Some(adapter) = adapter.as_ref()
                            && let Some(mut feature) = adapter.telemetry_feature()
                        {
                            let _ = device.get_feature_report(&mut feature);
                        }
                        (Some(device), None)
                    }
                    Err(e) => (None, Some(e.to_string())),
                },
                Err(e) => (
                    None,
                    Some(format!(
                        "Cannot read controller. Close other controller tools or check HidHide permissions: {e}"
                    )),
                ),
            }
        } else {
            (None, None)
        };
        devices.insert(
            id,
            DeviceSession {
                descriptor,
                handle,
                native: None,
                adapter,
                state: None,
                last_report: Instant::now(),
                report_count: 0,
                report_rate: 0,
                last_error: error,
                effects: Effects::default(),
                last_feedback: None,
                feedback_at: Instant::now(),
                feedback_sequence: 0,
                feedback_error: None,
            },
        );
    }
    devices.retain(|id, _| present.contains(id));
    Ok(())
}
fn finish_output(
    active: &mut Option<ActiveOutput>,
    devices: &mut BTreeMap<String, DeviceSession>,
) -> Result<(), String> {
    if let Some(mut previous) = active.take() {
        if let Some(device) = devices.get_mut(&previous.id) {
            device.stop_effects();
        }
        previous.backend.stop()?;
    }
    Ok(())
}
fn run(
    public: Arc<Mutex<Snapshot>>,
    storage: Arc<Mutex<ProfileStore>>,
    receiver: mpsc::Receiver<Command>,
) {
    let (mut available, mut detail) = output::probe();
    let mut devices: BTreeMap<String, DeviceSession> = BTreeMap::new();
    let mut active: Option<ActiveOutput> = None;
    let mut profile = Profile::default();
    let mut scan_at = Instant::now();
    let mut visible_scan = true;
    type DiscoveryResult = Result<(HidApi, native_input::Discovery), String>;
    let mut discovery: Option<mpsc::Receiver<DiscoveryResult>> = None;
    let mut input_backend_detail = "Checking Xbox-compatible input…".to_owned();
    let mut publish_at = Instant::now();
    let mut rate_at = Instant::now();
    let mut profile_at = Instant::now();
    let mut error: Option<String> = None;
    let mut installing = false;
    loop {
        while let Ok(command) = receiver.try_recv() {
            match command {
                Command::PrepareUpdate { reply } => {
                    installing = true;
                    let result = finish_output(&mut active, &mut devices);
                    for device in devices.values_mut() {
                        device.stop_effects();
                    }
                    if result.is_err() {
                        installing = false;
                    }
                    let _ = reply.send(result);
                }
                Command::CancelUpdate => installing = false,
                Command::Shutdown => {
                    let _ = finish_output(&mut active, &mut devices);
                    for device in devices.values_mut() {
                        device.stop_effects();
                    }
                    return;
                }
                Command::Feedback {
                    id,
                    action,
                    expires,
                    reply,
                } => {
                    let result = if installing && !matches!(action, FeedbackAction::StopTest) {
                        Err(
                            "An app update is being installed. Controller feedback is paused."
                                .into(),
                        )
                    } else if Instant::now() >= expires {
                        Err("Feedback request expired. Try again.".into())
                    } else if let Some(device) = devices.get_mut(&id).filter(|d| {
                        d.descriptor.feedback_supported
                            && d.has_input()
                            && d.state.is_some()
                            && d.last_report.elapsed() < Duration::from_millis(500)
                    }) {
                        if matches!(action, FeedbackAction::Settings(settings)
                            if settings.lightbar.is_some() && !device.descriptor.lightbar_supported)
                        {
                            Err("This controller has no configurable RGB lightbar.".into())
                        } else if matches!(action, FeedbackAction::Test)
                            && (!device.effects.settings.rumble_enabled
                                || device.effects.settings.rumble_strength == 0)
                        {
                            Err("Enable rumble and increase its strength before testing.".into())
                        } else {
                            match action {
                                FeedbackAction::Settings(settings) => {
                                    device.effects.settings = settings
                                }
                                FeedbackAction::Test => device.effects.test(Instant::now()),
                                FeedbackAction::StopTest => device.effects.stop(),
                            }
                            device.feedback_error = None;
                            let report = device.effects.desired(Instant::now(), true);
                            device.write_feedback(report)
                        }
                    } else {
                        Err(
                            "No live controller with feedback support. Reconnect it and try again."
                                .into(),
                        )
                    };
                    let _ = reply.send(result);
                }
                Command::Refresh => {
                    visible_scan = true;
                    scan_at = Instant::now();
                    (available, detail) = output::probe();
                    devices.retain(|_, d| d.has_input() || !d.descriptor.input_supported);
                }
                Command::Stop { reply } => {
                    let result = finish_output(&mut active, &mut devices);
                    let _ = reply.send(result);
                }
                Command::Profile { id, reply } => {
                    let selected = storage
                        .lock()
                        .unwrap_or_else(|e| e.into_inner())
                        .profiles
                        .iter()
                        .find(|p| p.id == id)
                        .cloned();
                    let result = if let Some(selected) = selected {
                        profile = selected;
                        Ok(())
                    } else {
                        Err("Profile no longer exists.".into())
                    };
                    let _ = reply.send(result);
                }
                Command::Start {
                    id,
                    profile_id,
                    reply,
                } => {
                    let selected = storage
                        .lock()
                        .unwrap_or_else(|e| e.into_inner())
                        .profiles
                        .iter()
                        .find(|p| p.id == profile_id)
                        .cloned();
                    let result = if installing {
                        Err("An app update is being installed. Xbox output is paused.".into())
                    } else if active.is_some() {
                        Err("Stop the current output before starting another controller.".into())
                    } else if let Some(selected) = selected {
                        if !devices.get(&id).is_some_and(|d| {
                            d.state.is_some()
                                && d.has_input()
                                && d.last_report.elapsed() < Duration::from_millis(500)
                        }) {
                            Err(
                                "No recent input from this controller. Reconnect it and try again."
                                    .into(),
                            )
                        } else {
                            match output::connect() {
                                Ok(backend) => {
                                    profile = selected;
                                    active = Some(ActiveOutput {
                                        id,
                                        backend,
                                        neutralized: false,
                                    });
                                    error = None;
                                    Ok(())
                                }
                                Err(e) => {
                                    (available, detail) = output::probe();
                                    Err(e)
                                }
                            }
                        }
                    } else {
                        Err("Profile no longer exists.".into())
                    };
                    let _ = reply.send(result);
                }
            }
        }
        if let Some(result) = discovery
            .as_ref()
            .and_then(|receiver| receiver.try_recv().ok())
        {
            discovery = None;
            visible_scan = false;
            devices.retain(|_, d| d.has_input() || !d.descriptor.input_supported);
            match result {
                Ok((api, native)) => {
                    input_backend_detail = native.detail;
                    let infos: Vec<_> = api.device_list().cloned().collect();
                    if let Err(e) = discover(&api, &infos, &mut devices, native.devices) {
                        error = Some(e);
                    }
                }
                Err(e) => error = Some(format!("Discovery failed: {e}")),
            }
            scan_at = Instant::now() + Duration::from_secs(2);
        }
        if Instant::now() >= scan_at && discovery.is_none() {
            let (sender, receiver) = mpsc::channel();
            discovery = Some(receiver);
            thread::spawn(move || {
                let result = HidApi::new()
                    .map(|api| (api, native_input::discover()))
                    .map_err(|e| e.to_string());
                let _ = sender.send(result);
            });
        }
        if profile_at.elapsed() >= Duration::from_millis(100) {
            let saved = storage.lock().unwrap_or_else(|e| e.into_inner());
            profile = saved
                .profiles
                .iter()
                .find(|p| p.id == profile.id)
                .cloned()
                .unwrap_or_default();
            profile_at = Instant::now();
        }
        let mut output_failure = None;
        for session in devices.values_mut() {
            if let Some(native) = session.native.as_mut() {
                match native.read() {
                    Ok(Some((state, changed))) => {
                        session.last_report = Instant::now();
                        if changed {
                            session.report_count += 1;
                        }
                        session.last_error = None;
                        if let Some(output) =
                            active.as_mut().filter(|o| o.id == session.descriptor.id)
                        {
                            if let Err(e) = output.backend.submit(&profile.apply(&state)) {
                                output_failure = Some(e);
                            }
                            output.neutralized = false;
                        }
                        session.state = Some(state);
                    }
                    Ok(None) => {
                        if session.last_report.elapsed() > Duration::from_millis(500) {
                            session.state = None;
                        }
                    }
                    Err(e) => {
                        session.last_error = Some(e);
                        session.state = None;
                        session.stop_effects();
                        session.native = None;
                    }
                }
                continue;
            }
            let (Some(handle), Some(adapter)) = (&session.handle, &session.adapter) else {
                continue;
            };
            let mut bytes = [0u8; 128];
            let mut read_failed = false;
            // Bounded draining keeps one noisy device from starving other controllers.
            for _ in 0..32 {
                match handle.read_timeout(&mut bytes, 0) {
                    Ok(0) => break,
                    Ok(length) => match adapter.decode(&bytes[..length]) {
                        Ok(state) => {
                            session.last_report = Instant::now();
                            session.report_count += 1;
                            session.last_error = None;
                            if let Some(output) =
                                active.as_mut().filter(|o| o.id == session.descriptor.id)
                            {
                                if let Err(e) = output.backend.submit(&profile.apply(&state)) {
                                    output_failure = Some(e);
                                }
                                output.neutralized = false;
                            }
                            session.state = Some(state);
                        }
                        Err(e) => {
                            session.last_error = Some(e.into());
                        }
                    },
                    Err(e) => {
                        session.last_error =
                            Some(format!("Controller disconnected or unavailable: {e}"));
                        session.state = None;
                        read_failed = true;
                        break;
                    }
                }
            }
            if read_failed {
                session.stop_effects();
                session.handle = None;
            }
            if session.last_report.elapsed() > Duration::from_millis(500) {
                session.state = None;
            }
        }
        if let Some(output) = active.as_mut() {
            match output.backend.poll_feedback() {
                Ok(Some(rumble)) => {
                    if let Some(device) = devices.get_mut(&output.id) {
                        device.effects.game = rumble;
                    }
                }
                Ok(None) => {}
                Err(failure) => output_failure = Some(format!("Xbox feedback stopped: {failure}")),
            }
        }
        let now = Instant::now();
        for device in devices.values_mut() {
            let live = device.state.is_some();
            let desired = device.effects.desired(now, live);
            let touched = device.last_feedback.is_some();
            let moving = desired.rumble != Rumble::default();
            let changed = device.last_feedback != Some(desired);
            if device.descriptor.feedback_supported
                && device.has_input()
                && device.feedback_error.is_none()
                && (touched || moving)
                && device.feedback_at.elapsed() >= Duration::from_millis(10)
                && (changed
                    || (moving && device.feedback_at.elapsed() >= Duration::from_millis(100)))
            {
                let _ = device.write_feedback(desired);
            }
        }
        if let Some(output) = active.as_mut()
            && devices.get(&output.id).is_none_or(|d| d.state.is_none())
            && !output.neutralized
        {
            // Release all controls immediately on lost/stale input; stop the virtual device.
            output_failure = Some(
                "Controller input was lost. Xbox output stopped; reconnect before starting again."
                    .into(),
            );
            output.neutralized = true;
        }
        if let Some(failure) = output_failure {
            let _ = finish_output(&mut active, &mut devices);
            error = Some(failure);
        }
        if rate_at.elapsed() >= Duration::from_secs(1) {
            let seconds = rate_at.elapsed().as_secs_f32();
            for device in devices.values_mut() {
                device.report_rate = (device.report_count as f32 / seconds).round() as u32;
                device.report_count = 0;
            }
            rate_at = Instant::now();
        }
        if publish_at.elapsed() >= Duration::from_millis(33) {
            let profiles = storage
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .profiles
                .clone();
            *public.lock().unwrap_or_else(|e| e.into_inner()) = Snapshot {
                devices: devices
                    .values()
                    .map(|d| DeviceSnapshot {
                        descriptor: d.descriptor.clone(),
                        state: d.state.clone(),
                        mapped_state: d.state.as_ref().map(|s| profile.apply(s)),
                        reports_per_second: d.report_rate,
                        last_error: d.last_error.clone(),
                        feedback: d.effects.settings,
                        feedback_error: d.feedback_error.clone(),
                        rumble_active: d
                            .last_feedback
                            .is_some_and(|f| f.rumble != Rumble::default()),
                    })
                    .collect(),
                output_available: available,
                output_detail: detail.clone(),
                output_device_id: active.as_ref().map(|o| o.id.clone()),
                active_profile_id: profile.id.clone(),
                profiles,
                engine_error: error.clone(),
                input_backend_detail: input_backend_detail.clone(),
                scanning: visible_scan,
            };
            publish_at = Instant::now();
        }
        thread::sleep(Duration::from_millis(1));
    }
}

// Windows HIDAPI zero-pads to the device's largest declared output report and
// returns that padded WriteFile length. A larger count is therefore successful.
fn output_write_complete(written: usize, requested: usize) -> bool {
    requested > 0
        && if cfg!(windows) {
            written >= requested
        } else {
            written == requested
        }
}
#[cfg(test)]
mod tests {
    use super::output_write_complete;
    #[test]
    fn hid_write_accepts_windows_padding_but_rejects_short_reports() {
        assert!(output_write_complete(78, 78));
        assert!(!output_write_complete(77, 78));
        assert!(!output_write_complete(0, 78));
        assert!(!output_write_complete(0, 0));
        assert_eq!(output_write_complete(547, 78), cfg!(windows));
    }
}
