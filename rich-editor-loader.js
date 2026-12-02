/* Load the prebuilt, same-origin Tiptap bundle. No editor dependency is fetched at runtime. */
(() => {
  const version = '21.2.0';
  import(`./vendor/rich-editor.bundle.js?v=${version}`)
    .then(() => {
      document.documentElement.dataset.richEditor = 'ready';
    })
    .catch(error => {
      document.documentElement.dataset.richEditor = 'error';
      window.RichEditorLoadError = error;
      console.error('[ZhixingWorkspace] Could not load the self-hosted Tiptap bundle.', error);
      window.dispatchEvent(new CustomEvent('rich-editor-error', { detail: { message: String(error?.message || error) } }));
    });
})();
