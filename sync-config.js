/*
 * 知行台 · Supabase 公共连接配置
 * 选项 1：在这里填入 Supabase Project URL 和 publishable key（旧版 anon key 也可）。
 * 选项 2：部署后在「设置与数据 → 云端同步」中输入并保存。
 * 这里只能放 publishable/anon 公共密钥，绝不能放 secret/service_role 密钥。
 */
// Supabase Free plan's maximum per-file Storage upload size.
// 50 MiB = 52,428,800 bytes; keep the app, sync client and bucket SQL aligned.
window.ZHIXING_STORAGE_LIMITS = Object.freeze({
  maxFileBytes: 50 * 1024 * 1024,
  maxFileLabel: '50 MB'
});

window.EMBEDDED_LEARNING_SUPABASE_CONFIG = {
  url: '',
  publishableKey: ''
};
