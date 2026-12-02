# 知行台 · 工作学习生活

**当前版本：V21.2.0（Tiptap 3.35.1 本地自托管与离线编辑）**

知行台是一个面向工作、学习与生活的个人工作台，用于记录日常事项并沉淀可复用的知识和外部资源。应用运行时采用原生 HTML、CSS 与 JavaScript；自托管富文本编辑器在发布前通过 Node.js 构建为本地 bundle，再部署到 GitHub Pages。数据默认保存在当前浏览器，也可选接入 Supabase 实现跨设备同步。日常使用无需安装 Node.js。

## 产品结构

| 模块 | 用途 |
|---|---|
| **总览** | 查看本周记录与投入、工作/学习/生活三类动态、最近记录、知识沉淀和常用资源。提供分领域快速记录入口。 |
| **日常记录** | 以日期、领域和分类组织事项，支持列表与日历回看；每条记录可保存标题、用时、正文和下一步。 |
| **资源收藏** | 集中保存文档、工具、文章和其他外部链接；支持详情查看、编辑、分类筛选、删除与新窗口打开。 |
| **知识库** | 用富文本知识卡片沉淀经验、方法、观点和可复用内容；使用 Tiptap 3.35.1 编辑内核，支持格式、表格、图片和附件。 |
| **设置与数据** | 管理个人称呼、本地备份、数据恢复、Supabase 云同步、容量查看和附件清理。 |

新建日常记录时可选择 **工作 / 学习 / 生活**。原工作区中没有领域字段、或领域值不属于上述三类的旧记录（包括空值、非字符串和带空格的值）会在严格校验前自动归入“学习”，再将规范化后的 v4 数据写回本地；导入备份、云端恢复和撤销恢复也使用同一归一化规则。该迁移只调整 `domain` 字段，不改动记录标题、日期、用时、分类和正文；其他结构错误仍会被严格拦截，不会把损坏数据当作有效工作区。

## 数据模型与模块清理

当前工作区 Schema 为 **v4**，仅保留以下业务集合：

- `records`：日常记录，包含 `domain`（工作、学习、生活）、标题、日期、时长、分类、正文和下一步。
- `resources`：资源收藏，保存标题、HTTP(S) 地址、分类、标签和描述。
- `notes`：知识卡片，保存标题、分类和富文本正文。
- `profileName`、`resourceFilter`：个人称呼及资源筛选偏好。

学习地图、课程目录、阶段/课时内容、完成进度、阅读断点及其编辑/撤销数据结构已从页面、运行时、Schema 和工作区归一化流程中移除。启动时，应用会将本地工作区投影到 v4 白名单结构并写回原有本地存储键；脚本与样式文件带有版本化 URL，避免浏览器混用旧版校验器与新版应用脚本，旧模块字段不会继续留在本地工作区；旧阅读位置缓存和旧删除撤销队列也会被清理。

云同步收到旧版工作区时，客户端会先按当前白名单归一化。如果清理后的本地内容与旧云端内容在归一化后相同，会把旧云端内容作为 compare-and-swap 基线，再将当前 v4 状态写回云端，从而清除已退役的字段。若本机与云端存在实际内容差异，仍会进入冲突处理，不会静默覆盖。

**不再提供学习地图数据导入或恢复。** JSON 导入只会写入当前工作区支持的字段；旧备份中的未知模块字段会被忽略，不会重新创建相关模块。

## 项目文件

