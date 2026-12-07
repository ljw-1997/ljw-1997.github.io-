# 知行台 · 工作学习生活

**当前版本：V21.1.2（完整备份导入链路验证与修复）**

知行台是一个无需构建步骤的个人工作台，用于统一记录工作进展、学习收获与生活事项，并沉淀可复用的知识和外部资源。工程采用原生 HTML、CSS 与 JavaScript，可直接部署到 GitHub Pages；数据默认保存在当前浏览器，也可选接入 Supabase 实现跨设备同步。

## 产品结构

| 模块 | 用途 |
|---|---|
| **总览** | 查看本周记录与投入、工作/学习/生活三类动态、最近记录、知识沉淀和常用资源。提供分领域快速记录入口。 |
| **日常记录** | 以日期、领域和分类组织事项，支持列表与日历回看；每条记录可保存标题、用时、正文和下一步。 |
| **记账** | 管理多个记账人、自定义记账事项和收支类别；记录收入/支出，并按时间、类别和记账人可视化统计。 |
| **资源收藏** | 集中保存文档、工具、文章和其他外部链接；支持详情查看、编辑、分类筛选、删除与新窗口打开。 |
| **知识库** | 用富文本知识卡片沉淀经验、方法、观点和可复用内容；支持分类、图片、附件与格式编辑。 |
| **设置与数据** | 管理个人称呼、本地备份、数据恢复、Supabase 云同步、容量查看和附件清理。 |

新建日常记录时可选择 **工作 / 学习 / 生活**。原工作区中没有领域字段、或领域值不属于上述三类的旧记录（包括空值、非字符串和带空格的值）会在严格校验前自动归入“学习”，再将规范化后的 v5 数据写回本地；导入备份、云端恢复和撤销恢复也使用同一归一化规则。该迁移只调整 `domain` 字段，不改动记录标题、日期、用时、分类和正文；其他结构错误仍会被严格拦截，不会把损坏数据当作有效工作区。

## 数据模型与模块清理

当前工作区 Schema 为 **v5**，在保留原有业务集合基础上新增记账数据：

- `records`：日常记录，包含 `domain`（工作、学习、生活）、标题、日期、时长、分类、正文和下一步。
- `resources`：资源收藏，保存标题、HTTP(S) 地址、分类、标签和描述。
- `notes`：知识卡片，保存标题、分类和富文本正文。
- `ledgerPeople`：记账人。
- `ledgerCategories`：收入与支出类别，含默认类别与自定义类别。
- `ledgerItems`：可复用的记账事项模板。
- `ledgerTransactions`：记账明细，金额以整数分存储，并保存人员、事项、类别的名称快照。
- `profileName`、`resourceFilter`：个人称呼及资源筛选偏好。

学习地图、课程目录、阶段/课时内容、完成进度、阅读断点及其编辑/撤销数据结构已从页面、运行时、Schema 和工作区归一化流程中移除。启动时，应用会将本地工作区投影到 v5 白名单结构并写回原有本地存储键；脚本与样式文件带有版本化 URL，避免浏览器混用旧版校验器与新版应用脚本，旧模块字段不会继续留在本地工作区；旧阅读位置缓存和旧删除撤销队列也会被清理。

云同步收到旧版工作区时，客户端会先按当前白名单归一化。v4 工作区会自动补充记账集合及默认收支类别，不改动已有记录、资源、知识卡片和附件引用。如果清理后的本地内容与旧云端内容在归一化后相同，会把旧云端内容作为 compare-and-swap 基线，再将当前 v5 状态写回云端，从而清除已退役的字段。若本机与云端存在实际内容差异，仍会进入冲突处理，不会静默覆盖。

**不再提供学习地图数据导入或恢复。** JSON 导入只会写入当前工作区支持的字段；旧备份中的未知模块字段会被忽略，不会重新创建相关模块。

## 项目文件

| 文件 | 用途 |
|---|---|
| `index.html` | 页面入口、主导航与脚本加载。 |
| `styles.css` | 全局样式、响应式布局、富文本编辑器和交互状态。 |
| `app.js` | 页面渲染、交互、记录/资源/知识卡片/记账管理、本地存储与完整备份流程。 |
| `backup-archive.js` | 无第三方运行时依赖的 ZIP 写入/读取、CRC32 与 SHA-256 完整性校验。 |
| `workspace-schema.js` | v5 工作区结构校验、记账数据校验与备份包解包。 |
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
4. 首次迁移本机数据、恢复云端或处理冲突时，按页面提示明确选择操作。覆盖数据前建议先导出当前完整 ZIP 备份。
5. 如需项目容量监控，再部署 `supabase/sql/usage-monitor.sql` 与 `supabase/functions/usage-monitor/` Edge Function，详见 `supabase/USAGE-MONITOR-SETUP.md`。

