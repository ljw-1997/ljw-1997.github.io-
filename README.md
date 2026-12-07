# 知行台 · 工作学习生活

**当前版本：V21.2.0（IndexedDB 本地附件与完整 ZIP 备份）**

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
| `app.js` | 页面渲染、交互、记录/资源/知识卡片/记账管理、本地存储与备份。 |
| `workspace-schema.js` | v5 工作区结构校验与记账关系校验。 |
| `media-store.js` | IndexedDB 本地附件 Blob 存储、稳定引用和对象 URL 解析。 |
| `backup-archive.js` | 无运行依赖的 ZIP32 完整备份读写、CRC32 校验与路径安全验证。 |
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

知识卡片富文本支持图片、文件附件和丰富文本格式。**云端模式下，单张图片或单个附件最大为 50 MiB（52,428,800 字节）**，前端、云端客户端和 Storage Bucket 会分别校验；旧 Base64 媒体迁移也受相同的云端单文件限制。登录 Supabase 后，二进制文件上传到私有 `knowledge-media` Bucket，工作区正文只保存 `supabase-storage://knowledge-media/<user-id>/<object-name>` 稳定引用；查看时由客户端生成短时 signed URL。signed URL 不会写回工作区。

未登录时，图片与附件保存在浏览器 **IndexedDB**，工作区正文只记录 `indexeddb-media://<uuid>` 稳定引用；附件二进制不再进入 localStorage，也不再受旧 Data URL 的 256 KiB 离线限制。离线附件单文件仍采用 50 MiB 前端安全上限，实际可用空间取决于浏览器站点存储配额。旧版 Data URL 会在启动后迁移到 IndexedDB：迁移成功前原始工作区不被覆盖，若浏览器不支持 IndexedDB 或写入失败，会保留旧数据并提示稍后重试。登录云同步时，上传前会读取本地 Blob 并转存私有 Supabase Storage，云端工作区只保存 `supabase-storage://...` 稳定引用，不同步本地 IndexedDB ID。

编辑知识卡片并保存时，系统会比较保存前后的附件引用；先将新正文同步到云端，再清理已经不再被任何知识卡片、工作区项目、当前编辑器或撤销记录引用的 Storage 对象。若同一附件仍被其他内容引用，会保留该对象；若同步尚未完成或网络不可用，则不会冒险删除，之后可在“设置与数据 → Supabase Storage 清理”中再次处理。离线 IndexedDB 附件仅在不再被工作区、其他知识卡片、活动编辑器或撤销记录引用后清理；旧版 Data URL 仅用于启动迁移，不再用于新附件写入。

**清除旧模块遗留的 Storage 文件：** 状态归一化和云端同步会删除旧字段引用，但不会未经确认就永久删除 Storage 对象。完成云端同步后，在 **设置与数据 → Supabase Storage 清理** 中点击“扫描未引用文件”，检查报告，再确认清理孤儿对象。该功能只扫描当前登录用户的 UUID 目录，并会复核当前本机、云端、编辑器和撤销队列的引用。Storage 永久删除不可撤销。

单文件上传上限及 Supabase Dashboard 的全局配置步骤见 [`supabase/STORAGE-UPLOAD-LIMITS.md`](supabase/STORAGE-UPLOAD-LIMITS.md)。

## 记账模块

主导航新增 **记账** 页面。首次使用时先创建记账人，再录入支出或收入。用户可以维护自定义记账事项和收支类别；默认提供餐饮、交通、购物、居住、医疗健康、休闲娱乐、学习成长等支出分类，以及工资、奖金、投资理财等收入分类。

记账明细包含日期、收支类型、记账人、事项、类别、金额和备注。金额以整数分保存，避免浮点数汇总误差。每条交易会保存记账人、事项和类别的名称快照，后续更改主数据不会重写历史交易描述。删除已被历史交易使用的记账人或类别会被阻止；删除事项模板不会影响已经保存的交易。

记账页面提供本月、近三个月和全部时间筛选，以及支出类别环形图、类别占比条形图、记账人开支统计、近六个月支出趋势和可编辑的记账明细。记账数据保存在同一工作区 JSON 中，自动沿用现有本地存储、Supabase JSONB 同步和备份恢复机制，不需要新增 Supabase 表或收费服务。

## 数据保存、备份与恢复

- 本地状态保存在当前浏览器的 `localStorage`；切换浏览器或清除站点数据前应先备份。
- **完整备份 ZIP** 包含工作区 JSON、IndexedDB 本地附件及可访问的 Supabase Storage 附件二进制；导入时附件会写入当前设备 IndexedDB，并将工作区引用重映射为新的本地稳定 ID。
- **JSON 备份**保留文本工作区和附件引用，但不包含二进制；它适合保留文本快照，不适合作为跨设备/跨 Supabase 项目的完整迁移包。若 JSON 引用当前设备不存在的 IndexedDB 附件，导入会被拒绝并提示使用 ZIP。
- ZIP 完整备份最大 512 MiB、最多 10,000 个文件；为避免引入构建依赖，当前使用 ZIP32 无压缩条目，并对每个条目执行 CRC32 校验。
- 应用检测到本地 JSON 损坏或无法读取时会进入恢复保护模式，不会用临时空数据覆盖原始内容；恢复页提供原始数据下载、有效备份导入和明确的空工作区初始化入口。

