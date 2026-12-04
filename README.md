# 知行台 · 工作学习生活

**当前版本：V21.0.6（Supabase Free 单文件上传限制 50 MB）**

知行台是一个无需构建步骤的个人工作台，用于统一记录工作进展、学习收获与生活事项，并沉淀可复用的知识和外部资源。工程采用原生 HTML、CSS 与 JavaScript，可直接部署到 GitHub Pages；数据默认保存在当前浏览器，也可选接入 Supabase 实现跨设备同步。

## 产品结构

| 模块 | 用途 |
|---|---|
| **总览** | 查看本周记录与投入、工作/学习/生活三类动态、最近记录、知识沉淀和常用资源。提供分领域快速记录入口。 |
| **日常记录** | 以日期、领域和分类组织事项，支持列表与日历回看；每条记录可保存标题、用时、正文和下一步。 |
| **资源收藏** | 集中保存文档、工具、文章和其他外部链接；支持详情查看、编辑、分类筛选、删除与新窗口打开。 |
| **知识库** | 用富文本知识卡片沉淀经验、方法、观点和可复用内容；支持分类、图片、附件与格式编辑。 |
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
| `workspace-schema.js` | v4 工作区结构校验与备份包解包。 |
| `sync-config.js` | 可选 Supabase Project URL 与公开 publishable/anon key 配置。 |
| `sync-client.js` | Supabase Auth、工作区同步、冲突处理、媒体迁移及 Storage 清理。 |
| `supabase/` | 工作区 SQL、Storage 私有 Bucket/RLS、容量监控 SQL 和 Edge Function。 |
| `tests/` | Node.js 自动化回归测试及富文本 Chromium 审计脚本。 |

## 本地运行与 GitHub Pages 部署

本项目没有 npm 安装、打包或构建步骤。可直接将工程根目录内容部署到 GitHub Pages：

1. 在 GitHub 创建仓库，将工程文件放在仓库根目录。
2. 打开仓库 **Settings → Pages**。
3. 选择 **Deploy from a branch**，Branch 选 `main`，目录选 `/(root)`。
4. 保存后通过 GitHub Pages 提供的站点地址访问。

本地预览建议使用现代版 Chrome、Edge、Firefox 或 Safari，并在工程目录运行：

```bash
python -m http.server 8000
```

随后访问 `http://localhost:8000`。直接使用 `file://` 可能受到浏览器本地存储权限限制。

## Supabase 云同步

云同步为可选功能。不配置 Supabase 时，知行台仍可在当前浏览器本地使用。配置并登录后，工作区数据可在同一账号的多台设备间同步。

1. 在 Supabase Dashboard → Storage → Settings，将 **Global file size limit** 设置为 **50 MB**（Free 套餐允许的最大单文件大小）。再到 SQL Editor 中依次运行 `supabase/sql/workspace-schema.sql` 和 `supabase/sql/storage-media.sql`。前者创建/升级工作区表并配置每用户 RLS/Realtime；后者创建私有 `knowledge-media` Bucket，并配置按 Auth 用户 UUID 目录隔离的 Storage 策略及 **50 MiB（52,428,800 字节）** 的 Bucket 单文件限制。
2. 在 Supabase Project Connect / API Keys 页面获取 Project URL 和 **publishable key**（旧项目 anon key 也可使用）。
3. 在知行台 **设置与数据 → 云端同步 → Supabase 连接配置** 中填写 URL 和 key，保存并登录。
4. 首次迁移本机数据、恢复云端或处理冲突时，按页面提示明确选择操作。覆盖数据前建议先导出当前工作区 JSON。
5. 如需项目容量监控，再部署 `supabase/sql/usage-monitor.sql` 与 `supabase/functions/usage-monitor/` Edge Function，详见 `supabase/USAGE-MONITOR-SETUP.md`。

为避免影响现有 Supabase 项目，数据库表名 `embedded_learning_workspaces`、Storage Bucket 名 `knowledge-media` 和相关客户端连接键仍保持不变；这些是底层部署契约，不代表前端仍包含旧产品模块，也不要求重建或重命名现有表。

**密钥安全：** `sync-config.js` 只允许放置公开 publishable/anon key。绝不能把 `service_role` 或 `sb_secret_...` 密钥写入前端代码、配置文件或公开仓库。容量监控使用服务端 Edge Function 和 UUID 白名单。

## 图片与附件存储

