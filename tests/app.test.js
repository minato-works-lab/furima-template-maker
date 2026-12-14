'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function createAppSandbox(options = {}) {
  const search = options.search || '';
  const initialStorage = new Map(Object.entries(options.storage || {}));
  const docListeners = new Map();
  const dataLayer = [];
  let copiedText = null;
  const scrollDeltas = [];
  let observerCallback = null;

  class ClassListMock {
    constructor(el) {
      this.el = el;
      this.set = new Set();
    }
    add(...names) {
      for (const n of names) {
        for (const p of String(n).split(/\s+/).filter(Boolean)) this.set.add(p);
      }
      this.el._syncClass();
    }
    remove(...names) {
      for (const n of names) this.set.delete(n);
      this.el._syncClass();
    }
    toggle(name, force) {
      if (force === undefined) {
        if (this.set.has(name)) this.set.delete(name);
        else this.set.add(name);
      } else if (force) {
        this.set.add(name);
      } else {
        this.set.delete(name);
      }
      this.el._syncClass();
    }
    contains(name) {
      return this.set.has(name);
    }
    reset(str) {
      this.set = new Set(String(str || '').split(/\s+/).filter(Boolean));
    }
  }

  class ElementMock {
    constructor(tagName, id = null) {
      this.tagName = tagName.toUpperCase();
      this.id = id;
      this.children = [];
      this.attrs = {};
      this.hidden = false;
      this.checked = false;
      this.open = false;
      this.value = '';
      this._textContent = '';
      this._className = '';
      this.classList = new ClassListMock(this);
      this.listeners = new Map();
      this.style = {};
    }
    set className(v) {
      this._className = String(v || '');
      this.classList.reset(this._className);
    }
    get className() {
      return this._className;
    }
    _syncClass() {
      this._className = Array.from(this.classList.set).join(' ');
    }
    set textContent(v) {
      this._textContent = String(v);
    }
    get textContent() {
      if (this.children.length === 0) return this._textContent;
      return this._textContent + this.children.map((c) => c.textContent).join('');
    }
    setAttribute(k, v) {
      this.attrs[k] = String(v);
      if (k === 'id') byId.set(String(v), this);
    }
    getAttribute(k) {
      return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null;
    }
    appendChild(child) {
      this.children.push(child);
      return child;
    }
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) this.children.splice(idx, 1);
      return child;
    }
    get firstChild() {
      return this.children[0] || null;
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    dispatch(type, eventObj = {}) {
      for (const fn of this.listeners.get(type) || []) {
        fn({ preventDefault() {}, target: this, ...eventObj });
      }
    }
    querySelectorAll(selector) {
      const results = [];
      const visit = (node) => {
        for (const c of node.children) {
          if (selector === '[data-field-key]' && c.getAttribute('data-field-key')) results.push(c);
          if (selector === '[data-bundle-preset]' && c.getAttribute('data-bundle-preset') !== null) results.push(c);
          visit(c);
        }
      };
      visit(this);
      return results;
    }
    select() {}
    focus() {}
    scrollIntoView() {}
  }

  const byId = new Map();
  const reg = (id, tag = 'div') => {
    const el = new ElementMock(tag, id);
    byId.set(id, el);
    return el;
  };

  const mainTabs = [
    Object.assign(reg('tab-desc', 'button'), { className: 'mode-btn tab-active' }),
    Object.assign(reg('tab-reply', 'button'), { className: 'mode-btn' }),
    Object.assign(reg('tab-trade', 'button'), { className: 'mode-btn' })
  ];
  mainTabs[0].setAttribute('data-tab', 'desc');
  mainTabs[1].setAttribute('data-tab', 'reply');
  mainTabs[2].setAttribute('data-tab', 'trade');

  [
    'panel-desc',
    'panel-reply',
    'panel-trade',
    'quick-scene-bar',
    'category-pills',
    'input-item-name',
    'condition-pills',
    'condition-chips',
    'desc-advanced',
    'advanced-summary-meta',
    'category-fields',
    'shipping-select',
    'input-extra-memo',
    'opt-save-prefs',
    'close-advanced-btn',
    'reply-tones',
    'reply-dynamic-fields',
    'trade-dynamic-fields',
    'preview-card',
    'preview-heading',
    'char-count-badge',
    'saved-restored-badge',
    'char-limit-notice',
    'manual-edit-row',
    'reapply-template-btn',
    'preview-textarea',
    'copy-btn',
    'reset-btn',
    'mobile-sticky-bar',
    'toast'
  ].forEach((id) => {
    if (!byId.has(id)) reg(id, id.includes('input') || id.includes('textarea') ? 'textarea' : 'div');
  });

  const prLink = new ElementMock('a');
  prLink.setAttribute('data-pr-item', '厚さ測定定規');
  prLink.setAttribute('data-pr-store', 'amazon');

  const faqTrigger = new ElementMock('button');
  faqTrigger.setAttribute('aria-expanded', 'false');
  faqTrigger.setAttribute('aria-controls', 'faq-panel-1');
  const faqPanel1 = reg('faq-panel-1', 'div');
  faqPanel1.hidden = true;

  const bodyEl = new ElementMock('body');

  const documentMock = {
    readyState: 'loading',
    body: bodyEl,
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => new ElementMock(tag),
    querySelectorAll: (sel) => {
      if (sel === '#main-tabs .mode-btn') return mainTabs;
      if (sel === '.faq-trigger') return [faqTrigger];
      if (sel === '#pr-section a[data-pr-item]') return [prLink];
      return [];
    },
    addEventListener: (type, fn) => {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    }
  };

  class IntersectionObserverMock {
    constructor(cb) {
      observerCallback = cb;
    }
    observe() {}
    disconnect() {}
  }

  const windowMock = {
    document: documentMock,
    URLSearchParams,
    location: { search },
    innerWidth: 375,
    scrollY: 0,
    scrollBy: (dx, dy) => {
      scrollDeltas.push({ dx, dy });
      windowMock.scrollY += dy;
    },
    dataLayer,
    navigator: {
      clipboard: {
        writeText: (txt) => {
          copiedText = txt;
          return Promise.resolve();
        }
      }
    },
    localStorage: {
      getItem: (k) => (initialStorage.has(k) ? initialStorage.get(k) : null),
      setItem: (k, v) => initialStorage.set(k, String(v)),
      removeItem: (k) => initialStorage.delete(k)
    },
    IntersectionObserver: IntersectionObserverMock,
    setTimeout: () => 1,
    clearTimeout: () => {}
  };
  windowMock.window = windowMock;
  windowMock.globalThis = windowMock;

  const templatesCode = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'templates.js'), 'utf8');
  const appCode = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'app.js'), 'utf8');
  vm.runInNewContext(templatesCode, windowMock);
  vm.runInNewContext(appCode, windowMock);

  for (const fn of docListeners.get('DOMContentLoaded') || []) fn();

  return {
    app: windowMock.MINATO_TEMPLATE_APP,
    byId,
    mainTabs,
    prLink,
    faqTrigger,
    faqPanel1,
    dataLayer,
    storage: initialStorage,
    windowMock,
    scrollDeltas,
    getCopiedText: () => copiedText,
    triggerObserver: (isIntersecting, top = 0) => {
      if (observerCallback) {
        observerCallback([{ isIntersecting, boundingClientRect: { top } }]);
      }
    }
  };
}

