@echo off
setlocal enabledelayedexpansion

echo ======================================================================
echo       FLEETCOMMAND AIS-140 COMMAND PROMPT TELEMETRY SENDER            
echo ======================================================================
echo  Server: 16.4.6.23:5001
echo ======================================================================

set SCRIPT_DIR=%~dp0
set PY_SCRIPT=%SCRIPT_DIR%send-ais140.py

where python >nul 2>nul
if %ERRORLEVEL% equ 0 (
    echo [+] Python detected. Launching CLI Telemetry Client...
    python "%PY_SCRIPT%" %*
) else (
    echo [-] Python not found on PATH. Falling back to native Windows PowerShell TCP client...
    echo [+] Sending AIS-140 test packet to 16.4.6.23:5001...
    powershell -NoProfile -Command ^
        "$c = New-Object Net.Sockets.TcpClient('16.4.6.23', 5001); " ^
        "$s = $c.GetStream(); " ^
        "$w = New-Object IO.StreamWriter($s); " ^
        "$packet = '$PVT,TRAXINA,4.1.01,NR,02,L,868329087775858,BR24GA1732,1,30112026,131500,25.616653,N,85.109353,E,42.5,091.11,24,023.6,01.0,00.6,airtel,1,1,24.1,4.3,0,C,21,405,52,0643,b05d,b054,643,17,178c,643,13,b059,643,11,0,0,0,0000,00,000107,2FDE*' + [char]10; " ^
        "$w.Write($packet); $w.Flush(); " ^
        "Start-Sleep -Milliseconds 400; " ^
        "$b = New-Object byte[] 1024; " ^
        "$r = $s.Read($b, 0, 1024); " ^
        "$resp = [Text.Encoding]::ASCII.GetString($b, 0, $r).Trim(); " ^
        "Write-Host '[+] Server Response:' $resp; " ^
        "$c.Close()"
)

echo.
echo ======================================================================
pause