知识卡片富文本支持图片、文件附件和丰富文本格式。**单张图片或单个附件最大为 50 MB（按 50 MiB，即 52,428,800 字节执行）**，对登录云端和未登录离线两种模式均在选择后立即校验；云端客户端与 Storage Bucket 还会再次限制，旧 Base64 媒体迁移也受同一限制。登录 Supabase 后，二进制文件上传到私有 `knowledge-media` Bucket，工作区正文只保存 `supabase-storage://knowledge-media/<user-id>/<object-name>` 稳定引用；查看时由客户端生成短时 signed URL。signed URL 不会写回工作区。

未登录或离线时，符合大小限制的媒体可能暂存在浏览器的 Data URL 中，登录同步时再迁移到 Storage。JSON 备份保存工作区内容和对象引用，不包含 Storage 二进制文件；跨 Supabase 项目迁移时需要另外保留媒体对象。

编辑知识卡片并保存时，系统会比较保存前后的附件引用；先将新正文同步到云端，再清理已经不再被任何知识卡片、工作区项目、当前编辑器或撤销记录引用的 Storage 对象。若同一附件仍被其他内容引用，会保留该对象；若同步尚未完成或网络不可用，则不会冒险删除，之后可在“设置与数据 → Supabase Storage 清理”中再次处理。离线 Data URL 附件则随已保存的正文一起从本地工作区和后续云端状态中移除。

**清除旧模块遗留的 Storage 文件：** 状态归一化和云端同步会删除旧字段引用，但不会未经确认就永久删除 Storage 对象。完成云端同步后，在 **设置与数据 → Supabase Storage 清理** 中点击“扫描未引用文件”，检查报告，再确认清理孤儿对象。该功能只扫描当前登录用户的 UUID 目录，并会复核当前本机、云端、编辑器和撤销队列的引用。Storage 永久删除不可撤销。

单文件上传上限及 Supabase Dashboard 的全局配置步骤见 [`supabase/STORAGE-UPLOAD-LIMITS.md`](supabase/STORAGE-UPLOAD-LIMITS.md)。

## 数据保存、备份与恢复

- 本地状态保存在当前浏览器的 `localStorage`；切换浏览器或清除站点数据前应先备份。
- 可在 **设置与数据** 中导出 JSON 工作区备份或导入当前格式备份。
- 备份的业务数据仅包含日常记录、资源收藏、知识卡片和当前偏好；不含附件二进制。
- 应用检测到本地 JSON 损坏或无法读取时会进入恢复保护模式，不会用临时空数据覆盖原始内容；恢复页提供原始数据下载、有效备份导入和明确的空工作区初始化入口。

## 自动化测试

需要 Node.js 18 或更高版本，无需安装 npm 依赖：

```bash
node --test tests/*.test.cjs
```

测试涵盖 v4 Schema、旧工作区白名单归一化和非法/缺失/空格/非字符串记录领域值迁移、旧模块字段清除、记录/资源/知识卡片保存回滚、知识卡片附件删除后清理与共享引用保护、Supabase SQL/RLS/Realtime 契约、私有 Storage 策略、云端旧字段清理同步、附件迁移和撤销引用保护，以及富文本编辑器格式保存链路。资源收藏详情交互与知识卡片附件清理另有 Playwright + Chromium 实测：`python3 tests/resource-library-chromium.py`、`python3 tests/knowledge-note-attachment-cleanup-chromium.py`。

额外的 Chromium 测试需要 Python Playwright 和 Chromium：

```bash
python3 tests/rich-editor-composition-chromium.py
python3 tests/rich-editor-full-tool-matrix-chromium.py
```

Node 测试和浏览器脚本不能替代真实 Supabase 项目中的账号 RLS 验证及跨设备端到端同步测试；部署后可按 `supabase/tests/workspace-rls-smoke-test.sql` 执行账号隔离检查。

## 安全与隐私

- 不要将个人工作区数据、备份、账号密码或 Supabase 私密密钥提交到公开仓库。
- GitHub Pages 是静态托管，公开仓库中的 HTML、CSS、JavaScript 和配置文件均可被访问。
- Supabase 工作区表启用 RLS，客户端只访问当前 Auth 用户自己的记录；Storage 对象也按用户 UUID 目录隔离。
- 退出云同步账号不会自动清除当前浏览器本地缓存；共享设备使用后请主动管理站点数据。
