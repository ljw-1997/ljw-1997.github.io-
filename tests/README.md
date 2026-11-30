# V20.4 工程回归测试

本目录使用 Node.js 内置测试运行器，不需要安装 npm 依赖：

```bash
node --test tests/*.test.cjs
```

当前测试覆盖工作区数据 Schema 与本地损坏恢复分支、关键 Supabase SQL 契约、revision compare-and-swap 同步条件、Storage 私有 Bucket/用户目录策略、Base64 附件迁移及恢复保护代码路径。

V20.3 覆盖了真实字节上传进度回调、可访问进度 UI 和「我的学习站」品牌文案。V20.4 新增动效契约检查，覆盖弹窗关闭过渡与快速重开保护、移动端侧栏、Toast、图片预览和减少动态效果偏好。这些是无需真实 Supabase 项目的静态/单元级检查，不替代浏览器端交互测试、真实账号 RLS 验证或两台设备的端到端同步测试。RLS 手工检查步骤见 `supabase/tests/workspace-rls-smoke-test.sql`。

- `motion-polish.test.cjs`：弹窗开合、快速重开、侧栏、Toast、图片预览和减少动态效果偏好的动效契约检查。

V20.8 新增 `rich-editor-toolbar-layout.test.cjs`，检查置顶紧凑态是否将两排控件展平为单行横向工具带、媒体操作按钮是否保留足够宽度，以及减少动态效果设置是否生效。

V20.9 进一步覆盖编辑器工具栏边框裁切、字体/字号/段落样式控件高度、置顶边缘定位，以及由滚动方向意图控制的紧凑态锁定，防止滚动锚定造成反复切换。

V20.10 增加置顶工具栏完整边框、GPU 友好属性过渡、移除模糊滤镜和滚动恢复回调合并的回归检查。

V20.12 新增 `rich-editor-dock.test.cjs`，检查编辑工具栏与固定弹窗标题区无缝衔接、正文滚动时吸附状态、吸顶动效和横向滚动视口内工具组合框的上下边框留白。

V20.14 新增 `lightbox-close-button.test.cjs`，检查图片预览关闭按钮改用 SVG 图标，并以固定方形点击区域和 Grid 布局确保图标几何居中。

V20.15 新增 `maintenance-cleanup.test.cjs`，检查已移除的旧渲染路径、未引用辅助函数、过期动画状态及生产包中不应存在的调试预览文件。