test('app.js: boots in safe unselected desc tab and enforces exclusive discount chips', () => {
  const sb = createAppSandbox();
  const textarea = sb.byId.get('preview-textarea');
  assert.ok(textarea.value.includes('詳細は写真をご確認ください。'));
  assert.equal(textarea.value.includes('目立った傷や汚れなし'), false);
  assert.equal(textarea.value.includes('喫煙者なし'), false);
  assert.equal(textarea.value.includes('ネコポス'), false);
  assert.ok(sb.byId.get('panel-desc').hidden === false);
  assert.ok(sb.byId.get('panel-reply').hidden === true);
  assert.equal(sb.byId.get('quick-scene-bar').hidden, true);
  assert.equal(sb.byId.get('saved-restored-badge').hidden, true);
  assert.match(sb.byId.get('char-count-badge').textContent, /^\d+ \/ 1,000文字$/);
  assert.equal(sb.byId.get('char-limit-notice').hidden, true);

  // Tapping a condition toggles ON and tapping again toggles OFF
  const condPills = sb.byId.get('condition-pills');
  condPills.children[2].dispatch('click');
  assert.ok(textarea.value.includes('目立った傷や汚れなし'));
  condPills.children[2].dispatch('click');
  assert.equal(textarea.value.includes('目立った傷や汚れなし'), false);

  const chipRow = sb.byId.get('condition-chips');
  const priceOk = chipRow.children.find((b) => b.getAttribute('data-chip') === 'price_ok');

  priceOk.dispatch('click');
  assert.ok(textarea.value.includes('お値下げのご相談'));

  // Re-fetch buttons after renderChips() rebuilt children
  const priceNg2 = chipRow.children.find((b) => b.getAttribute('data-chip') === 'price_ng');
  priceNg2.dispatch('click');
  assert.ok(textarea.value.includes('お値下げ交渉はご遠慮いただいております'));
  assert.equal(textarea.value.includes('お値下げのご相談'), false);
});