| 文件 | 用途 |
|---|---|
| `index.html` | 页面入口、主导航与脚本加载。 |
| `styles.css` | 全局样式、响应式布局、富文本编辑器和交互状态。 |
| `app.js` | 页面渲染、交互、记录/资源/知识卡片管理、本地存储与备份。 |
| `rich-editor.js` | Tiptap/ProseMirror 富文本编辑器源码、自定义图片与附件节点、工具栏命令；构建时打入单文件 bundle。 |
| `rich-editor-loader.js` | 从同源 `vendor/rich-editor.bundle.js` 延迟加载编辑器，不在运行时请求 Tiptap CDN。 |
| `package.json` | 精确锁定 Tiptap 3.35.1 全部扩展依赖及 esbuild 构建工具。 |
| `scripts/build-editor.mjs` | 将 Tiptap、ProseMirror 与自定义编辑器打包为同源 ESM 单文件，并收集第三方许可证。 |
| `scripts/build-site.mjs` | 生成可部署的 `dist/` 静态站点目录。 |
| `sw.js` / `register-service-worker.js` | 缓存应用外壳和本地编辑器 bundle，支持首次成功加载后的离线启动与编辑。 |
| `.github/workflows/deploy-pages.yml` | 在 GitHub Actions 中构建并发布 GitHub Pages。 |
| `workspace-schema.js` | v4 工作区结构校验与备份包解包。 |
| `sync-config.js` | 可选 Supabase Project URL 与公开 publishable/anon key 配置。 |
| `sync-client.js` | Supabase Auth、工作区同步、冲突处理、媒体迁移及 Storage 清理。 |
| `supabase/` | 工作区 SQL、Storage 私有 Bucket/RLS、容量监控 SQL 和 Edge Function。 |
| `tests/` | Node.js 自动化回归测试及富文本 Chromium 审计脚本。 |

## 构建与 GitHub Pages 部署（V21.2.0 起）

V21.2.0 将 Tiptap 与 ProseMirror 依赖在**发布构建阶段**打包为 `dist/vendor/rich-editor.bundle.js`。浏览器运行时只加载本工程同源 bundle，不再访问 Tiptap/jsDelivr/esm.sh；应用外壳与该 bundle 由 Service Worker 缓存。源代码仓库保留可审计的 npm 依赖清单和构建脚本，最终静态发布产物位于 `dist/`。

**本地构建：** 需要 Node.js 20 或更高版本，并在首次构建时联网从 npm 安装依赖：

```bash
npm install --no-audit --no-fund
npm run build
python -m http.server 8000 --directory dist
```

访问 `http://localhost:8000`。构建脚本会：

1. 检查所有直接 `@tiptap/*` 依赖是否精确锁定为 3.35.1。
2. 使用 esbuild 将 `rich-editor.js`、Tiptap、ProseMirror 和所需扩展打入单个 ESM bundle。
3. 检查 bundle 不含外部运行时模块导入。
4. 复制应用静态文件、生成 `dist/`，并收集依赖许可证。

**GitHub Pages 部署：** 工程已包含 `.github/workflows/deploy-pages.yml`。将工程提交到仓库 `main` 分支，在 GitHub 仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。之后每次推送 `main`，Actions 会在构建机安装依赖、生成本地 bundle，并将 `dist/` 发布到 Pages。若默认分支不是 `main`，请同步修改 workflow 中的分支名。

不要再使用旧版 **Deploy from a branch → /(root)** 方式直接发布源码根目录；根目录没有预编译 bundle。应通过上述 Actions 发布 `dist/`，或在本地执行 `npm run build` 后只部署 `dist/` 内容。

**离线边界：** Service Worker 需要在 HTTPS（GitHub Pages）或 localhost 安全上下文中工作。首次成功打开并缓存完整应用后，浏览器可离线打开页面、查看本地数据、创建/编辑知识卡片，并使用本地 Tiptap bundle。第一次安装缓存仍需要完成一次在线访问。Supabase Auth、云同步、Storage 上传/下载仍需要网络；离线编辑内容保存在当前浏览器本地，恢复网络后才可进行云同步。若浏览器禁用 Service Worker 或用户清除了站点缓存，需联网重新加载一次才能重建离线缓存。

## Supabase 云同步

云同步为可选功能。不配置 Supabase 时，知行台仍可在当前浏览器本地使用。配置并登录后，工作区数据可在同一账号的多台设备间同步。

