#!/usr/bin/env python3
"""Chromium regression for mixed inline font sizes while changing paragraph styles."""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
APP = (ROOT / 'app.js').read_text(encoding='utf-8')
CSS = (ROOT / 'styles.css').read_text(encoding='utf-8')

san_start = APP.index('function sanitizeKnowledgeHtml(')
san_end = APP.index('\nfunction knowledgeEditorHtml', san_start)
SANITIZER = APP[san_start:san_end]
fmt_start = APP.index('function richApplyBlockFormat(')
fmt_end = APP.index('\nasync function resolveRichStorageReferences', fmt_start)
FORMATTER = APP[fmt_start:fmt_end]

RANGE_HELPERS = r'''
let richEditorSavedRange = null;
function richActiveSelectionRange(editor) {
  const selection = window.getSelection();
  if (selection && selection.rangeCount && editor.contains(selection.anchorNode) && editor.contains(selection.focusNode)) {
    return selection.getRangeAt(0);
  }
  const saved = editor._richSavedRange || richEditorSavedRange;
  return saved && saved.commonAncestorContainer && editor.contains(saved.commonAncestorContainer) ? saved : null;
}
'''

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={"width": 1280, "height": 900})
    page.set_content(f'''<!doctype html><html><head><style>{CSS}</style></head><body>
      <div id="editor" class="rich-editor-surface" contenteditable="true"><p id="paragraph">one two three four five six</p></div>
    </body></html>''')
    page.add_script_tag(content=SANITIZER + '\n' + RANGE_HELPERS + '\n' + FORMATTER + '''
      window.applyBlockFormat = richApplyBlockFormat;
      window.sanitizeNote = sanitizeKnowledgeHtml;
    ''')

    for heading in ['H1', 'H2', 'H3', 'H4', 'P']:
        result = page.evaluate('''heading => {
          const editor = document.querySelector('#editor');
          editor.innerHTML = '<p id="paragraph">one two three four five six</p>';
          const wanted = [
            ['one', '2'], ['two', '3'], ['three', '4'],
            ['four', '5'], ['five', '6'], ['six', '7']
          ];
          for (const [word, size] of wanted) {
            const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
            let text = null;
            while ((text = walker.nextNode())) if (text.nodeValue.includes(word)) break;
            if (!text) throw new Error('missing word ' + word);
            const offset = text.nodeValue.indexOf(word);
            const range = document.createRange();
            range.setStart(text, offset);
            range.setEnd(text, offset + word.length);
            const selection = window.getSelection();
            selection.removeAllRanges(); selection.addRange(range);
            document.execCommand('styleWithCSS', false, true);
            document.execCommand('fontSize', false, size);
            document.execCommand('styleWithCSS', false, false);
          }
          const paragraph = editor.querySelector('#paragraph');
          const whole = document.createRange(); whole.selectNodeContents(paragraph);
          const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(whole);
          if (!window.applyBlockFormat(editor, heading)) throw new Error('block format was not applied');
          const headingTag = editor.firstElementChild.tagName;
          const rawBeforeSave = editor.innerHTML;
          const saved = window.sanitizeNote(rawBeforeSave);
          editor.innerHTML = saved;
          const readSizes = () => {
            const output = [];
            const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
            let text;
            while ((text = walker.nextNode())) {
              const value = text.nodeValue.trim();
              if (!value) continue;
              const match = value.match(/one|two|three|four|five|six/);
              if (match) output.push([match[0], Math.round(parseFloat(getComputedStyle(text.parentElement).fontSize) * 100) / 100]);
            }
            return output;
          };
          const firstPass = readSizes();
          editor.innerHTML = window.sanitizeNote(editor.innerHTML);
          const secondPass = readSizes();
          return { heading, headingTag, rawBeforeSave, saved, firstPass, secondPass };
        }''', heading)
        assert result['headingTag'] == heading, (heading, result['headingTag'], result['rawBeforeSave'])
        expected = [['one', 13], ['two', 16], ['three', 18], ['four', 24], ['five', 32], ['six', 48]]
        assert result['firstPass'] == expected, (heading, result['firstPass'], result['saved'])
        assert result['secondPass'] == expected, (heading, result['secondPass'], result['saved'])

    print('PASS: Chromium preserved all six distinct font sizes across H1/H2/H3/H4/paragraph changes and two sanitization passes.')
    browser.close()
