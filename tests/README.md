# 知行台工程回归测试

本目录使用 Node.js 内置测试运行器，无需安装额外 npm 依赖：

```bash
node --test tests/*.test.cjs
```

当前回归测试覆盖：

- v5 工作区 Schema、v4 到 v5 迁移、旧数据白名单归一化、学习地图遗留字段剔除和损坏数据恢复保护；
- 同标签页刷新后的未过期删除撤销队列恢复、IndexedDB 媒体引用/旧 Data URL 迁移及同步指数退避、联网恢复和标签页唤醒契约；
- 记账人、收支分类、可复用事项模板、整数分金额、历史名称快照及交易数据校验；
- 资源收藏列表筛选、详情弹窗、编辑/保存/删除、外部链接和旧分类兼容；
- 日常记录、资源收藏与知识卡片的创建、编辑、撤销和本地保存失败回滚；
- 知识卡片保存后移除附件的引用差异检测、Supabase Storage 删除保护、同步中竞态等待与共享附件保留；
- Supabase SQL、RLS、Realtime、账号隔离、revision compare-and-swap 与旧云端字段清理；
- 私有 Storage Bucket、媒体上传/签名 URL、IndexedDB 到云端迁移、旧 Base64 媒体迁移、孤儿文件扫描和撤销期间附件引用保护；
- 富文本格式白名单、下划线/删除线/高亮/字号/上下标组合、表格样式、缩进与列表对齐保存；
- 编辑器工具栏布局、固定/紧凑状态、上传进度、弹窗/Toast/侧栏动效与无障碍行为。

这些 Node 测试属于静态和单元级检查，不替代真实 Supabase 项目中的账号 RLS 验证或多设备端到端同步。RLS 手工检查步骤见 `supabase/tests/workspace-rls-smoke-test.sql`。

## Chromium 富文本测试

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

## 知识卡片附件清理 Chromium 测试

```bash
python3 tests/knowledge-note-attachment-cleanup-chromium.py
```

该测试验证：编辑知识卡片移除附件并保存后，清理调用发生在编辑器关闭之后；不再被工作区引用的对象进入删除候选，而另一张卡片仍在使用的共享附件会被保留。实际 Supabase Storage 删除还会由同步客户端复核本机、云端、撤销队列和活动编辑器引用。


## V21.0.5 缺陷回归测试

```bash
python3 tests/bugfix-regressions-chromium.py
```

该测试在 Chromium 中验证：六段文字分别设置不同字号后切换 H1/H2/H3/H4/引用/预格式块时字号保持；撤销提示中的“立即删除”无需等待撤销窗口到期；已上传但未提交的草稿附件在取消编辑或关闭弹窗（等待退出动画完成）后清理；成功保存的媒体引用不会被误删；

## V21.0.6 Storage 上传上限测试

`storage-upload-limit.test.cjs` 检查前端、同步客户端、旧媒体迁移与 Storage Bucket SQL 是否统一使用 50 MiB（52,428,800 字节）上限；`bugfix-regressions-chromium.py` 新增超限文件在上传前被拒绝的浏览器用例。


## 个人记账模块 Chromium 交互测试

```bash
python3 tests/ledger-module-chromium.py
```

该测试验证 v4 工作区冷启动迁移、记账人/类别/事项管理、选中事项自动带入默认类别、收入和支出录入、人民币分值存储、类别和记账人图表、时间与收支筛选、编辑、历史引用保护及重新启动后的本地持久化。

## V21.0.8 响应式布局与信息折叠测试

```bash
python3 tests/ui-layout-chromium.py
```

该测试验证六个主页面在桌面及 390px 手机视口下无横向溢出，记账页桌面采用双列、移动端自动单列，记账管理/设置高级区/发布说明默认折叠，知识库空状态只有一个创建入口，空记账趋势不渲染空柱图，并对关键空状态的页面内容高度设置回归阈值。


## V21.1.0 数据安全回归

```bash
python3 tests/v21.1.0-safety-chromium.py
```

该测试通过 Chromium 实际验证删除撤销队列在同标签页重新初始化后仍可恢复；V21.2.0 已以 IndexedDB Blob 存储取代 256 KiB Data URL 临时限制。

## V21.2.0 IndexedDB 与完整备份回归

```bash
python3 tests/v21.2-media-backup-chromium.py
```

该测试通过 Chromium 验证旧 Data URL 迁移到 IndexedDB、Blob 读取与 Object URL 预览、用户上传附件写入 IndexedDB、完整 ZIP 导出/导入往返、SHA-256/CRC 校验、localStorage 写入失败后的 Blob 回滚、暂存期间并发更新的保护，以及损坏 ZIP 在确认恢复前被拒绝且当前工作区不变。Node 测试中的 `full-backup-archive.test.cjs` 另验证 ZIP 本地文件头/中央目录元数据一致性、路径遍历、重复路径和不支持的压缩方法。当前执行沙箱禁止 Chromium 导航到本地/localhost 来源，因此该浏览器脚本使用 IndexedDB API 测试替身验证应用流程；部署到 HTTPS/localhost 后，仍须在目标浏览器做原生 IndexedDB 首次迁移与完整 ZIP 往返冒烟测试。

## V21.0.9 资源标签与记账筛选回归

- `resource-tag-lifecycle.test.cjs` 验证标签筛选只由现存资源派生、共享标签保留、最后一个资源删除后标签消失，并检查删除失败回滚与标签筛选交互契约。
- `resource-library-chromium.py` 通过 Chromium 验证资源删除、孤儿标签清理、共享标签保留和筛选恢复。
- `ledger-filtering.test.cjs` 验证默认全部记账人合计、单人筛选、人员与收入/支出组合筛选及过期人员筛选回退。
- `ledger-module-chromium.py` 通过两名记账人、收入和支出实测，检查统计卡片、分类分布、记账人统计、月度趋势和明细的筛选一致性。
