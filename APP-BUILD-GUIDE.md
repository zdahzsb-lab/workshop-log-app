# 设备维护与工作日志 · 手机 App（Android + iOS）使用与构建说明

本项目已基于 **Capacitor 8** 改造为可原生安装的跨平台移动应用，同时保留原有 React + IndexedDB + Supabase + PWA 全部功能与测试。

## 一、相对原网页版的主要升级

1. **打开即用（本机离线优先）**
   - 不再因为缺少 `.env.local` 而卡在配置页；安装打开即可直接新增、编辑、查询、导入备忘录、生成日报。
   - 所有记录持久化保存在手机本机数据库（IndexedDB）中，重启 App 不丢失。
2. **App 内置 Supabase 云端配置入口**
   - 在 **设置 → 本机存储与云端同步 → 配置 Supabase 云端同步** 中，可直接粘贴 `Project URL` 和 `Publishable / anon 公钥`，无需重新打包 APK。
   - 内置安全校验：自动拦截 `sb_secret_`、`service_role` 私钥、占位文字和非 HTTPS 地址。
   - 配置后若暂时无网或只想先记本地日志，登录页也保留了「先使用本机离线版」按钮。
3. **原生文件导出与分享**
   - 在 Android / iOS App 中点击「导出 CSV / Excel / JSON」或日报「分享 TXT」，会写入应用缓存目录并直接调起系统分享面板（可保存到文件管理、发送微信、用 WPS / Excel 打开），无需申请危险存储权限。
4. **原生体验细节**
   - 适配 Android 15/16 全面屏与 iPhone 刘海屏安全区（`safe-area-inset-*`）。
   - 安卓物理返回键：优先关闭当前弹窗，其次从搜索/设置页返回首页，首页再退至后台。
   - 适配软键盘 `adjustResize`，避免遮挡表单保存按钮。
   - 原生 App 内自动跳过 Service Worker 注册，避免升级安装包后出现旧缓存问题；网页/PWA 模式仍正常启用离线缓存。
   - 重新生成了匹配品牌绿（`#15635e`）的 Android 自适应图标、圆形图标、启动屏和 iOS 1024×1024 不透明图标。

---

## 二、安装安卓 APK

1. 将交付文件 `设备日志-v1.0.0.apk` 发送到安卓手机（微信/QQ/网盘/数据线均可）。
2. 在手机上点击打开安装包；若系统提示“允许安装未知来源应用”，按提示允许一次即可。
3. 安装后桌面会出现名为 **「设备日志」** 的应用图标，打开即可直接离线记日志。

> **升级提醒**：后续如要覆盖安装新版本 APK，请使用同一个签名文件 `android/workshop-log-release.jks` 和 `android/keystore.properties` 构建。这两个文件已加入 `.gitignore`，**请妥善离线备份，不要提交到公开代码仓库**。

---

## 三、开启多端云端同步（可选）

1. 按原文档 `设备日志-使用说明.txt` 第二节，在 Supabase 创建项目、运行 `setup.sql`、关闭公开注册并手动创建你的邮箱密码账号。
2. 如本机离线版已有不想丢弃的记录：先在 App 的 **设置 → 导出 JSON** 备份一份。
3. 打开 **设置 → 配置 Supabase 云端同步**，填入：
   - **Project URL**：例如 `https://xxxx.supabase.co`（不要带 `/rest/v1`）
   - **Publishable / anon 公钥**：`sb_publishable_...` 或 `anon public`（**绝对不要填 `service_role` 或 `sb_secret_`**）
4. 保存后用 Supabase 账号登录，如需导入之前的本机记录，在 **设置 → 从 JSON 恢复** 即可。

---

## 四、在 Mac 上编译 iOS App（需要 Xcode）

由于 Apple 仅允许在 macOS + Xcode 环境下签名与打包 iOS `.ipa`，本 Linux 环境已为你生成并同步好完整的 Xcode 工程（`ios/`），且已设置中文显示名称「设备日志」、简体中文系统语言、1024×1024 图标与启动屏。

在 Mac 上操作步骤：

1. 安装 **Node.js 22+** 和 **Xcode 26+**（Capacitor 8 使用 Swift Package Manager 管理依赖，无需再装 CocoaPods）。
2. 将本项目源码拷贝到 Mac，在项目根目录执行：
   ```bash
   npm install
   npm run cap:sync
   npx cap open ios
   ```
3. Xcode 打开后：
   - 左侧选中 **App** 工程 → **Targets → App → Signing & Capabilities**。
   - 勾选 **Automatically manage signing**，选择你的 Apple ID（免费个人账号也可以真机测试安装，有效期 7 天；付费开发者账号可长期安装或 TestFlight 分发）。
   - 如果 Bundle Identifier 提示被占用，改成你自己的唯一标识（例如 `com.yourname.workshoplog`）。
4. 用数据线连接 iPhone，顶部运行目标选择你的手机，点击 **▶ Run** 即可安装到手机。

---

## 五、常用开发与重新打包命令

```bash
npm test              # 运行 20 项自动化单元测试
npm run build         # 构建网页 / PWA 产物 dist/
npm run cap:sync      # 构建 dist/ 并同步到 android/ 和 ios/
```

重新编译安卓签名 Release APK（在有 Java 21 + Android SDK 的电脑上）：

```bash
npm run cap:sync
cd android && ./gradlew assembleRelease
# 输出：android/app/build/outputs/apk/release/app-release.apk
```
