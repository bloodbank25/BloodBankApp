; =====================================================================
;  ZawraaLab-Setup.exe – ملف تثبيت واحد لأي حاسوب
;  يتعرف على نظام Windows ويشغّل النسخة المناسبة:
;   - Windows 10 / 11 (64-بت): النسخة الحديثة
;   - Windows 7 / 8 / 8.1، وأي نظام 32-بت: النسخة المتوافقة
; =====================================================================
Unicode true
!include LogicLib.nsh
!include WinVer.nsh
!include x64.nsh
!include FileFunc.nsh

Name "مختبر الزوراء"
Caption "تثبيت مختبر الزوراء"
OutFile "${OUT}"
Icon "${ICON}"
RequestExecutionLevel admin
SilentInstall silent
SetCompress off

VIProductVersion "${VER}.0"
VIAddVersionKey "ProductName" "ZawraaLab"
VIAddVersionKey "FileDescription" "ZawraaLab Setup"
VIAddVersionKey "FileVersion" "${VER}"
VIAddVersionKey "ProductVersion" "${VER}"
VIAddVersionKey "CompanyName" "Al-Zawraa PHC Laboratory"
VIAddVersionKey "LegalCopyright" "Al-Zawraa PHC"

Section
  ${IfNot} ${AtLeastWin7}
    MessageBox MB_OK|MB_ICONSTOP "هذا الحاسوب يعمل بنظام Windows قديم جداً. يحتاج البرنامج إلى Windows 7 أو أحدث."
    SetErrorLevel 1
    Quit
  ${EndIf}
  InitPluginsDir
  SetOutPath $PLUGINSDIR
  ClearErrors
  ${If} ${AtLeastWin10}
  ${AndIf} ${IsNativeAMD64}
    File "/oname=setup.exe" "${MODERN}"
  ${Else}
    File "/oname=setup.exe" "${LEGACY}"
  ${EndIf}
  ${If} ${Errors}
    MessageBox MB_OK|MB_ICONSTOP "تعذر فك ملفات التثبيت. تأكد من وجود مساحة فارغة على القرص C (1 غيغابايت على الأقل) ثم أعد المحاولة."
    SetErrorLevel 1
    Quit
  ${EndIf}
  ${GetParameters} $1
  ExecWait '"$PLUGINSDIR\setup.exe" $1' $0
  SetErrorLevel $0
SectionEnd
