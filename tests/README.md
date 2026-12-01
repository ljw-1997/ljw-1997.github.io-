# 拾序回归测试

本目录使用 Node.js 内置测试运行器，无需安装 npm 依赖：

```bash
node --test tests/*.test.cjs
```

测试覆盖：

- Workspace Schema v5 与 v1→v5 迁移；旧学习记录归入 `study`，原工作/生活分类保留，已退役课程/地图/任务字段被清理。
- 本地工作区恢复保护、多标签页陈旧写入检测、IndexedDB 媒体存储、媒体迁移和上传队列。
- 完整 ZIP 备份/恢复、manifest、CRC32、SHA-256 和媒体引用处理。
- 日常记录创建/编辑/删除、工作/学习/生活领域校验，知识卡片和资源保存回滚。
- Supabase SQL/RLS 契约、TUS 上传分流、上传队列重试及同步边界。
- 个人总览三个领域汇总、最近记录最多四条与紧凑卡片高度、设置页双列卡片堆叠和移动端单列布局、五个主页面、文件双击运行包、视图和富文本编辑器模块边界。
- 富文本格式保存、字号、缩进、引用、工具栏状态、媒体插入及动画可访问性。
- V24.0 退役 CSS 选择器和学习地图/课程专属运行资源清理。
- V24.3 布局密度回归：偏好设置两列独立卡片堆叠、固定纵向节奏、窄屏单列以及最近记录 4 条上限。

Chromium 浏览器专项测试需要 Python Playwright 与 Chromium：

```bash
python tests/classic-runtime-integration-chromium.py
python tests/file-url-smoke-chromium.py
python tests/rich-editor-composition-chromium.py
python tests/rich-editor-full-tool-matrix-chromium.py
```

`classic-runtime-integration-chromium.py` 使用生成的经典脚本包验证主界面、页面导航和知识卡片编辑；`file-url-smoke-chromium.py` 直接测试 `file://` 启动。两组富文本专项分别检查格式/字号/引用组合，以及编辑器工具的有序两两组合与独立效果。

Node/静态测试与 Chromium 自动化都不代表真实 Supabase Auth/RLS、弱网 TUS 恢复或跨设备同步已在生产项目验收；这些仍需在项目所有者的 Supabase 环境使用专用账号完成。

- V24.4 本地媒体垃圾回收：编辑器移除附件后保存回收、删除卡片后等待撤销窗口再回收、共享引用与其他待撤销快照保护、IndexedDB Blob 删除。