## 自动化测试

需要 Node.js 18 或更高版本，无需安装 npm 依赖：

```bash
node --test tests/*.test.cjs
```

测试涵盖 v5 Schema、v4 到 v5 旧工作区迁移、记账金额/人员/事项/类别校验及持久化、旧工作区白名单归一化和非法/缺失/空格/非字符串记录领域值迁移、旧模块字段清除、记录/资源/知识卡片保存回滚、知识卡片附件删除后清理与共享引用保护、Supabase SQL/RLS/Realtime 契约、私有 Storage 策略、云端旧字段清理同步、附件迁移和撤销引用保护，以及富文本编辑器格式保存链路。资源收藏、知识卡片附件清理及记账模块另有 Playwright + Chromium 实测：`python3 tests/resource-library-chromium.py`、`python3 tests/knowledge-note-attachment-cleanup-chromium.py`、`python3 tests/ledger-module-chromium.py`。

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

## V21.1.1 第一阶段：数据正确性与安全性

- 修复云端更新可能与本机未保存弹窗草稿脱节的问题。远端版本到达时，如果当前存在编辑草稿，同步客户端不再静默应用，而是进入显式冲突处理；采用云端版本前会提示未保存草稿将被丢弃，并重新渲染当前界面。应用适配层也增加独立保护，阻止其他调用路径绕过该检查。
- 增加记账跨集合关系校验：可复用事项必须引用存在且收支类型一致的类别；交易必须引用存在的记账人和类别，且交易与类别收支类型一致。
- 保留历史交易的记账人/类别名称快照；由于事项模板允许独立删除，历史交易中的 `itemId` 不要求继续指向现存模板，避免把合法历史数据误判为损坏。
- 验证并覆盖 Supabase Storage 稳定引用在 v5 Schema 校验、工作区归一化和云端应用路径中的保留行为；附件对象仍使用现有私有 Bucket、对象路径和引用协议。
- 不更改工作区 v5 字段结构、Supabase SQL、RLS、Storage Bucket 或对象路径；不引入新运行依赖、构建步骤或回收站功能。

本阶段验证：`node --check` 三个核心 JavaScript 文件通过；Node 自动化测试 **210/210 通过**；Chromium 验证编辑草稿防覆盖、显式接收云端版本后的重新渲染，以及 Storage 稳定引用保留。由于未连接实际 Supabase 项目，本阶段仍未对真实双设备 Realtime、RLS 和 Storage 对象可读性进行端到端验收。

## V21.2.0 第二阶段：IndexedDB 本地附件与完整备份

- 离线知识卡片附件从 Data URL 内嵌改为 IndexedDB Blob 存储，工作区仅保存 `indexeddb-media://<uuid>` 稳定引用；离线单文件采用 50 MiB 安全上限，具体可用空间由浏览器站点配额决定。
- 旧版 Data URL 在启动后迁移至 IndexedDB；迁移流程先写入 Blob、再写入新的工作区 JSON，失败时保留原始工作区，并清理本次未提交的 Blob。
- 云同步上传前将 IndexedDB Blob 转存私有 Supabase Storage，云端只保存 Supabase 稳定引用；不会将设备本地 IndexedDB ID 上传给其他设备。
- 新增完整 ZIP 备份：将工作区及本地/可访问云端附件打包；ZIP 导入会校验清单、路径、文件大小和 CRC32，重新存入当前设备 IndexedDB，并重映射附件引用。
- JSON 导出保留为轻量文本备份，明确标注不包含附件二进制；引用了当前设备不存在的 IndexedDB 附件的 JSON 导入会被拒绝，避免产生静默失效的附件。
- 不增加 Supabase 表、不改变 RLS 或 Storage Bucket/路径协议、不引入 npm 运行依赖或构建步骤，也不新增回收站。

本阶段自动化验证覆盖 ZIP 读写和 CRC32、旧 Data URL 迁移、附件引用重映射、云端上传转换与旧离线附件限制回归。Chromium 集成脚本在当前运行沙箱中使用 IndexedDB API 兼容的异步内存适配器验证 DOM/Blob/ZIP 流程；真实浏览器 IndexedDB 持久化需在正常站点源（localhost/HTTPS）部署验收。

## V21.1.0 数据安全与同步可靠性修复

- 修复页面冷启动时无条件清除 sessionStorage 撤销队列的问题；未过期的删除操作可在同一标签页刷新后继续撤销，过期条目仍按既有 10 秒窗口自动清理。
- 保留在线 Supabase Storage 50 MiB 上传策略；未登录离线模式对 Data URL 附件增加 256 KiB 单文件限制，并在读取文件前检查正文 1,000,000 字符上限及工作区序列化体量估算，避免插入后刷新触发 Schema 恢复保护或明显超出本地存储预算。
- 云同步失败后使用带随机抖动的指数退避持续重试，最大间隔 5 分钟；浏览器恢复联网或标签页重新可见时，会立即唤醒待同步数据。冲突状态和退出登录仍会停止自动上传，不绕过 revision compare-and-swap。
- 本次未更改工作区 Schema、JSON 数据格式、Supabase 表结构、Storage 路径或附件引用协议；IndexedDB 附件拆分留待独立迁移，避免在本次修复中引入破坏性数据迁移。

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
