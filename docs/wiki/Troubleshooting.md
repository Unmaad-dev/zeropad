# Troubleshooting

## My controller does not appear

1. Try a USB data cable or pair the controller in Windows Bluetooth settings.
2. Close other controller tools, then use **Scan again** in ZeroPad.
3. If you use HidHide, allow ZeroPad's executable before hiding the physical controller. A hidden device may also be hidden from ZeroPad.
4. Check [controller support](Controller-support). The current public installer does not include Xbox input yet.

In the upcoming Xbox-input build, use a controller's XInput mode and check the Windows GameInput status in **About** or **Diagnostics**. Wireless receivers appear separately from Bluetooth. Unknown devices are left unsupported rather than sent guessed commands.

## ZeroPad sees input, but my game does not

- Turn on **Xbox controller mode before launching the game**. Restart a running game afterward.
- Open **Diagnostics**. If ViGEmBus is missing, run its offered setup wizard and restart if requested.
- Close other emulators. Check the game's controller settings and Steam Input override; choose one mapping path.
- Xbox controllers normally work directly in XInput games. ZeroPad virtual output is needed for its custom mappings, not for every game.

## Buttons register twice, or the game sees two controllers

The game may see both the physical and virtual controllers. Close other remappers and review Steam Input first.

If the game still reads both, HidHide can hide the physical device from games. **Allow ZeroPad first**, then hide only the controller you intend to use. Undo hiding if input disappears. This is optional and is not required for every game.

[Official HidHide setup guide](https://docs.nefarius.at/projects/HidHide/Simple-Setup-Guide/)

## Xbox mode stopped after disconnecting

This is intentional: ZeroPad releases controls and removes virtual output when input is lost. Reconnect, confirm live input, and turn Xbox mode on again. It does not restart output automatically.

## Lights or vibration do not respond

Choose a supported controller and click **Apply controller settings**. Increase rumble strength, enable rumble, then try the short test. Games must request vibration through the virtual Xbox controller. [More about feedback](Lights-and-vibration).

## An update failed

Keep your existing app installed. Retry from **About → Updates**, or get the installer from [releases](https://git.checkpointzero.net/coldweather/zeropad/releases). Never install an update that fails signature verification. [Update help](Updates-and-downloads).

## Still stuck?

In **Diagnostics**, copy the report. Review it before sharing, then [report the problem](Get-help) with your controller, connection, Windows version, game, and exact steps.
