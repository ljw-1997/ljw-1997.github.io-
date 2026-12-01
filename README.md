# 拾序 · V24.6.1

**WORK · LEARN · LIVE**

一个以个人工作台为核心的工作、学习与生活管理应用。项目采用原生 HTML、CSS 和 JavaScript，无前端框架、无 npm 构建链；可双击 `index.html` 本地运行，也可部署到 GitHub Pages 或其他静态托管服务。核心记录保存在浏览器本地，图片与附件保存在 IndexedDB；Supabase 云同步为可选能力。

## 产品结构

主导航只保留五个区域：

| 区域 | 用途 |
|---|---|
| **个人总览** | 汇总累计投入、本周投入、今日记录、知识与资源数量，并分开展示工作、学习、生活三个领域的记录量与投入时长；提供最近活动和快捷入口。 |
| **日常记录** | 以统一时间线和月历记录工作进展、学习积累、生活事务；每条记录归属工作、学习或生活，可按领域筛选。 |
| **资源收藏** | 收藏工作、学习和生活中常用的网站、文档、工具及其他链接。 |
| **我的知识库** | 创建和整理知识卡片；富文本支持常用排版、表格、代码、图片和附件。 |
| **偏好与数据** | 管理本地备份/恢复、个人偏好、可选的 Supabase 连接、同步与容量信息。 |

### 日常记录的数据归属

每条日常记录都有 `domain` 字段，值为 `work`、`study` 或 `life`。日期、投入分钟数、主题/标签、正文和后续行动共同构成记录内容。仪表盘按领域汇总，但保留一条统一时间线，避免把工作、学习、生活割裂成互不关联的系统。

### 本次版本的数据迁移

工作区 Schema 从 V23.1 的 v4 升级至 v5。升级时：

- 原有记录如果已有有效领域（工作、学习、生活），会保留原归属；缺少或无效领域的旧记录会归入“学习”，因为它们来自旧版仅面向学习的记录模块。记录 ID、日期、时长、主题、正文和后续行动均保留。
- 原课程/课时/阶段、自定义课程、完成进度、学习路径及旧任务列表数据会从新工作区移除，不再参与渲染、状态管理或云端新写入。
- 知识卡片、资源收藏、媒体引用、个人名称和可选云同步配置继续保留。
- 浏览器旧“继续阅读位置”键会被清除。旧版撤销记录仅接受日常记录、资源或知识卡片三种仍存在的项目类型；恢复时仍经过 v5 规范化，不会重新带回地图字段。

**升级前请先导出完整 ZIP 备份（包含媒体文件）。** v5 迁移会永久丢弃旧课程/课时与地图进度数据；这些内容不会进入新版。快速 JSON 不包含图片/附件二进制，不可替代完整 ZIP。

## 运行方式

### 双击运行

1. 下载 ZIP 并完整解压。
2. 确认 `index.html`、`file-runtime.js`、`styles.css` 和其他源文件都在原有目录结构中。
3. 双击 `index.html`。

`index.html` 检测到 `file://` 时会加载自动生成的经典脚本包 `file-runtime.js`，避免本地 ES Module 导入限制。**不要只复制 `index.html` 或 `file-runtime.js` 单个文件。**

### HTTP 本地运行或 GitHub Pages

HTTP(S) 环境使用原生 ES Modules。无需安装构建工具；本地可从工程根目录运行：

```bash
python -m http.server 8000
```

然后打开 `http://localhost:8000`。部署 GitHub Pages 时，将工程根目录内容提交到仓库，并在仓库 **Settings → Pages** 中选择从 `main` 分支的 `/(root)` 发布。发布后进入「偏好与数据」页，确认页面底部显示 `V24.6.1` 和发布校验标识 `20261201-01`；如果没有，检查 Pages 的分支/目录来源和最新提交，并执行强制刷新。

## 数据保存与备份

- **工作区结构：** 保存在浏览器 `localStorage`，包括日常记录、资源收藏、知识卡片和个人配置。
- **媒体文件：** 图片/附件 Blob 保存在 IndexedDB；工作区 HTML 保存稳定媒体引用。可选云同步会在 Supabase Storage 与本机媒体引用之间转换，不把云端密钥写进前端。
- **快速 JSON：** 适合迁移文本和结构化记录，不包含媒体二进制。
- **完整 ZIP：** 包含 `manifest.json`、`workspace.json` 和媒体文件，并校验 CRC32 与 SHA-256；跨浏览器迁移和长期保存应使用该格式。

