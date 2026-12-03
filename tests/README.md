# 知行台工程回归测试

本目录使用 Node.js 内置测试运行器，无需安装额外 npm 依赖：

```bash
node --test tests/*.test.cjs
```

当前回归测试覆盖：

- v4 工作区 Schema、旧数据白名单归一化、学习地图遗留字段剔除和损坏数据恢复保护；
- 资源收藏列表筛选、详情弹窗、编辑/保存/删除、外部链接和旧分类兼容；
- 日常记录、资源收藏与知识卡片的创建、编辑、撤销和本地保存失败回滚；
- 知识卡片保存后移除附件的引用差异检测、Supabase Storage 删除保护、同步中竞态等待与共享附件保留；
- Supabase SQL、RLS、Realtime、账号隔离、revision compare-and-swap 与旧云端字段清理；
- 私有 Storage Bucket、25 MiB 媒体限制、IndexedDB Blob 缓存、旧本地/云端 Base64 媒体迁移、完整 ZIP 二进制备份、CRC/路径安全、24 小时 Storage 延迟回收队列、孤儿文件扫描和撤销期间附件引用保护；
- 四阶段路线图的知识库种子卡片、未来 Schema 版本防降级，以及 Supabase 回收队列 RLS/等待期单调触发器契约；
- 富文本格式白名单、下划线/删除线/高亮/字号/上下标组合、表格样式、缩进与列表对齐保存；
- 编辑器工具栏布局、固定/紧凑状态、上传进度、弹窗/Toast/侧栏动效与无障碍行为。

这些 Node 测试属于静态和单元级检查，不替代真实 Supabase 项目中的账号 RLS 验证或多设备端到端同步。RLS 手工检查步骤见 `supabase/tests/workspace-rls-smoke-test.sql`。

## Chromium 富文本测试

混合字号切换标题回归：

```bash
python3 tests/rich-editor-block-format-chromium.py
```

该测试将六段文字分别设为 13/16/18/24/32/48px，切换 H1/H2/H3/H4/正文，并验证保存净化及重复净化后每段字号保持不变。


需要 Python Playwright 和 Chromium：

```bash
python3 tests/rich-editor-composition-chromium.py
python3 tests/rich-editor-full-tool-matrix-chromium.py
```

`rich-editor-composition-chromium.py` 验证大量格式组合、保存序列化、重新打开和二次编辑；`rich-editor-full-tool-matrix-chromium.py` 对富文本工具命令进行有序组合测试。两者验证的是浏览器编辑器链路，不等同于云端集成测试。

## 资源收藏 Chromium 交互测试

使用 Playwright + Chromium 在实际浏览器中验证资源收藏查看详情、外链、编辑保存、删除及运行时错误：

```bash
python3 tests/resource-library-chromium.py
```

## Storage 回收队列批量立即删除 Chromium 测试

```bash
python3 tests/storage-gc-delete-all-chromium.py
```

该测试使用 205 个队列附件验证“全部立即永久删除”会按 100/100/5 分批处理，并在完成后刷新队列。

## 知识卡片附件清理 Chromium 测试

```bash
python3 tests/knowledge-note-attachment-cleanup-chromium.py
```

该测试验证：编辑知识卡片移除附件并保存后，清理调用发生在编辑器关闭之后；不再被工作区引用的对象进入删除候选，而另一张卡片仍在使用的共享附件会被保留。实际 Supabase Storage 删除还会由同步客户端复核本机、云端、撤销队列和活动编辑器引用。


回收队列数据访问使用带精确总数的分页读取，避免 PostgREST 单页最大返回数导致“全部删除”漏项。该契约由 `storage-gc-delete-all.test.cjs` 检查。

## V21.0.12 附件恢复策略与草稿附件清理

Node.js 专项测试：

```bash
node --test tests/storage-gc-restore-and-undo-finalize.test.cjs
node --test tests/draft-attachment-cleanup.test.cjs tests/knowledge-note-media-cleanup.test.cjs
```

回收恢复覆盖：撤销 Toast 的“撤销 / 立即删除”动作、立即结束 10 秒撤销窗口、远端附件仍走 24 小时延迟回收、原载体存在时允许附件恢复；若原正文未变化则回到原插入位置，若正文已发生修改则保留当前正文并将附件追加到末尾；载体已删除、Storage 对象缺失、快照损坏时阻止恢复；另覆盖云端恢复锁、持久化标记、权限/路径校验、同步失败回滚、旧设备陈旧队列防回灌、恢复后重新排队、GC 与恢复互斥及 205 个附件按 100/100/5 分批处理。

草稿附件清理覆盖：上传成功后登记草稿引用、取消编辑时清理本地 IndexedDB 缓存、云端附件加入 24 小时延迟回收、共享/已提交引用保护、排除被丢弃编辑器 DOM 但保留工作区/撤销快照/其他编辑器引用检查、云端 API 失败时保留登记以供重试、编辑器级清理，以及关闭/返回阅读/导航/Escape/重启清理入口和上传期间的离开保护。

Chromium 浏览器交互测试：

```bash
python3 tests/delete-undo-immediate-finalize-chromium.py
python3 tests/storage-gc-restore-chromium.py
python3 tests/draft-attachment-cleanup-chromium.py
```

浏览器测试验证：立即删除操作、未修改正文时原位恢复、正文修改后末尾追加、原载体删除时阻止恢复、云端同步失败回滚、205 项批量恢复，以及草稿取消后本地离线缓存清理和云端附件进入延迟回收。

V21.0.12 沿用 `status='restored'` 作为云端持久化恢复标记，没有新增 Supabase SQL schema。已完成 V21.0.9/V21.0.11 回收队列迁移的项目无需重复执行 SQL；旧数据库仍需按历史迁移说明执行 `supabase/sql/storage-media.sql`。所有参与同步的设备升级到 V21.0.12 或更高版本，才能共同尊重恢复标记。V21.0.9 及更早版本创建且缺少原始附件快照的回收项不支持自动原位恢复；载体删除或附件对象不存在时仍保持 fail-closed。

以上 Node.js 与 Chromium 测试使用测试替身/浏览器测试环境，不替代真实 Supabase 项目中的 RLS、Storage 权限及多设备离线/并发验收。
