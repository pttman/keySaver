# keySaver

**API Key 只显示一次，也不该让你每次都重新创建。**

一个专注于「存好、找回、快速复制」的本地加密 API Key 管理工具。按服务建立配置，在一个配置里保存多条有名称的密钥。无需注册、无需后端，支持 Windows 桌面版和浏览器版。

A local, encrypted API key manager for developers. Organize named keys by service, find them instantly, and copy with one click.

[下载 Windows 便携版](https://github.com/pttman/keySaver/releases/latest) · [发布记录](https://github.com/pttman/keySaver/releases) · [反馈问题](https://github.com/pttman/keySaver/issues)

![keySaver 深色界面](docs/screenshot.png)

> 截图中的数据均为演示占位符，不能调用任何 API。

## 解决什么痛点

| 你遇到的问题 | keySaver 的处理方式 |
| --- | --- |
| API Key 创建后只显示一次，回头找不到，只能重建 | 创建时存入本地加密保险库，随时按名称检索、复制 |
| 密钥散落在笔记、聊天和配置文件中 | 按服务建立配置，集中记录服务商、Base URL 和多条密钥 |
| 同一个服务有开发、生产、备用密钥，分不清用途 | 每条密钥都有独立名称、环境和备注，分别显示、分别复制 |
| 明文保存容易被误发或被别人直接看到 | 主密码解锁、AES-256-GCM 加密、闲置自动锁定 |
| 换电脑怕丢数据，误删后难找回 | 加密备份导入导出、回收站恢复，桌面版保留上次写入备份 |

## 功能亮点

- **一个配置，多条密钥**：按服务集中管理，每条密钥独立命名；支持批量录入、编辑和移动。
- **快速找到，直接复制**：搜索配置、密钥、服务商、标签和备注；支持环境筛选、最近使用与排序。
- **保存在本地**：主密码加密，无账号、无后端；支持自动锁定和临时查看。
- **备份与找回**：导出加密备份、导入恢复、回收站；桌面版支持导入合并。
- **补齐上下文**：记录 Base URL、管理地址、标签、备注和到期日期。
- **两种深色视图**　卡片视图按服务分组，列表视图适合逐行查找。顶部波纹可暂停，也会跟随系统减少动态效果设置。

## 下载与使用

[GitHub Releases](https://github.com/pttman/keySaver/releases/latest) 提供已发布的 Windows 版本。Tauri 版文件名为 `keySaver.exe`，v1.1.0 的 Electron 版为 `keySaver-dark.exe`。Tauri 版需安装 [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)，无需安装 Node.js 或 Rust。

首次启动为演示空间，示例密钥均为无效占位符。点击「创建我的保险库」，设置至少 8 位主密码，即可进入空白的个人保险库。先新建服务配置，再添加具名 API Key。

## 桌面版

Windows x64 桌面版使用 Tauri 2，界面由系统 WebView2 渲染。构建后双击 `release/tauri/keySaver.exe` 即可运行。旧版与新版使用同一个保险库，切换前请先关闭另一个版本。

从源码构建需要 Node.js、Rust stable MSVC 工具链、Visual Studio C++ 生成工具和 Windows SDK。环境配置参见 [Tauri 开发准备](https://v2.tauri.app/start/prerequisites/)。

```powershell
npm ci
npm run dist
```

生成的 EXE 和 SHA256SUMS.txt 位于 `release/tauri/`。使用 `npm start` 可编译并启动。浏览器版仍可单独构建，桌面版内嵌的前端资源取自 `dist-tauri/`。

桌面版将窗口按钮融入顶部导航，可拖动顶部空白处或双击最大化。点击「全部配置」「最近使用」或「回收站」切换范围。用 Ctrl + K 搜索，或按环境筛选、按名称和时间排序。工具栏中的卡片与列表按钮可切换布局，应用会记住上次的选择。窄屏自动改为单列。旧归档记录仍在全部配置中，原始元数据与密钥内容保留。

应用采用荧光绿六边形钥匙孔标识。`public/brand-logo.png` 是深色背景适用的完整标识，`public/brand-mark.png` 是独立图标。安装 Pillow 后运行 `python scripts/prepare-icons.py` 可从独立图标生成 Windows 图标和浏览器 ICO。

桌面版沿用原应用的 `%APPDATA%/keysaver/vault.json`。原 scrypt 保险库在成功解锁后迁移为新版加密格式，原文件保留为 `vault.json.legacy.bak`，每次写入另保留 `vault.json.bak`。旧版每条记录变成一个配置板块，保留全部具名密钥、标签、备注、日期；原有 6 位主密码仍可解锁，新设主密码至少 8 位。新版格式请用新版程序打开。

桌面版用原生文件对话框导入/导出备份；解锁后导入按 ID 合并，保留更新时间较新的记录，兼容原 `.keysaver` 和浏览器加密备份。锁定时恢复备份会要求确认替换。浏览器和桌面保险库分别存储，通过备份迁移。

复制密钥后 30 秒自动清理桌面剪贴板；期间复制了其他内容则予以保留。关闭软件时也清理仍留在剪贴板中的本次密钥。

## 源码启动

Windows 安装 Node.js 后，可双击 `start-keySaver.cmd`：首次使用会安装依赖，随后启动本地服务并自动打开浏览器。使用期间请保留命令窗口。

需要 Node.js 20.19+ 或 22.12+（建议 Node.js 24）。在项目目录运行：

```powershell
npm ci
npm run dev
```

浏览器打开 http://127.0.0.1:5173 。首次打开为演示空间，所有示例密钥均为无效占位符。点击「创建我的保险库」设置主密码，进入空白的个人保险库。

## 功能

- 新建配置，记录名称、服务商和 Base URL；创建时支持一次录入多条具名密钥。
- 每个配置可添加多个 API Key，分别显示名称、环境并复制、编辑、移动到其他配置。
- 密钥支持标签、管理地址、备注和到期日期。
- 按配置、密钥名称、服务商、标签或备注搜索，快捷键 Ctrl / Cmd + K。
- 一键复制、临时显示密钥（15 秒后隐藏）、最近使用。
- 回收站、恢复和确认后永久删除。
- 配置和密钥分别支持删除、回收站与恢复；永久删除配置时会明确显示所含密钥数。
- 环境筛选、排序、深色配置面板，适配手机。
- 主密码解锁，手动锁定，闲置 5 分钟自动锁定。
- 加密备份导出及恢复，修改主密码，其他页面更新时自动锁定旧页面。
- 自动兼容旧版平铺密钥数据和加密备份：按服务商归组，保留全部密钥名称、备注和状态。

## 存储与安全边界

桌面与浏览器版均不需要后端，不调用服务商 API，不传输密钥，也不依赖外部字体或图片服务。使用 Web Crypto：AES-256-GCM，PBKDF2-SHA256 600,000 次迭代，随机 16 字节盐和每次加密更新的 12 字节 IV。主密码不被存储，加密密钥不可导出。Rust 桌面进程负责原子写入、加密备份、旧文件解密和原生剪贴板操作，渲染进程不能直接访问文件系统。

浏览器版保险库以加密 JSON 存储在当前站点的 localStorage。必须使用 localhost 或 HTTPS，且浏览器需支持 Web Crypto、Clipboard API。不同浏览器、端口、域名分别存储数据，不支持自动跨设备同步。请固定使用同一地址，并定期导出备份。浏览器版导入会替换当前保险库，已有保险库需要勾选确认后才能替换。

主密码遗失无法找回；清理站点数据前应先导出备份。修改主密码后，请重新导出备份，旧备份仍需旧密码。解锁时，密钥存在页面内存；本地加密不能防御已被控制的设备、恶意浏览器扩展或站点代码篡改。浏览器版复制的密钥不会自动清除。到期状态来自用户填写的日期，属于应用内提示；无法验证密钥真实有效性，也不会撤销服务商处的密钥。

## 构建与验证

```powershell
npm run build
npm run preview
npm test
npm run test:desktop
npx playwright install chromium
npm run test:e2e
```

如已安装 Chrome，也可跳过测试浏览器下载，使用 PowerShell 运行：

```powershell
$env:PLAYWRIGHT_CHANNEL = 'chrome'
npm run test:e2e
```

构建输出为 `dist/`，可部署至静态站点（生产环境使用 HTTPS）。`preview` 地址为 http://127.0.0.1:4173 ，与开发环境的浏览器保险库相互独立，请通过加密备份迁移。

桌面测试先运行 Rust 文件写入测试，再用临时目录启动实际 EXE，验证旧库解锁、迁移备份、窗口控制、密钥管理、合并及重载。桌面测试跳过原生文件选择框。测试环境中可设置 `$env:KEYSAVER_TEST_CLIPBOARD = '1'` 验证 30 秒自动清理与退出清理，这项测试会改写系统剪贴板。

## 技术栈

React 19 · Vite 6 · Tauri 2 · Rust · WebView2 · Web Crypto · Lucide · Playwright
