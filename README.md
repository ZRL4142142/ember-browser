# Ember — 高级跨平台桌面与 Android 浏览器

Ember 是一个以 **Obsidian 黑 + Ember 橙** 为视觉语言、基于 **Tauri 2 + React 19 + Vite 6 + Tailwind CSS 4 + Headless UI** 构建的浏览器。桌面端使用系统原生子 WebView 渲染每个标签页，而不是把网页塞进一个 iframe；标签页、工作区、命令面板、快捷键桥、查找、缩放、书签、历史与下载管理均为真实实现。

同一套前端外壳也已打包为可安装的 **Android APK（arm64-v8a）**：React 外壳运行在 Tauri 主 WebView 中，每个网页标签页由 Kotlin 原生 WebView 叠加层渲染，通过 `window.EmberNative` 与 `window.__emberNativeEvent` 桥接（详见「Android APK」与「Android 原生桥接」）。

GitHub 仓库：<https://github.com/ZRL4142142/ember-browser> · Release：[v0.1.0](https://github.com/ZRL4142142/ember-browser/releases/tag/v0.1.0)

![Ember 桌面端原生页面](screenshots/desktop-02-native-navigate.png)

## 功能

- **原生多 WebView 标签页**：每个标签页是独立的 Tauri 子 WebView（`tab-{tabId}`）。切换标签时只显示当前 WebView，其余隐藏并按需懒创建；新建标签页不会立刻创建原生 WebView，只有导航到 http(s) 页面时才创建。
- **工作区**：为不同项目 / 身份建立独立标签空间，支持名称、字形、配色与「私密空间」标记；工作区栏常驻左侧，可新建、编辑与二次确认删除。
- **地址栏与本地建议**：手动输入网址或搜索词，本地生成历史 / 书签 / 快捷方式建议（不把输入发往第三方建议服务）；支持 Bing、Brave Search、DuckDuckGo、Google、百度五种搜索引擎。
- **命令面板**：Ctrl + K 打开，26 条命令，支持搜索、键盘上下选择与 Enter 执行；打开时暂挂并遮挡原生 WebView，避免浮层与原生子视图重叠。
- **全局快捷键桥**：网页内部同样可用的快捷键（如 Ctrl + T、Ctrl + L、Ctrl + K）通过注入到每个子 WebView 的桥接脚本转发到主界面；点击网页后焦点回到网页，快捷键仍生效。
- **页内查找、缩放、前进后退**：工具栏与快捷键均可用；查找条悬浮在工具栏右侧，不遮挡内容区，桌面端显示「已匹配 / 无匹配」。
- **书签、历史、下载、设置**：真实读写 localStorage；设置支持默认引擎、显示名称、24 小时制、光晕强度、颗粒与界面动效，实时生效。
- **下载管理**：下载文件默认保存到系统下载目录下的 `Ember` 文件夹（解析不到时回退为 `~/Downloads/Ember`），重名自动追加时间戳与序号；记录开始 / 完成 / 失败状态与落盘路径，可移除记录或清空记录（不删除磁盘文件）。
- **自定义无边框标题栏**：拖动、双击最大化 / 还原、最小化、最大化、关闭，并同步系统窗口标题（如「页面标题 — Ember」）。
- **视觉与性能**：Obsidian 黑背景、Ember 橙高光、Manrope + JetBrains Mono 字体；在软件渲染环境下避免大面积 blur 与装饰性无限动画，空闲 CPU 占用低。
- **Android 原生端（APK）**：主界面沿用同一套 React 外壳，网页标签页由 Kotlin 原生 WebView 叠加层渲染；适配系统栏 / 输入法安全区（edge-to-edge）、默认折叠侧栏并隐藏桌面标题栏，系统返回键优先返回网页历史，下载交给系统 `DownloadManager`，支持页内查找与缩放。
- **浏览器预览回退**：在普通浏览器中运行 Vite 开发服务器时，用 iframe 近似展示页面，方便在无桌面环境时做前端开发与端到端测试；原生能力受限，详见下方「浏览器预览限制」。

## 界面截图

浏览器预览（Playwright E2E 生成的完整流程截图）：

