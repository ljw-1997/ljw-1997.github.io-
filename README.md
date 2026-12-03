# 知行台 · 工作学习生活

**当前版本：V21.0.9（删除撤销提示支持立即确认；Storage 回收队列支持恢复附件）**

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
| `workspace-schema.js` | v4 工作区结构校验、备份解包与未来版本防降级。 |
| `media-store.js` | 使用 IndexedDB 持久化图片与附件 Blob，工作区只保存稳定媒体引用。 |
| `backup-archive.js` | 不依赖第三方 ZIP 库的 STORE 格式归档、CRC 校验和路径安全检查。 |
| `docs/optimization-roadmap.md` | 四阶段工程优化路线图；应用首次正常启动时也会写入知识库卡片。 |
| `sync-config.js` | 可选 Supabase Project URL 与公开 publishable/anon key 配置。 |
| `sync-client.js` | Supabase Auth、工作区同步、冲突处理、媒体迁移及 Storage 清理。 |
| `supabase/` | 工作区 SQL、Storage 私有 Bucket/RLS、容量监控 SQL 和 Edge Function。 |
| `tests/` | Node.js 自动化回归测试及富文本 Chromium 审计脚本。 |

## 本地运行与 GitHub Pages 部署

本项目仍无需 npm 安装、打包或构建步骤。可直接将工程根目录内容部署到 GitHub Pages：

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

1. 在 Supabase Dashboard → Storage → Settings 中先把 **Global file size limit** 设置为 `50 MB`（Free 套餐最高 50 MB）。再在 SQL Editor 运行 `supabase/sql/storage-media.sql`，把私有 Bucket 限制同步到 50 MiB 并创建延迟回收队列、RLS 与保护等待期的触发器。已有 V21.0.4/V21.0.5 项目不需要重建工作区表，也不要重跑 `workspace-schema.sql`。
2. 在 Supabase Project Connect / API Keys 页面获取 Project URL 和 **publishable key**（旧项目 anon key 也可使用）。
3. 在知行台 **设置与数据 → 云端同步 → Supabase 连接配置** 中填写 URL 和 key，保存并登录。
4. 首次迁移本机数据、恢复云端或处理冲突时，按页面提示明确选择操作。覆盖数据前建议先导出当前工作区 JSON。
5. 如需项目容量监控，再部署 `supabase/sql/usage-monitor.sql` 与 `supabase/functions/usage-monitor/` Edge Function，详见 `supabase/USAGE-MONITOR-SETUP.md`。

为避免影响现有 Supabase 项目，数据库表名 `embedded_learning_workspaces`、Storage Bucket 名 `knowledge-media` 和相关客户端连接键仍保持不变；这些是底层部署契约，不代表前端仍包含旧产品模块，也不要求重建或重命名现有表。

**密钥安全：** `sync-config.js` 只允许放置公开 publishable/anon key。绝不能把 `service_role` 或 `sb_secret_...` 密钥写入前端代码、配置文件或公开仓库。容量监控使用服务端 Edge Function 和 UUID 白名单。

## 图片与附件存储

知识卡片富文本支持图片、文件附件和丰富文本格式。媒体二进制统一缓存在本机 IndexedDB，工作区正文只保存稳定引用。已登录时，文件上传到私有 `knowledge-media` Bucket，并同步保留本机 Blob 缓存；正文保存 `supabase-storage://knowledge-media/<user-id>/<object-name>` 稳定引用。未登录或离线时先保存为 `zhixing-media://<id>` 本地引用，恢复网络并登录后自动迁移至 Supabase Storage。查看云端媒体时由客户端生成短时 signed URL，signed URL 不会写回工作区。若在线上传成功但本机 IndexedDB 缓存因配额或浏览器限制失败，云端文件仍可使用，但该文件不能保证离线可用，界面会明确提示。

旧版本写入 HTML 的 Data URL 会在首次正常启动时迁移到 IndexedDB；迁移成功后工作区只保留稳定引用。JSON 备份保存工作区内容和媒体引用，不包含二进制；跨设备或跨 Supabase 项目迁移应使用完整 ZIP 备份。

编辑知识卡片并保存时，系统会比较保存前后的附件引用；先将新正文同步到云端，再清理已经不再被任何知识卡片、工作区项目、当前编辑器或撤销记录引用的 Storage 对象。若同一附件仍被其他内容引用，会保留该对象；若同步尚未完成或网络不可用，则不会冒险删除，之后可在“设置与数据 → Supabase Storage 清理”中再次处理。本机 IndexedDB 中不再被正文、撤销记录或活动编辑器引用的 Blob 也会被回收；10 秒撤销窗口内引用的媒体不会提前删除。用户也可在撤销提示中选择“立即删除”，提前结束该条记录的撤销期；此操作立即安排附件回收，但云端 Storage 仍保留原有 24 小时安全等待期。