test('app.js: URL overrides (?tab=reply&shipping=post_mini&price=2500) and sanitization', () => {
  const sb = createAppSandbox({ search: '?tab=reply&shipping=post_mini&price=2500' });
  assert.equal(sb.byId.get('panel-reply').hidden, false);
  assert.equal(sb.byId.get('shipping-select').value, 'post_mini');

  // Switch reply scene to accept_discount -> verifies prefilled price + dynamic profit-calc link
  const acceptBtn = sb.byId
    .get('reply-scenes')
    .children.find((b) => b.getAttribute('data-scene') === 'accept_discount');
  acceptBtn.dispatch('click');

  assert.ok(sb.byId.get('preview-textarea').value.includes('2,500円'));
  const profitLink = sb.byId.get('profit-handoff-link');
  assert.equal(
    profitLink.getAttribute('href'),
    'https://minato-works-lab.github.io/furima-profit-calc/?price=2500'
  );
  assert.equal(profitLink.getAttribute('target'), '_blank');
  assert.equal(profitLink.getAttribute('rel'), 'noopener noreferrer');

  // Invalid query parameters fallback cleanly
  const bad = sb.app.loadUrlOverrides.call ? createAppSandbox({ search: '?tab=evil&shipping=custom&price=999999999' }) : null;
  assert.equal(bad.byId.get('panel-desc').hidden, false);
  assert.equal(bad.byId.get('shipping-select').value, 'undecided');
});

