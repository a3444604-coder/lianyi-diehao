**图文教程**: https://a3444604-coder.github.io/lianyi-diehao/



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








## 界面预览

<p align="center">
  <img src="docs/screenshots/desktop-v05-overview.png" alt="桌面端主界面" width="90%" />
</p>

<p align="center">
  <img src="docs/screenshots/desktop-group-chat.png" alt="多 AI 群聊" width="49%" />
  <img src="docs/screenshots/desktop-v05-proxy-pool.png" alt="内置路由器代理池" width="49%" />
</p>

<p align="center">
  <img src="docs/screenshots/android-muse-accounts.png" alt="移动端账号与额度" width="210" />
  <img src="docs/screenshots/android-muse-chat.png" alt="移动端独立对话" width="210" />
  <img src="docs/screenshots/desktop-v05-cue-roles.png" alt="Cue 多角色" width="380" />
</p>

## 下载与安装（v0.9.15）








到 [Release v0.9.15](https://github.com/a3444604-coder/lianyi-diehao/releases/tag/v0.9.15) 下载对应平台包。所有包均未做商业代码签名，系统会弹安全提示，按下面处理：








| 平台 | 文件 | 下载 | 安装 |
| --- | --- | --- | --- |
| macOS（Apple Silicon，M1/M2/M3/M4） | `diehao-mac-arm64.dmg` | [下载](https://github.com/a3444604-coder/lianyi-diehao/releases/download/v0.9.15/diehao-mac-arm64.dmg) | 拖进「应用程序」；提示“已损坏 / 无法验证”时执行 `xattr -rd com.apple.quarantine /Applications/叠号.app` 后再打开 |
| macOS（Intel） | `diehao-mac-intel.dmg` | [下载](https://github.com/a3444604-coder/lianyi-diehao/releases/download/v0.9.15/diehao-mac-intel.dmg) | 同上 |
| Windows x64 | `diehao-windows-x64-setup.exe` | [下载](https://github.com/a3444604-coder/lianyi-diehao/releases/download/v0.9.15/diehao-windows-x64-setup.exe) | SmartScreen 弹窗点「更多信息 → 仍要运行」 |
| Android（arm64） | `diehao-android-arm64.apk` | [下载](https://github.com/a3444604-coder/lianyi-diehao/releases/download/v0.9.15/diehao-android-arm64.apk) | 允许“安装未知应用”后直接装；签名与旧版不一致时先导出备份、卸载旧版再装 |
| iOS | `diehao-ios-unsigned.ipa`（未签名） | [下载](https://github.com/a3444604-coder/lianyi-diehao/releases/download/v0.9.15/diehao-ios-unsigned.ipa) | 不能直接装，需自签：AltStore / SideStore / 爱思助手等用自己的 Apple ID 签名后安装，免费签名 7 天过期需续签 |








> 不确定 Mac 芯片：左上角苹果菜单 →「关于本机」，芯片写 Apple M 系列选 arm64，写 Intel 选 intel。








## 快速
