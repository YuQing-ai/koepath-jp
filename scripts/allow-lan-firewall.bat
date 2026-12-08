@echo off
chcp 65001 >nul
echo 正在请求添加 Windows 防火墙入站规则，放行局域网 TCP 3210 端口（仅用于手机连接本机 KoePath）...
netsh advfirewall firewall show rule name="KoePath JP LAN 3210" >nul 2>&1
if %errorlevel%==0 (
  echo [提示] 防火墙规则已存在，正在更新...
  netsh advfirewall firewall delete rule name="KoePath JP LAN 3210" >nul
)
netsh advfirewall firewall add rule name="KoePath JP LAN 3210" dir=in action=allow protocol=TCP localport=3210 profile=private,domain
if %errorlevel%==0 (
  echo [成功] 已放行专用网络 TCP 3210 端口！现在可用手机扫描 KoePath 内的二维码。
) else (
  echo [失败] 请右键此文件，选择「以管理员身份运行」。
)
pause
