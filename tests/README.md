# 知行台工程回归测试

本目录使用 Node.js 内置测试运行器，无需安装额外 npm 依赖：

```bash
node --test tests/*.test.cjs
```

当前回归测试覆盖：

- v5 工作区 Schema、v4 到 v5 迁移、旧数据白名单归一化、学习地图遗留字段剔除和损坏数据恢复保护；
- 记账人、收支分类、可复用事项模板、整数分金额、历史名称快照及交易数据校验；
- 资源收藏列表筛选、详情弹窗、编辑/保存/删除、外部链接和旧分类兼容；
- 日常记录、资源收藏与知识卡片的创建、编辑、撤销和本地保存失败回滚；
- 知识卡片保存后移除附件的引用差异检测、Supabase Storage 删除保护、同步中竞态等待与共享附件保留；
- Supabase SQL、RLS、Realtime、账号隔离、revision compare-and-swap 与旧云端字段清理；
- 私有 Storage Bucket、媒体上传/签名 URL、旧 Base64 媒体迁移、孤儿文件扫描和撤销期间附件引用保护；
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


## V21.0.9 资源标签与记账筛选回归

- `resource-tag-lifecycle.test.cjs` 验证标签筛选只由现存资源派生、共享标签保留、最后一个资源删除后标签消失，并检查删除失败回滚与标签筛选交互契约。
- `resource-library-chromium.py` 通过 Chromium 验证资源删除、孤儿标签清理、共享标签保留和筛选恢复。
- `ledger-filtering.test.cjs` 验证默认全部记账人合计、单人筛选、人员与收入/支出组合筛选及过期人员筛选回退。
- `ledger-module-chromium.py` 通过两名记账人、收入和支出实测，检查统计卡片、分类分布、记账人统计、月度趋势和明细的筛选一致性。


## V21.1.0 完整图片与附件备份测试

- `backup-archive.test.cjs` 验证 ZIP 二进制往返、UTF-8 路径、CRC32 损坏检测、路径穿越拒绝、压缩方式检查及 SHA-256。
- `complete-backup-contract.test.cjs` 检查完整备份 UI、媒体导出/恢复、Supabase 用户归属校验和旧 JSON 兼容。
- `complete-backup-chromium.py` 在 Chromium 中执行完整闭环：导出含去重图片与 PDF 的 ZIP、校验媒体原始字节和清单，再导入空工作区；同时模拟 Supabase 私有 Storage 下载和恢复上传，并验证超出 1 MiB 的离线恢复被提前阻止。


## V21.1.1 备份媒体去重与图片恢复测试

- Chromium 使用真实 1×1 PNG 校验恢复后图片可被浏览器解码，而不只检查 HTML 中存在媒体 URL。
- 同账号原样导入复用原 Storage 引用；元数据不正确时对原对象执行原路径更新，不新增上传。
- 不同账号不得引用来源账号的私有 Storage 对象，必须上传到目标账号。
- V21.1.0 旧 ZIP 缺少来源路径时，通过大小和 SHA-256 与当前工作区媒体去重。
- 图片 MIME 以文件签名为准，测试覆盖 Storage 返回 `application/octet-stream` 的错误元数据。


## V21.1.2 Storage 恢复集成测试

执行：

```bash
python3 tests/complete-backup-storage-sdk-chromium.py
python3 tests/complete-backup-chromium.py
```

前者加载工程真实 `sync-client.js`，通过隔离的 HTTP Storage API fixture 验证上传、认证读回、Signed URL HEAD/GET、PNG 实际解码、PDF 二进制下载，以及失败回滚；后者验证同账号复用、跨账号重新上传、旧版 ZIP 指纹去重。该 fixture 不连接生产 Supabase。