test('app.js: manual edit tracking, reapply template, copy dataLayer event, PR click, and opt-in localStorage', () => {
  const sb = createAppSandbox();
  const textarea = sb.byId.get('preview-textarea');
  const manualRow = sb.byId.get('manual-edit-row');

  assert.equal(manualRow.hidden, true);
  textarea.value = 'カスタム編集した文面です';
  textarea.dispatch('input');
  assert.equal(manualRow.hidden, false);

  sb.byId.get('copy-btn').dispatch('click');
  assert.equal(sb.getCopiedText(), 'カスタム編集した文面です');
  assert.equal(sb.dataLayer.length, 1);
  assert.equal(sb.dataLayer[0].event, 'template_copy');
  assert.equal(sb.dataLayer[0].tab_name, 'desc');

  sb.byId.get('reapply-template-btn').dispatch('click');
  assert.equal(manualRow.hidden, true);
  assert.ok(textarea.value.includes('■ 商品情報'));

  sb.prLink.dispatch('click');
  assert.equal(sb.dataLayer[1].event, 'outbound_pr_click');
  assert.equal(sb.dataLayer[1].item_name, '厚さ測定定規');
  assert.equal(sb.dataLayer[1].store, 'amazon');

  // Verify strict allowlist persistence: select unsafe fields + safe chips, enable save, verify stored payload and reload behavior
  assert.equal(sb.storage.size, 0);
  sb.byId.get('condition-pills').children[2].dispatch('click'); // itemCondition -> must NOT persist
  const shipSelect = sb.byId.get('shipping-select');
  shipSelect.value = 'nekopos';
  shipSelect.dispatch('change'); // shippingId -> must NOT persist
  sb.byId.get('condition-chips').children.find((b) => b.getAttribute('data-chip') === 'no_smoke').dispatch('click');
  sb.byId.get('condition-chips').children.find((b) => b.getAttribute('data-chip') === 'ship_24h').dispatch('click'); // unsafe chip -> must NOT persist

  const saveToggle = sb.byId.get('opt-save-prefs');
  saveToggle.checked = true;
  saveToggle.dispatch('change');
  assert.ok(sb.storage.has(sb.app.STORAGE_KEY));

  const savedJson = JSON.parse(sb.storage.get(sb.app.STORAGE_KEY));
  assert.equal(savedJson.itemCondition, undefined);
  assert.equal(savedJson.shippingId, undefined);
  assert.deepEqual(savedJson.chips, ['no_smoke']);

  // Reload from saved storage (even if tainted with disallowed keys) -> condition/shipping stay unselected + badge visible
  const reloaded = createAppSandbox({
    storage: {
      [sb.app.STORAGE_KEY]: JSON.stringify({
        categoryId: 'gadget',
        itemCondition: '新品、未使用',
        shippingId: 'nekopos',
        chips: ['no_smoke', 'instant_buy', 'ship_24h', 'price_ok']
      })
    }
  });
  const rText = reloaded.byId.get('preview-textarea').value;
  assert.equal(reloaded.byId.get('saved-restored-badge').hidden, false);
  assert.ok(rText.includes('喫煙者なし'));
  assert.ok(rText.includes('即購入OK'));
  assert.equal(rText.includes('新品、未使用'), false);
  assert.equal(rText.includes('ネコポス'), false);
  assert.equal(rText.includes('24時間以内'), false);
  assert.equal(reloaded.byId.get('shipping-select').value, '');

  saveToggle.checked = false;
  saveToggle.dispatch('change');
  assert.equal(sb.storage.has(sb.app.STORAGE_KEY), false);
});

test('app.js: sticky bar toggles on IntersectionObserver with selection summary & FAQ toggles cleanly', () => {
  const sb = createAppSandbox();
  const bar = sb.byId.get('mobile-sticky-bar');
  assert.equal(bar.classList.contains('is-hidden'), true);

  sb.byId.get('condition-pills').children[2].dispatch('click');
  const shipSelect = sb.byId.get('shipping-select');
  shipSelect.value = 'nekopos';
  shipSelect.dispatch('change');

  sb.triggerObserver(true, 0);
  assert.equal(bar.classList.contains('is-hidden'), true);
  assert.equal(bar.getAttribute('aria-hidden'), 'true');

  sb.triggerObserver(false, -300);
  assert.equal(bar.classList.contains('is-hidden'), false);
  assert.equal(bar.getAttribute('aria-hidden'), 'false');
  assert.ok(bar.textContent.includes('目立つ傷なし・ネコポス'));
  assert.equal(bar.textContent.includes('洋服'), false, 'sticky summary should omit category');
  assert.equal(bar.textContent.includes('・傷なし'), false);
  assert.ok(bar.textContent.includes('/ 1,000文字'));
  assert.ok(bar.textContent.includes('文章 ↑'));

  sb.faqTrigger.dispatch('click');
  assert.equal(sb.faqTrigger.getAttribute('aria-expanded'), 'true');
  assert.equal(sb.faqPanel1.hidden, false);
});

