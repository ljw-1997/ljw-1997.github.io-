# V22.0 工程回归测试

本目录使用 Node.js 内置测试运行器，不需要安装 npm 依赖：

```bash
node --test tests/*.test.cjs
```

V22.0 当前回归套件共 183 项测试（以 `node --test tests/*.test.cjs` 的实际输出为准）。测试覆盖工作区 Schema 与 v1→v4 逐版本迁移、本地损坏恢复保护、IndexedDB 媒体 Blob 存储、旧 Base64 写入后切换、云端/本地媒体引用分离、完整 ZIP manifest/CRC32/SHA-256 校验与恢复保护、Supabase SQL/RLS 契约及 revision compare-and-swap 同步条件。

V20.3 覆盖了真实字节上传进度回调、可访问进度 UI 和「我的学习站」品牌文案。V20.4 新增动效契约检查，覆盖弹窗关闭过渡与快速重开保护、移动端侧栏、Toast、图片预览和减少动态效果偏好。这些是无需真实 Supabase 项目的静态/单元级检查，不替代浏览器端交互测试、真实账号 RLS 验证或两台设备的端到端同步测试。基础 SQL RLS 检查见 `supabase/tests/workspace-rls-smoke-test.sql`；第二阶段双账号浏览器验收见 `supabase/tests/rls-smoke-test.html`。

- `motion-polish.test.cjs`：弹窗开合、快速重开、侧栏、Toast、图片预览和减少动态效果偏好的动效契约检查。

V20.8 新增 `rich-editor-toolbar-layout.test.cjs`，检查置顶紧凑态是否将两排控件展平为单行横向工具带、媒体操作按钮是否保留足够宽度，以及减少动态效果设置是否生效。

V20.9 进一步覆盖编辑器工具栏边框裁切、字体/字号/段落样式控件高度、置顶边缘定位，以及由滚动方向意图控制的紧凑态锁定，防止滚动锚定造成反复切换。

V20.10 增加置顶工具栏完整边框、GPU 友好属性过渡、移除模糊滤镜和滚动恢复回调合并的回归检查。

V20.12 新增 `rich-editor-dock.test.cjs`，检查编辑工具栏与固定弹窗标题区无缝衔接、正文滚动时吸附状态、吸顶动效和横向滚动视口内工具组合框的上下边框留白。

V20.14 新增 `lightbox-close-button.test.cjs`，检查图片预览关闭按钮改用 SVG 图标，并以固定方形点击区域和 Grid 布局确保图标几何居中。

V20.15 新增 `maintenance-cleanup.test.cjs`，检查已移除的旧渲染路径、未引用辅助函数、过期动画状态及生产包中不应存在的调试预览文件。

V20.16 新增 `knowledge-note-save.test.cjs`，检查知识卡片提交时直接读取富文本编辑区、持久化失败回滚，以及保存失败时保留编辑窗口而不误报成功。


V20.17 新增 `rich-editor-formatting-preservation.test.cjs`，覆盖编辑器所有命令对应的 HTML 标签/样式白名单、高亮清除不误伤其他格式、`styleWithCSS` 状态复位、缩进和表格边框保存；并通过 `editor-create-save.test.cjs` 检查新增内容和学习进度在本地写入失败时不关闭界面、不误报成功。


V20.18 新增了富文本工具完整审计：`rich-editor-toolbar-audit.test.cjs` 覆盖可见工具的命令/事件绑定、当前编辑 DOM 提交、块级表格插入；`rich-editor-formatting-preservation.test.cjs` 覆盖格式 HTML 白名单与高亮/表格样式；`rich-editor-upload-save-guard.test.cjs` 覆盖上传状态下通过 `form.elements` 禁用外部关联保存按钮、提交阻止及关闭保护。并使用 Chromium 对知识卡片创建、格式化、图片/附件插入、重新打开编辑和二次保存进行了实际交互验收。真实 Supabase 账号及跨设备端到端同步需在用户项目环境另行验证。


V20.20 新增 `rich-editor-font-size.test.cjs`，检查 Chromium 旧式 FONT 尺寸与 CSS px 的映射、重新打开时基于计算样式读取字号、混合字号状态、V20.19 历史字号的一次性迁移，以及中文字体备用栈和字体选择菜单。浏览器实测记录见 `rich-editor-font-sizing-audit.md`。


V20.22 富文本最终组合审计新增：
- `rich-editor-final-composition.test.cjs`：检查下划线/删除线/高亮与最终字号归一化、上标/下标缩放幂等、语义引用保留、普通缩进去装饰以及列表对齐迁移。
- `rich-editor-composition-chromium.py`：使用真实 Chromium 验证 176 组下划线/删除线/字号/上下标/高亮顺序组合；12 组已保存脚本内容再次改字号；7 组语义引用内格式组合；嵌套引用缩进、对齐转列表和重开效果。
- `rich-editor-full-tool-matrix-chromium.py`：将 56 个实际工具命令和下拉选项进行 3,136 组有序两两组合，并逐项核对 56 个独立工具效果和撤销/重做。

Node 测试运行：`node --test tests/*.test.cjs`。Chromium 浏览器测试需要 Python Playwright 和 Chromium：`python3 tests/rich-editor-composition-chromium.py` 与 `python3 tests/rich-editor-full-tool-matrix-chromium.py`。浏览器测试直接使用工程的 HTML 清理器，检查执行、保存序列化、重新打开及再次清理后的最终样式；不替代真实 Supabase 账号跨设备同步验证。


V20.23 新增 CSS 历史残留清理回归检查：验证 39 组已审计的旧类选择器和 9 个未使用自定义属性不再存在，同时确认当前课程图解、富文本工具栏及提示组件的选择器仍然保留。


V21.0 新增第一阶段数据保护测试：`media-service.test.cjs` 覆盖 IndexedDB 媒体引用、Blob 读写和旧 Base64 迁移失败保护；`backup-service.test.cjs` 覆盖 ZIP STORE、CRC32、manifest、媒体 SHA-256、路径安全与 Schema 版本一致性；`workspace-migrations.test.cjs` 覆盖逐版本迁移和未来版本拒绝；`phase-one-contract.test.cjs` 检查本地优先存储、云端映射、迁移时序和完整备份边界。


V21.0 第一阶段实现边界：本目录的 Node 测试验证媒体服务、迁移顺序、ZIP 二进制解析/校验和本地/云端引用契约；Chromium 富文本测试验证编辑器回归。当前自动化测试不代表真实 Supabase Auth/RLS、真实网络中断、跨设备云同步和完整应用启动/恢复流程已经端到端验收。


V22.0 第二阶段新增同步可靠性契约测试：`phase-two-contract.test.cjs` 检查固定版本 TUS 客户端加载顺序、6 MB 上传分流与 6 MiB 分块、TUS fingerprint/URL 持久化、IndexedDB 上传队列、失败状态与手动/自动重试、50 MB Storage 上限、多标签页陈旧写入拦截、Web Locks 与 revision compare-and-swap、首次迁移中断后的队列恢复，以及双账号 RLS 浏览器验收页的凭据处理和跨用户隔离检查。

第二阶段真实 RLS 验收入口为 `supabase/tests/rls-smoke-test.html`。需要在部署后的 HTTPS 页面中使用两个专门的临时 Supabase Auth 测试账号；两个账号应先分别登录主应用并各自创建云端工作区行。验收页凭据只保存在当前页面内存中，测试完成后清空密码输入框；测试会在 A 账号目录写入临时探针文件并尝试清理。静态契约测试不代表已连接真实 Supabase 项目，Storage RLS/网络中断/多标签页竞争仍需在线上环境验收。