| 起始页 | 原生页面（预览 iframe） | 设置 |
| --- | --- | --- |
| ![起始页](screenshots/01-newtab.png) | ![页面](screenshots/02-browser-demo.png) | ![设置](screenshots/07-settings.png) |

桌面端（Xvfb 中实际运行 Tauri 二进制 + xdotool 驱动的冒烟测试截图）：

| 原生子 WebView | 页内查找 | 下载记录 | 命令面板 |
| --- | --- | --- | --- |
| ![原生页面](screenshots/desktop-02-native-navigate.png) | ![查找](screenshots/desktop-08-find-ember.png) | ![下载](screenshots/desktop-16-downloads-view.png) | ![命令面板](screenshots/desktop-18-palette-over-page.png) |

全部截图位于 `screenshots/`：
- 浏览器预览 E2E：`01-newtab.png` … `14-newtab-after-reload.png`
- 桌面冒烟：`desktop-01-newtab.png` … `desktop-24-relaunch-restored.png`

## Android APK

已在本环境真实构建并签名的可安装 APK（作为 GitHub Release 附件发布；本地构建后也会复制到仓库根目录，`.gitignore` 忽略 `Ember-*.apk`）：

| 项目 | 值 |
| --- | --- |
| 文件 | [Ember-0.1.0-android-arm64.apk](https://github.com/ZRL4142142/ember-browser/releases/download/v0.1.0/Ember-0.1.0-android-arm64.apk)（6,474,897 字节，约 6.2 MiB） |
| SHA-256 | `b1b2b01e6b8ae95cf69e976f6daf232948ecd26cc3f009bb8e9b09ea14e00c18` |
| 包名 / 版本 | `app.ember.browser` / `0.1.0`（versionCode `1000`） |
| 系统要求 | Android 7.0+（minSdk 24），targetSdk 37 |
| ABI | `arm64-v8a`（仅打包此 ABI） |
| 签名 | 自签名 release 证书 `CN=Ember, O=Ember Browser, C=CN`，APK Signature Scheme v2；证书 SHA-256 `6cbb27ae254504a94ba8674bb5731d5c01379469fb43c923f8903ee766926a39`；`zipalign` 4 字节对齐校验通过 |
| 运行时 | Tauri 2（`lib/arm64-v8a/libember_browser_lib.so`）+ Android System WebView |

安装方式：把 APK 传到 Android 手机并允许「安装未知来源应用」后安装；或在开启 USB 调试的设备上执行 `adb install Ember-0.1.0-android-arm64.apk`。

> **未在真机 / 模拟器上运行验证**：本环境没有 Android 真机、模拟器，也未安装 system-images / emulator，无法实际安装启动 APK。已完成的是真实编译、R8 优化打包、签名与对齐校验、APK 结构与清单校验，以及用 Playwright 模拟 Android UA + 原生桥的前端桥接冒烟测试（7/7）；真机上的原生叠加 WebView、安全区、输入法、下载管理器等行为仍需实机确认。

## 技术栈与架构

| 层 | 技术 |
| --- | --- |
| 桌面容器 | Tauri 2（`unstable` 多 WebView、`devtools`） |
| Android 容器 | Tauri 2 主 WebView + Kotlin 原生 WebView 叠加层（`EmberWebEngine.kt`） |
| 原生网页渲染 | Linux：WebKitGTK（系统 WebView）；Windows：WebView2；macOS：WKWebView；Android：Android System WebView |
| 前端 | React 19、TypeScript、Vite 6、Tailwind CSS 4、Headless UI、Zustand、lucide-react |
| 字体 | Manrope Variable、JetBrains Mono Variable（`@fontsource-variable`，本地打包） |
| 测试 | Playwright（浏览器预览 E2E、Android 桥接冒烟）、Xvfb + xdotool + ImageMagick（Linux 桌面冒烟） |

```
src/
  components/            标题栏、工具栏、地址栏、侧边栏、内容区、命令面板、查找条、各类弹窗与视图
  components/views/      历史、书签、下载、设置
  lib/                   引擎封装、快捷键、命令定义、URL / 建议 / 存储 / 布局 / 遮挡工具
  store/                 browser（会话、标签、工作区、历史、书签、下载、设置）与 ui（浮层、查找、Toast）
  index.css              Tailwind 4 入口与设计令牌、静态化装饰动画
src-tauri/
  src/lib.rs             Tauri 桌面命令、多 WebView 生命周期、快捷键注入、下载接管、窗口控制、窗口标题（桌面专用 API 以 cfg(desktop) 隔离）
  tauri.conf.json        窗口、CSP、打包与图标配置
  capabilities/default.json  仅主 WebView 授予 core:default；子 WebView 无 IPC 权限
  gen/android/           Android 工程：MainActivity.kt、EmberWebEngine.kt、AndroidManifest.xml、res 图标/主题、Gradle 与 buildSrc 配置；构建缓存、jniLibs、generated、tauri.settings.gradle 等已忽略（Tauri CLI 构建时自动补齐）
  android-signing/       本地 release 签名 keystore 与 keystore.properties（权限 600，已加入 .gitignore，不随仓库发布）
scripts/
  android-clang          链接 Android aarch64：x86_64 宿主直接用 NDK clang；aarch64 宿主用系统原生 clang + NDK sysroot + lld
  aapt2                  x86_64 宿主直接调用 SDK aapt2；aarch64 宿主通过 qemu-x86_64 运行 x86_64 build-tools aapt2
.cargo/                  仅 aarch64 宿主本地创建的 Android linker / cc 配置（已加入 .gitignore，不影响桌面构建）
public/
  demo/                  离线演示页（index / second / article）与下载样本 ember-sample.bin
tests/
  e2e.mjs                浏览器预览 12 步端到端测试
  engine-smoke.mjs       Linux Xvfb 桌面冒烟测试（10 步）
  android-bridge-smoke.mjs  Android 原生桥接前端冒烟测试（7 步）
```

### 多 WebView 与 IPC 边界

- 主界面 WebView 标签为 `main`，负责整个浏览器外框与状态管理。
- 每个网页标签页是独立的子 WebView `tab-{tabId}`，由 Rust 端创建、定位、显隐、导航、缩放与关闭；子 WebView 不授予任何 IPC 能力。
- 子 WebView 的加载、标题、前进后退状态、查找结果、下载事件通过 `emit_to("main", "ember-engine", …)` 回到主界面。
- 浮层（命令面板、快捷键表、弹窗、下拉等）打开时通过 `useOcclude` / `occlude` 增加 `overlayCount`：`ContentArea` 隐藏原生子 WebView 并显示 `NativeBackdrop`，避免浮层被原生视图覆盖，关闭后立即恢复。
- 为让网页内快捷键可用，Rust 端向每个子 WebView 注入轻量桥接脚本，把 Ctrl/⌘ 组合键转发回主界面；网页加载或刷新后自动重新注入。

### Android 原生桥接

- **主界面**：Tauri 主 WebView 加载打包后的 React 外壳；`MainActivity.onWebViewCreate` 在页面加载前向主 WebView 注册 `@JavascriptInterface` 对象 `window.EmberNative`（`EmberWebEngine`）。
- **网页标签页**：`EmberWebEngine` 在 `android.R.id.content` 上添加 `FrameLayout` 叠加层，为每个标签创建独立原生 `WebView`；`createTab / activate / setBounds / navigate / goBack / goForward / reload / stop / closeTab / setZoom / find / openDevtools / runtimeInfo` 与桌面 Rust 命令语义对应。叠加的标签 WebView **不注入** `EmberNative`，远端网页无法调用原生桥。
- **事件回传**：加载开始 / 结束、URL 变化、标题、查找结果、下载状态与协议拦截通过 `mainWebView.evaluateJavascript("window.__emberNativeEvent(...)")` 回传，事件结构与桌面端 `ember-engine` 一致；`onReceivedTitle` 由 `WebChromeClient` 转发，网络错误仅结束加载指示（由 WebView 自身展示错误页）。
- **布局与输入**：`MainActivity` 开启 edge-to-edge，在 `android.R.id.content` 上按 `systemBars + displayCutout` 与 `ime` insets 设置内边距，主 WebView 与叠加层共享同一坐标系，因此前端 `getBoundingClientRect()` 上报的 CSS 像素位置可直接用于叠加层。Android 下默认折叠侧栏、隐藏桌面标题栏与缩放手柄（`html[data-platform='android']`），窄屏收紧工作区栏与工具栏，地址栏建议面板铺满可视宽度。
- **系统返回键**：`OnBackPressedCallback` 优先调用当前标签页 `WebView.goBack()`，无历史时退出应用。
- **下载**：`DownloadListener` 交给系统 `DownloadManager`；Android 10+（API 29+）写入公共「下载/Ember」，Android 7–9（API 24–28）写入应用专属外部目录 `Android/data/app.ember.browser/files/Download/Ember`（避免申请存储权限）；后台线程轮询任务状态回传 `started / finished` 与文件大小。
- **查找 / 缩放**：查找使用 `findAllAsync` / `findNext` + `FindListener`；缩放使用 `WebSettings.textZoom`（50%–300%）；不提供独立开发者工具窗口，`openDevtools` 为空操作。
- **协议策略**：放行 http / https / about / data / blob / javascript；`mailto:` / `tel:` 交给系统外部应用；`ember-action:` 解析为 action 事件；其余协议回传 `blocked` 提示。`usesCleartextTraffic=true`（浏览器需要访问 HTTP 站点）。
- **隐私边界一致**：Android 端同样只在主 WebView 的 `localStorage` 保存会话/历史/书签/下载记录/设置/快捷方式；「私密空间」与「清除本地记录」的行为与桌面端相同。

### 本地存储

所有应用数据仅保存在本机 WebView 的 `localStorage`，没有账号体系，也不收集遥测：

| 键 | 内容 |
| --- | --- |
| `ember.session.v1` | 工作区、标签页（含 URL、历史栈、缩放）、当前工作区、已关闭标签页 |
| `ember.history.v1` | 浏览历史（最多 2000 条） |
| `ember.bookmarks.v1` | 书签 |
| `ember.downloads.v1` | 下载记录（含文件名、路径、大小、状态） |
| `ember.settings.v1` | 搜索引擎、显示名、时间制、光晕 / 颗粒 / 动效 |
| `ember.shortcuts.v1` | 起始页快捷方式 |

Android 端同样保存在应用主 WebView 的 `localStorage` 中（卸载应用时随之清除）。

## 隐私边界

Ember 的隐私文案与实际行为保持一致：

- **私密空间**：只做两件事——不把该工作区中的访问写入本地历史记录，也不把该工作区关闭的标签页写入「已关闭标签页」。它**不会**隐藏网络请求、**不会**阻止下载落盘、**不会**抹除系统级痕迹，也**不等同于匿名网络**。
- **清除本地记录**：仅清除历史记录、下载记录与已关闭标签页恢复列表；**不会**删除书签、快捷方式、设置、当前打开的标签页，**不会**删除磁盘上已下载的文件，也**不会**清除 Cookie、缓存或站点存储。
- **下载**：桌面端默认保存到系统下载目录下的 `Ember` 文件夹；Android 10+ 由系统 `DownloadManager` 写入公共「下载/Ember」，Android 7–9 写入应用专属外部下载目录；设置页显示的是运行时解析出的同一路径。

## 运行与构建

### 开发环境

- Node.js 20+（仓库使用 `pnpm` 脚本；如使用 npm，可把脚本换成对应的 `npm run` / `npx`）
- Rust 1.77.2+（Tauri 2 要求），并安装 `@tauri-apps/cli`（已在 devDependencies）
- Linux 系统依赖（以 Ubuntu / Debian 为例）：

```bash
sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev patchelf \
  build-essential curl wget file libssl-dev libayatana-appindicator3-dev
```

> 本仓库所在环境使用系统 WebKitGTK 2.52.x 与 `webkit2gtk = "3"` crate（仅 Linux 目标）。若发行版只提供旧的 `libwebkit2gtk-4.0-dev`，需要自行调整 Tauri / wry 版本或升级发行版。

### 浏览器预览（前端开发 / E2E）

```bash
pnpm install
pnpm dev          # http://localhost:1420，浏览器中打开（页面渲染走 iframe 回退）
pnpm build        # tsc --noEmit && vite build
pnpm test:e2e     # 需先安装 Playwright Chromium：npx playwright install chromium
```

### 桌面端开发与构建

```bash
pnpm tauri:dev                    # 开发模式（Tauri 2 + Vite）
pnpm tauri:build --no-bundle      # 只编译可执行文件（本机验证使用的方式）
pnpm tauri:build                  # 生成可安装包（需要系统打包工具，如 rpm/deb/appimage 依赖）
```

Linux 上 `--no-bundle` 的产物位于：

```
src-tauri/target/release/ember-browser
```

图标位于 `src-tauri/icons/`（由 `app-icon.png` 生成；Android 图标已同步到 `src-tauri/gen/android/app/src/main/res/`，含自适应图标与深色背景）。

### Android APK 构建

依赖：Android SDK（`platforms/android-37.0`、`build-tools/36.0.0`、`platform-tools`）、NDK `27.0.12077973`、JDK 17、Rust `aarch64-linux-android` 目标，以及仓库内已包含自定义 Kotlin / 清单 / 图标 / Gradle 配置的 `src-tauri/gen/android/` 工程（被 `.gitignore` 忽略的 `tauri.settings.gradle`、`generated/`、`tauri.build.gradle.kts` 等脚手架文件会在构建时由 Tauri CLI 自动补齐）。

```bash
export PATH="$HOME/.cargo/bin:$PATH"
export ANDROID_HOME=/opt/android-sdk ANDROID_SDK_ROOT=/opt/android-sdk
export NDK_HOME=/opt/android-sdk/ndk/27.0.12077973 ANDROID_NDK_HOME=$NDK_HOME
export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-arm64

# 仅在需要从头重新生成 Android 工程时执行（会重建 gen/android，注意备份自定义 Kotlin 源码）
# pnpm tauri android init --ci --skip-targets-install

# 真实构建 release APK：pnpm build → Rust release → Gradle assembleUniversalRelease → 签名
pnpm tauri android build --apk --target aarch64 --ci
# 产物：src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release.apk
cp src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release.apk Ember-0.1.0-android-arm64.apk
```

**签名**：`src-tauri/gen/android/app/build.gradle.kts` 读取 `src-tauri/android-signing/keystore.properties`（`storeFile=../../android-signing/ember-release.keystore`，alias `ember`，PKCS12，RSA 2048）；该文件不存在时 release 会输出未签名包。keystore 与口令文件仅供本地侧载构建使用，已加入 `.gitignore`；若需覆盖安装已安装的 Ember，必须继续使用同一 keystore。`--debug` 构建由 Android Debug 证书签名。

#### aarch64 宿主上的工具链变通

本构建环境是 Ubuntu 24.04 **aarch64**，而 Android SDK build-tools（aapt2 / zipalign 等）与 NDK 预编译工具链提供的都是 **x86_64** 二进制，Rust 目标又是 Android aarch64，因此做了以下适配（均不影响 Linux 桌面构建）：

- **Rust 链接**：`.cargo/config.toml` 不随仓库发布，需在 aarch64 宿主本地创建（x86_64 宿主无须该文件，NDK 自带 clang 可直接运行）：

  ```bash
  mkdir -p .cargo
  cat > .cargo/config.toml <<EOF
  [target.aarch64-linux-android]
  linker = "$PWD/scripts/android-clang"

  [env]
  CC_aarch64_linux_android = "$PWD/scripts/android-clang"
  AR_aarch64_linux_android = "/usr/bin/ar"
  EOF
  ```

- **aapt2**：`src-tauri/gen/android/gradle.properties` 使用相对路径 `android.aapt2FromMavenOverride=../../../../scripts/aapt2`（相对 app 模块目录解析，覆盖路径的文件名必须以 `aapt2` 结尾）让 AGP 使用 `scripts/aapt2`。该脚本在 x86_64 宿主直接执行 `build-tools/36.0.0/aapt2`；在 aarch64 宿主则通过 `qemu-x86_64-static -L /tmp/amd64-root` 运行 x86_64 版 aapt2。`/tmp/amd64-root` 由 amd64 的 `libc6`（2.39-0ubuntu8.14）与 `libgcc-s1`（14.2.0-4ubuntu2~24.04.2）`.deb` 解压得到，并创建了 `lib64 -> usr/lib64`、`lib -> usr/lib` 软链；若 `/tmp` 被清理，可用 `dpkg -x` 重新解压，或通过 `ANDROID_AMD64_ROOT` 指向其他目录。
- **原生库剥离**：Rust release profile 已设置 `strip = true`；同时在 `app/build.gradle.kts` 的 release 打包中保留 `*/arm64-v8a/*.so` 调试符号，避免 AGP 调用 x86_64 NDK `llvm-strip`。
- **验证包装脚本**：`scripts/android-clang --version`、`scripts/aapt2 version` 应分别输出 clang 版本与 `Android Asset Packaging Tool (aapt) 2.20-…`。

### 桌面冒烟测试（仅 Linux）

依赖：`Xvfb`、`xdotool`、`dbus-daemon`、ImageMagick（`import` 命令）、可执行文件已构建。脚本会自行启动 Xvfb（1500×960）、会话 DBus 与静态 fixture HTTP 服务，使用隔离的临时 HOME，并在结束时清理。

```bash
pnpm test:engine
# 或指定二进制：
EMBER_BIN=/path/to/ember-browser node tests/engine-smoke.mjs

# 调试时可保留隔离 HOME：
KEEP_SMOKE_HOME=1 node tests/engine-smoke.mjs
```

> 脚本优先使用 80 端口构造短地址（例如 `127.0.0.1/demo/index.html`），以适配通过 xdotool 注入地址栏文本的测试方式；无权限绑定 80 端口时自动回退随机端口。Xvfb 环境设置了 `WEBKIT_DISABLE_COMPOSITING_MODE=1`、`WEBKIT_DISABLE_DMABUF_RENDERER=1`、`LIBGL_ALWAYS_SOFTWARE=1`，以稳定软件渲染。

## 快捷键

macOS 上 Ctrl 对应 ⌘，Alt 对应 ⌥。网页内与外框内均可使用（浮层打开时全局快捷键暂停，避免与浮层交互冲突）。

| 分类 | 操作 | 快捷键 |
| --- | --- | --- |
| 标签页 | 新建标签页 | Ctrl + T |
| 标签页 | 关闭当前标签页 | Ctrl + W |
| 标签页 | 恢复已关闭的标签页 | Ctrl + Shift + T |
| 标签页 | 下一个 / 上一个标签页 | Ctrl + Tab / Ctrl + Shift + Tab |
| 导航 | 后退 / 前进 | Alt + ← / Alt + →（亦可 Ctrl + [ / Ctrl + ]） |
| 导航 | 刷新 / 强制刷新 | Ctrl + R（F5）/ Ctrl + Shift + R |
| 导航 | 聚焦地址栏 | Ctrl + L |
| 页面 | 在页面中查找 | Ctrl + F |
| 页面 | 放大 / 缩小 / 重置缩放 | Ctrl + = / Ctrl + - / Ctrl + 0 |
| 页面 | 收藏当前页面 | Ctrl + D |
| 工具 | 历史记录 | Ctrl + H |
| 工具 | 书签 | Ctrl + Shift + B |
| 工具 | 下载 | Ctrl + J |
| 工具 | 设置 | Ctrl + , |
| 工具 | 快捷键表 | ? |
| 工具 | 命令面板 | Ctrl + K |

补充：Esc 关闭查找条 / 浮层，或在加载中停止加载。

## 已知限制与如实说明

以下限制是当前实现的真实边界，不是占位功能：

1. **强制刷新（Ctrl + Shift + R）** 目前与普通刷新相同，不会绕过缓存或清除站点缓存。
2. **下载 UI** 仅显示「开始下载 / 下载完成 / 下载失败」状态与最终路径、大小，不提供实时百分比、暂停或取消。
3. **页内查找** 在 Linux 桌面端基于子 WebView 的 `window.find` 实现，仅显示「已匹配 / 无匹配」而非匹配总数；不显示高亮计数，匹配高亮由 WebKit 原生行为决定。浏览器预览中查找条显示「桌面端可用」，不执行页内查找。
4. **浏览器预览限制**：`pnpm dev` 在普通浏览器中运行时不会创建原生子 WebView；页面渲染、前进后退与标题同步依赖同源 iframe 回退，跨域 iframe 无法读取地址 / 标题；窗口最小化 / 最大化 / 拖动 / 关闭、系统窗口标题同步、真实下载落盘与 `window.find` 查找仅在 Tauri 桌面端生效。预览模式下下载记录不会被真实触发。
5. **Linux 下载实现细节**：wry 0.58 会在共享 WebContext 上注册默认的 `download-started` 处理器并抢先决定保存位置（在本环境会写到进程当前目录）。Ember 在 Linux 上不使用 Tauri 的 `on_download`，而是在创建每个标签页时先断开 WebContext 上已有的 `download-started` 处理器，再接入 Ember 自己的 WebKitGTK 处理逻辑，设置目标路径并监听完成 / 失败。Windows / macOS 仍保留 Tauri `on_download` 分支，但在本环境未运行验证。
6. **跨平台验证范围**：桌面端仅在 **Linux aarch64（Ubuntu 24.04，WebKitGTK 2.52.6）** 上完成构建与真实验证。Windows（WebView2）与 macOS（WKWebView）代码路径已按条件编译保留，但未在对应系统上运行测试，不能视为已验证。
7. **打包安装包**：桌面端仍只使用 `tauri build --no-bundle` 生成独立可执行文件，未在此环境生成 `.deb` / `.rpm` / AppImage 等桌面安装包；Android 端已生成并签名 release APK（见「Android APK」）。
8. **标签页会话持久化**：重启后恢复工作区、标签页 URL / 标题 / 缩放与历史记录等会话状态，原生 WebView 按需懒创建（不会在启动时一次性创建所有 WebView）。
9. **Android 未做真机验证**：本环境没有 Android 真机或模拟器，APK 只完成了构建、R8 打包、签名 / 对齐与清单结构校验，以及前端桥接模拟测试（`tests/android-bridge-smoke.mjs`）。原生 WebView 叠加层定位、系统栏 / 输入法 insets、`DownloadManager` 落盘、系统返回键、页内查找与缩放手感等运行时行为需要在真机上确认。
10. **Android 与桌面端的功能差异**：
    - 页内快捷键桥（注入子 WebView 的 Ctrl/⌘ 转发脚本）未在 Android 叠加 WebView 中实现；外框快捷键仅在主界面（地址栏 / 工具栏）获得焦点时生效。
    - `target="_blank"` 与 `window.open` 默认在当前标签页加载，未实现新标签页回调。
    - 不提供独立开发者工具窗口（`openDevtools` 为空操作）。
    - 页内查找通过系统 WebView `findAllAsync` / `findNext` 实现，匹配高亮由 WebView 决定，同样只回传「已匹配 / 无匹配」。
    - 下载由系统 `DownloadManager` 执行，只回传开始 / 完成 / 失败与最终大小，无实时百分比 / 暂停 / 取消；Android 7–9 落在应用专属外部下载目录。
    - APK 使用自签名 release 证书（可侧载安装，不是 Play Store 上架签名），minSdk 24、targetSdk 37，仅含 `arm64-v8a` ABI。

## 测试覆盖

### 浏览器预览 E2E（`tests/e2e.mjs`，12 步）

01 起始页与工作区栏渲染 · 02 地址栏本地建议与导航 · 03 标签内跳转与前进 / 后退 · 04 收藏与书签视图（含手动添加、二次确认移除） · 05 历史记录分组 / 筛选 / 移除 / 跳转 · 06 工作区新建、私密空间不写历史 / 已关闭标签页、编辑与删除 · 07 设置、外观实时生效与清除数据弹窗 · 08 新标签页与添加快捷方式 · 09 命令面板搜索 / 键盘执行 / 空态 / 打开快捷键表 · 10 问号快捷键表与侧边栏折叠 · 11 清除本地记录只移除历史 / 下载 / 已关闭标签页 · 12 重载恢复当前标签页、设置、书签与快捷方式。

运行结果（本环境）：**12/12 通过**，无 console error / page error。

### Linux 桌面冒烟（`tests/engine-smoke.mjs`，10 步）

真实启动 `src-tauri/target/release/ember-browser`：

01 启动无边框主窗口并显示起始页 · 02 地址栏导航到本地页面并创建原生子 WebView · 03 网页内 Ctrl + T 快捷键桥与新标签自动聚焦地址栏 · 04 点击链接进入长文页并通过 Ctrl + F 查找（WebView 保持可见） · 05 Ctrl + L 再次导航、Alt + ← / → 前进后退、Ctrl + = 缩放 · 06 网页内触发真实下载，产物写入隔离 HOME 的 `Downloads/Ember` 并校验 46,233 字节与 SHA-256，Ctrl + J 打开下载视图 · 07 从网页切回外框、Ctrl + K 命令面板（遮挡并暂挂原生 WebView）、执行命令、Esc 恢复 · 08 Ctrl + , 设置并滚动到运行时信息（WebKitGTK 版本、平台、下载目录） · 09 点击自定义标题栏关闭按钮结束进程 · 10 相同 HOME 重新启动，恢复会话与本地存储，原生 WebView 懒创建。

断言依据包括窗口标题（`xdotool getwindowname`，如 `Ember 测试页 — Ember`、`长文页面 · Ember Demo — Ember`）、本地 fixture 的请求计数、下载文件哈希与进程退出状态；每步均保存 `screenshots/desktop-*.png` 供人工检查。

运行结果（本环境）：**10/10 通过**。

### Android 原生桥接冒烟（`tests/android-bridge-smoke.mjs`，7 步）

用 Playwright 以 Android 手机 UA（412×915、`isMobile`、`hasTouch`）打开前端，并注入模拟的 `window.isTauri = true` 与 `window.EmberNative` 桥（记录所有调用、回传原生事件）：

01 Android 外壳布局：`data-platform=android`、隐藏桌面标题栏、侧栏默认折叠、无 iframe 回退 · 02 地址栏导航通过原生桥创建标签（校验视口内整数坐标与内容区尺寸、focus）、标题事件同步标题与本地历史 · 03 刷新与二次导航复用同一标签（`reload` / `navigate`，不重复 `createTab`） · 04 打开命令面板时 `activate(null)` 隐藏原生网页、Esc 关闭后恢复并归还焦点 · 05 下载事件（started / finished）与下载页渲染文件名、大小 · 06 设置页解析 `runtimeInfo` 显示 Android System WebView 版本、平台、下载目录 · 07 无控制台错误与页面异常。

运行结果（本环境）：**7/7 通过**，无 console error / page error。

### Android APK 静态校验

- `aapt2 dump badging`：`package: name='app.ember.browser' versionCode='1000' versionName='0.1.0'`、`minSdkVersion 24`、`targetSdkVersion 37`、`application-label:'Ember'`、`native-code:'arm64-v8a'`、自适应图标 `res/BW.xml`。
- `unzip -l`：`classes.dex`（约 1.49 MB）、`lib/arm64-v8a/libember_browser_lib.so`（约 4.70 MB，ELF aarch64）、`AndroidManifest.xml`、`resources.arsc`；仅含 arm64-v8a 原生库。
- `apksigner verify --verbose --print-certs`：`Verifies`，v2 签名通过，签名者 `CN=Ember, O=Ember Browser, C=CN`。
- `zipalign -c 4`（经 qemu 运行 x86_64 zipalign）：`Verification successful`。
- `AndroidManifest.xml` 清单：`usesCleartextTraffic=true`、`windowSoftInputMode=adjustResize`、无 `debuggable` 标志。
- `classes.dex` 中保留 `Lapp/ember/browser/EmberWebEngine;`、`EmberNative` 与 `window.__emberNativeEvent` 桥接字符串。
- 上述校验不代表真机运行通过；真机安装与交互未验证（见「已知限制」第 9 条）。
