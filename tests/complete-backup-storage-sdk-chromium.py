#!/usr/bin/env python3
"""Chromium integration test: execute the real sync-client against an HTTP Storage SDK fixture.

The fixture implements the Supabase JS Storage SDK contract over HTTP, including
upload, authenticated download, signed URL creation, signed HEAD/GET and rollback.
Unlike the previous tests, this does not replace EmbeddedSync methods.
"""
from pathlib import Path
import base64
import json
import re
import urllib.parse
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT / 'index.html').read_text(encoding='utf-8')
HTML = re.sub(r'<link\b[^>]*href="\./styles\.css[^\"]*"[^>]*>', '', HTML)
HTML = re.sub(r'<script\b[^>]*\bsrc="[^"]+"[^>]*>\s*</script>', '', HTML)
CSS = (ROOT / 'styles.css').read_text(encoding='utf-8')
SCHEMA = (ROOT / 'workspace-schema.js').read_text(encoding='utf-8')
ARCHIVE = (ROOT / 'backup-archive.js').read_text(encoding='utf-8')
APP = (ROOT / 'app.js').read_text(encoding='utf-8')
SYNC = (ROOT / 'sync-client.js').read_text(encoding='utf-8')

USER_ID = '11111111-1111-4111-8111-111111111111'
PNG_BYTES = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0l0RVh0Q29tbWVudAB0ZXN0LWltYWdlLWZvci1zdG9yYWdlLWZpeHQAAABJRU5ErkJggg==')
# Use a known valid 1x1 transparent PNG fixture.
PNG_BYTES = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/iZsAAAAASUVORK5CYII=')
PDF_BYTES = b'%PDF-1.4\nZhixing backup attachment integration test\n%%EOF\n'

EMPTY = {
    'version': 5, 'profileName': 'Storage SDK 集成测试', 'records': [], 'resources': [],
    'notes': [], 'ledgerPeople': [], 'ledgerCategories': [], 'ledgerItems': [],
    'ledgerTransactions': [], 'resourceFilter': '全部'
}


def cors_headers():
    return {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,HEAD,POST,PUT,DELETE,OPTIONS',
        'Access-Control-Allow-Headers': 'apikey,authorization,content-type,x-upsert,cache-control,range',
        'Access-Control-Expose-Headers': 'content-disposition,content-length,content-type,etag',
        'Vary': 'Origin'
    }


