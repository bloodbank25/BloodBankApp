@echo off
rem =====================================================================
rem  Al-Zawraa Lab - fix the connection between the phones and this computer
rem  Right-click > Run as administrator  (it will ask for permission itself)
rem =====================================================================
net session >nul 2>&1
if %errorlevel% neq 0 (
  echo Requesting administrator permission...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
title Al-Zawraa Lab - Phone connection fix
color 1F
echo.
echo  ==============================================================
echo    Al-Zawraa Lab - Phone connection check and fix
echo  ==============================================================
echo.
echo  [1] Is the lab program running?
netstat -ano | findstr /R /C:":8080 .*LISTENING" >nul
if errorlevel 1 (
  echo      NO  - Open the lab program on this computer first, then run this file again.
) else (
  echo      YES - The lab program is running.
)
echo.
echo  [2] Removing firewall rules that block the lab program...
powershell -NoProfile -Command "$f = Get-NetFirewallApplicationFilter | Where-Object { $_.Program -like '*ZawraaLab*' -or $_.Program -like '*node.exe' }; $r = $f | Get-NetFirewallRule | Where-Object { $_.Action -eq 'Block' -and $_.Direction -eq 'Inbound' }; $n = @($r).Count; $r | Remove-NetFirewallRule; '      Removed ' + $n + ' blocking rule(s).'"
echo.
echo  [3] Allowing phones to connect (port 8080, all networks)...
netsh advfirewall firewall delete rule name="ZawraaLab-8080" >nul 2>&1
netsh advfirewall firewall add rule name="ZawraaLab-8080" dir=in action=allow protocol=TCP localport=8080 profile=any >nul
if errorlevel 1 (echo      FAILED - run this file as administrator.) else (echo      Done.)
echo.
echo  [4] Setting this computer's network to Private...
powershell -NoProfile -Command "Get-NetConnectionProfile | Where-Object { $_.NetworkCategory -eq 'Public' } | Set-NetConnectionProfile -NetworkCategory Private -ErrorAction SilentlyContinue; Get-NetConnectionProfile | ForEach-Object { '      ' + $_.InterfaceAlias + ' : ' + $_.NetworkCategory }"
echo.
echo  ==============================================================
echo    ADDRESS FOR THE PHONES (type it in the app / Safari):
echo  ==============================================================
powershell -NoProfile -Command "Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.InterfaceAlias -notlike '*Loopback*' } | ForEach-Object { '      http://' + $_.IPAddress + ':8080      (' + $_.InterfaceAlias + ')' }"
echo.
echo  The phone must be on the SAME Wi-Fi as this computer:
echo  the first three numbers of the phone's IP must match the address above
echo  (example: computer 192.168.1.15  -  phone 192.168.1.xx).
echo.
pause