`file://` 环境下不同浏览器对本地文件来源的存储隔离和 Web Crypto 支持可能不同。重要数据务必定期导出完整 ZIP。若遇到本地存储或媒体 API 限制，建议改用 localhost 或 HTTPS 静态托管。

**容量监控口径：** 设置页分别显示本机 IndexedDB 附件大小、浏览器站点存储估算，以及已登录 Supabase 项目的 PostgreSQL / Storage 用量。本机刚保存但还没有完成云同步的附件，只增加本机指标，不会提前计入云端 Storage。

## 可选 Supabase 云同步

不配置 Supabase 时，应用仍可本地使用。需要跨设备同步时：

1. 在 Supabase SQL Editor 运行 `supabase/sql/workspace-schema.sql` 与 `supabase/sql/storage-media.sql`。
2. 在 Supabase 项目 API 设置中取得 Project URL 和公开 publishable/anon key。
3. 在应用「偏好与数据 → 跨设备云同步」填写连接信息并登录。
4. 首次上传或恢复云端工作区前，先导出完整 ZIP，并仔细确认覆盖方向。

前端只应使用公开 publishable/anon key；不得把 `service_role`、`sb_secret_...` 等服务端密钥放入 `sync-config.js`、应用源码或公开仓库。`sync-config.js` 可留空，用户也可在设置页配置。

如需容量监控，再按 `supabase/USAGE-MONITOR-SETUP.md` 部署 SQL 与 Edge Function。双账号 RLS 验收入口为 `supabase/tests/rls-smoke-test.html`，应使用专门的临时测试账号，不要使用保存真实资料的主账号。

V24.0 只调整浏览器端工作区 JSON 结构版本至 v5；未改变 Supabase 表结构、Storage Bucket 名称或既有对象路径，因此既有项目不需要因本次 v5 字段迁移重建数据库或 Bucket。真实 Auth、RLS、TUS 断点续传与跨设备流程仍需在项目所有者自己的 Supabase 环境验收。

完整变更范围、残留代码审计与测试边界见：[V24.0 产品精简与残留清理审计](docs/V24.0-产品精简与残留清理审计.md)。

V24.1 为维护性清理版本：移除无调用的 SVG 图标路径、失效 CSS 变量和退役弹窗样式；将工作区旧字段清理统一交给版本迁移/规范化层；归档历史编辑器审计记录。未改变工作区 Schema、存储键、Supabase 表结构、Bucket 或媒体对象路径。详情见：[V24.1 冗余清理记录](docs/V24.1-冗余清理记录.md)。

V24.2 为界面体验修整版本：品牌展示改为「拾序」，个人总览近期记录采用工作/学习/生活领域卡片，恢复并补齐富文本工具栏动态引用的 SVG 图标。未修改数据结构、存储键、Supabase 表名、Bucket、媒体路径及备份格式。详情见：[V24.2 体验修整记录](docs/V24.2-体验修整记录.md)。

V24.6.1 修复 Pages 发布缓存问题：所有本地 CSS、入口脚本和模块依赖均带统一发布版本查询参数；设置页显示当前运行版本和发布校验标识，便于确认线上实际加载版本。部署校验步骤见：[V24.6.1 Pages 发布缓存与版本校验](docs/V24.6.1-Pages-发布缓存与版本校验.md)。V24.6 修复附件双层回收与容量监控：本机附件最终删除时回收 IndexedDB Blob 和当前账号不再引用的云端副本；容量面板分开展示本机和云端，云同步成功/回收完成后刷新云端用量。详情见：[V24.6 附件双层回收与容量监控](docs/V24.6-附件双层回收与容量监控.md)。

## 工程结构

