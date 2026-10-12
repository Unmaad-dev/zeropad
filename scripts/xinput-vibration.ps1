param(
    [Parameter(Mandatory = $true)][ValidateRange(0,3)][int]$Slot,
    [ValidateRange(0,65535)][int]$Large = 12000,
    [ValidateRange(0,65535)][int]$Small = 8000
)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class ZeroPadXInputFeedbackProbe {
    [StructLayout(LayoutKind.Sequential)]
    public struct Vibration { public ushort large; public ushort small; }
    [DllImport("xinput1_4.dll", CallingConvention = CallingConvention.StdCall)]
    public static extern uint XInputSetState(uint index, ref Vibration vibration);
}
'@
$vibration = [ZeroPadXInputFeedbackProbe+Vibration]::new()
$vibration.large = $Large
$vibration.small = $Small
$result = [ZeroPadXInputFeedbackProbe]::XInputSetState($Slot, [ref]$vibration)
if ($result -ne 0) { throw "XInput feedback failed: $result" }
