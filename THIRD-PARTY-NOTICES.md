# Third-party notices

## Tiptap 3.35.1

知行台 V21.2.0 使用以下固定版本的 Tiptap 官方包，均采用 MIT License。构建时由 esbuild 打包到 `dist/vendor/rich-editor.bundle.js`：

- `@tiptap/core` 3.35.1
- `@tiptap/starter-kit` 3.35.1
- `@tiptap/extension-blockquote`、`bold`、`bullet-list`、`code`、`code-block`、`document`、`dropcursor`、`gapcursor`、`hard-break`、`heading`、`horizontal-rule`、`italic`、`link`、`list`、`list-item`、`list-keymap`、`ordered-list`、`paragraph`、`strike`、`text`、`underline`（均为 3.35.1）
- `@tiptap/extension-text-style` 3.35.1
- `@tiptap/extension-text-align` 3.35.1
- `@tiptap/extension-superscript` 3.35.1
- `@tiptap/extension-subscript` 3.35.1
- `@tiptap/extension-table` 3.35.1
- `@tiptap/extensions` 3.35.1（Placeholder）
- `@tiptap/pm` 3.35.1（ProseMirror 适配包）

官方仓库及许可证：

- https://github.com/ueberdosis/tiptap
- https://github.com/ueberdosis/tiptap/blob/main/LICENSE

## Build tooling

- `esbuild` 0.28.2：MIT License，仅用于构建阶段，不作为浏览器运行时依赖。

## Bundled transitive dependencies

`npm run build` 会从实际安装的 `node_modules` 收集运行时及构建依赖中可识别的 `LICENSE` / `LICENCE` 文件，复制到 `dist/THIRD-PARTY-LICENSES/`。esbuild 使用 `legalComments: 'eof'`，保留包中带有法律标识的注释。发布 `dist/` 时请保留整个许可证目录和本文件。
