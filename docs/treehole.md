# LovePaper · 树洞（匿名评分与留言）

2026-12-16 接入。给每个来访的人一个不用登录的地方：给 LovePaper 打 1–5 星，或者留一句话。

## 线上位置

| 内容 | 地址 |
| --- | --- |
| 树洞页面 | https://javanaa.github.io/LovePaper-Web/treehole.html |
| 首页入口 | 页头导航「树洞」（`scripts/build-static.js` 在构建时注入） |
| 后端环境 | CloudBase 国内站 · 环境 `wyfnew1-d4gbbnjm857cdc658`（`wyfnew1`，ap-shanghai，免费体验版） |
| PG REST 基址 | `https://wyfnew1-d4gbbnjm857cdc658.api.tcloudbasegateway.com/v1/rdb/rest` |
| 服务桥页面 | `https://wyfnew1-d4gbbnjm857cdc658-1380331906.tcloudbaseapp.com/treehole-bridge/bridge.html` |

## 功能与规则

- 评分：1–5 星；同一浏览器（本地匿名设备标识的 SHA-256）只计一条，可随时改分；对外只暴露评分人数与平均分。
- 留言：纯文本，1–300 字；昵称选填（默认「匿名访客」，最长 20 字）；邮箱选填（只存库，不出现在任何 RPC 返回或页面中）。
- 先发后审：提交后立即展示（`status = visible`）；其他访客可点赞、举报。
- 防刷：同一设备 30 秒内最多 1 条、24 小时内最多 5 条；相同设备 24 小时内不能发重复内容；同一 IP（网关请求头 IP 的 MD5，不存原始 IP）24 小时内最多 12 条；同一设备对同一留言只能赞一次、举报一次。
- 自动隐藏：一条留言被 3 个不同设备举报后自动转为 `pending`，不再出现在公开列表；人工审核后可恢复或彻底隐藏。
- 匿名设备标识保存在浏览器 `localStorage`：`lovepaper.treehole.device.v1`，服务端只保存其哈希 `device_hash`。

## 架构

```
javanaa.github.io/LovePaper-Web/treehole.html
  └─(hidden iframe + postMessage)→ CloudBase 静态托管 /treehole-bridge/bridge.html
       └─(fetch + Authorization: Bearer <publishable key>)→ CloudBase PG REST /v1/rdb/rest/rpc/<fn>
            └─ SECURITY DEFINER 函数 → public.lp_* 表
```

本地调试（`localhost` / `127.0.0.1`）由 `src/treehole.js` 直接请求 PG REST，不经过桥；线上（GitHub Pages）走桥。

**为什么有桥页面：** 该 CloudBase 环境是免费体验版，`tcb gateway cors add javanaa.github.io` 返回 `OperationDenied.FreePackageDenied`（`CreateAuthDomain`，需个人版及以上），无法把 GitHub Pages 的源加入网关 CORS 白名单。CloudBase 静态托管默认域名已在白名单内，所以把转发请求的小页面放在该域名下，通过隐藏 iframe 与 `postMessage` 通信。升级到个人版后可直接在 `src/treehole.js` 中改用直连（`directRequest`）并下线桥页面。

## 数据库

迁移文件：`cloudbase/migrations/20261216144405_create_lovepaper_treehole.sql`（已应用）。

- `public.lp_ratings`：`device_hash` 唯一、`score`、时间戳。
- `public.lp_messages`：`nickname`、`content`、`email`、`status`（`visible` / `pending` / `hidden`）、`like_count`、`report_count`、`device_hash`、`ip_hash`。
- `public.lp_message_likes`：`(message_id, device_hash)` 主键。
- `public.lp_message_reports`：`(message_id, device_hash)` 主键、`reason`。

权限：`anon` / `authenticated` 对上述表无任何直接权限（已验证直接访问 REST 表返回 `permission denied`）；只能执行以下 `SECURITY DEFINER` RPC（`_lp_ip_hash` 及全部函数默认的 PUBLIC/anon 执行权限已回收）：