为避免影响现有 Supabase 项目，数据库表名 `embedded_learning_workspaces`、Storage Bucket 名 `knowledge-media` 和相关客户端连接键仍保持不变；这些是底层部署契约，不代表前端仍包含旧产品模块，也不要求重建或重命名现有表。

**密钥安全：** `sync-config.js` 只允许放置公开 publishable/anon key。绝不能把 `service_role` 或 `sb_secret_...` 密钥写入前端代码、配置文件或公开仓库。容量监控使用服务端 Edge Function 和 UUID 白名单。

## 图片与附件存储

知识卡片富文本支持图片、文件附件和丰富文本格式。**单张图片或单个附件最大为 50 MB（按 50 MiB，即 52,428,800 字节执行）**，对登录云端和未登录离线两种模式均在选择后立即校验；云端客户端与 Storage Bucket 还会再次限制，旧 Base64 媒体迁移也受同一限制。登录 Supabase 后，二进制文件上传到私有 `knowledge-media` Bucket，工作区正文只保存 `supabase-storage://knowledge-media/<user-id>/<object-name>` 稳定引用；查看时由客户端生成短时 signed URL。signed URL 不会写回工作区。

未登录或离线时，媒体可能暂存在浏览器的 Data URL 中，但实际可保存大小还受浏览器 `localStorage` 配额限制；大图片和附件建议先登录 Supabase，再上传到私有 Storage。完整 ZIP 备份能够从本地 Data URL 或 Supabase Storage 读取媒体二进制，并随工作区一起导出。

编辑知识卡片并保存时，系统会比较保存前后的附件引用；先将新正文同步到云端，再清理已经不再被任何知识卡片、工作区项目、当前编辑器或撤销记录引用的 Storage 对象。若同一附件仍被其他内容引用，会保留该对象；若同步尚未完成或网络不可用，则不会冒险删除，之后可在“设置与数据 → Supabase Storage 清理”中再次处理。离线 Data URL 附件则随已保存的正文一起从本地工作区和后续云端状态中移除。

**清除旧模块遗留的 Storage 文件：** 状态归一化和云端同步会删除旧字段引用，但不会未经确认就永久删除 Storage 对象。完成云端同步后，在 **设置与数据 → Supabase Storage 清理** 中点击“扫描未引用文件”，检查报告，再确认清理孤儿对象。该功能只扫描当前登录用户的 UUID 目录，并会复核当前本机、云端、编辑器和撤销队列的引用。Storage 永久删除不可撤销。

单文件上传上限及 Supabase Dashboard 的全局配置步骤见 [`supabase/STORAGE-UPLOAD-LIMITS.md`](supabase/STORAGE-UPLOAD-LIMITS.md)。

## 记账模块

主导航新增 **记账** 页面。首次使用时先创建记账人，再录入支出或收入。用户可以维护自定义记账事项和收支类别；默认提供餐饮、交通、购物、居住、医疗健康、休闲娱乐、学习成长等支出分类，以及工资、奖金、投资理财等收入分类。

记账明细包含日期、收支类型、记账人、事项、类别、金额和备注。金额以整数分保存，避免浮点数汇总误差。每条交易会保存记账人、事项和类别的名称快照，后续更改主数据不会重写历史交易描述。删除已被历史交易使用的记账人或类别会被阻止；删除事项模板不会影响已经保存的交易。

记账页面提供本月、近三个月和全部时间筛选，以及支出类别环形图、类别占比条形图、记账人开支统计、近六个月支出趋势和可编辑的记账明细。记账数据保存在同一工作区 JSON 中，自动沿用现有本地存储、Supabase JSONB 同步和备份恢复机制，不需要新增 Supabase 表或收费服务。

## 数据保存、备份与恢复

