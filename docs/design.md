# 格式研究与架构决策 · 2026-12-14

[Moect](https://github.com/mofan6/Moect) 提供 HTML、JSON、JSONL、TXT、CSV、Markdown 和 XLSX。按 [version.py](https://github.com/mofan6/Moect/blob/main/core/version.py) 读取到 1.4.0。以下为 main 上的文件快照，链接随上游变化。GitHub API 限流、压缩包 TLS 失败后通过 GitHub 连接器读取源码，未执行上游软件。

- [exporting.py](https://github.com/mofan6/Moect/blob/main/core/exporting.py#L246-L315) 文件对象 349db4e11d9ac41986a83b0f68e42cedccc0287b。单会话 JSON 为 metadata、messages、count，JSONL 为首行 {metadata} 加逐行消息。clean 会去除 content、packed_hex 和下划线开头的键。CSV 为时间、会话、发送者、类型、内容、消息ID，显示名和拼装内容可能损失身份与结构。HTML 有分片，TXT、Markdown 面向阅读，XLSX 需另行验证。优先实现两种结构化格式。
- [demo.py](https://github.com/mofan6/Moect/blob/main/core/demo.py#L44-L57) 文件对象 59c9c47130f8ebf49587105096ff8ab8f930da8f。create_time 传入 fromtimestamp，按 Unix 秒处理。样例包含 sender_wxid、sender、kind、text。只借用字段定义，所有测试内容独立合成。未核实所有真实消息类型、旧版、群聊、合并转发单独导出及批量索引。

## 数据流与接口

浏览器 ES 模块直接复用 Node 测试的纯函数。parse(source, format, registry) 接收已解码 UTF-8 字符串，去首部 BOM，显式指定 moect-json 或 moect-jsonl。扩展时复制 new Map(formats)，用 set 注册同步适配器，作为第三参传入。仅注册受信任代码。适配器负责校验并返回单会话 {session, messages, issues}。

每条消息含 at（Unix 毫秒）、author（字符串键）、kind（源类型）、text（仅 text 类型保留）。只计顶层，保留重复行及系统消息，不下载附件。优先 id，退回 name 或 unknown 时报告 WEAK_IDENTITY，可能合并同名者。缺少 application=Moect 或有效 session 拒绝。JSONL 跳过正文空行，语法错误终止并报告物理行号。JSON 语法错误 @1 表示整个文档。count 存在时核对原始行数。无效秒数（非整数或超出 [0,10^10)）、缺少类型或文本不合法会跳过并报告 INVALID_MESSAGE，index 从 1 开始按消息序号计。调用方需先展示 issues，避免把部分结果当完整记录。

analyze 接受规范化消息，from 含、until 不含，均为毫秒。固定偏移默认 UTC+8，不自动推断夏令时。时间极值为空时为 null。字符按 Unicode 码点计，包含空白，组合表情可能计多个。一次扫描后排序活跃日期，耗时 O(消息数 + 文本长度 + 天数 log 天数)。当前两种格式均整文件驻留内存，未验证大文件上限。

## 后续边界

先用上游演示模式实际导出做兼容回归，再设计 Worker 分块 JSONL、取消和进度。后续图表共享筛选状态，编辑器引用聚合快照。故事发现、语言分析、纪念论文、PDF/DOCX/PNG/SVG、公开部署均待开发。远程 AI 默认关闭，任何外发另行明确授权。