test('app.js: honest defaults, thanks_comment default, 1,000-char over-limit copy button, undo reset, and bundle preset chips', () => {
  const sb = createAppSandbox();
  const textarea = sb.byId.get('preview-textarea');
  const badge = sb.byId.get('char-count-badge');
  const notice = sb.byId.get('char-limit-notice');
  const copyBtn = sb.byId.get('copy-btn');

  // At 950 chars: no warning and normal copy label
  textarea.value = 'あ'.repeat(950);
  textarea.dispatch('input');
  assert.equal(notice.hidden, true);
  assert.equal(badge.classList.contains('is-over'), false);
  assert.equal(copyBtn.textContent, 'ワンタップでコピー');
  assert.equal(copyBtn.classList.contains('is-over'), false);

  // At 1,020 chars (> 1,000): quiet notice AND copy button wording changes cleanly
  textarea.value = 'あ'.repeat(1020);
  textarea.dispatch('input');
  assert.equal(notice.hidden, false);
  assert.ok(notice.textContent.includes('20 文字超えています'));
  assert.equal(badge.classList.contains('is-over'), true);
  assert.ok(badge.textContent.includes('上限超過'));
  assert.equal(copyBtn.textContent, '上限超過のままコピー');
  assert.equal(copyBtn.classList.contains('is-over'), true);

  sb.triggerObserver(false, -200);
  assert.ok(sb.byId.get('mobile-sticky-bar').textContent.includes('超過コピー'));

  // Reset + Undo restores previous condition
  sb.byId.get('reapply-template-btn').dispatch('click');
  sb.byId.get('condition-pills').children[2].dispatch('click');
  assert.ok(textarea.value.includes('目立った傷や汚れなし'));
  sb.byId.get('reset-btn').dispatch('click');
  assert.equal(textarea.value.includes('目立った傷や汚れなし'), false);
  const undoBtn = sb.byId.get('toast').children.find((c) => c.className === 'toast-undo-btn');
  assert.ok(undoBtn);
  undoBtn.dispatch('click');
  assert.ok(textarea.value.includes('目立った傷や汚れなし'));

  // Switch to reply tab -> defaults to safe thanks_comment above preview
  sb.mainTabs[1].dispatch('click');
  assert.equal(sb.byId.get('quick-scene-bar').hidden, false);
  assert.equal(textarea.value, 'コメントありがとうございます。\nご検討いただけますと幸いです。');
  assert.match(badge.textContent, /^現在 \d+ 文字$/);
  assert.equal(notice.hidden, true);

  const acceptBtn = sb.byId
    .get('reply-scenes')
    .children.find((b) => b.getAttribute('data-scene') === 'accept_discount');
  acceptBtn.dispatch('click');
  assert.ok(textarea.value.includes('これから価格を変更いたします'));
  assert.equal(textarea.value.includes('1,800'), false);
  assert.equal(sb.byId.get('profit-handoff-link').getAttribute('href'), 'https://minato-works-lab.github.io/furima-profit-calc/');

  // Switch to bundle_discount -> preset chip updates state & preview
  const bundleBtn = sb.byId
    .get('reply-scenes')
    .children.find((b) => b.getAttribute('data-scene') === 'bundle_discount');
  bundleBtn.dispatch('click');
  assert.ok(textarea.value.includes('浮いた送料分をお値引き'));

  const presets = sb.byId.get('reply-dynamic-fields').querySelectorAll('[data-bundle-preset]');
  assert.equal(presets.length, 5);
  const preset300 = presets.find((b) => b.getAttribute('data-bundle-preset') === '300');
  preset300.dispatch('click');
  assert.ok(textarea.value.includes('300円お値引き'));

  // Switch to trade tab -> defaults safely without day promise; tapping ETA toggles ON/OFF
  sb.mainTabs[2].dispatch('click');
  assert.equal(
    textarea.value,
    'このたびはご購入いただき、ありがとうございます。\n発送の準備を進めてまいります。\nお取引終了まで、どうぞよろしくお願いいたします。'
  );
  assert.equal(textarea.value.includes('1〜2日以内'), false);
  const etaPills = sb.byId.get('trade-dynamic-fields').children[0].children[1].children;
  etaPills[0].dispatch('click'); // 本日中 ON
  assert.ok(textarea.value.includes('発送は本日中を予定しております'));
  sb.byId.get('trade-dynamic-fields').children[0].children[1].children[0].dispatch('click'); // toggle OFF
  assert.equal(textarea.value.includes('本日中'), false);
});

