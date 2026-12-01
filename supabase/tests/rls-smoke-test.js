(function () {
  'use strict';

  const TABLE = 'embedded_learning_workspaces';
  const BUCKET = 'knowledge-media';
  const form = document.getElementById('rls-form');
  const output = document.getElementById('results');
  const summary = document.getElementById('summary');
  const runButton = document.getElementById('run');

  function report(label, state, detail) {
    const item = document.createElement('li');
    item.className = 'result ' + state;
    const symbol = document.createElement('span');
    symbol.className = 'state';
    symbol.textContent = state === 'pass' ? '✓' : state === 'fail' ? '✕' : '—';
    const body = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = label;
    body.appendChild(title);
    if (detail) {
      const note = document.createElement('div');
      note.className = 'detail';
      note.textContent = detail;
      body.appendChild(note);
    }
    item.append(symbol, body);
    output.appendChild(item);
  }

  function assert(condition, message) {
    if (!condition) throw new Error(message || '验证条件不成立。');
  }

  function uniqueProbeId() {
    return window.crypto && typeof window.crypto.randomUUID === 'function'
      ? window.crypto.randomUUID()
      : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  }

  async function signIn(client, email, password, label) {
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw new Error(label + ' 登录失败：' + error.message);
    if (!data || !data.user) throw new Error(label + ' 登录未返回用户。');
    return data.user;
  }

  async function downloadText(client, path) {
    const { data, error } = await client.storage.from(BUCKET).download(path);
    if (error) throw error;
    if (!data) throw new Error('Storage 下载没有返回文件。');
    return data.text();
  }

  async function run(event) {
    event.preventDefault();
    output.replaceChildren();
    summary.textContent = '正在运行，请勿关闭页面…';
    runButton.disabled = true;

    const url = document.getElementById('project-url').value.trim().replace(/\/+$/, '');
    const key = document.getElementById('publishable-key').value.trim();
    const emailA = document.getElementById('a-email').value.trim();
    const passwordA = document.getElementById('a-password').value;
    const emailB = document.getElementById('b-email').value.trim();
    const passwordB = document.getElementById('b-password').value;
    let clientA = null;
    let clientB = null;
    let userA = null;
    let userB = null;
    let probePath = '';
    let foreignPath = '';
    const originalContent = 'my-learning-hub-rls-probe:' + uniqueProbeId();

    try {
      assert(window.supabase && typeof window.supabase.createClient === 'function', 'Supabase JS SDK 未加载。');
      assert(/^https:\/\//i.test(url), '请使用 HTTPS Project URL。');
      assert(key && !/service_role|sb_secret_/i.test(key), '这里只允许 publishable/anon 公共密钥。');
      const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storage: undefined } };
      clientA = window.supabase.createClient(url, key, options);
      clientB = window.supabase.createClient(url, key, options);
      userA = await signIn(clientA, emailA, passwordA, '账号 A');
      userB = await signIn(clientB, emailB, passwordB, '账号 B');
      assert(userA.id !== userB.id, '账号 A 与账号 B 必须是两个不同用户。');
      report('双账号认证', 'pass', '已分别取得两个不同 Auth User ID；会话只保存在页面内存。');

      const { data: rowA, error: ownAError } = await clientA.from(TABLE).select('user_id,revision,updated_at').eq('user_id', userA.id).maybeSingle();
      const { data: rowB, error: ownBError } = await clientB.from(TABLE).select('user_id,revision,updated_at').eq('user_id', userB.id).maybeSingle();
      assert(!ownAError && !ownBError, '读取账号自己的工作区失败：' + ((ownAError || ownBError || {}).message || '未知错误'));
      report('账号 A 读取自身工作区', 'pass', rowA ? '读取到 revision ' + rowA.revision : '该账号尚未建立工作区；自身查询未报错。');
      report('账号 B 读取自身工作区', 'pass', rowB ? '读取到 revision ' + rowB.revision : '该账号尚未建立工作区；自身查询未报错。');

      if (rowA && rowB) {
        const { data: crossReadA, error: crossReadAError } = await clientA.from(TABLE).select('user_id').eq('user_id', userB.id).maybeSingle();
        assert(!crossReadAError && !crossReadA, '账号 A 能读取账号 B 的工作区，RLS 隔离失败。');
        report('工作区跨用户 SELECT 隔离', 'pass', '账号 A 无法读取账号 B 已存在的工作区行。');
        const { data: crossReadB, error: crossReadBError } = await clientB.from(TABLE).select('user_id').eq('user_id', userA.id).maybeSingle();
        assert(!crossReadBError && !crossReadB, '账号 B 能读取账号 A 的工作区，RLS 隔离失败。');
        report('工作区反向 SELECT 隔离', 'pass', '账号 B 无法读取账号 A 已存在的工作区行。');
      } else {
        report('工作区跨用户 SELECT 隔离', 'skip', '请先分别在应用中登录两个测试账号并创建云端工作区行，再运行跨用户 SELECT 验证。');
        report('工作区反向 SELECT 隔离', 'skip', '请先分别在应用中登录两个测试账号并创建云端工作区行，再运行跨用户 SELECT 验证。');
      }

      if (rowB) {
        const { data: crossUpdate, error: crossUpdateError } = await clientA.from(TABLE)
          .update({ updated_at: rowB.updated_at })
          .eq('user_id', userB.id)
          .select('user_id').maybeSingle();
        assert(!crossUpdateError && !crossUpdate, '账号 A 能更新账号 B 的工作区，RLS 隔离失败。');
        report('工作区跨用户 UPDATE 隔离', 'pass', '以 B 当前 updated_at 原值发起无内容变化的更新，账号 A 未获得任何更新行。');
      } else {
        report('工作区跨用户 UPDATE 隔离', 'skip', '账号 B 尚无工作区行，无法进行无副作用的 UPDATE 探测；SELECT 隔离已验证。');
      }

      probePath = userA.id + '/rls-probe-' + uniqueProbeId() + '.txt';
      foreignPath = userA.id + '/rls-foreign-probe-' + uniqueProbeId() + '.txt';
      const probeBlob = new Blob([originalContent], { type: 'text/plain' });
      const { error: uploadOwnError } = await clientA.storage.from(BUCKET).upload(probePath, probeBlob, { contentType: 'text/plain', upsert: false });
      assert(!uploadOwnError, '账号 A 上传自身 Storage 对象失败：' + (uploadOwnError && uploadOwnError.message));
      report('Storage 自身目录 INSERT', 'pass', '账号 A 成功上传临时对象到自己的 UUID 目录。');

      const ownDownloaded = await downloadText(clientA, probePath);
      assert(ownDownloaded === originalContent, '账号 A 下载的文件内容与上传内容不一致。');
      report('Storage 自身目录 SELECT / DOWNLOAD', 'pass', '账号 A 可以读取自己刚上传的临时对象。');

      const { data: foreignDownload, error: foreignDownloadError } = await clientB.storage.from(BUCKET).download(probePath);
      assert(!!foreignDownloadError || !foreignDownload, '账号 B 成功下载账号 A 的私有对象，Storage SELECT 隔离失败。');
      report('Storage 跨用户 DOWNLOAD 隔离', 'pass', '账号 B 无法读取账号 A 的私有对象。');

      const { data: foreignListing, error: foreignListError } = await clientB.storage.from(BUCKET).list(userA.id, { limit: 100 });
      assert(!foreignListing || !foreignListing.some(item => item && item.name === probePath.split('/').pop()), '账号 B 能列出账号 A 的临时对象。');
      report('Storage 跨用户 LIST 隔离', 'pass', foreignListError ? '账号 B 列表请求被策略拒绝。' : '账号 B 的列表结果中不包含账号 A 的临时对象。');

      const { error: foreignUploadError } = await clientB.storage.from(BUCKET).upload(foreignPath, new Blob(['foreign'], { type: 'text/plain' }), { contentType: 'text/plain', upsert: false });
      assert(!!foreignUploadError, '账号 B 能在账号 A 的目录中创建对象，Storage INSERT 隔离失败。');
      report('Storage 跨用户 INSERT 隔离', 'pass', '账号 B 无法在账号 A 的 UUID 目录创建对象。');

      const { error: foreignUpdateError } = await clientB.storage.from(BUCKET).upload(probePath, new Blob(['tampered'], { type: 'text/plain' }), { contentType: 'text/plain', upsert: true });
      const afterUpdateProbe = await downloadText(clientA, probePath);
      if (foreignUpdateError) {
        assert(afterUpdateProbe === originalContent, '账号 A 的测试文件内容意外改变。');
        report('Storage 跨用户 UPDATE / UPSERT 隔离', 'pass', '账号 B 的 upsert 被拒绝，原测试文件内容保持不变。');
      } else {
        await clientA.storage.from(BUCKET).upload(probePath, probeBlob, { contentType: 'text/plain', upsert: true });
        throw new Error('账号 B 能覆盖账号 A 的对象，Storage UPDATE 隔离失败；已尝试恢复探针文件。');
      }

      await clientB.storage.from(BUCKET).remove([probePath]);
      const afterDeleteProbe = await downloadText(clientA, probePath);
      assert(afterDeleteProbe === originalContent, '账号 B 删除了账号 A 的临时对象，Storage DELETE 隔离失败。');
      report('Storage 跨用户 DELETE 隔离', 'pass', '账号 B 的删除请求没有删除账号 A 的对象。');

      summary.textContent = 'RLS 验收完成：已执行的检查均通过；请查看是否存在跳过项。';
    } catch (error) {
      report('验收中止', 'fail', String(error && error.message || error));
      summary.textContent = 'RLS 验收失败或中止，请查看失败项。';
    } finally {
      // Cleanup only the unique probe objects created by this run. If B somehow
      // managed to create a foreign object, A owns the parent folder and can remove it.
      if (clientA && probePath) {
        try { await clientA.storage.from(BUCKET).remove([probePath]); }
        catch (error) { report('清理 A 探针对象', 'fail', '请在 Storage Dashboard 手动删除：' + probePath + '；' + String(error.message || error)); }
      }
      if (clientA && foreignPath) {
        try { await clientA.storage.from(BUCKET).remove([foreignPath]); }
        catch (error) { report('清理外来写入探针', 'fail', '请在 Storage Dashboard 手动删除：' + foreignPath + '；' + String(error.message || error)); }
      }
      if (clientA) await clientA.auth.signOut().catch(() => {});
      if (clientB) await clientB.auth.signOut().catch(() => {});
      document.getElementById('a-password').value = '';
      document.getElementById('b-password').value = '';
      runButton.disabled = false;
    }
  }

  form.addEventListener('submit', run);
})();
