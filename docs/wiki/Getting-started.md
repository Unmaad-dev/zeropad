# Getting started

## 1. Install

[**Download ZeroPad for Windows x64**](https://downloads.checkpointzero.net/zeropad/v0.2.4/ZeroPad_0.2.4_x64-setup.exe). Run the installer; you do not need Node.js, Rust, or to extract a ZIP.

Setup includes WebView2 and offers the official ViGEmBus driver wizard. **Xbox controller mode needs ViGEmBus.** Approve its installation yourself and restart Windows if requested. ZeroPad does not silently install drivers.

The app and installer are not Windows Authenticode signed. The Windows installer is not yet Authenticode signed, so Windows may show an unknown-publisher warning. Download only through our official [releases page](https://git.checkpointzero.net/coldweather/zeropad/releases). In-app updates use a separate verified signature. ViGEmBus is retired; a maintained replacement remains on the roadmap.

## 2. Connect

- **USB:** use a cable that carries data. A charge-only cable cannot send inputs.
- **Bluetooth:** pair the controller in Windows settings first. For DualSense or DS4, hold **Create/Share + PS** until the light flashes, then select the controller in Windows.
- Close other remappers such as DSX and DS4Windows. Use one controller tool at a time.

Open ZeroPad, select the controller, and move a stick. The input monitor should respond. [Check supported models](Controller-support).

## 3. Play

Click **Turn on Xbox controller mode**, then launch your game. Keep ZeroPad running. If the game was open already, restart it after turning Xbox mode on.

Xbox mode starts off each time. Disconnecting your controller stops output; reconnect and turn it on again yourself.

An Xbox controller usually works in XInput games directly. In the upcoming Xbox-input build, virtual output is useful when you want ZeroPad's remapped layout. It can also expose a second controller to a game: [avoid double input](Troubleshooting).

## 4. Make it yours

Choose **Profiles** to remap buttons or tune sticks. Lights and vibration are under the connected controller's settings. [Profiles](Profiles-and-controls) · [Lights and vibration](Lights-and-vibration).

Something missing? Open **Diagnostics**, check live input and output readiness, then follow [Troubleshooting](Troubleshooting).