- 本地状态保存在当前浏览器的 `localStorage`；切换浏览器或清除站点数据前应先导出完整备份。
- **设置与数据 → 导出完整备份 ZIP** 会导出工作区 JSON、知识卡片中的图片和普通附件。媒体文件以独立二进制条目存入 ZIP，`manifest.json` 记录 MIME、文件名、大小和 SHA-256；ZIP 条目另有 CRC32 校验。
- ZIP 备份同时支持浏览器本地 Data URL 媒体和当前 Supabase 用户私有 Storage 媒体。导出云端媒体时必须登录拥有这些对象的 Supabase 账号。
- 导入 ZIP 时先验证目录、CRC32、SHA-256、工作区 Schema 和媒体引用完整性，再恢复媒体和工作区；登录 Supabase 时媒体会重新上传到当前账号的私有 Bucket，未登录时则恢复为本地 Data URL。
- ZIP 备份可跨设备、跨浏览器和跨 Supabase 项目恢复。登录 Supabase 时，媒体会重新上传到当前账号；未登录时使用 Data URL 恢复，媒体总量限制为 1 MiB，以降低 `localStorage` 超额风险。大于 1 MiB 的 ZIP 请先登录 Supabase 再恢复。
- 外部网站 URL 图片/附件链接会记录在清单中，但因浏览器跨域和外站权限限制，不保证下载外部二进制；恢复后仍依赖原网址。
- 旧版 JSON 仍可导入，但只包含工作区业务数据和媒体引用，不包含图片/附件二进制；新备份请统一使用 ZIP。
- 应用检测到本地 JSON 损坏或无法读取时会进入恢复保护模式，不会用临时空数据覆盖原始内容；恢复页支持导入完整 ZIP / 旧 JSON，并保留原始数据导出和明确初始化入口。

## 自动化测试

需要 Node.js 18 或更高版本，无需安装 npm 依赖：

```bash
node --test tests/*.test.cjs
```

测试涵盖 v5 Schema、v4 到 v5 旧工作区迁移、记账金额/人员/事项/类别校验及持久化、旧工作区白名单归一化和非法/缺失/空格/非字符串记录领域值迁移、旧模块字段清除、记录/资源/知识卡片保存回滚、知识卡片附件删除后清理与共享引用保护、Supabase SQL/RLS/Realtime 契约、私有 Storage 策略、云端旧字段清理同步、附件迁移和撤销引用保护，以及富文本编辑器格式保存链路。资源收藏、知识卡片附件清理及记账模块另有 Playwright + Chromium 实测：`python3 tests/resource-library-chromium.py`、`python3 tests/knowledge-note-attachment-cleanup-chromium.py`、`python3 tests/ledger-module-chromium.py`。

额外的 Chromium 测试需要 Python Playwright 和 Chromium：

```bash
python3 tests/complete-backup-chromium.py
python3 tests/rich-editor-composition-chromium.py
python3 tests/rich-editor-full-tool-matrix-chromium.py
```

`complete-backup-chromium.py` 会实际执行 ZIP 导出、图片/附件二进制校验、离线小备份恢复、超额离线恢复拦截，以及模拟 Supabase 私有媒体的下载和重新上传。

Node 测试和浏览器脚本不能替代真实 Supabase 项目中的账号 RLS 验证及跨设备端到端同步测试；部署后可按 `supabase/tests/workspace-rls-smoke-test.sql` 执行账号隔离检查。

## 安全与隐私

- 不要将个人工作区数据、备份、账号密码或 Supabase 私密密钥提交到公开仓库。
- GitHub Pages 是静态托管，公开仓库中的 HTML、CSS、JavaScript 和配置文件均可被访问。
- Supabase 工作区表启用 RLS，客户端只访问当前 Auth 用户自己的记录；Storage 对象也按用户 UUID 目录隔离。
- 退出云同步账号不会自动清除当前浏览器本地缓存；共享设备使用后请主动管理站点数据。

## V21.0.8 界面布局优化

- 记账分析区改为桌面双列独立纵向流式布局，避免右列长卡片把左列后续卡片向下推移形成大片空白；窄屏自动切换为单列。
- 记账人、事项和分类维护区默认折叠，需要维护时再展开；打开管理弹窗后会保留展开状态。
- 设置页的容量监控、附件清理和发布说明默认收起，Supabase 尚未配置时仍保留展开的连接配置，方便首次设置。
- 知识库空状态合并重复的新建入口；近六个月没有支出时显示简洁空状态，不绘制空柱图。
- 日历无记录日期降低高度，并统一压缩页面标题、卡片内边距与区块间距；六个主页面适配手机窄屏。


## V21.0.9 资源标签与记账筛选优化

