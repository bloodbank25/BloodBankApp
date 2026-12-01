; =====================================================================
;  مختبر الزوراء – إعداد جدار حماية Windows أثناء التثبيت
;  يسمح لهواتف الموظفين بالاتصال بالبرنامج (المنفذ 8080) على أي شبكة،
;  ويحذف أي قاعدة «حظر» أنشأها Windows سابقاً إذا ضُغط «إلغاء» في رسالة الجدار.
; =====================================================================

!macro customInstall
  nsExec::Exec 'netsh advfirewall firewall delete rule name=all program="$INSTDIR\ZawraaLab.exe"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="ZawraaLab"'
  nsExec::Exec 'netsh advfirewall firewall add rule name="ZawraaLab" dir=in action=allow program="$INSTDIR\ZawraaLab.exe" enable=yes profile=any'
  nsExec::Exec 'netsh advfirewall firewall add rule name="ZawraaLab" dir=in action=allow protocol=TCP localport=8080 enable=yes profile=any'
!macroend

!macro customUnInstall
  nsExec::Exec 'netsh advfirewall firewall delete rule name="ZawraaLab"'
!macroend