1. 在 Supabase Dashboard → SQL Editor 中依次运行 `supabase/sql/workspace-schema.sql` 和 `supabase/sql/storage-media.sql`。前者创建/升级工作区表并配置每用户 RLS/Realtime；后者创建私有 `knowledge-media` Bucket，并配置按 Auth 用户 UUID 目录隔离的 Storage 策略。
2. 在 Supabase Project Connect / API Keys 页面获取 Project URL 和 **publishable key**（旧项目 anon key 也可使用）。
3. 在知行台 **设置与数据 → 云端同步 → Supabase 连接配置** 中填写 URL 和 key，保存并登录。
4. 首次迁移本机数据、恢复云端或处理冲突时，按页面提示明确选择操作。覆盖数据前建议先导出当前工作区 JSON。
5. 如需项目容量监控，再部署 `supabase/sql/usage-monitor.sql` 与 `supabase/functions/usage-monitor/` Edge Function，详见 `supabase/USAGE-MONITOR-SETUP.md`。

为避免影响现有 Supabase 项目，数据库表名 `embedded_learning_workspaces`、Storage Bucket 名 `knowledge-media` 和相关客户端连接键仍保持不变；这些是底层部署契约，不代表前端仍包含旧产品模块，也不要求重建或重命名现有表。

**密钥安全：** `sync-config.js` 只允许放置公开 publishable/anon key。绝不能把 `service_role` 或 `sb_secret_...` 密钥写入前端代码、配置文件或公开仓库。容量监控使用服务端 Edge Function 和 UUID 白名单。

## 图片与附件存储

知识卡片富文本支持图片、文件附件和丰富文本格式。登录 Supabase 后，二进制文件上传到私有 `knowledge-media` Bucket，工作区正文只保存 `supabase-storage://knowledge-media/<user-id>/<object-name>` 稳定引用；查看时由客户端生成短时 signed URL。signed URL 不会写回工作区。

未登录或离线时，媒体可能暂存在浏览器的 Data URL 中，登录同步时再迁移到 Storage。JSON 备份保存工作区内容和对象引用，不包含 Storage 二进制文件；跨 Supabase 项目迁移时需要另外保留媒体对象。

编辑知识卡片并保存时，系统会比较保存前后的附件引用；先将新正文同步到云端，再清理已经不再被任何知识卡片、工作区项目、当前编辑器或撤销记录引用的 Storage 对象。若同一附件仍被其他内容引用，会保留该对象；若同步尚未完成或网络不可用，则不会冒险删除，之后可在“设置与数据 → Supabase Storage 清理”中再次处理。离线 Data URL 附件则随已保存的正文一起从本地工作区和后续云端状态中移除。

**清除旧模块遗留的 Storage 文件：** 状态归一化和云端同步会删除旧字段引用，但不会未经确认就永久删除 Storage 对象。完成云端同步后，在 **设置与数据 → Supabase Storage 清理** 中点击“扫描未引用文件”，检查报告，再确认清理孤儿对象。该功能只扫描当前登录用户的 UUID 目录，并会复核当前本机、云端、编辑器和撤销队列的引用。Storage 永久删除不可撤销。

## 数据保存、备份与恢复

- 本地状态保存在当前浏览器的 `localStorage`；切换浏览器或清除站点数据前应先备份。
- 可在 **设置与数据** 中导出 JSON 工作区备份或导入当前格式备份。
- 备份的业务数据仅包含日常记录、资源收藏、知识卡片和当前偏好；不含附件二进制。
- 应用检测到本地 JSON 损坏或无法读取时会进入恢复保护模式，不会用临时空数据覆盖原始内容；恢复页提供原始数据下载、有效备份导入和明确的空工作区初始化入口。

## 自动化测试

运行自动化测试需要 Node.js 18 或更高版本；构建发布站点需要 Node.js 20 或更高版本及首次 npm 依赖安装：

```bash
node --test tests/*.test.cjs
```

