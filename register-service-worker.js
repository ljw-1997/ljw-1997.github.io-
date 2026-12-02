/* Cache the same-origin app shell so the editor and local workspace work offline after first visit. */
(() => {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  const register = () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' })
      .then(registration => registration.update())
      .catch(error => console.warn('[ZhixingWorkspace] Offline cache registration failed.', error));
  };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
})();
