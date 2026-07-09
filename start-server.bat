@echo off
chcp 65001 >nul
title 勇者之路 - 游戏服务器
cd /d "%~dp0"
echo ============================
echo   勇者之路 联机游戏服务器
echo ============================
echo.
echo 正在编译 Java 服务器...
javac -encoding UTF-8 src\GameServer.java -d out
if %errorlevel% neq 0 (
    echo 编译失败！请检查是否安装了 JDK
    echo 下载: https://adoptium.net/
    pause
    exit /b 1
)
echo 编译成功！
echo.
echo 正在启动服务器...
echo.
java -cp out GameServer
pause
