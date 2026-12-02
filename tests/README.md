# 知行台工程回归测试

本目录使用 Node.js 内置测试运行器，无需额外安装 npm 依赖即可运行源码契约测试：

```bash
node --test tests/*.test.cjs
```

当前测试覆盖：

- v4 工作区 Schema、历史领域字段迁移和恢复保护；
- 资源收藏查看、编辑、保存、删除和外链行为；
- 日常记录、资源与知识卡片本地保存和失败回滚；
- 知识卡片 HTML 清理、附件引用差异检测和 Supabase Storage 媒体回收保护；
- Supabase SQL、RLS、Realtime、revision compare-and-swap 与媒体管理；
- Tiptap 3.35.1 编辑器模块、格式工具、表格及列宽、图片/附件节点、保存同步和模块生命周期契约；
- Tiptap 依赖精确锁版、单文件自托管构建配置、Service Worker 离线缓存清单和同源加载路径。

## 富文本编辑器

当前编辑引擎为 Tiptap 3.35.1（MIT），基于 ProseMirror。源码通过 npm 包名导入，由 esbuild 在发布构建阶段打包为 `dist/vendor/rich-editor.bundle.js`。页面运行时只从本工程同源目录加载 bundle，不会向 Tiptap/ProseMirror CDN 请求脚本。知识卡片仍以现有净化 HTML 存储，图片与附件继续使用知行台自己的 Supabase Storage / 离线 Data URL 管线。

本地构建需要 Node.js 20+ 并在首次构建时联网安装 npm 依赖：

```bash
npm install --no-audit --no-fund
npm run build
```

生成的 `dist/` 是最终静态部署目录。GitHub Pages 应将 Source 设置为 GitHub Actions，由 `.github/workflows/deploy-pages.yml` 自动构建并发布。首次在线打开成功后，Service Worker 缓存页面、应用脚本、样式和 Tiptap bundle；之后可离线访问和编辑本地知识卡片。云同步仍需联网。

旧版 `contenteditable` / `document.execCommand` 编辑器的历史布局与组合审计脚本已归档到 `tests/legacy-custom-editor/`，不再作为新编辑器的验收测试。

## 其他专项测试

资源收藏、知识卡片附件清理与 Supabase 行为测试说明见各 `.test.cjs` 文件。Node 测试是静态/单元级检查，不替代真实 GitHub Pages 发布后的离线浏览器验收，也不替代真实 Supabase 项目账号 RLS 验证和跨设备同步测试。
