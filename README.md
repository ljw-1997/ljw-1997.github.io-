# 知行台 · 工作学习生活

**当前版本：V21.2.10**  
**项目形态：** 原生 HTML、CSS 与 JavaScript，无 npm 安装、打包或构建步骤。

知行台是一个个人工作台，用于统一管理工作进展、学习收获、生活事项、收支记录、知识卡片和外部资源。数据默认保存在当前浏览器；配置 Supabase 后，可在同一账号的多台设备间同步工作区及附件。

本 README 只说明当前工程的功能、结构、配置和维护方式，不维护逐版变更流水。测试执行说明统一见 [`tests/README.md`](tests/README.md)。

## 功能模块

| 模块 | 主要功能 |
|---|---|
| **总览** | 查看近期记录、工作/学习/生活动态、知识沉淀和常用资源。 |
| **日常记录** | 按日期、领域和分类管理事项，支持列表与日历回看，以及标题、用时、正文和下一步。 |
| **记账** | 管理记账人、收支类别和事项模板；记录收入/支出，并按时间、类别和人员查看统计。 |
| **资源收藏** | 保存文档、工具、文章等外部链接，支持详情、编辑、分类筛选和删除。 |
| **知识库** | 通过富文本知识卡片沉淀经验和方法，支持图片及普通文件附件。 |
| **设置与数据** | 管理个人称呼、本地备份、数据恢复、Supabase 同步、Storage 用量和附件清理。 |

日常记录的领域为 **工作 / 学习 / 生活**。旧记录缺失或不符合要求的 `domain` 值会在启动时归一化为“学习”；该处理只调整领域字段，不改写记录的其他业务内容。工作区当前 Schema 为 **v5**，旧版工作区会按当前字段白名单归一化；不支持的历史模块字段不会重新导入。

## 技术结构与数据模型

### 主要文件

| 文件/目录 | 职责 |
|---|---|
| `index.html` | 页面入口、主导航和脚本加载。 |
| `styles.css` | 全局样式、响应式布局、富文本编辑器及交互状态。 |
| `app.js` | 页面渲染、交互、业务模块、本地工作区保存及备份入口。 |
| `workspace-schema.js` | 工作区 v5 Schema、字段归一化和记账关系校验。 |
| `media-store.js` | IndexedDB V5 附件 Blob 存储、指纹索引去重、旧版指纹标记迁移和稳定引用解析。 |
| `media-hash-worker.js` | 在 Web Worker 中计算附件指纹；Worker 不可用时自动回退到兼容的主线程实现。 |
| `backup-archive.js` | ZIP32 完整备份读写、CRC32 校验和归档路径安全检查；在支持 Worker 的浏览器中将 CRC 计算移出 UI 主线程。 |
| `backup-crc-worker.js` | ZIP 备份生成与导入时的 CRC32 后台计算；Worker 不可用时自动回退到兼容实现。 |
| `sync-config.js` | 可选 Supabase Project URL 和公开 API key 配置。 |
| `sync-client.js` | Supabase 登录、工作区同步、revision 冲突处理、媒体上传及 Storage 清理；仅在检测到云同步配置或用户主动配置时加载 Supabase SDK。 |
| `supabase/` | 数据库 SQL、Storage Bucket/RLS、容量监控部署文件和验证 SQL。 |
| `tests/` | Node.js 自动化测试与 Playwright/Chromium 浏览器回归脚本。 |

### 工作区集合

工作区以 JSON 结构保存，主要集合如下：

- `records`：日常记录，包含领域、标题、日期、时长、分类、正文和下一步。
- `resources`：资源收藏，包含标题、HTTP(S) 地址、分类、标签和描述。
- `notes`：知识卡片，包含标题、分类和富文本正文。
- `ledgerPeople`：记账人。
- `ledgerCategories`：收入与支出类别。
- `ledgerItems`：可复用的记账事项模板。
- `ledgerTransactions`：记账明细，金额以整数分保存，并保留人员、事项和类别的名称快照。
- `profileName`、`resourceFilter`：个人称呼和资源筛选偏好。

记账数据属于同一工作区，不需要额外创建 Supabase 业务表。事项模板可以独立删除；已保存交易保留名称快照，不依赖模板持续存在。

## 本地运行与部署

项目无需安装依赖或执行构建。建议使用现代版 Chrome、Edge、Firefox 或 Safari。

本地预览时，在工程根目录运行：

```bash
python -m http.server 8000
```

然后打开 `http://localhost:8000`。不建议直接使用 `file://` 打开，因为浏览器对本地文件源的存储和模块访问可能有限制。

