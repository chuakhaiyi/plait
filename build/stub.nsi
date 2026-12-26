; Unpacks Plait to a private temporary folder with no window of NSIS's own, runs it there, then removes the folder.
Unicode true
!addplugindir "${PLUG}"
SetCompressor zlib
Name "Plait"
OutFile "${OUT}"
Icon "${ICON}"
RequestExecutionLevel user
SilentInstall silent
VIProductVersion "${VER}.0"
VIAddVersionKey ProductName "Plait"
VIAddVersionKey FileDescription "Plait Setup"
VIAddVersionKey FileVersion "${VER}"
VIAddVersionKey LegalCopyright "Plait"
!include FileFunc.nsh
!include LogicLib.nsh
Section
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "--quiet" $6
  ${If} ${Errors}
    ; Unpacking takes seconds, so a picture of the setup window is shown at once.
    System::Call 'user32::DisableProcessWindowsGhosting()'
    System::Call 'user32::SetProcessDPIAware()'
    System::Call 'user32::GetDpiForSystem() i .r7'
    ${If} $7 <= 96
      File /oname=splash.bmp "${SPLASH}-100.bmp"
    ${ElseIf} $7 <= 120
      File /oname=splash.bmp "${SPLASH}-125.bmp"
    ${ElseIf} $7 <= 144
      File /oname=splash.bmp "${SPLASH}-150.bmp"
    ${Else}
      File /oname=splash.bmp "${SPLASH}-200.bmp"
    ${EndIf}
    IntOp $8 560 * $7
    IntOp $8 $8 / 96
    IntOp $9 592 * $7
    IntOp $9 $9 / 96
    System::Call 'user32::GetSystemMetrics(i 0) i .r1'
    System::Call 'user32::GetSystemMetrics(i 1) i .r2'
    IntOp $1 $1 - $8
    IntOp $1 $1 / 2
    IntOp $2 $2 - $9
    IntOp $2 $2 / 2
    System::Call 'user32::CreateWindowExW(i 0x88, w "STATIC", w "Plait", i 0x9000000E, i r1, i r2, i r8, i r9, p 0, p 0, p 0, p 0) p .r3'
    System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\splash.bmp", i 0, i r8, i r9, i 0x10) p .r4'
    System::Call 'user32::SendMessageW(p r3, i 0x172, p 0, p r4)'
    System::Call 'user32::UpdateWindow(p r3)'
  ${EndIf}
  SetOutPath "$PLUGINSDIR\app"
  SetCompress off
  File "/oname=$PLUGINSDIR\app.7z" "${PACK}"
  SetCompress auto
  nsis7z::Extract "$PLUGINSDIR\app.7z"
  Delete "$PLUGINSDIR\app.7z"
  System::Call 'user32::DestroyWindow(p r3)'
  ${If} $0 == ""
    StrCpy $0 "--setup"
  ${EndIf}
  ClearErrors
  ExecWait '"$PLUGINSDIR\app\Plait.exe" $0' $5
  SetErrorLevel $5
  SetOutPath "$TEMP" ; or the folder stays in use
SectionEnd
