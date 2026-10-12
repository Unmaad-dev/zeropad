; The driver is shared by other controller software. Never install it silently,
; configure HidHide, or remove it when ZeroPad is uninstalled.
!macro NSIS_HOOK_POSTINSTALL
  Push $0
  IfSilent zeropad_driver_done
  ClearErrors
  ReadRegStr $0 HKLM "SYSTEM\CurrentControlSet\Services\ViGEmBus" "ImagePath"
  IfErrors zeropad_driver_offer
  DetailPrint "Existing ViGEmBus driver detected; leaving it unchanged."
  Goto zeropad_driver_done

  zeropad_driver_offer:
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "ZeroPad is installed.$\r$\n$\r$\nXbox controller mode requires the bundled ViGEmBus 1.22.0 driver by Nefarius. This driver is retired and included for this test build.$\r$\n$\r$\nOpen its setup wizard now? Windows will ask for administrator approval. You can decline and install it later from ZeroPad's dependencies folder." IDYES zeropad_driver_install IDNO zeropad_driver_done

  zeropad_driver_install:
  ClearErrors
  ExecShellWait "runas" "$INSTDIR\dependencies\ViGEmBus_1.22.0_x64_x86_arm64.exe" "" SW_SHOWNORMAL
  IfErrors zeropad_driver_unavailable
  ClearErrors
  ReadRegStr $0 HKLM "SYSTEM\CurrentControlSet\Services\ViGEmBus" "ImagePath"
  IfErrors zeropad_driver_unavailable
  MessageBox MB_OK|MB_ICONINFORMATION "Driver setup finished. Restart Windows if the driver wizard requested it, then open ZeroPad and turn on Xbox controller mode before launching your game."
  Goto zeropad_driver_done

  zeropad_driver_unavailable:
  MessageBox MB_OK|MB_ICONINFORMATION "Xbox controller mode needs the driver to finish installing. You can run its setup later from:$\r$\n$INSTDIR\dependencies$\r$\n$\r$\nZeroPad's input monitor can still be used without the driver."

  zeropad_driver_done:
  ClearErrors
  Pop $0
!macroend
