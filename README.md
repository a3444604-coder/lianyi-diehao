# 叠号（自用版）

把多个 AI 平台账号装进一个应用：各自独立登录、互不串号，可拉群协作、按账号分代理、本地加密备份迁移。基于 Tauri 2，支持 macOS（Apple Silicon / Intel）、Windows、Android； iOS 未签名包需自签（见下方说明）。

**当前版本：v0.9.15** · [下载页（GitHub Release v0.9.15）](https://github.com/a3444604-coder/lianyi-diehao/releases/tag/v0.9.15) · [English README](README.en.md)

## 项目介绍

这是基于开源项目 [ldjx7/multi-agent-account-manager](https://github.com/ldjx7/multi-agent-account-manager) 的自用修改版（Apache-2.0，见 [LICENSE](LICENSE)）。目标是把多账号日常使用做得安静、本地、可控：不连原作者服务器、不上报数据、换设备靠本地加密备份迁移。

与原版的主要区别：

- 删除遥测、热更新、云同步、IM 通道、MCP 桥、福利抽奖、赞助与公告拉取，不连接原作者服务器；对应 UI 入口已隐藏。
- 保留并恢复：多账号隔离、群聊协作、额度查看、代理池（sing-box 订阅解析 / 测速 / 本地运行）、本地加密备份导出导入（备份入口已恢复）。
- 应用标识 `com.lianyi.diehao`，覆盖安装不丢数据；新装为空数据，不含任何人的账号信息。
- 发布包统一上传到本仓库 GitHub Release，方便电脑与手机下载同一版本。

## 功能概览

- **多账号隔离**：每个账号独立登录会话，切换不串号；可改备注名区分账号。
- **群聊协作**：把多个 AI 账号拉进一个群一起干活。
- **额度查看**：在账号列表查看各账号额度 / 用量。
- **代理池**：一账号一节点，支持订阅链接解析与手动节点，内置 sing-box 本地运行与测速；也可单账号独立代理或全局前置线路代理。
- **本地加密备份**：导出 `.maam` 加密备份（AES-256-GCM），电脑 ↔ 手机迁移账号、群聊与 Cookie 登录态；导入为合并，不删本机已有账号。
- **跨平台**：macOS 双架构、Windows x64、Android arm64 均有安装包；iOS 为未签名 IPA，需自签安装。

## 下载与安装（v0.9.15）

到 [Release v0.9.15](https://github.com/a3444604-coder/lianyi-diehao/releases/tag/v0.9.15) 下载对应平台包。所有包均未做商业代码签名，系统会弹安全提示，按下面处理：

| 平台 | 文件 | 下载 | 安装 |
| --- | --- | --- | --- |
| macOS（Apple Silicon，M1/M2/M3/M4） | `diehao-mac-arm64.dmg` | [下载](https://github.com/a3444604-coder/lianyi-diehao/releases/download/v0.9.15/diehao-mac-arm64.dmg) | 拖进「应用程序」；提示“已损坏 / 无法验证”时执行 `xattr -rd com.apple.quarantine /Applications/叠号.app` 后再打开 |
| macOS（Intel） | `diehao-mac-intel.dmg` | [下载](https://github.com/a3444604-coder/lianyi-diehao/releases/download/v0.9.15/diehao-mac-intel.dmg) | 同上 |
| Windows x64 | `diehao-windows-x64-setup.exe` | [下载](https://github.com/a3444604-coder/lianyi-diehao/releases/download/v0.9.15/diehao-windows-x64-setup.exe) | SmartScreen 弹窗点「更多信息 → 仍要运行」 |
| Android（arm64） | `diehao-android-arm64.apk` | [下载](https://github.com/a3444604-coder/lianyi-diehao/releases/download/v0.9.15/diehao-android-arm64.apk) | 允许“安装未知应用”后直接装；签名与旧版不一致时先导出备份、卸载旧版再装 |
| iOS | 未签名 `.ipa` | 见 Release 说明 | 不能直接装，需自签：AltStore / SideStore / 爱思助手等用自己的 Apple ID 签名后安装，免费签名 7 天过期需续签 |

> 不确定 Mac 芯片：左上角苹果菜单 →「关于本机」，芯片写 Apple M 系列选 arm64，写 Intel 选 intel。

## 快速开始

1. 左侧选平台，点「+ 新增」登录账号。Google 登录被拦时，在 Chrome 登录好后导出 Cookie 粘贴导入。
2. 每个账号独立会话，切换不串号；可给账号改备注名区分。
3. 需要几个 AI 一起干活时拉群协作；额度在账号列表查看。

## 代理池

账号多怕同 IP 限流时用代理池（一账号一节点）：

1. 账号管理页顶部点「代理池」→「新建代理池」。
2. 填订阅链接点「拉取解析」，或切「手动节点」填 `vmess://` / `vless://` / `ss://` / `trojan://` / `hysteria2://` / `tuic://` / `anytls://` / `http://` / `socks5://` 节点。
3. 勾选要分配的账号并保存；可点「测速」看节点延迟。代理只在本机随机端口供绑定账号使用，不改系统代理。
4. 也可给单个账号填独立代理（HTTP / HTTPS / SOCKS5），或开「全局前置线路代理」做二级中转。

订阅链接只会发往你自己填的地址拉取节点，不上报任何服务器。订阅链接含个人令牌，不要发给别人。

## 备份与迁移（电脑 ↔ 手机共享数据）

数据全部存本地，不上传。换设备或给手机同步账号设置，用本地加密备份：

1. 导出：同步 → 文件导入导出 →「导出加密备份（.maam）」，设口令（至少 4 位）点「导出备份」。包含账号、时区、群聊与 Cookie 登录态；要带代理配置先打开对应开关。
2. 把 `.maam` 文件传到另一台设备（微信 / 数据线 / 网盘均可，文件已 AES-256-GCM 加密）。
3. 导入：同一页面「导入并解密备份」，选文件输口令。导入是合并，不删除本机已有账号。
4. 口令忘了无法找回；备份文件和口令不要一起发给别人。

覆盖安装新版（同一应用标识 `com.lianyi.diehao`）数据自动保留，备份只是保险。

## 隐私

- 不含遥测、云同步、公告拉取，不连接原作者服务器。
- 账号、Cookie、代理与备份数据默认只存本地；只有你主动填的订阅链接会被请求。
- 详见 [PRIVACY.md](PRIVACY.md)。

## 常见问题

- **打开提示已损坏（macOS）**：未签名应用被隔离，按上面 `xattr` 命令处理。
- **代理池拉取失败**：先确认订阅链接在浏览器能打开；节点测速全红多半是本机网络或订阅过期。
- **iOS 装不上**：未签名 ipa 必须自签；免费 Apple ID 签名 7 天过期，过期重签即可，数据一般保留（先备份更稳）。
- **Android 升级装不上**：签名不一致，先导出备份、卸载旧版、装新版、导入备份。
- **换电脑 / 换手机**：用加密备份导出导入，不要直接拷应用数据目录。

## 本地开发与构建

```bash
npm ci
npm run tauri dev      # 开发
npm run tauri build    # 本机平台打包
```

云构建与发布：

| 平台 | 构建方式 | 产物 |
| --- | --- | --- |
| macOS Apple Silicon | Codemagic `macos-dmg-arm64` / GitHub Actions `release-build` | `diehao-mac-arm64.dmg` |
| macOS Intel | Codemagic `macos-dmg` / GitHub Actions `release-build` | `diehao-mac-intel.dmg` |
| Android arm64 | Codemagic `android-apk` / GitHub Actions `release-build` | `diehao-android-arm64.apk` |
| iOS | Codemagic `ios-ipa` | 未签名 `.ipa`（需自签） |
| Windows x64 | GitHub Actions `windows.yml`（Windows NSIS） | `diehao-windows-x64-setup.exe` |

产物统一上传到 GitHub Release；`upload-release-artifact` 工作流可把 Codemagic / GitHub Actions 产物转存到指定 Release。Codemagic 配置见 `codemagic.yaml`，GitHub Actions 配置见 `.github/workflows/`。

## 仓库结构

- `src/`：前端界面（React + TypeScript + Vite）
- `src-tauri/`：Tauri / Rust 后端与打包配置
- `scripts/`：构建辅助脚本（如 sing-box sidecar 拉取）
- `browser-extension/`：浏览器扩展相关代码
- `codemagic.yaml`：Codemagic 云构建工作流
- `.github/workflows/`：GitHub Actions 构建与发布工作流

## 致谢与许可

基于 [ldjx7/multi-agent-account-manager](https://github.com/ldjx7/multi-agent-account-manager) 修改，遵循 Apache-2.0 许可，见 [LICENSE](LICENSE)。本仓库为自用版，与原作者无隶属关系。