def main():
    objects = {}
    requests = []
    deny_signed = False
    deny_download = False

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])
        context = browser.new_context(accept_downloads=True, viewport={'width': 1440, 'height': 1000})
        page = context.new_page()
        page_errors = []
        page.on('pageerror', lambda error: page_errors.append(str(error)))

        # Keep the app self-contained; the Storage endpoint below is intercepted
        # as a cross-origin HTTPS service with explicit CORS response headers.
        def storage_route(route):
            nonlocal deny_signed, deny_download
            request = route.request
            parsed = urllib.parse.urlparse(request.url)
            path = urllib.parse.unquote(parsed.path)
            method = request.method.upper()
            requests.append({'method': method, 'path': path, 'url': request.url})
            headers = cors_headers()
            if method == 'OPTIONS':
                route.fulfill(status=204, headers=headers)
                return

            prefix = '/storage/v1/object/'
            if not path.startswith(prefix):
                route.fulfill(status=404, headers=headers, body='unknown endpoint')
                return
            tail = path[len(prefix):]
            if tail.startswith('sign/knowledge-media/'):
                object_path = tail[len('sign/knowledge-media/'):]
                if method == 'POST':
                    if object_path not in objects:
                        route.fulfill(status=400, headers=headers, body=json.dumps({'message': 'Object not found or not authorized'}))
                        return
                    body = request.post_data_json or {}
                    query = {'token': 'test-signed-token'}
                    if body.get('download'):
                        query['download'] = str(body['download']) if body['download'] is not True else ''
                    signed = '/storage/v1/object/sign/knowledge-media/' + urllib.parse.quote(object_path, safe='/') + '?' + urllib.parse.urlencode(query)
                    route.fulfill(status=200, headers={**headers, 'Content-Type': 'application/json'}, body=json.dumps({'signedURL': signed}))
                    return
                if method in ('GET', 'HEAD'):
                    if deny_signed:
                        route.fulfill(status=403, headers=headers, body='' if method == 'HEAD' else 'signed URL access denied')
                        return
                    query = urllib.parse.parse_qs(parsed.query)
                    if query.get('token', [''])[0] != 'test-signed-token' or object_path not in objects:
                        route.fulfill(status=404, headers=headers, body='' if method == 'HEAD' else 'signed object not found')
                        return
                    item = objects[object_path]
                    response_headers = {**headers, 'Content-Type': item['mime'], 'Content-Length': str(len(item['bytes']))}
                    if 'download' in query:
                        name = query['download'][0] or object_path.rsplit('/', 1)[-1]
                        response_headers['Content-Disposition'] = 'attachment; filename="' + name.replace('"', '') + '"'
                    route.fulfill(status=200, headers=response_headers, body=b'' if method == 'HEAD' else item['bytes'])
                    return

            if tail == 'knowledge-media' and method == 'DELETE':
                body = request.post_data_json or {}
                prefixes = body.get('prefixes', []) if isinstance(body, dict) else []
                deleted = []
                for object_path in prefixes:
                    if object_path.startswith(USER_ID + '/') and object_path in objects:
                        del objects[object_path]
                        deleted.append(object_path)
                route.fulfill(status=200, headers={**headers, 'Content-Type': 'application/json'}, body=json.dumps({'deleted': deleted}))
                return

            if not tail.startswith('knowledge-media/'):
                route.fulfill(status=404, headers=headers, body='unknown bucket')
                return
            object_path = tail[len('knowledge-media/'):]
            if not object_path.startswith(USER_ID + '/'):
                route.fulfill(status=403, headers=headers, body='RLS policy denied')
                return
            if method == 'POST':
                if object_path in objects:
                    route.fulfill(status=400, headers=headers, body=json.dumps({'message': 'Duplicate'}))
                    return
                body = request.post_data_buffer or b''
                mime = request.headers.get('content-type', 'application/octet-stream')
                objects[object_path] = {'bytes': bytes(body), 'mime': mime}
                route.fulfill(status=200, headers={**headers, 'Content-Type': 'application/json'}, body=json.dumps({'Key': '/knowledge-media/' + object_path, 'path': object_path}))
                return
            if method == 'GET':
                if deny_download:
                    route.fulfill(status=403, headers=headers, body='authenticated download denied')
                    return
                if object_path not in objects:
                    route.fulfill(status=404, headers=headers, body='object not found')
                    return
                item = objects[object_path]
                route.fulfill(status=200, headers={**headers, 'Content-Type': item['mime'], 'Content-Length': str(len(item['bytes']))}, body=item['bytes'])
                return
            if method == 'PUT':
                if object_path not in objects:
                    route.fulfill(status=404, headers=headers, body='object not found')
                    return
                body = request.post_data_buffer or b''
                mime = request.headers.get('content-type', objects[object_path]['mime'])
                objects[object_path] = {'bytes': bytes(body), 'mime': mime}
                route.fulfill(status=200, headers={**headers, 'Content-Type': 'application/json'}, body='{}')
                return
            route.fulfill(status=405, headers=headers, body='method not supported')

        context.route('https://storage.test/**', storage_route)
        page.set_content(HTML, wait_until='domcontentloaded')
        page.add_style_tag(content=CSS)
        page.evaluate("""initial => {
          const values = new Map([['embedded-lab-workspace-v1', JSON.stringify(initial)]]);
          Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:key=>values.has(key)?values.get(key):null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key),clear:()=>values.clear()}});
          Object.defineProperty(window,'sessionStorage',{configurable:true,value:{getItem:()=>null,setItem:()=>{},removeItem:()=>{},clear:()=>{}}});
          window.confirm = () => true;
          window.EMBEDDED_LEARNING_SUPABASE_CONFIG = {url:'https://storage.test', publishableKey:'public-test-key'};
          const uid = '11111111-1111-4111-8111-111111111111';
          const token = 'test-access-token';
          const base = 'https://storage.test';
          const headers = {'apikey':'public-test-key','Authorization':'Bearer '+token};
          const encodePath = path => String(path).split('/').map(encodeURIComponent).join('/');
          const json = async response => { const data = await response.json().catch(() => ({})); return {data,error:response.ok?null:{message:data.message||('HTTP '+response.status),statusCode:response.status}}; };
          const client = {
            auth: {
              getSession: async () => ({data:{session:{access_token:token,user:{id:uid,email:'test@example.invalid'}}},error:null}),
              onAuthStateChange: () => ({data:{subscription:{unsubscribe(){}}}})
            },
            from: () => ({select(){return this;},eq(){return this;},maybeSingle:async()=>({data:null,error:null})}),
            storage: {
              from: bucket => ({
                upload: async (path,file,options={}) => {
                  const response = await fetch(base+'/storage/v1/object/'+encodeURIComponent(bucket)+'/'+encodePath(path), {method:'POST',headers:{...headers,'Content-Type':options.contentType||file.type||'application/octet-stream','x-upsert':String(!!options.upsert),'cache-control':options.cacheControl||'3600'},body:file});
                  return json(response);
                },
                download: async path => {
                  const response = await fetch(base+'/storage/v1/object/'+encodeURIComponent(bucket)+'/'+encodePath(path), {method:'GET',headers});
                  if(!response.ok){const text=await response.text();return {data:null,error:{message:text||('HTTP '+response.status),statusCode:response.status}};}
                  return {data:await response.blob(),error:null};
                },
                createSignedUrl: async (path,expiresIn,options={}) => {
                  const response = await fetch(base+'/storage/v1/object/sign/'+encodeURIComponent(bucket)+'/'+encodePath(path), {method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({expiresIn,download:options.download})});
                  const parsed = await json(response);
                  if(parsed.error)return parsed;
                  return {data:{signedUrl:new URL(parsed.data.signedURL,base).href},error:null};
                },
                remove: async paths => {
                  const response = await fetch(base+'/storage/v1/object/'+encodeURIComponent(bucket), {method:'DELETE',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({prefixes:paths})});
                  return json(response);
                },
                update: async (path,file,options={}) => {
                  const response = await fetch(base+'/storage/v1/object/'+encodeURIComponent(bucket)+'/'+encodePath(path), {method:'PUT',headers:{...headers,'Content-Type':options.contentType||file.type},body:file});
                  return json(response);
                }
              })
            }
          };
          window.__fakeSupabaseClient = client;
          window.supabase = {createClient:() => client};
          window.__storageBase = base;
        }""", EMPTY)
        page.add_script_tag(content=SCHEMA)
        page.add_script_tag(content=ARCHIVE)
        page.add_script_tag(content=APP)
        page.add_script_tag(content=SYNC)
        page.wait_for_function("window.EmbeddedSync && window.EmbeddedSync.getStatus().user && window.EmbeddedSync.getStatus().user.id === '" + USER_ID + "'", timeout=10000)
        status = page.evaluate('window.EmbeddedSync.getStatus()')
        assert status['mode'] == 'needs-upload', status

        zip_b64 = page.evaluate("""async ({pngB64,pdfB64}) => {
          const decode = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
          const png = decode(pngB64), pdf = decode(pdfB64);
          const state = {
            version:5, profileName:'Storage SDK 集成测试', records:[], resources:[],
            notes:[{id:'sdk-restore-note',title:'Storage SDK 真实链路',category:'测试',content:
              '<p><img alt="preview.png" src="zhixing-backup-media://m000001"></p>'+ 
              '<p><a class="rich-attachment" href="zhixing-backup-media://m000002" download="sample.pdf" title="下载附件：sample.pdf">sample.pdf</a></p>'}],
            ledgerPeople:[], ledgerCategories:[], ledgerItems:[], ledgerTransactions:[], resourceFilter:'全部'
          };
          const workspace = new TextEncoder().encode(JSON.stringify({app:'zhixing-workspace',version:5,state}));
          const media = [
            {id:'m000001',path:'media/m000001.png',mimeType:'image/png',filename:'preview.png',size:png.length,sha256:await EmbeddedBackupArchive.sha256Hex(png),sourceType:'inline'},
            {id:'m000002',path:'media/m000002.pdf',mimeType:'application/pdf',filename:'sample.pdf',size:pdf.length,sha256:await EmbeddedBackupArchive.sha256Hex(pdf),sourceType:'inline'}
          ];
          const manifest = new TextEncoder().encode(JSON.stringify({
            format:'zhixing-workspace-complete-backup',formatVersion:1,
            workspace:{path:'workspace.json',size:workspace.length,sha256:await EmbeddedBackupArchive.sha256Hex(workspace)},
            media,externalAssets:[]
          }));
          const zip = EmbeddedBackupArchive.createZip([{name:'manifest.json',data:manifest},{name:'workspace.json',data:workspace},{name:'media/m000001.png',data:png},{name:'media/m000002.pdf',data:pdf}]);
          let binary=''; for(let i=0;i<zip.length;i+=0x8000)binary+=String.fromCharCode(...zip.subarray(i,Math.min(i+0x8000,zip.length)));
          return btoa(binary);
        }""", {'pngB64': base64.b64encode(PNG_BYTES).decode(), 'pdfB64': base64.b64encode(PDF_BYTES).decode()})
        zip_bytes = base64.b64decode(zip_b64)
        page.locator('.nav-item[data-page="settings"]').click()
        page.locator('#import-file').set_input_files({'name':'sdk-storage-restore.zip','mimeType':'application/zip','buffer':zip_bytes})
        page.wait_for_function("document.querySelector('#toast-root')?.innerText.includes('完整备份恢复成功')", timeout=20000)

        assert len(objects) == 2, objects
        assert sum(1 for r in requests if r['method'] == 'POST' and '/object/knowledge-media/' in r['path']) == 2, requests
        assert sum(1 for r in requests if r['method'] == 'GET' and '/object/knowledge-media/' in r['path']) == 2, requests
        assert sum(1 for r in requests if r['method'] == 'POST' and '/object/sign/knowledge-media/' in r['path']) == 4, requests
        restored = page.evaluate('window.EmbeddedLearningApp.getState()')
        content = restored['notes'][0]['content']
        references = re.findall(r'supabase-storage://knowledge-media/[^"\\s<>]+', content)
        assert len(set(references)) == 2 and len(references) == 2, content
        assert all(ref.startswith('supabase-storage://knowledge-media/' + USER_ID + '/') for ref in references), references

        # Actual rendered image request must reach the signed URL and decode.
        page.locator('.nav-item[data-page="knowledge"]').click()
        page.locator('[data-action="open-note"]').first.click()
        page.wait_for_function("document.querySelector('.knowledge-rich-content img')?.complete === true && document.querySelector('.knowledge-rich-content img')?.naturalWidth === 1", timeout=15000)
        image_state = page.locator('.knowledge-rich-content img').evaluate("img => ({src:img.src,width:img.naturalWidth,height:img.naturalHeight,reference:img.getAttribute('data-storage-ref')})")
        assert image_state['width'] == 1 and image_state['height'] == 1, image_state
        assert '/storage/v1/object/sign/knowledge-media/' in image_state['src'], image_state

        # The real attachment link must be signed with download disposition and
        # the browser must be able to fetch its exact PDF bytes.
        attachment_state = page.locator('.knowledge-rich-content a.rich-attachment').evaluate("a => ({href:a.href,name:a.getAttribute('download'),reference:a.getAttribute('data-storage-ref')})")
        assert attachment_state['name'] == 'sample.pdf', attachment_state
        assert 'download=sample.pdf' in attachment_state['href'], attachment_state
        pdf_result = page.evaluate("""async href => {
          const response = await fetch(href, {cache:'no-store'});
          return {ok:response.ok,status:response.status,type:response.headers.get('content-type'),disposition:response.headers.get('content-disposition'),bytes:Array.from(new Uint8Array(await response.arrayBuffer()))};
        }""", attachment_state['href'])
        assert pdf_result['ok'] and pdf_result['status'] == 200, pdf_result
        assert pdf_result['type'].split(';')[0] == 'application/pdf', pdf_result
        assert pdf_result['disposition'].startswith('attachment'), pdf_result
        assert bytes(pdf_result['bytes']) == PDF_BYTES, pdf_result
        assert not page_errors, page_errors

        # If authenticated read-back is denied after upload, the import must not
        # commit a broken workspace; the new object is rolled back.
        deny_download = True
        failure_page = context.new_page()
        failure_page.on('pageerror', lambda error: page_errors.append(str(error)))
        # Re-use the same page origin setup, but start with a clean local workspace.
        failure_page.set_content(HTML, wait_until='domcontentloaded')
        failure_page.add_style_tag(content=CSS)
        failure_page.evaluate("""initial => {
          const values=new Map([['embedded-lab-workspace-v1',JSON.stringify(initial)]]);
          Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:key=>values.has(key)?values.get(key):null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key),clear:()=>values.clear()}});
          Object.defineProperty(window,'sessionStorage',{configurable:true,value:{getItem:()=>null,setItem:()=>{},removeItem:()=>{},clear:()=>{}}});
          window.confirm=()=>true;
          window.EMBEDDED_LEARNING_SUPABASE_CONFIG={url:'https://storage.test',publishableKey:'public-test-key'};
          window.supabase={createClient:()=>window.__fakeSupabaseClient};
        }""", EMPTY)
        # Copy the fake SDK implementation into the isolated tab by a compact factory.
        # It shares the HTTP Storage route and session contract with the first page.
        failure_page.evaluate("""() => {
          const uid='11111111-1111-4111-8111-111111111111', token='test-access-token', base='https://storage.test';
          const headers={apikey:'public-test-key',Authorization:'Bearer '+token};
          const enc=p=>String(p).split('/').map(encodeURIComponent).join('/');
          const client={auth:{getSession:async()=>({data:{session:{access_token:token,user:{id:uid}}},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},from:()=>({select(){return this},eq(){return this},maybeSingle:async()=>({data:null,error:null})}),storage:{from:bucket=>({upload:async(path,file,opts={})=>{const r=await fetch(base+'/storage/v1/object/'+bucket+'/'+enc(path),{method:'POST',headers:{...headers,'Content-Type':opts.contentType||file.type},body:file});const data=await r.json().catch(()=>({}));return {data:{path:data.path||path},error:r.ok?null:{message:data.message||r.statusText,statusCode:r.status}}},download:async path=>{const r=await fetch(base+'/storage/v1/object/'+bucket+'/'+enc(path),{headers});if(!r.ok)return {data:null,error:{message:await r.text(),statusCode:r.status}};return {data:await r.blob(),error:null}},createSignedUrl:async(path,ttl,opts={})=>{const r=await fetch(base+'/storage/v1/object/sign/'+bucket+'/'+enc(path),{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({expiresIn:ttl,download:opts.download})});const d=await r.json().catch(()=>({}));return r.ok?{data:{signedUrl:new URL(d.signedURL,base).href},error:null}:{data:null,error:{message:d.message||r.statusText}}},remove:async paths=>{const r=await fetch(base+'/storage/v1/object/'+bucket,{method:'DELETE',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({prefixes:paths})});return {data:await r.json().catch(()=>[]),error:r.ok?null:{message:r.statusText}}}})}};
          window.supabase={createClient:()=>client};
        }""")
        failure_page.add_script_tag(content=SCHEMA)
        failure_page.add_script_tag(content=ARCHIVE)
        failure_page.add_script_tag(content=APP)
        failure_page.add_script_tag(content=SYNC)
        failure_page.wait_for_function("window.EmbeddedSync?.getStatus()?.user?.id === '" + USER_ID + "'", timeout=10000)
        failure_page.locator('.nav-item[data-page="settings"]').click()
        failure_page.locator('#import-file').set_input_files({'name':'sdk-storage-restore-fail.zip','mimeType':'application/zip','buffer':zip_bytes})
        failure_page.wait_for_function("document.querySelector('#toast-root')?.innerText.includes('备份导入失败')", timeout=20000)
        assert failure_page.evaluate('window.EmbeddedLearningApp.getState().notes.length') == 0
        assert len(objects) == 2, 'Failed import should roll back only its newly-created object(s); pre-existing success-page objects remain.'
        assert 'download denied' in failure_page.locator('#toast-root').inner_text().lower(), failure_page.locator('#toast-root').inner_text()

        # A Storage object can be readable through the authenticated SDK while
        # signed URL policy/token delivery is broken. The HEAD check must catch
        # this too, then roll back and keep the destination workspace unchanged.
        deny_download = False
        deny_signed = True
        failure_page.evaluate("document.querySelector('#toast-root').innerHTML=''")
        failure_page.locator('#import-file').set_input_files({'name':'sdk-signed-url-fail.zip','mimeType':'application/zip','buffer':zip_bytes})
        failure_page.wait_for_function("document.querySelector('#toast-root')?.innerText.includes('备份导入失败')", timeout=20000)
        assert '预览/下载链路验证失败' in failure_page.locator('#toast-root').inner_text(), failure_page.locator('#toast-root').inner_text()
        assert failure_page.evaluate('window.EmbeddedLearningApp.getState().notes.length') == 0
        assert len(objects) == 2, 'Signed URL validation failure must also roll back newly-uploaded objects.'
        assert not page_errors, page_errors
        print('PASS: actual sync-client + HTTP Storage SDK fixture; upload, authenticated read-back, signed HEAD/GET, decoded PNG, downloaded PDF bytes, rollback on denied Storage read and broken signed URL.')
        browser.close()


if __name__ == '__main__':
    main()