构建时会使用 `package.json` 中精确锁定的 npm 依赖。测试涵盖 v4 Schema、旧工作区迁移、记录/资源/知识卡片保存回滚、知识卡片附件删除和共享引用保护、Supabase SQL/RLS/Realtime、云端数据清理，以及 Tiptap 编辑器模块契约（模块版本、命令、旧 HTML 解析、媒体节点、保存同步、表格列宽、加载失败保护和生命周期）。

资源收藏详情交互与知识卡片附件清理另有 Playwright + Chromium 实测脚本，需安装 Python Playwright 和 Chromium：

```bash
python3 tests/resource-library-chromium.py
python3 tests/knowledge-note-attachment-cleanup-chromium.py
```

旧版自研编辑器的 Chromium 工具矩阵与布局脚本已归档到 `tests/legacy-custom-editor/`，不再适用于 Tiptap。当前执行环境无法联网安装 npm 包，因此本次验证覆盖源码契约、依赖锁定、构建配置和离线缓存清单，未在本机生成最终 minified bundle，也未完成发布后的真实浏览器离线验收；首次构建后应在浏览器确认编辑器加载、格式保存、媒体处理和断网编辑。Node 测试与浏览器脚本也不能替代真实 Supabase 项目中的账号 RLS 和跨设备同步测试；部署后可按 `supabase/tests/workspace-rls-smoke-test.sql` 执行账号隔离检查。

## 安全与隐私

- 不要将个人工作区数据、备份、账号密码或 Supabase 私密密钥提交到公开仓库。
- GitHub Pages 是静态托管，公开仓库中的 HTML、CSS、JavaScript 和配置文件均可被访问。
- Supabase 工作区表启用 RLS，客户端只访问当前 Auth 用户自己的记录；Storage 对象也按用户 UUID 目录隔离。
- 退出云同步账号不会自动清除当前浏览器本地缓存；共享设备使用后请主动管理站点数据。

## 富文本编辑器本地化（V21.2.0）

知识库使用 **Tiptap 3.35.1（MIT）** 与 ProseMirror。运行时不再从 jsDelivr、esm.sh 或其他第三方域名加载 Tiptap 模块。`package.json` 中固定 Tiptap 核心、StarterKit、表格、文字样式、文字对齐、上下标及所需子扩展版本；esbuild 在构建时将依赖打包为 `dist/vendor/rich-editor.bundle.js`。

工具栏继续支持段落/标题、粗体/斜体/下划线/删除线、上标/下标、行内代码、字体/字号/文字颜色/高亮、对齐、缩进、项目符号与编号列表、引用、代码块、链接、表格行列编辑、图片插入与尺寸调整、附件插入、撤销/重做。

**存储兼容：** `notes[].content` 继续保存经 `sanitizeKnowledgeHtml()` 清理的 HTML，不改变工作区 v4 Schema，不批量转换历史卡片；自定义 Tiptap 节点可以解析旧的 `span.rich-image-frame` / `img` 图片结构及 `a.rich-attachment` 附件结构。上传、离线 Base64、Supabase Storage 对象引用、签名 URL 与孤儿媒体清理继续由知行台现有代码负责。

**完全自托管范围：** Tiptap、ProseMirror、扩展及编辑器自定义运行时代码全部包含在同源 `rich-editor.bundle.js` 中；编辑器不依赖第三方 CDN。Supabase JS SDK 仍由 Supabase 官方 CDN 加载，仅用于可选云同步，不是编辑器依赖，也不会阻止已缓存的本地编辑功能在断网后使用。第三方许可证在构建产物 `dist/THIRD-PARTY-LICENSES/` 中保留。

**离线使用：** 首次在线打开后，Service Worker 缓存应用 HTML、CSS、脚本和本地编辑器 bundle；之后可断网打开应用、查看与编辑本地知识卡片。云端登录、同步与 Storage 操作需要恢复网络。

第三方依赖版本与许可证见 `THIRD-PARTY-NOTICES.md`。
