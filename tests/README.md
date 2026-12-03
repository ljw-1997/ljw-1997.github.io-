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

## V21.0.11 撤销立即确认、Storage 原位置恢复与载体保护

Node.js 专项测试：

```bash
node --test tests/storage-gc-restore-and-undo-finalize.test.cjs
```

覆盖撤销 Toast 的“撤销 / 立即删除”动作、立即结束 10 秒撤销窗口、远端附件仍走 24 小时延迟回收、恢复时将引用插回原始知识卡片位置、载体已删除/正文变化/Storage 对象缺失时 fail-closed、云端恢复锁与持久化标记、所有权与路径校验、云同步失败回滚、旧设备陈旧队列防回灌、恢复后再次删除的重新排队、GC 与恢复互斥，以及 205 个附件按 100/100/5 分批恢复。

Chromium 浏览器交互测试：

```bash
python3 tests/delete-undo-immediate-finalize-chromium.py
python3 tests/storage-gc-restore-chromium.py
```

前者验证普通“撤销”仍可恢复内容，而“立即删除”会立即结束撤销期，并让远端附件进入延迟 GC；后者验证原始位置恢复、载体删除与正文变化保护、同步失败回滚，以及同一知识卡片 205 个附件按 100/100/5 分批恢复。

V21.0.11 的回收队列继续使用 `status='restored'` 作为云端持久化恢复标记。已有 Supabase 项目需要在 SQL Editor 中重新执行 `supabase/sql/storage-media.sql`，为旧表补齐 `status`、`restored_at` 列及相关约束/索引；所有参与同步的设备都应升级到 V21.0.11 或更高版本，才能共同尊重恢复标记。恢复会将附件引用插回仍存在且正文未被后续编辑的原始知识卡片位置；如果原始知识卡片已删除、正文已变化、快照缺失或 Storage 对象不存在，则拒绝恢复并保持队列不变。 V21.0.9 及更早版本创建的回收项没有原始位置快照，会被安全标记为不可恢复；V21.0.10 及之后新增且有完整快照的回收项才支持原位恢复。

以上 Node.js 与 Chromium 测试使用测试替身/浏览器测试环境，不替代真实 Supabase 项目中的 RLS、Storage 权限及多设备离线/并发验收。
