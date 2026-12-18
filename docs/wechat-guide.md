# LovePaper · 微信聊天导出接入页

2026-12-18 新增。面向国内用户的微信导出「快捷接入」入口：解决 Moect 下载打不开、安装失败、导出文件选错三个问题。

## 线上地址

| 内容 | 地址 |
| --- | --- |
| 接入页（CloudBase 静态托管） | https://wyfnew1-d4gbbnjm857cdc658-1380331906.tcloudbaseapp.com/wechat-guide/ |
| 国内镜像（Windows 安装版 v2.0.0） | 同目录下 `/mirror/Moect-2.0.0-Setup-x64.exe` |
| Moect 官方发布页 | https://github.com/mofan6/Moect/releases |
| 官网 | https://mofan6.github.io/moect/ |
| 首页入口 | `scripts/build-static.js` 构建时向首页 header 注入「微信导出」，并把首页微信指南按钮指向接入页 |

## 页面内容

- 自动识别设备（`wechat-guide.js`，纯前端，无数据上报）：Windows 推荐安装版、手机/平板提示改电脑、Mac 说明预览版限制、Linux 给官方发行包说明。
- 四步流程：准备微信 4.x → 连接 Moect → 导出单会话 JSON → 拖进 LovePaper。
- 下载区：Windows 安装版（国内镜像 + GitHub 官方源 + SHA-256 + PowerShell 校验命令）、Windows 便携版、macOS 预览版。
- 排障 FAQ 8 条：GitHub 打不开、WebView2/双击没反应、Windows 版本不支持、SmartScreen/杀毒拦截、闪退/找不到微信、Mac 限制、手机不可直接导出、LovePaper 读不出文件。
- 镜像合规：Moect 为 GPL-3.0，镜像目录附 `LICENSE` 全文与源码链接；安装包未修改，SHA-256 与官方发布一致。

## 2026-12-18 发布版本

- 最新 release：Moect **v2.0.0**（2026-12-18 发布；官方站首页当时仍展示 v1.4.1，以 GitHub Release v2.0.0 为准）。
- `Moect-2.0.0-Setup-x64.exe`：76,629,353 字节（73.1 MiB），SHA-256 `499cab9968a3ab72c12c9f226e8f976b65ab991c81414dd0d561076eb3ab6d0e`。
- 便携版 `Moect-2.0.0-Windows-x64.zip`：94,517,497 字节（90.1 MiB）。
- macOS 预览版 `Moect-2.0.0-macOS-arm64.zip`：65,463,112 字节（62.4 MiB）；仅 M 系列 + macOS 14+，仅本地备份，未公证。
- 资源限制参考：CloudBase 免费体验版静态托管流量 460 资源点/GB，约 33 点/次下载 Windows 安装版；镜像消耗环境资源点，后续若流量超出需评估是否下线镜像。

## 部署（CloudBase，需先 `tcb login`）

镜像安装包不入 Git 仓库（体积大）。部署时在本地准备 staging 目录：

```bash
mkdir -p /tmp/wechat-guide-deploy/mirror
cp cloudbase/wechat-guide/index.html cloudbase/wechat-guide/wechat-guide.css cloudbase/wechat-guide/wechat-guide.js /tmp/wechat-guide-deploy/
curl -L -o /tmp/wechat-guide-deploy/mirror/Moect-2.0.0-Setup-x64.exe \
  https://github.com/mofan6/Moect/releases/download/v2.0.0/Moect-2.0.0-Setup-x64.exe
# 校对 SHA-256 与上方一致
curl -L -o /tmp/wechat-guide-deploy/mirror/LICENSE \
  https://raw.githubusercontent.com/mofan6/Moect/main/LICENSE
tcb hosting deploy /tmp/wechat-guide-deploy /wechat-guide -e wyfnew1-d4gbbnjm857cdc658 --yes
```

验证：

```bash
curl -I https://wyfnew1-d4gbbnjm857cdc658-1380331906.tcloudbaseapp.com/wechat-guide/
curl -I https://wyfnew1-d4gbbnjm857cdc658-1380331906.tcloudbaseapp.com/wechat-guide/mirror/Moect-2.0.0-Setup-x64.exe
```

## 更新版本时

1. 从 GitHub `releases/latest` 确认正式版（不要只看官网首页，可能滞后）。
2. 更新 `index.html` 中版本号、文件大小、SHA-256、三个官方下载链接。
3. 重新下载镜像、校对哈希并 `tcb hosting deploy`；旧版安装包文件可保留或删除（新版本文件名不同，不会覆盖）。
4. 首页入口由 `scripts/build-static.js` 构建时注入（指向 CloudBase 接入页），公开仓库 `LovePaper-Web` 需在 GitHub Actions 手动运行 Deploy Static Site to GitHub Pages。
5. 私有仓库 `Jose-Moore` 的同步流程只覆盖 `index.html`、`style.css`、`src/*.js`、`treehole.*` 等白名单文件，**不包含** `scripts/build-static.js` 和云开发目录，因此不会覆盖公开仓的首页注入逻辑与接入页源码；官网首页内容仍以私有源同步的 `index.html` 为基础，再经公开仓的 `scripts/build-static.js` 注入入口。