| RPC | 参数 | 说明 |
| --- | --- | --- |
| `lp_summary` | 无 | 评分人数、平均分、可见留言数 |
| `lp_list_messages` | `p_limit`(1–50，默认 20)、`p_offset`、`p_device` | 仅返回 `visible`，含 `liked` 标记 |
| `lp_rate` | `p_score`、`p_device` | 新增或更新本设备评分 |
| `lp_post_message` | `p_nickname`、`p_content`、`p_email`、`p_device` | 发表留言，返回 `{ok,id,createdAt,nickname,messageCount}` |
| `lp_like` | `p_message_id`、`p_device` | 点赞，幂等 |
| `lp_report` | `p_message_id`、`p_device`、`p_reason` | 举报，幂等；满 3 次转 `pending` |

失败返回 `{ "ok": false, "error": "<CODE>" }`：`DEVICE_REQUIRED`、`INVALID_SCORE`、`EMPTY_CONTENT`、`CONTENT_TOO_LONG`、`INVALID_EMAIL`、`RATE_LIMITED`、`DUPLICATE_CONTENT`、`NOT_FOUND`。

## 人工审核

CloudBase 控制台或 `tcb db execute` 均可。

```sql
-- 待审核列表
select id, nickname, content, report_count, created_at
  from public.lp_messages where status = 'pending' order by created_at desc;

-- 审核通过：恢复展示，清空举报计数与举报记录
delete from public.lp_message_reports where message_id = <id>;
update public.lp_messages set status = 'visible', report_count = 0 where id = <id>;

-- 彻底隐藏
update public.lp_messages set status = 'hidden' where id = <id>;
```

## 关键配置（可公开）

- Publishable Key（`role=anon`，仅能调用上面 6 个 RPC）：`src/treehole.js` 与 `cloudbase/treehole-bridge/bridge.html` 内各内嵌一份；KeyId `0idRnkC7RYyn7gO4jQhpjA`，名称 `lovepaper-treehole-publish`。
- 注意：**不要**把 API Key（`api_key` / `service_role`）放进前端或仓库。
- 环境默认 CORS 白名单包含 `wyfnew1-d4gbbnjm857cdc658-1380331906.tcloudbaseapp.com` 与 `localhost:*`，不包含 `javanaa.github.io`。

## 重新部署 / 更新

```bash
# 1) 数据库迁移（仅首次或新增迁移时）
cd <repo>
tcb db pg migration up --env-id wyfnew1-d4gbbnjm857cdc658

# 2) 桥页面（改了 cloudbase/treehole-bridge/bridge.html 后）
tcb hosting deploy ./cloudbase/treehole-bridge /treehole-bridge --env-id wyfnew1-d4gbbnjm857cdc658 --yes

# 3) 网站静态构建
npm ci --ignore-scripts --no-audit --no-fund
npm run build:static   # dist/ 含 treehole.html、treehole.css、src/treehole.js 与注入入口的 index.html

# 4) 发布到 GitHub Pages：在 GitHub Actions 手动运行
#    LovePaper-Web → Deploy Static Site to GitHub Pages（workflow_dispatch）
#    私有源 Jose-Moore 的 Sync approved webpage files to LovePaper-Web 也是手动触发；
#    同步清单已包含 treehole.html / treehole.css / src/treehole.js / cloudbase/* / docs/treehole.md / scripts/build-static.js。
```

## 本地验证

`qa/test-treehole.mjs`（puppeteer-core + 系统 Chromium）覆盖：本地直连的评分/改分/发留言/字数统计/点赞/举报/30 秒限频/刷新后保留评分、移动端无横向溢出、以及 `?bridge=1` 强制走 CloudBase 桥的加载与评分。运行前需在仓库根目录起 `python3 -m http.server 8000`。

## 已知限制与后续建议

- 免费体验版 CORS 白名单无法修改，因此依赖桥页面（多一次 iframe 加载，约数百毫秒）。
- 未接入敏感词库；当前靠先发后审 + 举报自动转 `pending` + 人工处理。
- 设备标识基于浏览器 `localStorage`，清缓存/换浏览器可再次评分（防刷强度有限，匿名场景的常规取舍）。
- 邮箱明文存储在数据库中，仅管理员可见；如需更高隐私可改为只存域名或哈希，或接入邮箱验证。
- 尚无管理后台：审核通过 SQL 完成；后续可做一个受登录保护的管理页/脚本。