```text
index.html                         页面入口与运行环境检测
styles.css                         全局布局、组件与响应式样式
app.js                             工作区状态、业务流程与页面协调
file-runtime.js                    file:// 双击运行的生成包
workspace-schema.js                工作区 v5 数据校验
workspace-migrations.js            v1 → v5 逐版本迁移
media-service.js                   IndexedDB 媒体与上传队列
backup-service.js                  JSON/完整 ZIP 备份与恢复
core/workspace-store.mjs           本地工作区持久化与多标签页保护
views/page-renderers.mjs           页面、记录、知识库和设置视图
editor/rich-editor-controller.mjs  富文本编辑器控制器
sync-client.js                     可选 Supabase Auth / Database / Storage 同步
sync-config.js                     可选公开 Supabase 连接配置
scripts/                            运行包生成与静态资源检查
supabase/                           SQL、Edge Function 和 RLS 验收工具
tests/                              Node 与 Chromium 回归测试
docs/                               当前路线图、V24 审计和历史归档
```

Supabase JS 与 TUS 客户端以固定版本 CDN 脚本加载；不配置 Supabase 时核心数据仍可本地保存。工程没有运行时 npm 包管理或框架构建步骤。

## 开发与质量检查

开发维护需要 Node.js；最终用户双击运行不需要 Node.js。

```bash
# 重建 file:// 兼容运行包
node scripts/build-file-runtime.cjs

# 检查生成包是否与源模块同步
node scripts/build-file-runtime.cjs --check

# 检查 HTML 静态资源和模块依赖
node scripts/check-static-assets.cjs

# 运行所有 Node 单元与契约测试
node --test tests/*.test.cjs

# 检查所有 JavaScript / ES Module / CommonJS 文件语法
find . -type f \( -name '*.js' -o -name '*.mjs' -o -name '*.cjs' \) -not -path './.git/*' -print0 | xargs -0 -r -n1 node --check
```

Chromium 浏览器专项测试需要 Python Playwright 和 Chromium：

```bash
python tests/classic-runtime-integration-chromium.py
python tests/file-url-smoke-chromium.py
python tests/rich-editor-composition-chromium.py
python tests/rich-editor-full-tool-matrix-chromium.py
```

当前工程不包含 GitHub Actions 工作流；上述检查均可按需在本地手动执行。推送到 GitHub 不会自动运行项目测试。GitHub Pages 静态托管不依赖此工作流；部署后仍应在实际目标环境检查页面、浏览器存储和 Supabase 集成。

## 设计约束

- 免费工具优先、原生 HTML/CSS/JavaScript，不为模块化引入额外构建系统。
- 本地优先：离线情况下记录和知识整理不依赖 Supabase；云端是可选同步层。
- 用户数据优先：迁移先规范化并校验，媒体文件使用完整 ZIP 备份；升级前应先备份。
- 不保留已经移除的课程地图 UI、课程数据文件和活跃样式。迁移代码中保留旧字段名称，仅用于识别并剔除旧版本数据，避免旧备份或云快照将已退役字段重新写入新工作区。


## V24.2 体验修整

- 品牌展示更新为「拾序」，副标保留 WORK · LEARN · LIVE；仅调整展示名称，不修改本地存储键、Supabase 表名、Bucket、媒体路径或备份格式。
- 个人总览的最近日常记录改为领域标记卡片，明确展示日期、摘要和投入时长。
- 补齐富文本工具栏所需的 SVG 图标，并为图标映射增加回归测试，避免只检查页面静态 `icon()` 调用而漏掉工具栏通过 `tool()` 动态引用的图标。


## V24.3 布局密度优化

- 偏好与设置改为两列独立卡片堆叠：左列为个人工作台和跨设备云同步，右列为数据备份与迁移和 GitHub Pages 发布说明；统一卡片间距，窄屏自动转为单列。
- 个人总览最近日常记录最多展示 4 条，降低卡片最小高度与摘要行数。


## V24.4 本地附件空间回收

- 富文本编辑器移除本地图片/附件并成功保存知识卡片后，会识别旧媒体引用并回收不再被任何工作区内容引用的 IndexedDB Blob。
- 删除包含本地附件的知识卡片时，先保留附件以支持撤销；撤销期限结束后再回收未被当前工作区、其他待撤销快照或仍打开的编辑器引用的媒体对象。
- 如果同一个媒体对象仍被其他卡片/记录引用，不会删除；撤销恢复所需的媒体也不会提前删除。
- 本地 IndexedDB 回收与现有 Supabase Storage 延迟清理分开执行，不改变云端存储路径、数据 Schema 或完整 ZIP 备份格式。
