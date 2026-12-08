# 知行台工程回归测试

本目录使用 Node.js 内置测试运行器，无需安装额外 npm 依赖：

```bash
node --test tests/*.test.cjs
```

当前回归测试覆盖：

- v5 工作区 Schema、v4 到 v5 迁移、旧数据白名单归一化、学习地图遗留字段剔除和损坏数据恢复保护；
- IndexedDB 媒体引用格式、ZIP32 完整备份读写、CRC32 校验、ZIP 路径穿越拒绝和备份清单完整性；
- 同标签页刷新后的未过期删除撤销队列恢复、离线 IndexedDB Blob 附件 50 MiB/正文容量预检、旧 Data URL 迁移，以及同步指数退避、联网恢复和标签页唤醒契约；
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


## V21.2.0 离线附件与删除撤销 Chromium 回归

```bash
python3 tests/v21.2.0-offline-media-chromium.py
```

该测试验证删除撤销队列在同标签页重新初始化后仍可恢复，并在 Chromium 编辑器中插入 320 KiB 的 PDF 附件，确认二进制进入 IndexedDB API 存储、工作区只保存 `indexeddb-media://` 稳定引用，且 Schema 校验通过。当前执行沙箱使用异步 IndexedDB API 适配器；真实浏览器持久化仍需 localhost/HTTPS 验收。

## V21.0.9 资源标签与记账筛选回归

- `resource-tag-lifecycle.test.cjs` 验证标签筛选只由现存资源派生、共享标签保留、最后一个资源删除后标签消失，并检查删除失败回滚与标签筛选交互契约。
- `resource-library-chromium.py` 通过 Chromium 验证资源删除、孤儿标签清理、共享标签保留和筛选恢复。
- `ledger-filtering.test.cjs` 验证默认全部记账人合计、单人筛选、人员与收入/支出组合筛选及过期人员筛选回退。
- `ledger-module-chromium.py` 通过两名记账人、收入和支出实测，检查统计卡片、分类分布、记账人统计、月度趋势和明细的筛选一致性。


## V21.1.1 第一阶段数据正确性回归

```bash
node --test tests/*.test.cjs
python3 tests/phase1-editor-race-chromium.py
```

该阶段增加记账人/类别/事项之间的引用完整性校验，并通过 Chromium 实测当前编辑草稿存在时拒绝自动应用远端工作区；只有显式选择云端版本并确认后才重载编辑表单。附件测试确认 `supabase-storage://` 稳定对象引用在 Schema 验证和工作区归一化后仍保留。真实 Supabase 双设备验收仍需在部署项目中单独执行。


## V21.2.1 备份一致性与 ZIP 结构回归

```bash
node --test tests/backup-archive.test.cjs tests/backup-concurrency.test.cjs tests/phase2-media-backup.test.cjs
```

验证导出过程中的并发工作区变更不会污染 ZIP 清单；ZIP 使用 Blob 分片和分块 CRC32；并检查伪造 EOCD、条目重叠、文件头不一致、CRC 错误及路径穿越等输入。

## V21.2.0 IndexedDB 附件与完整备份回归

```bash
node --test tests/*.test.cjs
python3 tests/phase2-media-backup-chromium.py
python3 tests/v21.2.0-offline-media-chromium.py
```

覆盖旧 Data URL 迁移、320 KiB 离线附件 Blob 写入、IndexedDB API 适配器下的 Blob 读写、对象 URL 渲染、完整 ZIP 导出/导入、CRC32 与附件引用重映射，并回归删除撤销恢复。当前浏览器执行沙箱禁止导航到 localhost/file origin，因此该脚本用异步内存适配器模拟 IndexedDB API；真实浏览器 IndexedDB 持久化需在正常 localhost/HTTPS 部署环境验收。真实 Supabase Storage 下载/上传仍需配置对应项目账号执行端到端验收。


## V21.2.5 附件语义识别与导出数量回归

```bash
node --test tests/*.test.cjs
python3 tests/phase2-media-backup-chromium.py
```

验证完整备份只统计知识卡片正文中的实际图片节点和可下载附件节点；记录正文、资源 URL/说明、记账备注中的纯文本媒体地址不被打包，也不会形成虚假活引用阻止孤儿回收。重复节点引用同一对象只计一个附件对象。导出前校验清单唯一引用数与 ZIP 媒体文件数严格一致；旧版 Data URL 仅在合法的图片/文件节点中计入并继续迁移。浏览器回归额外覆盖旧版 ZIP 中误计条目的忽略、新版 ZIP 误计条目的拒绝，以及导入后 href/data-media-ref 双属性一致。


## V21.2.2 附件去重与生命周期回归

```bash
node --test tests/media-store.test.cjs tests/phase2-media-backup.test.cjs tests/knowledge-note-media-cleanup.test.cjs
node --test tests/*.test.cjs
python3 tests/phase2-media-backup-chromium.py
```

覆盖同内容 ZIP/普通上传复用、同一备份重复导入不增加物理附件、修改附件后导入旧备份的内容恢复与旧版本回收、旧随机 ID 附件惰性接管、IndexedDB 唯一索引处理多标签页并发导入、相同指纹不同字节不误合并、删除只计入已提交的真实记录、撤销队列解除引用后清理、启动孤儿扫描、导入/云端替换/工作区重置后的本地与云端旧引用清理，Supabase Storage 删除数量/释放字节的确认逻辑、云端上传响应丢失后的稳定对象路径复用，以及本地/云端清理部分失败时的独立计数。


## V21.2.6 云端导入确认与附件自动回收回归

```bash
node --test tests/*.test.cjs
python3 tests/phase2-media-backup-chromium.py
python3 tests/knowledge-note-attachment-cleanup-chromium.py
python3 tests/bugfix-regressions-chromium.py
python3 tests/phase1-editor-race-chromium.py
python3 tests/rich-editor-full-tool-matrix-chromium.py
```

覆盖附件上传 Promise reject / 返回 error 两种失败形式、批量上传部分成功后的 Storage 待回收队列、云端 revision 确认前不切换本地引用、不提前删除 IndexedDB Blob、导入后的 Storage 容量刷新、保存编辑后移除附件、保存失败回滚、共享附件保护、整卡立即删除、撤销倒计时结束删除及页面关闭后重新打开时结算过期撤销记录。真实 Supabase 项目中的 Storage、RLS、双设备竞态仍须部署后执行端到端验收。
