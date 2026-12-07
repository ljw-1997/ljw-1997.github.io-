#!/usr/bin/env python3
"""Chromium application-flow checks with an isolated IndexedDB compatibility test double.

The execution sandbox denies navigation to file:// and localhost URLs. The app is
therefore loaded with set_content(), and browser storage APIs are replaced with a
small deterministic test double. ZIP format/CRC/path and real SHA-256 are covered
separately by Node tests and Python's hashlib-backed WebCrypto bridge.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PNG_BASE64 = (
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
)

SHIMS = r"""
(() => {
  const local = new Map();
  const session = new Map();
  const storage = map => ({
    getItem: key => map.has(String(key)) ? map.get(String(key)) : null,
    setItem: (key, value) => { if (window.__failWorkspaceSave && String(key) === 'embedded-lab-workspace-v1') throw new DOMException('Injected quota failure', 'QuotaExceededError'); map.set(String(key), String(value)); },
    removeItem: key => map.delete(String(key)),
    clear: () => map.clear(),
    key: index => Array.from(map.keys())[index] ?? null,
    get length() { return map.size; }
  });
  Object.defineProperty(window, 'localStorage', { configurable: true, value: storage(local) });
  Object.defineProperty(window, 'sessionStorage', { configurable: true, value: storage(session) });
  Object.defineProperty(navigator, 'storage', { configurable: true, value: { estimate: async () => null } });

  const databases = new Map();
  class FakeRequest { constructor() { this.result = undefined; this.error = null; } }
  class FakeDatabase {
    constructor(name) {
      this.name = name;
      this.stores = databases.get(name) || new Map();
      databases.set(name, this.stores);
      this.objectStoreNames = { contains: value => this.stores.has(value) };
    }
    createObjectStore(name, options) {
      if (!this.stores.has(name)) this.stores.set(name, new Map());
      const store = this.stores.get(name);
      store.keyPath = options && options.keyPath || 'id';
      store.createIndex = () => {};
      return store;
    }
    transaction(name, mode) {
      const map = this.stores.get(name);
      if (!map) throw new Error('Missing fake object store: ' + name);
      const writes = [];
      let scheduled = false;
      const tx = { error: null, oncomplete: null, onerror: null, onabort: null };
      const scheduleCommit = () => {
        if (scheduled) return;
        scheduled = true;
        setTimeout(() => {
          const snapshot = new Map(map);
          try {
            for (const apply of writes) apply();
            if (window.__mutateDuringNextMediaTransaction) {
              window.__mutateDuringNextMediaTransaction = false;
              const current = window.EmbeddedLearningApp.getState();
              current.profileName = '导入期间的并发编辑';
              window.EmbeddedLearningApp.applyRemoteState(current);
            }
            if (typeof tx.oncomplete === 'function') tx.oncomplete({ target: tx });
          } catch (error) {
            map.clear(); snapshot.forEach((value, key) => map.set(key, value));
            tx.error = error;
            if (typeof tx.onerror === 'function') tx.onerror({ target: tx });
            if (typeof tx.onabort === 'function') tx.onabort({ target: tx });
          }
        }, 0);
      };
      tx.objectStore = () => ({
        add: record => {
          writes.push(() => {
            const key = record && record.id;
            if (map.has(key)) throw new Error('ConstraintError');
            map.set(key, record);
          });
          scheduleCommit();
        },
        delete: key => { writes.push(() => map.delete(key)); scheduleCommit(); },
        get: key => {
          const request = new FakeRequest();
          setTimeout(() => { request.result = map.get(key); if (request.onsuccess) request.onsuccess({ target: request }); }, 0);
          return request;
        },
        getAll: () => {
          const request = new FakeRequest();
          setTimeout(() => { request.result = Array.from(map.values()); if (request.onsuccess) request.onsuccess({ target: request }); }, 0);
          return request;
        }
      });
      return tx;
    }
    close() {}
  }
  Object.defineProperty(window, 'indexedDB', {
    configurable: true,
    value: {
      open(name) {
        const request = new FakeRequest();
        setTimeout(() => {
          const existed = databases.has(name);
          const db = new FakeDatabase(name);
          request.result = db;
          if (!existed && typeof request.onupgradeneeded === 'function') request.onupgradeneeded({ target: request });
          if (typeof request.onsuccess === 'function') request.onsuccess({ target: request });
        }, 0);
        return request;
      }
    }
  });

  let uuid = 0;
  Object.defineProperty(window, 'crypto', {
    configurable: true,
    value: {
      randomUUID: () => `00000000-0000-4000-8000-${String(++uuid).padStart(12, '0')}`,
      subtle: {
        digest: async (algorithm, input) => {
          const bytes = input instanceof ArrayBuffer
            ? Array.from(new Uint8Array(input))
            : Array.from(new Uint8Array(input.buffer, input.byteOffset || 0, input.byteLength));
          const result = await window.__sha256Bridge(String(algorithm), bytes);
          return Uint8Array.from(result).buffer;
        }
      }
    }
  });
  window.confirm = () => true;
})();
"""


def run() -> None:
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    css = (ROOT / "styles.css").read_text(encoding="utf-8")
    html = html.replace('<link rel="stylesheet" href="./styles.css?v=21.2.0" />', "")
    import re
    html = re.sub(r'<script\b[^>]*\bsrc="[^"]+"[^>]*>\s*</script>', "", html)

    workspace = {
        "version": 5,
        "profileName": "V21.2 媒体迁移验收",
        "records": [],
        "resources": [],
        "resourceFilter": "全部",
        "notes": [
            {
                "id": "v212-legacy-note",
                "title": "旧版 Data URL 图片",
                "category": "迁移测试",
                "createdAt": "2026-12-07T00:00:00.000Z",
                "updatedAt": "2026-12-07T00:00:00.000Z",
                "content": f'<p>迁移前图片 <img src="data:image/png;base64,{PNG_BASE64}" alt="legacy" /></p>',
            }
        ],
        "ledgerPeople": [],
        "ledgerCategories": [],
        "ledgerItems": [],
        "ledgerTransactions": [],
    }

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            headless=True,
            executable_path="/usr/bin/chromium",
            args=["--no-sandbox", "--disable-dev-shm-usage"],
        )
        page = browser.new_page(viewport={"width": 1440, "height": 1000})
        errors: list[str] = []
        page.on("pageerror", lambda error: errors.append(str(error)))

        def sha256_bridge(algorithm: str, values: list[int]) -> list[int]:
            if algorithm.lower() != "sha-256":
                raise ValueError("Only SHA-256 is available in this test bridge")
            return list(hashlib.sha256(bytes(values)).digest())

        page.expose_function("__sha256Bridge", sha256_bridge)
        page.set_content(html, wait_until="domcontentloaded")
        page.add_style_tag(content=css)
        page.add_script_tag(content=SHIMS)
        page.evaluate(
            "workspace => localStorage.setItem('embedded-lab-workspace-v1', JSON.stringify(workspace))",
            workspace,
        )
        page.add_script_tag(path=str(ROOT / "workspace-schema.js"))
        page.add_script_tag(path=str(ROOT / "media-store.js"))
        page.add_script_tag(path=str(ROOT / "backup-archive.js"))
        page.add_script_tag(path=str(ROOT / "app.js"))

        page.wait_for_function("window.EmbeddedLearningApp && window.ZhixingWorkspaceMediaMigrationReady")
        migrated_ok = page.evaluate("window.ZhixingWorkspaceMediaMigrationReady")
        assert migrated_ok is True, page.evaluate("window.ZHIXING_MEDIA_MIGRATION_ERROR || 'migration did not complete'")

        migrated = page.evaluate("() => JSON.parse(localStorage.getItem('embedded-lab-workspace-v1'))")
        content = migrated["notes"][0]["content"]
        assert "data:image/png;base64" not in content, content
        assert "zhixing-indexeddb://" in content, content
        reference = page.evaluate(
            "() => (JSON.parse(localStorage.getItem('embedded-lab-workspace-v1')).notes[0].content.match(/zhixing-indexeddb:[/][/][a-z0-9-]+/i) || [])[0]"
        )
        assert reference, content

        media = page.evaluate(
            """async reference => {
              const record = await window.ZhixingMediaStore.get(reference);
              const blob = await window.ZhixingMediaStore.getBlob(reference);
              const url = await window.ZhixingMediaStore.getObjectUrl(reference);
              const fetched = await fetch(url);
              const resolved = await fetched.blob();
              return {
                recordExists: !!record,
                mime: record && record.mime,
                size: record && record.size,
                blobType: blob && blob.type,
                resolvedType: resolved.type,
                resolvedSize: resolved.size,
                objectUrl: url.startsWith('blob:')
              };
            }""",
            reference,
        )
        assert media["recordExists"] and media["objectUrl"], media
        assert media["mime"] == "image/png" and media["blobType"] == "image/png", media
        assert media["size"] == media["resolvedSize"] > 0, media

        page.evaluate(
            """() => {
              const original = URL.createObjectURL.bind(URL);
              window.__capturedZipBlobs = [];
              URL.createObjectURL = blob => {
                if (blob && blob.type === 'application/zip') window.__capturedZipBlobs.push(blob);
                return original(blob);
              };
            }"""
        )
        page.evaluate("() => window.EmbeddedLearningApp.exportFullBackup()")
        page.wait_for_function("window.__capturedZipBlobs && window.__capturedZipBlobs.length === 1")
        archive_details = page.evaluate(
            """async () => {
              const zip = window.__capturedZipBlobs[0];
              const entries = await window.ZhixingBackupArchive.read(zip);
              const manifest = JSON.parse(new TextDecoder().decode(entries.get('manifest.json')));
              const payload = JSON.parse(new TextDecoder().decode(entries.get('workspace.json')));
              return {
                zipSize: zip.size,
                paths: Array.from(entries.keys()).sort(),
                mediaCount: manifest.media.length,
                workspaceSha: manifest.workspace.sha256,
                mediaSha: manifest.media[0] && manifest.media[0].sha256,
                mediaPath: manifest.media[0] && manifest.media[0].path,
                payloadVersion: payload.version,
                noteContent: payload.state.notes[0].content,
                mediaBytes: entries.get(manifest.media[0].path).length
              };
            }"""
        )
        assert archive_details["zipSize"] < 140 * 1024 * 1024, archive_details
        assert archive_details["mediaCount"] == 1, archive_details
        assert archive_details["payloadVersion"] == 5, archive_details
        assert "zhixing-indexeddb://" in archive_details["noteContent"], archive_details
        assert archive_details["mediaBytes"] == media["size"], archive_details
        assert len(archive_details["workspaceSha"]) == 64 and len(archive_details["mediaSha"]) == 64, archive_details

        tamper_result = page.evaluate(
            """async () => {
              const blob = window.__capturedZipBlobs[0];
              const bytes = new Uint8Array(await blob.arrayBuffer());
              const nameLength = new DataView(bytes.buffer).getUint16(26, true);
              const dataOffset = 30 + nameLength;
              bytes[dataOffset] ^= 1;
              const before = localStorage.getItem('embedded-lab-workspace-v1');
              let message = '';
              try { await window.EmbeddedLearningApp.importFullBackup(bytes.buffer); }
              catch (error) { message = String(error.message || error); }
              return { message, unchanged: before === localStorage.getItem('embedded-lab-workspace-v1') };
            }"""
        )
        assert "CRC" in tamper_result["message"], tamper_result
        assert tamper_result["unchanged"], tamper_result

        page.evaluate(
            """() => {
              const key = 'embedded-lab-workspace-v1';
              const state = JSON.parse(localStorage.getItem(key));
              state.notes[0].title = '临时修改的数据';
              localStorage.setItem(key, JSON.stringify(state));
            }"""
        )
        # First force the final localStorage commit to fail. The failed import must
        # leave the current workspace untouched and remove all staged IndexedDB Blobs.
        rollback_result = page.evaluate(
            """async () => {
              const key = 'embedded-lab-workspace-v1';
              const before = localStorage.getItem(key);
              const mediaBefore = (await window.ZhixingMediaStore.list()).length;
              window.__failWorkspaceSave = true;
              let message = '';
              try { await window.EmbeddedLearningApp.importFullBackup(await window.__capturedZipBlobs[0].arrayBuffer()); }
              catch (error) { message = String(error.message || error); }
              finally { window.__failWorkspaceSave = false; }
              const after = localStorage.getItem(key);
              const mediaAfter = (await window.ZhixingMediaStore.list()).length;
              return { message, unchanged: before === after, mediaBefore, mediaAfter };
            }"""
        )
        assert 'cannot write' in rollback_result['message'].lower() or '无法写入' in rollback_result['message'], rollback_result
        assert rollback_result['unchanged'] and rollback_result['mediaBefore'] == rollback_result['mediaAfter'], rollback_result

        concurrency_result = page.evaluate(
            """async () => {
              const mediaBefore = (await window.ZhixingMediaStore.list()).length;
              window.__mutateDuringNextMediaTransaction = true;
              let message = '';
              try { await window.EmbeddedLearningApp.importFullBackup(await window.__capturedZipBlobs[0].arrayBuffer()); }
              catch (error) { message = String(error.message || error); }
              const mediaAfter = (await window.ZhixingMediaStore.list()).length;
              return {
                message,
                profileName: window.EmbeddedLearningApp.getState().profileName,
                mediaBefore,
                mediaAfter
              };
            }"""
        )
        assert '工作区发生变化' in concurrency_result['message'], concurrency_result
        assert concurrency_result['profileName'] == '导入期间的并发编辑', concurrency_result
        assert concurrency_result['mediaBefore'] == concurrency_result['mediaAfter'], concurrency_result

        restore_result = page.evaluate(
            """async () => {
              const zip = window.__capturedZipBlobs[0];
              return await window.EmbeddedLearningApp.importFullBackup(await zip.arrayBuffer());
            }"""
        )
        restored = page.evaluate("() => window.EmbeddedLearningApp.getState()")
        restored_content = restored["notes"][0]["content"]
        restored_ref = page.evaluate(
            "() => (JSON.parse(localStorage.getItem('embedded-lab-workspace-v1')).notes[0].content.match(/zhixing-indexeddb:[/][/][a-z0-9-]+/i) || [])[0]"
        )
        restored_media = page.evaluate(
            """async reference => {
              const blob = await window.ZhixingMediaStore.getBlob(reference);
              return { exists: !!blob, size: blob && blob.size, type: blob && blob.type };
            }""",
            restored_ref,
        )
        assert restored["notes"][0]["title"] == "旧版 Data URL 图片", restored
        assert "zhixing-indexeddb://" in restored_content, restored_content
        assert restored_ref and restored_ref != reference, {"before": reference, "after": restored_ref}
        assert restored_media == {"exists": True, "size": media["size"], "type": "image/png"}, restored_media
        assert restore_result is None, restore_result

        # Exercise the new user-facing offline upload path: a File must be stored
        # as an IndexedDB Blob and the editor must persist only its stable reference.
        page.locator('.nav-item[data-action="navigate"][data-page="knowledge"]').click()
        page.locator('[data-action="edit-note"][data-id="v212-legacy-note"]').click()
        page.locator('#modal-root [data-rich-file-input="file"]').set_input_files({
            'name': 'v212-local-attachment.pdf',
            'mimeType': 'application/pdf',
            'buffer': b'%PDF-1.4\nV21.2 local IndexedDB attachment\n%%EOF'
        })
        page.wait_for_selector('#modal-root .rich-editor-surface a.rich-attachment[href^="zhixing-indexeddb://"]')
        page.locator('#modal-root button[type="submit"]').click()
        page.wait_for_selector('#modal-root .knowledge-detail-body')
        upload_result = page.evaluate("""async () => {
          const note = window.EmbeddedLearningApp.getState().notes[0];
          const ref = (note.content.match(/zhixing-indexeddb:[/][/][a-z0-9-]+/i) || [])[0];
          const record = ref && await window.ZhixingMediaStore.get(ref);
          return {
            valid: window.EmbeddedWorkspaceSchema.validate(window.EmbeddedLearningApp.getState()),
            hasReference: !!ref,
            isBlob: !!(record && record.blob instanceof Blob),
            mime: record && record.mime,
            size: record && record.size,
            hasDataUrl: /data:[^\"']+;base64,/i.test(note.content)
          };
        }""")
        assert upload_result['valid'] == [], upload_result
        assert upload_result['hasReference'] and upload_result['isBlob'], upload_result
        assert upload_result['mime'] == 'application/pdf' and upload_result['size'] > 0, upload_result
        assert upload_result['hasDataUrl'] is False, upload_result
        assert not errors, errors

        browser.close()
        print("PASS: IndexedDB migration flow, Blob/Object URL resolution, full ZIP export, CRC rejection, and safe local restore round-trip (storage API test double).")


if __name__ == "__main__":
    run()