**Storage 附件删除采用两阶段回收：** 从知识卡片移除的云端附件先进入 24 小时延迟队列；到期后客户端等待当前同步完成，重新读取本机与云端工作区，并检查知识卡片、撤销记录、活动编辑器及待回收队列引用，确认无引用后才永久删除。手动“扫描未引用文件”也只会排入 24 小时队列，不会跳过等待期即时删除。队列优先写入本地并在同一账号连接时同步到 `knowledge_media_gc_queue`；通过 SQL 触发器确保其他设备不能缩短已经排定的等待期。回收队列支持单项或全部“恢复附件”，用于取消自动回收并保留仍存在的 Storage 对象；恢复不会复原已经删除的知识卡片或其他业务内容。为启用跨设备持久队列及恢复标记，请在现有 Supabase 项目重新运行 `supabase/sql/storage-media.sql`（安全可重复执行），不需要重建工作区表。恢复记录会以 `restored` 状态保留在云端队列表，避免其他设备的旧本地队列重新排入回收。Storage 永久删除不可撤销。

## 数据保存、备份与恢复

- 工作区索引仍保存在当前浏览器的 `localStorage`；媒体二进制保存在 IndexedDB。切换浏览器或清除站点数据前应先导出完整 ZIP。
- **设置与数据** 提供 JSON 工作区备份和完整 ZIP 媒体备份。
- JSON 只包含记录、资源、知识卡片、偏好及媒体引用，不包含附件二进制。完整 ZIP 包含 `workspace.json`、`manifest.json` 和 `media/` 下的附件二进制，ZIP 使用 CRC32 校验，导入前检查文件路径、重复项、大小和引用完整性。
- 完整 ZIP 导出上限为 512 MiB；完整备份可用于更换浏览器/设备或迁移 Supabase 项目。导入后附件先恢复到本地 IndexedDB，之后登录目标 Supabase 账号时再上传到该项目。
- 应用检测到本地 JSON 损坏或无法读取时会进入恢复保护模式，不会用临时空数据覆盖原始内容；恢复页提供原始数据下载、有效备份导入和明确的空工作区初始化入口。

## 第一阶段升级说明（V21.0.5 · 已实施；上传容量增强 V21.0.6）

- 工作区 Schema 维持 v4，不执行破坏性版本升级。任何高于 v4 的本地备份、嵌套备份或云端工作区都会被旧客户端拒绝，避免白名单归一化静默裁剪未来字段。
- 新附件二进制统一存于 IndexedDB，正文保存稳定引用；在线上传成功后也保留本机 Blob 缓存，供离线查看、编辑和完整备份使用。旧 Data URL 会在首次正常启动时迁移。启动迁移会先写入媒体仓库，再保存替换后的正文；若本地保存失败，会删除本轮新建的媒体 Blob 并恢复原正文。
- 新附件单文件上限提高至 50 MB，以兼容 Supabase Free 项目当前最高单文件限制；Supabase `knowledge-media` Bucket 由 SQL 同步设置为 50 MiB（52,428,800 bytes）。超过 6 MiB 的文件自动使用 TUS 可恢复分块上传，固定 6 MiB 分块，并在短暂网络中断后查询服务端偏移继续；小文件仍使用标准上传。
- 10 秒删除撤销窗口会保护其媒体引用；只有撤销窗口结束后，云端附件才进入 24 小时延迟回收。应用启动时先恢复未过期撤销项，再清理 IndexedDB 孤儿媒体。
- 知识库中自动写入“知行台四阶段优化路线图”规划卡片；项目文档副本位于 `docs/optimization-roadmap.md`。

## 自动化测试

需要 Node.js 18 或更高版本，无需安装 npm 依赖：

```bash
node --test tests/*.test.cjs
```

测试涵盖 ZIP 二进制往返/CRC/路径安全、未来 Schema 降级保护、v4 Schema、IndexedDB 媒体仓库、旧工作区白名单归一化和非法/缺失/空格/非字符串记录领域值迁移、旧模块字段清除、记录/资源/知识卡片保存回滚、知识卡片附件删除后清理与共享引用保护、Supabase SQL/RLS/Realtime 契约、私有 Storage 策略、云端旧字段清理同步、附件迁移和撤销引用保护，以及富文本编辑器格式保存链路。资源收藏详情交互与知识卡片附件清理另有 Playwright + Chromium 实测：`python3 tests/resource-library-chromium.py`、`python3 tests/knowledge-note-attachment-cleanup-chromium.py`。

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