部署到 GitHub Pages：

1. 将工程文件放在 GitHub 仓库根目录。
2. 打开仓库 **Settings → Pages**。
3. 选择 **Deploy from a branch**，分支选择 `main`，目录选择 `/(root)`。
4. 保存并通过 GitHub Pages 地址访问。

发布时应整体部署工程文件，尤其不要只替换 `app.js` 而遗漏与其配套的 Schema、媒体存储、备份和同步脚本。`index.html` 中的 `?v=21.2.10` 用于运行时资源缓存更新；更新静态资源版本时，应同步调整相关脚本和样式引用的版本参数。

## Supabase 云同步配置

Supabase 是可选能力。不配置时，知行台仍可在当前浏览器本地运行。配置并登录后，可同步工作区并将附件存放在私有 Storage Bucket。

### 初始化项目

在 Supabase Dashboard 的 SQL Editor 中按需执行：

1. `supabase/sql/workspace-schema.sql`：创建或升级工作区表，并配置用户数据隔离及 Realtime。
2. `supabase/sql/storage-media.sql`：创建私有 `knowledge-media` Bucket，并配置按 Auth 用户 UUID 目录隔离的 Storage 策略和单文件大小限制。

Supabase Storage 的项目级 **Global file size limit** 需要在 Dashboard 的 **Storage → Settings** 中设置。应用及 Bucket SQL 当前按单文件 **50 MiB（52,428,800 bytes）** 校验；若项目全局限制更低，实际限制以 Supabase 项目设置为准。详细说明见 [`supabase/STORAGE-UPLOAD-LIMITS.md`](supabase/STORAGE-UPLOAD-LIMITS.md)。

### 连接账号

1. 在 Supabase 项目 API 设置中获取 Project URL 和公开 **publishable key**；旧项目 anon key 也可使用。
2. 在知行台 **设置与数据 → 云端同步 → Supabase 连接配置** 中填写 URL 和 key 并登录。也可以在部署前编辑 `sync-config.js` 填写公开连接配置。
3. 首次迁移本机数据、恢复云端版本或解决冲突时，按界面提示明确选择操作。覆盖云端数据前，建议先导出当前工作区备份。
4. 如需容量监控，可按 [`supabase/USAGE-MONITOR-SETUP.md`](supabase/USAGE-MONITOR-SETUP.md) 部署 SQL 和 Edge Function。

**密钥安全：** 前端配置只允许公开 publishable/anon key。禁止将 `service_role` 或 `sb_secret_...` 密钥写入 HTML、JavaScript、配置文件或公开仓库。需要管理权限的操作应放在服务端 Edge Function 中，并使用账号白名单控制访问。

为兼容既有项目，客户端继续使用现有工作区表 `embedded_learning_workspaces`、Storage Bucket `knowledge-media` 及既有对象路径约定。部署本工程不要求重命名或重建这些资源。

## 数据保存、附件与资源回收

### 本地与云端存储

- 工作区 JSON 默认保存在当前浏览器的 `localStorage`。清除站点数据或更换浏览器前，应先导出备份。
- 未登录 Supabase 时，知识卡片图片和文件二进制保存在 IndexedDB；工作区正文只保存 `indexeddb-media://<uuid>` 稳定引用。
- 登录并完成云同步后，附件二进制保存在私有 Supabase Storage；工作区正文保存 `supabase-storage://knowledge-media/<user-id>/<object-name>` 稳定引用。查看附件时生成短时 signed URL，不把 signed URL 写回工作区。
- Supabase 工作区 revision 用于并发写入控制，不是历史备份或版本回滚服务。云端当前工作区不能替代用户自行保存的 ZIP 备份。

### 附件上传与同步安全

导入 ZIP 后，附件先写入当前设备 IndexedDB。上传到 Supabase Storage 后，客户端还必须获得与本次工作区状态一致的 revision 写入确认，才会把本机引用切换为云端引用并回收本地 Blob。上传失败、网络中断、revision 冲突或响应不确定时，会保留本地源附件；可能已在云端创建的对象进入按账号隔离的待核验清理队列。

相同内容且 MIME 类型一致的附件会进行内容去重，重复导入会复用已有对象。云端 Storage 容量只会因新对象实际上传而增加；复用已有对象不应增加容量。Storage 用量与 PostgreSQL 数据库容量、服务器 RAM 是不同指标。

### 删除与回收