- 资源标签筛选项由当前资源实时派生；删除最后一个使用某标签的资源后，该标签立即从筛选项移除。若仍有其他资源使用同一标签，则保留该标签。
- 资源删除保存失败时恢复原资源与原筛选状态。
- 收入/支出筛选统一作用于统计卡片、类别分布、记账人统计、月度趋势与明细，不再混合展示另一种收支数据。
- 记账默认汇总全部记账人；可通过记账人筛选入口或记账人统计卡片查看单个记账人的完整收支信息。


## V21.1.0 完整图片与附件备份（兼容）

- 新增 `backup-archive.js`，使用无压缩 ZIP STORE 格式，避免额外运行时依赖；支持 UTF-8 文件名、CRC32 校验和安全路径检查。
- 导出时将 `workspace.json` 与 `media/` 二进制文件放入 ZIP，`manifest.json` 保存媒体 ID、MIME、文件名、大小及 SHA-256。相同媒体引用只打包一次。
- 支持将知识卡片中的本地 Base64 图片/附件与当前登录用户的 Supabase 私有 Storage 对象一起打包。导出云端对象时必须登录拥有该对象的账号。
- 导入前验证归档路径、中央目录、CRC32、SHA-256、工作区 Schema 和媒体引用；登录 Supabase 时重新上传到当前账号，未登录时恢复成 Data URL。上传失败会回滚本次导入产生的新对象。离线恢复的媒体总量限制为 1 MiB，以降低 localStorage 配额不足的风险；大于该值的完整备份需先登录 Supabase 再恢复。
- 旧 JSON 文件仍可导入，但它不包含媒体二进制；今后备份请使用完整 ZIP。
- 外站 URL 媒体会列入清单并在导入时提示，但不保证能下载跨域资源；旧 JSON 不含媒体二进制。单个媒体文件导出/云端恢复上限为 50 MiB；离线 Data URL 恢复总量最多 1 MiB，较大的 ZIP 请在登录 Supabase 后恢复。


## V21.1.1 备份媒体去重与图片恢复修复

- 完整备份清单现在记录来源 Supabase 项目、用户 ID 及原始 Storage 引用；同账号恢复时优先校验并复用原对象，重复导入不会重复上传相同附件。
- 对没有来源引用的 V21.1.0 ZIP，使用文件大小与 SHA-256 对当前工作区媒体进行内容匹配，命中后复用现有对象。
- 图片与文档通过文件签名识别真实 MIME，避免云端对象元数据为 `application/octet-stream` 时恢复成不可显示的图片。
- 同账号对象字节一致但 Content-Type 元数据错误时，在原 Storage 路径上更新对象元数据，不创建第二个对象；跨账号恢复仍重新上传到目标账号私有目录。
- 浏览器测试验证恢复后图片 `naturalWidth` 正常，并覆盖同账号重复导入、跨账号复制和旧版 ZIP 兼容。

- 若旧版本导入已留下未引用的重复对象，修复本身不会盲目删除文件；可在“设置 → Supabase Storage 清理”先扫描，再由用户确认清理已不被工作区、撤销队列或活动编辑器引用的孤儿对象。
- 该修复不要求数据库迁移；`supabase/sql/storage-media.sql` 已定义仅允许当前用户更新其 UUID 目录对象的 `knowledge_media_update_own` RLS 策略。


## V21.1.2 完整备份导入链路验证与修复

- 备份导入以当前登录用户判断云端恢复，不再错误依赖编辑器上传接口 `uploadMediaFile()`；登录后缺少 `restoreMediaFile()` 等恢复能力会明确报错，禁止静默改走本地 Data URL。
- 备份导入不再把 Storage SDK 上传成功或生成 Signed URL 当成恢复成功。
- 云端恢复后通过当前账号的 Storage SDK 读回对象，校验文件大小、SHA-256 和真实 MIME。
- 分别对图片预览与附件下载 Signed URL 发起 HEAD 请求，验证私有对象确实可访问；下载 URL 必须包含 `download` 参数，并检查可见的 `Content-Disposition`。
- 任一读回、预览或下载链路验证失败时，不提交工作区状态，并回滚本次新上传的对象。
- 新增真实 `sync-client.js` + HTTP Storage SDK fixture 的 Chromium 集成测试，验证图片实际解码、PDF 实际下载字节以及权限失败回滚。
- 测试使用隔离的 Storage HTTP fixture，不连接生产 Supabase；部署后仍需用实际项目进行账号权限与 CORS 验收。
