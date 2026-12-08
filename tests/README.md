# 知行台工程回归测试指南

本目录包含 Node.js 自动化测试和 Playwright/Chromium 浏览器回归脚本。测试按功能场景组织，不按历史版本排列。

## 环境要求

- Node.js 18 或更高版本；Node 测试使用内置 `node:test`，无需 npm 安装依赖。
- 浏览器回归需要 Python 3、Playwright 和 Chromium。
- Supabase 真实账号、Storage 和双设备测试需要配置目标 Supabase 项目；本地自动化测试不会自动连接生产项目。

## Node.js 自动化测试

运行全部 Node 测试：

```bash
node --test tests/*.test.cjs
```

测试覆盖范围包括：

- 工作区 Schema、旧数据归一化、字段白名单、记账集合关系校验和损坏数据恢复保护。
- 本地媒体存储、IndexedDB 附件引用、V3→V4 指纹索引迁移、内容去重、附件迁移和删除保护。
- ZIP 完整备份读写、CRC32、路径安全、归档边界、导出期间并发修改和清单完整性。
- JSON/ZIP 导入导出、附件引用重映射、恢复基线校验和重复导入。
- Supabase SQL/RLS/Realtime 契约、revision compare-and-swap、Storage 上传/签名 URL、重试及待清理队列。
- 编辑器保存、删除回滚、撤销保护、共享附件引用和孤儿回收。
- 日常记录、资源收藏、记账、筛选、富文本格式及界面交互契约。

## 浏览器回归测试

以下脚本使用 Playwright + Chromium。可按需要单独运行，也可组合执行。

### 备份、导入与附件生命周期

```bash
python3 tests/phase2-media-backup-chromium.py
python3 tests/v21.2.0-offline-media-chromium.py
python3 tests/knowledge-note-attachment-cleanup-chromium.py
```

覆盖 ZIP 导出/导入、附件二进制及稳定引用、内容去重、导入引用重映射、旧 Data URL 迁移、附件清理和共享引用保护。执行环境若无法提供真实 localhost/HTTPS IndexedDB 持久化，会使用 IndexedDB API 兼容适配器；这类测试不能代替真实浏览器重启后的磁盘留存验收。

### 编辑器、保存与同步竞态

```bash
python3 tests/bugfix-regressions-chromium.py
python3 tests/phase1-editor-race-chromium.py
python3 tests/phase2-sync-sdk-chromium.py
python3 tests/rich-editor-composition-chromium.py
python3 tests/rich-editor-full-tool-matrix-chromium.py
```

覆盖附件上传与编辑保存、保存失败回滚、删除撤销、远端工作区到达时的草稿保护、富文本格式组合、重新打开和二次编辑，以及编辑器工具矩阵。云 SDK 测试额外确认本地模式不发起 Supabase SDK 请求，用户主动配置后才动态加载并完成初始化。

### 资源收藏与记账

```bash
python3 tests/resource-library-chromium.py
python3 tests/ledger-module-chromium.py
```

资源收藏测试覆盖详情、外链、编辑、删除、标签筛选和保存失败回滚。记账测试覆盖数据迁移、记账人/类别/事项管理、收入支出录入、统计、筛选、历史引用保护和本地持久化。

### 响应式布局

```bash
python3 tests/ui-layout-chromium.py
```

覆盖桌面和窄屏布局、移动端导航、记账页列布局、设置区折叠、知识库空状态及横向溢出。

### 阶段三渲染与后台任务

```bash
python3 tests/phase3-performance-chromium.py
```

验证弹窗开关不重建背景页面 DOM、页面导航及记录日历选中日期仍按原逻辑刷新，并在真实 Chromium Worker 中执行 ZIP CRC32 生成/校验。浏览器运行环境如果限制 HTTP/file 导航，测试会将已交付的 Worker 源码封装为 Blob URL 执行；这可以验证 Worker 算法和消息/二进制传递，但不替代部署后对静态 Worker URL 与缓存头的检查。

## 单项 Node 测试入口

需要定位问题时，可仅运行相关测试文件，例如：

```bash
node --test tests/backup-archive.test.cjs tests/backup-concurrency.test.cjs
node --test tests/media-store.test.cjs tests/phase2-media-backup.test.cjs
node --test tests/knowledge-note-media-cleanup.test.cjs tests/delete-undo-recovery.test.cjs
node --test tests/supabase-contract.test.cjs tests/sync-retry.test.cjs
```

## 验收边界

Node 测试和 Chromium 回归主要验证代码逻辑、浏览器交互及 IndexedDB API 调用链，不等同于生产环境端到端验收。部署后仍应在目标 Supabase 项目验证：

1. 不同账号之间的工作区和 Storage RLS 隔离。
2. 新附件实际上传、重复导入复用、附件删除及 Storage 用量刷新。
3. 两台设备同时修改时的 revision 冲突处理。
4. 网络中断、重新登录和待清理队列恢复。
5. 在真实 localhost/HTTPS 源下关闭并重启浏览器后的 IndexedDB 附件留存。

RLS 手工检查 SQL 位于 `supabase/tests/workspace-rls-smoke-test.sql`。