编辑知识卡片移除附件并成功保存后，应用会在编辑器关闭并完成引用核验后清理不再使用的资源。删除整张知识卡片时，撤销窗口内继续保护附件；用户立即确认删除或撤销倒计时结束后，才会解除保护并回收无引用资源。页面在倒计时期间关闭或刷新，重新打开后也会结算已经过期的删除。

回收前会检查工作区、其他知识卡片、活动编辑器、撤销快照及其他标签页的引用。共享附件仍被使用时不会删除。本地 IndexedDB 与云端 Storage 分开清理；云端删除因网络或认证问题失败时保留待清理记录，恢复同一账号的正常同步后重试。

对于历史遗留的云端孤儿对象，可在 **设置与数据 → Supabase Storage 清理** 中扫描未引用文件，检查结果后再确认永久删除。Storage 删除不可撤销；不要在未检查扫描结果时批量清理。

## 备份与恢复

应用提供两种备份：

| 格式 | 内容 | 适用场景 |
|---|---|---|
| **完整 ZIP** | 工作区 JSON、可读取的 IndexedDB 本地附件和当前账号可访问的 Supabase Storage 附件二进制。 | 跨设备迁移、完整恢复和离线留档。 |
| **JSON** | 工作区文本数据及附件稳定引用，不包含附件二进制。 | 轻量文本快照；不适合作为跨设备完整迁移包。 |

完整 ZIP 当前最大 512 MiB、最多 10,000 个文件，使用 ZIP32 无压缩条目并执行 CRC32 校验。导出只识别知识卡片正文中的真实图片节点和可下载文件附件节点；普通记录、资源说明或记账备注里的媒体 URL 文本不被视为附件。相同附件对象被多个节点引用时只打包一次。导出前会校验真实唯一附件引用、备份清单和 ZIP 媒体文件数量一致，不一致时终止导出。

ZIP 导入会校验清单、文件路径、文件大小和 CRC32，将附件写入当前设备 IndexedDB，并重映射稳定引用。内容相同且 MIME 类型一致的附件会复用已有记录。JSON 导入不包含附件二进制；若 JSON 引用当前设备不存在的本地附件，导入会被拒绝，以避免产生失效引用。

如果应用检测到本地工作区损坏或无法读取，会进入恢复保护模式，不会用空数据覆盖原始内容。恢复时应优先使用最近的完整 ZIP 备份。

**备份建议：** ZIP 文件应保存在浏览器站点数据之外，例如本机独立目录或受控云盘；不要只依赖 localStorage、IndexedDB 或 Supabase 当前工作区保存唯一副本。

## 记账说明

首次使用记账模块时先创建记账人，再录入收入或支出。可维护自定义事项和类别；默认提供常见支出类别及收入类别。交易金额以整数分存储，避免浮点数汇总误差。删除仍被历史交易引用的记账人或类别会被阻止；删除事项模板不会改写历史交易。

记账页面支持本月、近三个月和全部时间筛选，并提供收支类别、记账人和月度趋势统计。收支类型筛选统一作用于统计和明细；默认汇总全部记账人，也可单独查看某位记账人的收支情况。

## 自动化测试

需要 Node.js 18 或更高版本，无需安装 npm 依赖：

```bash
node --test tests/*.test.cjs
```

需要浏览器回归时，安装 Python Playwright 和 Chromium，再按测试主题运行脚本。各脚本及覆盖范围见 [`tests/README.md`](tests/README.md)。常用入口：

```bash
python3 tests/phase2-media-backup-chromium.py
python3 tests/knowledge-note-attachment-cleanup-chromium.py
python3 tests/bugfix-regressions-chromium.py
python3 tests/phase1-editor-race-chromium.py
python3 tests/rich-editor-composition-chromium.py
python3 tests/rich-editor-full-tool-matrix-chromium.py
python3 tests/resource-library-chromium.py
python3 tests/ledger-module-chromium.py
python3 tests/ui-layout-chromium.py
```

自动化测试不能替代目标 Supabase 项目中的真实账号 RLS、Storage 上传/下载/删除和双设备并发验收。RLS 手工检查 SQL 位于 `supabase/tests/workspace-rls-smoke-test.sql`。

## 安全与隐私

- 不要将个人工作区数据、备份、账号密码或 Supabase 私密密钥提交到公开仓库。
- GitHub Pages 属于静态托管，仓库中的 HTML、CSS、JavaScript 和前端配置均可被访问。
- Supabase 工作区表启用 RLS；Storage 对象按用户 UUID 目录隔离。公开前端只能使用公开 API key。
- 退出云同步账号不会自动清除当前浏览器的本地缓存。共享设备使用后，请按需要主动管理浏览器站点数据。