## Supabase 附件上传容量（V21.0.6）

- 应用单文件上限提高为 **50 MB**，兼容 Supabase Free 项目当前最高单文件限制。
- 小于或等于 6 MiB 的文件继续使用标准 Storage 上传；超过 6 MiB 的文件自动使用 Supabase TUS Resumable Upload，分块大小固定为 6 MiB，并在网络错误后通过 HEAD 查询已提交偏移量后继续。
- `supabase/sql/storage-media.sql` 将 `knowledge-media` 私有桶 `file_size_limit` 设置为 50 MiB（52,428,800 bytes）。
- 还必须在 Supabase Dashboard → Storage → Settings 中把 **Global file size limit** 设置为至少 50 MB；全局限制优先于 Bucket 限制。Free 项目无法设置超过 50 MB。
- Pro/Team 允许更高全局值，但本工程默认仍设为 50 MB，以确保在未知套餐和 Free 项目上可以正常工作。TUS/S3 传输本身文档上限为 50 GB；要提升本应用上限，必须同时确认项目套餐、全局设置、Bucket 限制、浏览器 IndexedDB 可用空间和应用常量，不可只调前端。
- 单文件上限不等于总存储配额。Supabase Storage 总容量及下载流量仍按项目套餐和计费规则执行。


## 回收队列立即删除（V21.0.8）

- 设置与数据 → Supabase Storage 清理 → 扫描未引用文件后，可查看 24 小时回收队列中的附件。
- 每个排队附件提供独立的“立即永久删除”操作；同时支持“全部立即永久删除”，回收队列采用分页读取（带总数核对，避免单页上限截断），按每批最多 100 个分批处理，操作前会明确确认并跳过 24 小时等待期。
- 即时删除仍会验证当前账号归属、队列成员身份，并在执行前两次重新同步/读取本机与云端工作区，检查撤销快照和当前编辑器引用。
- 如果对象仍被当前可见工作区引用，系统拒绝删除，并将该对象从回收队列移出，避免未来误删。
- 批量处理中如遇错误，会显示已处理数量、已释放空间及错误原因，扫描后可继续处理剩余项目。
- 提醒：其他尚未联网、尚未同步的设备引用无法被当前客户端检测。立即删除是不可恢复操作，建议只用于确定不再需要的文件。


## V21.0.8 本次更新

- Supabase Storage 回收队列支持“全部立即永久删除”，队列分页读取并按每批最多 100 个附件执行，每批独立复核引用；出现错误时展示已处理数量和剩余队列，便于安全续做。
- 富文本段落样式切换改为保留行内节点的块级替换，不再依赖 `execCommand(formatBlock)` 重建 HTML。
- 将 Chromium 输出的 `small/medium/large/x-large/xx-large/xxx-large` 映射为固定像素字号，并在首次归一化时加幂等标记，防止 `medium` 对应的 16px 被历史兼容迁移误升级为 18px。
- 增加 Chromium 真实交互回归：六段文字分别设置 13/16/18/24/32/48px，再切换 H1/H2/H3/H4/正文并连续净化两次，字号均保持不变。


## V21.0.9 本次更新

- 删除撤销提示新增“立即删除”。点击后会立即结束该条记录的 10 秒撤销窗口，并马上安排不再引用的本地媒体缓存清理及云端附件回收；云端 Storage 附件仍遵循 24 小时延迟回收，不会因该按钮而立即永久删除。
- Supabase Storage 回收队列新增单项“恢复附件”和“全部恢复”，支持分批处理（每批最多 100 个）。恢复会取消自动回收并保留对象；不会恢复已删除的知识卡片、资源或记录。
- 云端队列表新增 `status` 与 `restored_at`，将恢复操作保存为持久化标记。新客户端会丢弃其他设备遗留的旧队列项，防止已恢复附件被旧离线队列重新排队。若恢复后用户再次从内容中移除该附件，则会创建新的 24 小时回收任务。
- 对于已有 Supabase 部署，升级后请在 SQL Editor 重新运行 `supabase/sql/storage-media.sql`，使队列表增加恢复状态字段；无需重建工作区表。所有会操作 Storage GC 的设备都应升级到 V21.0.9 或更新版本。
- 增加撤销立即确认、恢复队列、批量恢复、权限边界、恢复标记持久化、旧设备队列防回灌、回收期间互斥、云端队列升级检查及 Chromium 实际交互回归用例。