test('app.js: mobile autoResizeTextarea compensates scroll position when preview grows off-screen', () => {
  const sb = createAppSandbox();
  const textarea = sb.byId.get('preview-textarea');
  const previewCard = sb.byId.get('preview-card');

  let currentHeight = 260;
  textarea.style = {};
  Object.defineProperty(textarea, 'offsetHeight', {
    configurable: true,
    get: () => {
      if (textarea.style.height && textarea.style.height.endsWith('px')) {
        currentHeight = parseInt(textarea.style.height, 10);
      }
      return currentHeight;
    }
  });
  Object.defineProperty(textarea, 'scrollHeight', {
    configurable: true,
    get: () => (textarea.value.includes('目立った傷や汚れなし') ? 320 : 256)
  });
  previewCard.getBoundingClientRect = () => ({ top: -180 });
  sb.windowMock.scrollY = 400;

  // Clicking condition increases height from 260 to 324 (+64) -> triggers scrollBy(0, +64)
  sb.byId.get('condition-pills').children[2].dispatch('click');
  assert.equal(sb.scrollDeltas.length, 1);
  assert.equal(sb.scrollDeltas[0].dy, 64);
});

test('app.js: isolates per-category fields on switch, restores when returning, and persists categoryId', () => {
  const sb = createAppSandbox();
  const textarea = sb.byId.get('preview-textarea');
  const getCatBtn = (id) => sb.byId.get('category-pills').children.find((b) => b.getAttribute('data-category') === id);

  // Under fashion: enter brand & size
  const brandFashion = sb.byId.get('cat-field-brand');
  const sizeFashion = sb.byId.get('cat-field-size');
  brandFashion.value = 'UNIQLO';
  brandFashion.dispatch('input');
  sizeFashion.value = 'Mサイズ';
  sizeFashion.dispatch('input');
  assert.ok(textarea.value.includes('・ブランド名：UNIQLO'));
  assert.ok(textarea.value.includes('・サイズ（表記・平置き目安）：Mサイズ'));

  // Switch to gadget: fashion inputs must NOT appear
  getCatBtn('gadget').dispatch('click');
  assert.equal(textarea.value.includes('UNIQLO'), false);
  assert.equal(textarea.value.includes('Mサイズ'), false);
  assert.equal(sb.byId.get('advanced-summary-meta').textContent, '家電・配送未選択');

  // Switch to cosme_goods (shares 'brand' key): fashion brand must NOT leak into cosme_goods
  getCatBtn('cosme_goods').dispatch('click');
  assert.equal(sb.byId.get('cat-field-brand').value, '');
  assert.equal(textarea.value.includes('UNIQLO'), false);

  // Switch back to fashion: previously entered UNIQLO & Mサイズ restore cleanly
  getCatBtn('fashion').dispatch('click');
  assert.equal(sb.byId.get('cat-field-brand').value, 'UNIQLO');
  assert.equal(sb.byId.get('cat-field-size').value, 'Mサイズ');
  assert.ok(textarea.value.includes('・ブランド名：UNIQLO'));
  assert.ok(textarea.value.includes('・サイズ（表記・平置き目安）：Mサイズ'));

  // CategoryId persists when savePrefs is enabled (even while shipping stays unselected)
  getCatBtn('gadget').dispatch('click');
  const saveToggle = sb.byId.get('opt-save-prefs');
  saveToggle.checked = true;
  saveToggle.dispatch('change');
  const saved = JSON.parse(sb.storage.get(sb.app.STORAGE_KEY));
  assert.equal(saved.categoryId, 'gadget');
});
