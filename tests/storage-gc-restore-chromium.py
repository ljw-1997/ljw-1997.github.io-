#!/usr/bin/env python3
"""Chromium UI regression for restoring cloud attachments to their original note position."""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
html = (ROOT / 'index.html').read_text(encoding='utf-8')
html = html.replace('<link rel="stylesheet" href="./styles.css?v=21.0.15" />', '')
for src in ['./workspace-schema.js?v=21.0.15', './media-store.js?v=21.0.15', './backup-archive.js?v=21.0.15', './app.js?v=21.0.15', './sync-config.js?v=21.0.15', 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0', './sync-client.js?v=21.0.15']:
    html = html.replace(f'<script src="{src}"></script>', '')

USER = '11111111-1111-4111-8111-111111111111'
REF_1 = f'supabase-storage://knowledge-media/{USER}/single-restore.png'
REF_2 = f'supabase-storage://knowledge-media/{USER}/bulk-restore.pdf'
REF_DELETED = f'supabase-storage://knowledge-media/{USER}/carrier-deleted.pdf'
REF_CHANGED = f'supabase-storage://knowledge-media/{USER}/carrier-changed.pdf'
REF_METADATA = f'supabase-storage://knowledge-media/{USER}/carrier-metadata.png'

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_content(html, wait_until='domcontentloaded')
    page.add_style_tag(path=str(ROOT / 'styles.css'))
    page.evaluate('''({userId, ref1, ref2, refDeleted, refChanged, refMetadata}) => {
      const payload = (id, ref, before, after) => ({
        version: 1, mode: 'replace-note-content', carrierType: 'note', carrierId: id,
        beforeContent: before, afterContent: after, afterUpdatedAt: '2026-12-02T00:00:00.000Z', removedReferences: [ref], groupPaths: [`${userId}/${ref.split('/').pop()}`]
      });
      const before1 = `<p>图片前文字 <img src="${ref1}" alt="原始图片" style="width:160px;height:90px"> 图片后文字</p>`;
      const after1 = '<p>图片前文字  图片后文字</p>';
      const before2 = `<p>附件前文字 <a class="rich-attachment" href="${ref2}" download="bulk-restore.pdf">原始附件</a> 附件后文字</p>`;
      const after2 = '<p>附件前文字  附件后文字</p>';
      const beforeDeleted = `<p><img src="${refDeleted}" alt="将被删除的载体"></p>`;
      const beforeChanged = `<p><img src="${refChanged}" alt="正文将被改动"></p>`;
      const changedAfter = '<p>附件移除后的正文</p>';
      const beforeMetadata = `<p><img src="${refMetadata}" alt="编辑后恢复"></p><p>编辑前正文</p>`;
      const afterMetadata = '<p>编辑前正文</p>'; 
      const data = {
        version: 4, profileName: '附件恢复测试', records: [], resources: [], resourceFilter: '全部', notes: [
          { id: 'note-1', title: '原始图片位置', category: '测试', createdAt: '2026-12-02T00:00:00.000Z', updatedAt: '2026-12-02T00:00:00.000Z', content: after1 },
          { id: 'note-2', title: '原始附件位置', category: '测试', createdAt: '2026-12-02T00:00:00.000Z', updatedAt: '2026-12-02T00:00:00.000Z', content: after2 },
          { id: 'note-deleted', title: '稍后删除的载体', category: '测试', createdAt: '2026-12-02T00:00:00.000Z', updatedAt: '2026-12-02T00:00:00.000Z', content: '<p>附件载体仍存在</p>' },
          { id: 'note-changed', title: '稍后修改的载体', category: '测试', createdAt: '2026-12-02T00:00:00.000Z', updatedAt: '2026-12-02T00:00:00.000Z', content: '<p>附件移除后的正文</p>' },
          { id: 'note-metadata', title: '原始标题', category: '原分类', createdAt: '2026-12-02T00:00:00.000Z', updatedAt: '2026-12-02T00:00:00.000Z', content: afterMetadata }
        ]
      };
      const store = new Map([['embedded-lab-workspace-v1', JSON.stringify(data)]]);
      Object.defineProperty(window, 'localStorage', { configurable: true, value: {
        getItem: key => store.has(key) ? store.get(key) : null,
        setItem: (key, value) => store.set(key, String(value)),
        removeItem: key => store.delete(key), clear: () => store.clear()
      }});
      Object.defineProperty(window, 'sessionStorage', { configurable: true, value: {
        getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {}
      }});
      window.confirm = message => { window.__confirmMessage = String(message); return true; };
      window.__queue = [
        { path: `${userId}/single-restore.png`, name: 'single-restore.png', size: 2048, scheduledAt: new Date().toISOString(), deleteAfter: Date.now() + 3600000, restoreGroupId: 'group-1', restorePayload: payload('note-1', ref1, before1, after1) },
        { path: `${userId}/carrier-deleted.pdf`, name: 'carrier-deleted.pdf', size: 2048, scheduledAt: new Date().toISOString(), deleteAfter: Date.now() + 3600000, restoreGroupId: 'group-deleted', restorePayload: payload('note-deleted', refDeleted, beforeDeleted, '<p>附件载体仍存在</p>') },
        { path: `${userId}/carrier-changed.pdf`, name: 'carrier-changed.pdf', size: 2048, scheduledAt: new Date().toISOString(), deleteAfter: Date.now() + 3600000, restoreGroupId: 'group-changed', restorePayload: payload('note-changed', refChanged, beforeChanged, changedAfter) }
      ];
      window.__restored = 0;
      window.__scanCalls = 0;
      window.__restoreCalls = [];
      window.__restoreInfoCalls = [];
      window.__syncCalls = 0;
      window.__removeCarrierOnNextSync = false;
      window.__changeCarrierOnNextSync = false;
      window.__editMetadataCarrierOnNextSync = false;
      window.__failOnSyncCallNumber = 0;
      const makeReport = () => ({
        userId, totalObjects: window.__queue.length + window.__restored,
        totalBytes: window.__queue.reduce((n, item) => n + item.size, 0),
        referencedObjects: 0, referencedBytes: 0,
        queuedObjects: window.__queue.length, queuedBytes: window.__queue.reduce((n, item) => n + item.size, 0),
        restoredObjects: window.__restored, restoredBytes: window.__restored * 2048,
        orphanObjects: 0, orphanBytes: 0, orphanPaths: [],
        queuedPaths: window.__queue.map(item => item.path), queuedItems: window.__queue.slice(),
        scannedAt: new Date().toISOString()
      });
      window.EmbeddedSync = {
        getConfig: () => ({ url: 'https://example.supabase.co', publishableKey: 'test-public-key' }),
        getStatus: () => ({ user: { id: userId, email: 'gc@example.test' }, mode: 'linked', hasLocalChanges: false }),
        onLocalSave() {},
        cleanupRemovedMedia: async () => ({ scheduledObjects: 0 }),
        syncNow: async () => {
          window.__syncCalls++;
          if (window.__removeCarrierOnNextSync || window.__changeCarrierOnNextSync || window.__editMetadataCarrierOnNextSync) {
            const current = window.EmbeddedLearningApp.getState();
            if (window.__removeCarrierOnNextSync) current.notes = current.notes.filter(note => note.id !== 'note-deleted');
            if (window.__changeCarrierOnNextSync) { const changed = current.notes.find(note => note.id === 'note-changed'); changed.content = '<p>用户后来又编辑了正文</p>'; changed.updatedAt = '2026-12-02T00:05:00.000Z'; }
            if (window.__editMetadataCarrierOnNextSync) { const edited = current.notes.find(note => note.id === 'note-metadata'); edited.title = '用户后来修改的标题'; edited.category = '用户新分类'; edited.updatedAt = '2026-12-02T00:06:00.000Z'; }
            window.__removeCarrierOnNextSync = false;
            window.__changeCarrierOnNextSync = false;
      window.__editMetadataCarrierOnNextSync = false;
      window.__failOnSyncCallNumber = 0;
            window.EmbeddedLearningApp.applyRemoteState(current);
          }
          if (window.__failOnSyncCallNumber === window.__syncCalls) { window.__failOnSyncCallNumber = 0; throw new Error('模拟云端工作区同步失败'); }
          return { ok: true };
        },
        scanStorageCleanup: async () => { window.__scanCalls++; return makeReport(); },
        restoreQueuedMedia: async (batch, commitRestore, restoreInfo) => {
          window.__restoreCalls.push(batch.slice());
          window.__restoreInfoCalls.push(restoreInfo || null);
          const found = window.__queue.filter(item => batch.includes(item.path));
          const items = found.map(item => ({ path: item.path, restoreGroupId: item.restoreGroupId, restorePayload: item.restorePayload }));
          await commitRestore({ paths: batch.slice(), items, durable: true });
          window.__queue = window.__queue.filter(item => !batch.includes(item.path));
          window.__restored += found.length;
          return { restoredObjects: found.length, missingObjects: 0, dequeuedObjects: found.length, durable: true };
        }
      };
    }''', {'userId': USER, 'ref1': REF_1, 'ref2': REF_2, 'refDeleted': REF_DELETED, 'refChanged': REF_CHANGED, 'refMetadata': REF_METADATA})
    page.add_script_tag(content=(ROOT / 'workspace-schema.js').read_text(encoding='utf-8'))
    page.add_script_tag(content=(ROOT / 'media-store.js').read_text(encoding='utf-8'))
    page.add_script_tag(content=(ROOT / 'backup-archive.js').read_text(encoding='utf-8'))
    page.add_script_tag(content=(ROOT / 'app.js').read_text(encoding='utf-8'))

    page.locator('.nav-item[data-action="navigate"][data-page="settings"]').click()
    page.locator('[data-action="scan-storage"]').click()
    page.wait_for_function('window.__scanCalls === 1')

    # Restoring one queued file must put its reference back into its original place in the original note.
    row = page.locator('.storage-gc-item').filter(has_text='single-restore.png')
    assert row.locator('[data-action="restore-queued-storage"]').count() == 1
    row.locator('[data-action="restore-queued-storage"]').click()
    page.wait_for_function('window.__restoreCalls.length === 1 && window.__scanCalls === 2')
    assert page.evaluate('window.__restoreCalls[0]') == [f'{USER}/single-restore.png']
    state = page.evaluate('window.EmbeddedLearningApp.getState()')
    restored_note = next(note for note in state['notes'] if note['id'] == 'note-1')
    restored = restored_note['content']
    assert REF_1 in restored, restored
    assert restored.index('图片前文字') < restored.index(REF_1) < restored.index('图片后文字'), restored
    assert page.evaluate('window.__syncCalls') == 2, 'sync current carrier state before and after re-inserting the reference'
    assert page.evaluate('window.__queue.some(item => item.path.endsWith("single-restore.png"))') is False

    # Carrier deleted on another device after scan but before commit: restore must fail closed.
    deleted_row = page.locator('.storage-gc-item').filter(has_text='carrier-deleted.pdf')
    assert deleted_row.locator('[data-action="restore-queued-storage"]').count() == 1
    page.evaluate('window.__removeCarrierOnNextSync = true')
    deleted_row.locator('[data-action="restore-queued-storage"]').click()
    page.wait_for_function('!window.__removeCarrierOnNextSync && document.querySelector("#storage-cleanup-panel .usage-monitor-error")')
    error_text = page.locator('#storage-cleanup-panel .usage-monitor-error').inner_text()
    assert '原始知识卡片已经删除' in error_text, error_text
    assert page.evaluate('window.__queue.some(item => item.path.endsWith("carrier-deleted.pdf"))') is True
    assert page.locator('.storage-gc-item').filter(has_text='carrier-deleted.pdf').locator('[data-action="restore-queued-storage"]').count() == 0
    assert page.locator('.storage-gc-item').filter(has_text='carrier-deleted.pdf').get_by_text('不可恢复').count() == 1

    # Carrier still exists, but its content changed after detachment: preserve the user's latest body and append the attachment.
    changed_row = page.locator('.storage-gc-item').filter(has_text='carrier-changed.pdf')
    assert changed_row.locator('[data-action="restore-queued-storage"]').count() == 1
    page.evaluate('window.__changeCarrierOnNextSync = true')
    changed_row.locator('[data-action="restore-queued-storage"]').click()
    page.wait_for_function('!window.__changeCarrierOnNextSync && !window.__queue.some(item => item.path.endsWith("carrier-changed.pdf")) && window.__scanCalls === 3')
    changed_state = page.evaluate('window.EmbeddedLearningApp.getState()')
    changed_content = next(note for note in changed_state['notes'] if note['id'] == 'note-changed')['content']
    assert '用户后来又编辑了正文' in changed_content, changed_content
    assert REF_CHANGED in changed_content, changed_content
    assert changed_content.index('用户后来又编辑了正文') < changed_content.index(REF_CHANGED), changed_content
    assert page.evaluate('window.__queue.some(item => item.path.endsWith("carrier-changed.pdf"))') is False

    # Bulk restore operates on independent original-note groups and restores each one to its own carrier.
    page.evaluate('''({userId, ref2}) => {
      const path = `${userId}/bulk-restore.pdf`;
      const before = `<p>批量附件前 <a class="rich-attachment" href="${ref2}" download="bulk-restore.pdf">附件</a> 批量附件后</p>`;
      const after = '<p>批量附件前  批量附件后</p>';
      const note = window.EmbeddedLearningApp.getState().notes.find(item => item.id === 'note-2');
      const current = window.EmbeddedLearningApp.getState();
      note.content = after;
      current.notes.find(item => item.id === 'note-2').content = after;
      window.EmbeddedLearningApp.applyRemoteState(current);
      window.__queue.push({ path, name: 'bulk-restore.pdf', size: 1024, scheduledAt: new Date().toISOString(), deleteAfter: Date.now() + 3600000,
        restoreGroupId: 'group-2', restorePayload: { version: 1, mode: 'replace-note-content', carrierType: 'note', carrierId: 'note-2', beforeContent: before, afterContent: after, afterUpdatedAt: '2026-12-02T00:00:00.000Z', removedReferences: [ref2], groupPaths: [path] }
      });
    }''', {'userId': USER, 'ref2': REF_2})
    page.locator('[data-action="scan-storage"]').click()
    page.wait_for_function('window.__scanCalls === 4')
    bulk = page.locator('[data-action="restore-all-queued-storage"]')
    assert bulk.count() == 1
    bulk.click()
    page.wait_for_function('!window.__queue.some(item => item.path.endsWith("bulk-restore.pdf")) && window.__scanCalls === 5')
    assert page.evaluate('window.__queue.length') == 1, 'only the deleted-carrier group must remain in the GC queue'
    final_state = page.evaluate('window.EmbeddedLearningApp.getState()')
    note2 = next(note for note in final_state['notes'] if note['id'] == 'note-2')
    assert REF_2 in note2['content']
    assert note2['content'].index('批量附件前') < note2['content'].index(REF_2) < note2['content'].index('批量附件后')
    assert page.locator('#storage-cleanup-panel').get_by_text('已恢复保留').count() == 1

    # If the carrier save succeeds locally but the following cloud push fails,
    # roll the local body back and keep the queue item scheduled for a safe retry.
    page.evaluate('''({userId}) => {
      const ref = `supabase-storage://knowledge-media/${userId}/sync-failure.png`;
      const before = `<p>同步失败前 <img src="${ref}" alt="同步失败回滚"></p>`;
      const after = '<p>同步失败前</p>';
      const current = window.EmbeddedLearningApp.getState();
      current.notes.push({ id: 'note-sync-failure', title: '同步失败保护', category: '测试', createdAt: '2026-12-02T00:00:00.000Z', updatedAt: '2026-12-02T00:00:00.000Z', content: after });
      window.EmbeddedLearningApp.applyRemoteState(current);
      const path = `${userId}/sync-failure.png`;
      window.__queue.push({ path, name: 'sync-failure.png', size: 512, scheduledAt: new Date().toISOString(), deleteAfter: Date.now() + 3600000,
        restoreGroupId: 'group-sync-failure', restorePayload: { version: 1, mode: 'replace-note-content', carrierType: 'note', carrierId: 'note-sync-failure', beforeContent: before, afterContent: after, removedReferences: [ref], groupPaths: [path] }
      });
    }''', {'userId': USER})
    page.locator('[data-action="scan-storage"]').click()
    page.wait_for_function('window.__scanCalls === 6')
    failure_row = page.locator('.storage-gc-item').filter(has_text='sync-failure.png')
    assert failure_row.locator('[data-action="restore-queued-storage"]').count() == 1
    page.evaluate('window.__failOnSyncCallNumber = window.__syncCalls + 2')
    failure_row.locator('[data-action="restore-queued-storage"]').click()
    page.wait_for_function('document.querySelector("#storage-cleanup-panel .usage-monitor-error")?.textContent.includes("模拟云端工作区同步失败")')
    failure_state = page.evaluate('window.EmbeddedLearningApp.getState()')
    failure_note = next(note for note in failure_state['notes'] if note['id'] == 'note-sync-failure')
    assert failure_note['content'] == '<p>同步失败前</p>', 'failed cloud sync must roll back the local carrier body'
    assert page.evaluate('window.__queue.some(item => item.path.endsWith("sync-failure.png"))') is True, 'failed restore must retain queue row'

    # One editing operation with 205 removed attachments is restored as 100/100/5 requests.
    page.evaluate('''({userId}) => {
      const paths = Array.from({ length: 205 }, (_, index) => `${userId}/large-${String(index).padStart(3, '0')}.png`);
      const refs = paths.map(path => `supabase-storage://knowledge-media/${path}`);
      const before = `<p>${refs.map((ref, index) => `<img src="${ref}" alt="${index}">`).join('')}</p>`;
      const after = '<p>205 个附件已移除</p>';
      const current = window.EmbeddedLearningApp.getState();
      current.notes.push({ id: 'note-large', title: '大附件分组', category: '测试', createdAt: '2026-12-02T00:00:00.000Z', updatedAt: '2026-12-02T00:00:00.000Z', content: after });
      window.EmbeddedLearningApp.applyRemoteState(current);
      const payload = { version: 1, mode: 'replace-note-content', carrierType: 'note', carrierId: 'note-large', beforeContent: before, afterContent: after, afterUpdatedAt: '2026-12-02T00:00:00.000Z', removedReferences: refs, groupPaths: paths };
      paths.forEach((path, index) => window.__queue.push({ path, name: `large-${String(index).padStart(3, '0')}.png`, size: 512, scheduledAt: new Date().toISOString(), deleteAfter: Date.now() + 3600000, restoreGroupId: 'large-group', restorePayload: index === 0 ? payload : null }));
    }''', {'userId': USER})
    page.locator('[data-action="scan-storage"]').click()
    page.wait_for_function('window.__scanCalls === 7')
    large_row = page.locator('.storage-gc-item').filter(has_text='large-000.png')
    assert large_row.locator('[data-action="restore-queued-storage"]').count() == 1
    large_row.locator('[data-action="restore-queued-storage"]').click()
    page.wait_for_function('window.__queue.length === 2 && window.__scanCalls === 8')
    batches = page.evaluate('window.__restoreCalls.slice(-3).map(batch => batch.length)')
    assert batches == [100, 100, 5], batches
    assert page.evaluate('window.__restoreInfoCalls.slice(-3).every(info => info.restoreGroupId === "large-group")') is True
    large_note = next(note for note in page.evaluate('window.EmbeddedLearningApp.getState()')['notes'] if note['id'] == 'note-large')
    assert large_note['content'].count('supabase-storage://knowledge-media/') == 205
    assert large_note['content'].index('large-000.png') < large_note['content'].index('large-204.png')

    # Metadata edits also advance the carrier revision. Even when the body string
    # is unchanged, restoration must not replay the historical whole-body snapshot.
    page.evaluate('''({userId, ref, before, after}) => {
      const path = `${userId}/carrier-metadata.png`;
      window.__queue.push({ path, name: 'carrier-metadata.png', size: 1024, scheduledAt: new Date().toISOString(), deleteAfter: Date.now() + 3600000,
        restoreGroupId: 'group-metadata', restorePayload: { version: 1, mode: 'replace-note-content', carrierType: 'note', carrierId: 'note-metadata', beforeContent: before, afterContent: after, afterUpdatedAt: '2026-12-02T00:00:00.000Z', removedReferences: [ref], groupPaths: [path] }
      });
    }''', {'userId': USER, 'ref': REF_METADATA, 'before': f'<p><img src="{REF_METADATA}" alt="编辑后恢复"></p><p>编辑前正文</p>', 'after': '<p>编辑前正文</p>'})
    page.locator('[data-action="scan-storage"]').click()
    page.wait_for_function('window.__scanCalls === 9')
    page.evaluate('window.__editMetadataCarrierOnNextSync = true')
    metadata_row = page.locator('.storage-gc-item').filter(has_text='carrier-metadata.png')
    metadata_row.locator('[data-action="restore-queued-storage"]').click()
    page.wait_for_function('!window.__editMetadataCarrierOnNextSync && !window.__queue.some(item => item.path.endsWith("carrier-metadata.png")) && window.__scanCalls === 10')
    metadata_note = next(note for note in page.evaluate('window.EmbeddedLearningApp.getState()')['notes'] if note['id'] == 'note-metadata')
    assert metadata_note['title'] == '用户后来修改的标题'
    assert metadata_note['category'] == '用户新分类'
    assert '编辑前正文' in metadata_note['content']
    assert REF_METADATA in metadata_note['content']
    assert metadata_note['content'].index('编辑前正文') < metadata_note['content'].index(REF_METADATA)
    assert not errors, errors
    print('PASS: Chromium verified original-position restore, modified-carrier append-to-end, deleted-carrier protection, sync-failure rollback, and 205-item restore in 100/100/5 chunks.')
    browser.close()
