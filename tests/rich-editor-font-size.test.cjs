const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const app = require('./helpers/runtime-source.cjs').readApplicationSource();
const sanitizerStart = app.indexOf('function sanitizeKnowledgeHtml(');
const sanitizerEnd = app.indexOf('\nfunction knowledgeEditorHtml', sanitizerStart);
assert.notEqual(sanitizerStart, -1, 'rich HTML sanitizer must exist');
assert.notEqual(sanitizerEnd, -1, 'rich HTML sanitizer boundary must exist');
const sanitizer = app.slice(sanitizerStart, sanitizerEnd);

const fontSizeStart = app.indexOf('function richFontSizeOptionFromPixels(');
const fontSizeEnd = app.indexOf('function richActiveSelectionRange', fontSizeStart);
assert.notEqual(fontSizeStart, -1, 'font size pixel mapper must exist');
assert.notEqual(fontSizeEnd, -1, 'font size pixel mapper boundary must exist');
const pixelMapperSource = app.slice(fontSizeStart, fontSizeEnd);
const mapFontSize = new Function(`${pixelMapperSource}; return richFontSizeOptionFromPixels;`)();

const readerStart = app.indexOf('function richReadFontSize(');
const readerEnd = app.indexOf('\nfunction richReadFontName', readerStart);
const readerSource = app.slice(readerStart, readerEnd);

const rendererStart = app.indexOf('function renderRichNoteEditor(');
const rendererEnd = app.indexOf('\nfunction ', rendererStart + 1);
assert.notEqual(rendererStart, -1);
assert.notEqual(rendererEnd, -1);
const renderer = app.slice(rendererStart, rendererEnd);

test('legacy FONT sizes are converted using Chromium’s actual CSS pixel sizes', () => {
  const match = sanitizer.match(/\{\s*'1':'10px','2':'13px','3':'16px','4':'18px','5':'24px','6':'32px','7':'48px'\s*\}/);
  assert.ok(match, 'FONT size mapping must be 1=10, 2=13, 3=16, 4=18, 5=24, 6=32, 7=48px');
});

test('font size option reader maps all six menu sizes back to the same option', () => {
  const cases = [[13, '2'], [16, '3'], [18, '4'], [24, '5'], [32, '6'], [48, '7']];
  for (const [pixels, expected] of cases) assert.equal(mapFontSize(`${pixels}px`), expected, `${pixels}px must map to option ${expected}`);
  assert.equal(mapFontSize('15px'), '3', 'the editor base size remains the standard size');
});

test('font size state is read from computed CSS instead of lossy queryCommandValue', () => {
  assert.match(readerSource, /richFontSizeBasePixels\(textNode,editor\)/);
  assert.match(app, /function richFontSizeBasePixels\(node,editor\)/);
  assert.doesNotMatch(readerSource, /richReadCommandValue\(['"]fontSize['"]\)/);
  assert.match(readerSource, /values\.size>1\)return ''/);
  assert.match(readerSource, /range\.intersectsNode\(textNode\)/);
});

test('mixed-size selection is represented as mixed rather than borrowing its first character size', () => {
  assert.match(readerSource, /if\(values\.size>1\)return ''/);
  assert.match(app, /select\.classList\.toggle\('is-mixed',!option\)/);
});

test('previously saved V20.19 font-size spans are upgraded once and marked idempotently', () => {
  for (const [oldSize, newSize] of [['12px','13px'],['14px','16px'],['16px','18px'],['18px','24px'],['24px','32px'],['32px','48px']]) {
    assert.ok(sanitizer.includes(`'${oldSize}':'${newSize}'`), `${oldSize} should migrate to ${newSize}`);
  }
  assert.match(sanitizer, /!child\.classList\.contains\('rich-font-size-fixed'\)/);
  assert.match(sanitizer, /child\.classList\.add\('rich-font-size-fixed'\)/);
  assert.match(sanitizer, /'rich-font-size-fixed'/);
});

test('font picker options now offer visibly distinct Chinese and Latin font families', () => {
  for (const family of ['Arial','Microsoft YaHei','SimHei','SimSun','KaiTi','FangSong','LiSu','YouYuan','Georgia','Consolas']) {
    assert.ok(renderer.includes(`value="${family}"`), `font picker must include ${family}`);
  }
  for (const key of ['simhei','fangsong','lisu','youyuan']) assert.ok(sanitizer.includes(`${key}:`), `${key} family must survive sanitization`);
  assert.match(sanitizer, /STKaiti/);
  assert.match(sanitizer, /STFangsong/);
  assert.match(sanitizer, /STLiti/);
  assert.match(sanitizer, /STYuanti/);
});

test('font-family state is derived from the selected text computed style before browser command state', () => {
  const start = app.indexOf('function richReadFontName(');
  const end = app.indexOf('\nfunction richReadColor', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const source = app.slice(start, end);
  assert.match(source, /richComputed\(node\)\?\.fontFamily/);
  assert.match(source, /richFontFamilyOptionFromValue\(computedFamily,options\)/);
  assert.match(source, /values\.size>1\)return ''/);
  assert.match(source, /values\.add\(option\|\|'__unknown__'\)/);
  assert.match(source, /richReadCommandValue\('fontName'\)/);
});

test('Chinese font fallbacks do not collapse the main styles into the same generic family', () => {
  assert.match(sanitizer, /simhei:'SimHei, "WenQuanYi Zen Hei", "Noto Sans CJK JP", sans-serif'/);
  assert.match(sanitizer, /yahei:'"Microsoft YaHei", "Noto Sans CJK SC", sans-serif'/);
  assert.match(sanitizer, /kaiti:'KaiTi, STKaiti, "AR PL KaitiM GB", cursive'/);
  assert.match(sanitizer, /fangsong:'FangSong, STFangsong, "AR PL SungtiL GB", serif'/);
  assert.match(sanitizer, /lisu:'LiSu, STLiti, "AR PL Mingti2L Big5", fantasy'/);
  assert.match(sanitizer, /youyuan:'YouYuan, STYuanti, "Noto Sans CJK HK", sans-serif'/);
  assert.match(sanitizer, /ar pl kaiti/);
  assert.match(sanitizer, /ar pl sungti/);
  assert.match(sanitizer, /ar pl mingti/);
});

test('font menu previews font families and shows the exact pixel size for every option', () => {
  for (const family of ['Arial','Microsoft YaHei','SimHei','SimSun','KaiTi','FangSong','LiSu','YouYuan','Georgia','Consolas']) {
    assert.ok(renderer.includes(`value="${family}"`), `font picker must include ${family}`);
  }
  for (const px of [13,16,18,24,32,48]) assert.ok(renderer.includes(`${px}px`), `font size picker must label ${px}px`);
  assert.match(renderer, /<option value="2">小号 · 13px<\/option>/);
  assert.match(renderer, /<option value="7">超大 · 48px<\/option>/);
  assert.match(renderer, /style='font-family:SimHei,/);
  assert.match(renderer, /style='font-family:FangSong,/);
});

test('font selector itself previews the selected family after toolbar state synchronization', () => {
  const start = app.indexOf('function richSetSelectState(');
  const end = app.indexOf('\nfunction syncRichEditorToolbar', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const source = app.slice(start, end);
  assert.match(source, /select\.dataset\.richSelect==='fontName'/);
  assert.match(source, /select\.style\.fontFamily=option\?/);
});
