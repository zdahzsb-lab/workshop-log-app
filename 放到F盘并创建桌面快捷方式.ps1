$ErrorActionPreference = 'Stop'

if (-not (Test-Path 'F:\')) {
    Write-Host '未检测到 F 盘，请确认盘符后再运行。' -ForegroundColor Red
    Read-Host '按回车键退出'
    exit 1
}

$targetDir = 'F:\设备维护与工作日志_workshop-log'
New-Item -ItemType Directory -Force -Path $targetDir | Out-Null

$files = @(
    '设备日志-v1.0.0.apk',
    'workshop-log-ios-android-source.zip',
    'APP-BUILD-GUIDE.md',
    'setup.sql'
)

$copied = @()
foreach ($f in $files) {
    $src = Join-Path $PSScriptRoot $f
    if (Test-Path $src) {
        Copy-Item -Path $src -Destination (Join-Path $targetDir $f) -Force
        $copied += $f
    }
}

$readme = @"
项目名称：设备维护与工作日志（App 版 / workshop-log）
归档时间：$(Get-Date -Format 'yyyy-MM-dd HH:mm')
应用包名：com.workshoplog.app（v1.0.0）
说明：
- 设备日志-v1.0.0.apk：安卓手机安装包（打开即用，本机离线保存，设置内可配 Supabase 同步）
- workshop-log-ios-android-source.zip：完整 Android + iOS 源码（iOS 需在 Mac 上用 Xcode 编译）
- APP-BUILD-GUIDE.md：安装、云端同步配置与 iOS 编译说明
- setup.sql：可选 Supabase 云端建表与安全策略脚本
"@
[System.IO.File]::WriteAllText((Join-Path $targetDir '项目标注与说明.txt'), $readme, (New-Object System.Text.UTF8Encoding $true))

$desktop = [Environment]::GetFolderPath('Desktop')
$lnkPath = Join-Path $desktop '设备维护与工作日志（App项目）.lnk'
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($lnkPath)
$shortcut.TargetPath = $targetDir
$shortcut.WorkingDirectory = $targetDir
$shortcut.Description = '设备维护与工作日志 App 项目（APK + Android/iOS 源码）'
$shortcut.Save()

Write-Host "已归档到：$targetDir" -ForegroundColor Green
if ($copied.Count -gt 0) {
    Write-Host ("已复制文件：" + ($copied -join ', '))
} else {
    Write-Host '提示：脚本同目录未发现 APK/源码包，仅创建了目标文件夹、说明文件和桌面快捷方式。' -ForegroundColor Yellow
}
Write-Host "已创建桌面快捷方式：$lnkPath" -ForegroundColor Green
Read-Host '按回车键退出'
