; =====================================================================
;  مختبر الزوراء – خطوات إضافية أثناء التثبيت
;  1) مجلد بيانات واحد لكل مستخدمي الحاسوب، مع صلاحية الكتابة لهم
;  2) السماح لبرنامج المختبر وحده في جدار الحماية (يُستخدم فقط إذا فعّل
;     مدير النظام ربط الهواتف؛ البرنامج لا يفتح أي منفذ افتراضياً)
; =====================================================================

!macro customInstall
  ReadEnvStr $R9 "ProgramData"
  StrCmp $R9 "" zlab_no_data
  CreateDirectory "$R9\ZawraaLab\data"
  nsExec::Exec '"$SYSDIR\icacls.exe" "$R9\ZawraaLab\data" /grant *S-1-5-32-545:(OI)(CI)M /T /C /Q'
  Pop $R8
  zlab_no_data:
  nsExec::Exec '"$SYSDIR\netsh.exe" advfirewall firewall delete rule name=all program="$INSTDIR\ZawraaLab.exe"'
  Pop $R8
  nsExec::Exec '"$SYSDIR\netsh.exe" advfirewall firewall delete rule name="ZawraaLab"'
  Pop $R8
  nsExec::Exec '"$SYSDIR\netsh.exe" advfirewall firewall add rule name="ZawraaLab" dir=in action=allow program="$INSTDIR\ZawraaLab.exe" enable=yes profile=any'
  Pop $R8
!macroend

!macro customUnInstall
  ; بيانات المختبر لا تُحذف أبداً عند إزالة البرنامج
  nsExec::Exec '"$SYSDIR\netsh.exe" advfirewall firewall delete rule name="ZawraaLab"'
  Pop $R8
!macroend
