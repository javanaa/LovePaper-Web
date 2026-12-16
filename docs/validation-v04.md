# 0.4.0 本地验收 · 2026-12-14

## 输入和复核方法

- Node 24.16，npm test。15 项含流式 UTF-8、Moect CSV 及 ZIP 错误处理。见 node-v04.log。
- npm run test:browser 使用独立 Chrome 配置和本地测试服务，运行实际页面模块。合成 JSONL 由三条短消息循环生成，100 万条，A 333333、B 666667。计时从创建 Worker 到收到结果，含规范化、汇总及日分组，不含构造文件、图表绘制或真实磁盘读取。初次 1422 ms，加入日分组后重新测试见 chrome-v04.log。单机单次，未测内存峰值。日志末尾 total 3 为另一独立小样本。页面检查使用脚本触发点击、指针拖选、ZIP 拖放、日期联动与清空。测试服务有额外的等待路由和内联测试脚本。正式本地预览服务已实际启动，Chrome 首页截图人工检查，首页 HTTP 200，README.md 返回 404。
- node test/demo-check.js 需要本机临时样本，见 demo-v04.log。来源为 [Moect demo.py](https://github.com/mofan6/Moect/blob/main/core/demo.py) 与 [exporting.py](https://github.com/mofan6/Moect/blob/main/core/exporting.py)，文件对象见 design.md。用 Python -I 跑 private/demo/run.py，取上游 DemoArchive 首个演示会话，调用 export_session 分别生成 json/jsonl/csv。仅抽取演示和导出相关代码，替换时区为 UTC+8，以标准库 open 和 json.dumps 代替缓冲写入和行序列化，固定版本、主题和导出偏好。没有启动上游桌面客户端或访问微信。脚本与上游样本只放在项目本地 private 目录，未纳入发布，其他克隆须自行准备演示导出。三种格式都核对时间、消息数和类型。演示数据两个显示名共用一个 ID，CSV 的 3 组显示名不能等同于 3 个真实参与者。

## 边界与后续

- 单会话 CSV 只支持 Moect 的六列中文表头，按 UTC+8 解释时间，整文件解析。保留导出工具的文本处理结果。无稳定 ID 时仅分组显示并警告。
- ZIP 仅普通单卷，最多 512 项，包和选中内容各不超过 64 MiB，声明压缩率上限 250。按扩展名筛候选，再按内容解析，允许子目录。多个候选直接提示解压单选。仅支持存储和 Deflate，检查 CRC32，不落盘，不解压附件。尚不支持 ZIP64、加密或多会话批量导入。
- 浏览器预览按 UTC+8 展示活跃日期，横轴不填补无消息日。选择日期改变计数和分布，小时柱可查看数量。尚无原文跳转、完整八个视图或论文编辑器。真实导出验收仍待进行。
- 第一阶段仍进行中。预览页为本地验收工具，采用原生模块。没有公开部署或接入 AI。
