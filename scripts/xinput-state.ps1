$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class ZeroPadXInputProbe {
    [DllImport("xinput1_4.dll", CallingConvention = CallingConvention.StdCall)]
    public static extern uint XInputGetState(uint index, IntPtr state);
}
'@
$states = @()
for ($slot = 0; $slot -lt 4; $slot++) {
    $buffer = [Runtime.InteropServices.Marshal]::AllocHGlobal(16)
    try {
        if ([ZeroPadXInputProbe]::XInputGetState($slot, $buffer) -eq 0) {
            $states += @{
                slot = $slot
                buttons = [uint16]([int][Runtime.InteropServices.Marshal]::ReadInt16($buffer, 4) -band 65535)
                leftTrigger = [Runtime.InteropServices.Marshal]::ReadByte($buffer, 6)
                rightTrigger = [Runtime.InteropServices.Marshal]::ReadByte($buffer, 7)
                leftX = [Runtime.InteropServices.Marshal]::ReadInt16($buffer, 8)
                leftY = [Runtime.InteropServices.Marshal]::ReadInt16($buffer, 10)
                rightX = [Runtime.InteropServices.Marshal]::ReadInt16($buffer, 12)
                rightY = [Runtime.InteropServices.Marshal]::ReadInt16($buffer, 14)
            }
        }
    } finally { [Runtime.InteropServices.Marshal]::FreeHGlobal($buffer) }
}
ConvertTo-Json -InputObject @($states) -Depth 4 -Compress
