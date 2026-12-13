; SONYRA Windows 10/11 NSIS Installer Script -> Produces SONYRA-Setup.exe
!include "MUI2.nsh"

!ifndef STAGE_DIR
  !define STAGE_DIR "..\..\target\windows-stage"
!endif
!ifndef OUT_DIR
  !define OUT_DIR "..\..\..\Windows"
!endif

Name "SONYRA"
OutFile "${OUT_DIR}\SONYRA-Setup.exe"
InstallDir "$PROGRAMFILES64\SONYRA"
InstallDirRegKey HKLM "Software\SONYRA" "InstallDir"
RequestExecutionLevel admin

!define MUI_ICON "Assets\SONYRA.ico"
!define MUI_UNICON "Assets\SONYRA.ico"
!define MUI_ABORTWARNING
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Section "SONYRA Application (Required)" SecCore
  SectionIn RO
  SetOutPath "$INSTDIR"
  File "${STAGE_DIR}\SONYRA.exe"
  ; Bundle libmpv-2.dll if present in staging directory
  File /nonfatal "${STAGE_DIR}\libmpv-2.dll"

  CreateDirectory "$SMPROGRAMS\SONYRA"
  CreateShortcut "$SMPROGRAMS\SONYRA\SONYRA.lnk" "$INSTDIR\SONYRA.exe" "" "$INSTDIR\SONYRA.exe" 0
  CreateShortcut "$SMPROGRAMS\SONYRA\Uninstall SONYRA.lnk" "$INSTDIR\Uninstall.exe"

  WriteRegStr HKLM "Software\SONYRA" "InstallDir" "$INSTDIR"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\SONYRA" "DisplayName" "SONYRA — Feel Every Beat."
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\SONYRA" "DisplayIcon" "$INSTDIR\SONYRA.exe"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\SONYRA" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\SONYRA" "Publisher" "SONYRA"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\SONYRA" "DisplayVersion" "1.0.0"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
SectionEnd

Section "Desktop Shortcut" SecDesktop
  CreateShortcut "$DESKTOP\SONYRA.lnk" "$INSTDIR\SONYRA.exe" "" "$INSTDIR\SONYRA.exe" 0
SectionEnd

Section /o "Associate Offline Audio & Video Files" SecAssoc
  WriteRegStr HKCR "SONYRA.MediaFile" "" "SONYRA Offline Media"
  WriteRegStr HKCR "SONYRA.MediaFile\shell\open\command" "" '"$INSTDIR\SONYRA.exe" "%1"'
  WriteRegStr HKCR ".flac\OpenWithProgids" "SONYRA.MediaFile" ""
  WriteRegStr HKCR ".mp3\OpenWithProgids" "SONYRA.MediaFile" ""
  WriteRegStr HKCR ".mp4\OpenWithProgids" "SONYRA.MediaFile" ""
  WriteRegStr HKCR ".mkv\OpenWithProgids" "SONYRA.MediaFile" ""
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\SONYRA.lnk"
  Delete "$SMPROGRAMS\SONYRA\SONYRA.lnk"
  Delete "$SMPROGRAMS\SONYRA\Uninstall SONYRA.lnk"
  RMDir "$SMPROGRAMS\SONYRA"
  Delete "$INSTDIR\SONYRA.exe"
  Delete "$INSTDIR\libmpv-2.dll"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\SONYRA"
  DeleteRegKey HKLM "Software\SONYRA"
SectionEnd
