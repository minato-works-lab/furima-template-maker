(function (global) {
  'use strict';

  const DATA = global.MINATO_TEMPLATE_DATA;
  const STORAGE_KEY = 'minato_template_maker_v1';

  const VALID_CATEGORY_IDS = DATA ? new Set(DATA.CATEGORIES.map((c) => c.id)) : new Set();
  const VALID_SHIPPING_IDS = DATA ? new Set(DATA.SHIPPING_METHODS.map((s) => s.id)) : new Set();
  const VALID_TONE_IDS = DATA ? new Set(DATA.REPLY_TONES.map((t) => t.id)) : new Set();
  const VALID_CHIP_IDS = DATA ? new Set(DATA.CONDITION_CHIPS.map((c) => c.id)) : new Set();
  const CHIP_MAP = DATA ? new Map(DATA.CONDITION_CHIPS.map((c) => [c.id, c])) : new Map();
  const CATEGORY_MAP = DATA ? new Map(DATA.CATEGORIES.map((c) => [c.id, c])) : new Map();
  const REPLY_SCENE_MAP = DATA ? new Map(DATA.REPLY_SCENES.map((s) => [s.id, s])) : new Map();
  const SELLER_SCENE_MAP = DATA ? new Map(DATA.SELLER_SCENES.map((s) => [s.id, s])) : new Map();
  const BUYER_SCENE_MAP = DATA ? new Map(DATA.BUYER_SCENES.map((s) => [s.id, s])) : new Map();

  function createEl(tag, options) {
    const el = document.createElement(tag);
    if (!options) return el;
    if (options.className) el.className = options.className;
    if (options.text !== undefined) el.textContent = String(options.text);
    if (options.attrs) {
      for (const [k, v] of Object.entries(options.attrs)) {
        if (v !== undefined && v !== null) {
          el.setAttribute(k, String(v));
        }
      }
    }
    return el;
  }

  function clearEl(el) {
    if (!el) return;
    while (el.firstChild) {
      el.removeChild(el.firstChild);
    }
  }

  function normalizeDigits(raw) {
    return String(raw == null ? '' : raw)
      .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
      .replace(/[,，、\s]/g, '')
      .trim();
  }

  function parsePositiveInt(raw, min, max) {
    const cleaned = normalizeDigits(raw);
    if (!cleaned || !/^\d+$/.test(cleaned)) return null;
    const n = Number(cleaned);
    if (!Number.isSafeInteger(n) || n < min || n > max) return null;
    return n;
  }

  function formatWithCommas(raw) {
    const cleaned = normalizeDigits(raw);
    if (!cleaned || !/^\d+$/.test(cleaned)) return String(raw == null ? '' : raw).trim();
    return Number(cleaned).toLocaleString('ja-JP');
  }

  function defaultChips() {
    if (!DATA) return [];
    return DATA.CONDITION_CHIPS.filter((c) => c.defaultOn).map((c) => c.id);
  }

  function createDefaultState() {
    return {
      activeTab: 'desc',
      categoryId: 'fashion',
      itemName: '',
      itemCondition: '目立った傷や汚れなし',
      chips: defaultChips(),
      categoryFields: {},
      shippingId: 'nekopos',
      extraMemo: '',
      replyTone: 'polite',
      replyScene: 'decline_discount',
      declineReason: 'just_listed',
      acceptPrice: '',
      counterPrice: '',
      bundleAmount: '',
      questionAnswer: '',
      tradeRole: 'seller',
      sellerScene: 'seller_thanks',
      buyerScene: 'buyer_greeting',
      tradeEta: '1〜2日以内',
      sellerReviewStyle: 'polite',
      buyerPaymentType: 'paid',
      buyerReviewStyle: 'packing',
      isManualEdited: false,
      savePrefs: false
    };
  }

  function safeStorageGet(key) {
    try {
      return global.localStorage ? global.localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  }

  function safeStorageSet(key, val) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(key, val);
      }
    } catch {
      // Ignore quota / privacy mode errors
    }
  }

  function safeStorageRemove(key) {
    try {
      if (global.localStorage) {
        global.localStorage.removeItem(key);
      }
    } catch {
      // Ignore storage errors
    }
  }

  function loadSavedPrefs() {
    const raw = safeStorageGet(STORAGE_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      const out = {};
      if (VALID_CATEGORY_IDS.has(parsed.categoryId)) out.categoryId = parsed.categoryId;
      if (DATA && DATA.ITEM_CONDITIONS.includes(parsed.itemCondition)) out.itemCondition = parsed.itemCondition;
      if (Array.isArray(parsed.chips)) {
        out.chips = parsed.chips.filter((id) => VALID_CHIP_IDS.has(id));
      }
      if (VALID_SHIPPING_IDS.has(parsed.shippingId)) out.shippingId = parsed.shippingId;
      if (VALID_TONE_IDS.has(parsed.replyTone)) out.replyTone = parsed.replyTone;
      if (parsed.tradeRole === 'seller' || parsed.tradeRole === 'buyer') out.tradeRole = parsed.tradeRole;
      out.savePrefs = true;
      return out;
    } catch {
      return null;
    }
  }

  function loadUrlOverrides() {
    try {
      const search = global.location && typeof global.location.search === 'string'
        ? global.location.search
        : '';
      if (!search) return {};
      const params = new URLSearchParams(search);
      const out = {};

      const tabParam = params.get('tab');
      if (tabParam && DATA && DATA.TABS.includes(tabParam)) {
        out.activeTab = tabParam;
      }

      const shipParam = params.get('shipping');
      if (shipParam) {
        if (VALID_SHIPPING_IDS.has(shipParam)) {
          out.shippingId = shipParam;
        } else if (shipParam === 'custom') {
          out.shippingId = 'undecided';
        }
      }

      if (params.has('price') && DATA) {
        const p = parsePositiveInt(params.get('price'), DATA.MIN_PRICE, DATA.MAX_PRICE);
        if (p !== null) {
          out.acceptPrice = p.toLocaleString('ja-JP');
          out.counterPrice = p.toLocaleString('ja-JP');
        }
      }

      return out;
    } catch {
      return {};
    }
  }

  function buildProfitHandoffUrl(rawPrice) {
    const base = 'https://minato-works-lab.github.io/furima-profit-calc/';
    if (!DATA) return base;
    const parsed = parsePositiveInt(rawPrice, DATA.MIN_PRICE, DATA.MAX_PRICE);
    if (parsed !== null) {
      return `${base}?price=${parsed}`;
    }
    return base;
  }

  function bindFocusSelectAll(inputEl, formatNumericOnBlur) {
    if (!inputEl) return;
    let skipMouseUp = false;

    inputEl.addEventListener('focus', () => {
      if (formatNumericOnBlur) {
        const plain = normalizeDigits(inputEl.value);
        if (/^\d+$/.test(plain)) {
          inputEl.value = plain;
        }
      }
      skipMouseUp = true;
      global.setTimeout(() => {
        try {
          inputEl.select();
        } catch {
          // Ignore environments without select()
        }
      }, 0);
    });

    inputEl.addEventListener('mouseup', (e) => {
      if (skipMouseUp) {
        e.preventDefault();
        skipMouseUp = false;
      }
    });

    if (formatNumericOnBlur) {
      inputEl.addEventListener('blur', () => {
        const formatted = formatWithCommas(inputEl.value);
        if (inputEl.value !== formatted) {
          inputEl.value = formatted;
        }
      });
    }
  }

  function pushDataLayer(payload) {
    if (!Array.isArray(global.dataLayer)) {
      global.dataLayer = [];
    }
    global.dataLayer.push(payload);
  }

  function initApp() {
    if (!DATA || typeof document === 'undefined') return null;

    const elMainTabs = Array.from(document.querySelectorAll('#main-tabs .mode-btn'));
    const elPanels = {
      desc: document.getElementById('panel-desc'),
      reply: document.getElementById('panel-reply'),
      trade: document.getElementById('panel-trade')
    };

    const elCategoryPills = document.getElementById('category-pills');
    const elItemName = document.getElementById('input-item-name');
    const elConditionPills = document.getElementById('condition-pills');
    const elConditionChips = document.getElementById('condition-chips');
    const elDescAdvanced = document.getElementById('desc-advanced');
    const elAdvancedSummaryMeta = document.getElementById('advanced-summary-meta');
    const elCategoryFields = document.getElementById('category-fields');
    const elShippingSelect = document.getElementById('shipping-select');
    const elExtraMemo = document.getElementById('input-extra-memo');
    const elSavePrefs = document.getElementById('opt-save-prefs');
    const elCloseAdvancedBtn = document.getElementById('close-advanced-btn');

    const elReplyTones = document.getElementById('reply-tones');
    const elReplyScenes = document.getElementById('reply-scenes');
    const elReplyDynamicFields = document.getElementById('reply-dynamic-fields');

    const elTradeRoles = document.getElementById('trade-roles');
    const elTradeScenes = document.getElementById('trade-scenes');
    const elTradeDynamicFields = document.getElementById('trade-dynamic-fields');

    const elPreviewCard = document.getElementById('preview-card');
    const elPreviewHeading = document.getElementById('preview-heading');
    const elCharCountBadge = document.getElementById('char-count-badge');
    const elCharLimitNotice = document.getElementById('char-limit-notice');
    const elManualEditRow = document.getElementById('manual-edit-row');
    const elReapplyTemplateBtn = document.getElementById('reapply-template-btn');
    const elPreviewTextarea = document.getElementById('preview-textarea');
    const elCopyBtn = document.getElementById('copy-btn');
    const elResetBtn = document.getElementById('reset-btn');
    const elMobileStickyBar = document.getElementById('mobile-sticky-bar');
    const elToast = document.getElementById('toast');
    const elFaqTriggers = Array.from(document.querySelectorAll('.faq-trigger'));

    if (!elPreviewTextarea || !elCategoryPills) return null;

    const state = createDefaultState();
    const saved = loadSavedPrefs();
    if (saved) Object.assign(state, saved);
    const urlOverrides = loadUrlOverrides();
    Object.assign(state, urlOverrides);

    let toastTimer = null;
    let previewVisible = true;
    let previewAboveViewport = false;
    let previewObserver = null;

    function persistPrefsIfEnabled() {
      if (!state.savePrefs) {
        safeStorageRemove(STORAGE_KEY);
        return;
      }
      safeStorageSet(
        STORAGE_KEY,
        JSON.stringify({
          categoryId: state.categoryId,
          itemCondition: state.itemCondition,
          chips: state.chips,
          shippingId: state.shippingId,
          replyTone: state.replyTone,
          tradeRole: state.tradeRole
        })
      );
    }

    function showToast(msg) {
      if (!elToast) return;
      elToast.textContent = msg;
      elToast.classList.add('is-visible');
      if (toastTimer) global.clearTimeout(toastTimer);
      toastTimer = global.setTimeout(() => {
        elToast.classList.remove('is-visible');
      }, 2200);
    }

    function getActiveSceneMeta() {
      if (state.activeTab === 'desc') {
        const cat = CATEGORY_MAP.get(state.categoryId) || DATA.CATEGORIES[0];
        const shortCat = cat.label.split('・')[0];
        return { sceneId: `desc_${cat.id}`, label: `出品文（${shortCat}）`, tone: 'standard' };
      }
      if (state.activeTab === 'reply') {
        const sc = REPLY_SCENE_MAP.get(state.replyScene) || DATA.REPLY_SCENES[0];
        return { sceneId: sc.id, label: sc.label, tone: state.replyTone };
      }
      const list = state.tradeRole === 'buyer' ? BUYER_SCENE_MAP : SELLER_SCENE_MAP;
      const key = state.tradeRole === 'buyer' ? state.buyerScene : state.sellerScene;
      const sc = list.get(key) || (state.tradeRole === 'buyer' ? DATA.BUYER_SCENES[0] : DATA.SELLER_SCENES[0]);
      return { sceneId: sc.id, label: sc.label, tone: state.tradeRole };
    }

    function generateCurrentText() {
      if (state.activeTab === 'desc') return DATA.generateDescription(state);
      if (state.activeTab === 'reply') return DATA.generateReply(state);
      return DATA.generateTradeMessage(state);
    }

    function updateAdvancedSummary() {
      if (!elAdvancedSummaryMeta) return;
      const cat = CATEGORY_MAP.get(state.categoryId) || DATA.CATEGORIES[0];
      const ship = DATA.SHIPPING_METHODS.find((s) => s.id === state.shippingId) || DATA.SHIPPING_METHODS[1];
      const shortCat = cat.label.split('・')[0];
      const shortShip = ship.label
        .replace('ゆうパケットポストmini', 'ポストmini')
        .replace('ゆうパケットポスト', 'ポスト')
        .replace('ゆうパケットプラス', 'プラス')
        .replace('宅急便コンパクト', 'コンパクト')
        .replace(/宅急便・ゆうパック（(\d+)サイズ）/, '$1サイズ')
        .replace('未定（匿名配送予定）', '配送未定');
      elAdvancedSummaryMeta.textContent = `${shortCat}・${shortShip}`;
    }

    function updateCharAndStickyUI() {
      const text = elPreviewTextarea.value || '';
      const len = text.length;
      const isDesc = state.activeTab === 'desc';
      const isOverLimit = isDesc && len > DATA.MAX_DESC_CHARS;

      if (elCharCountBadge) {
        const limitStr = DATA.MAX_DESC_CHARS.toLocaleString('ja-JP');
        const lenStr = len.toLocaleString('ja-JP');
        elCharCountBadge.textContent = isDesc
          ? (isOverLimit ? `${lenStr} / ${limitStr}文字（上限超過）` : `${lenStr} / ${limitStr}文字`)
          : `現在 ${lenStr} 文字`;
        elCharCountBadge.classList.remove('is-warn');
        elCharCountBadge.classList.toggle('is-over', isOverLimit);
      }

      if (elCharLimitNotice) {
        elCharLimitNotice.hidden = !isOverLimit;
        elCharLimitNotice.textContent = isOverLimit
          ? `メルカリの商品説明上限（1,000文字）を ${(len - DATA.MAX_DESC_CHARS).toLocaleString('ja-JP')} 文字超えています。補足や項目を少し削るとそのまま貼り付けられます。`
          : '';
      }

      if (elManualEditRow) {
        elManualEditRow.hidden = !state.isManualEdited;
      }

      renderStickyBar(len, isDesc);
    }

    function refreshPreviewFromState() {
      state.isManualEdited = false;
      elPreviewTextarea.value = generateCurrentText();
      updateAdvancedSummary();
      updateCharAndStickyUI();
      persistPrefsIfEnabled();
    }

    function copyTextToClipboard(text) {
      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === 'function'
      ) {
        return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
      }
      fallbackCopy(text);
      return Promise.resolve();
    }

    function fallbackCopy(text) {
      try {
        const tmp = document.createElement('textarea');
        tmp.value = text;
        tmp.setAttribute('readonly', '');
        tmp.style.position = 'fixed';
        tmp.style.opacity = '0';
        document.body.appendChild(tmp);
        tmp.select();
        if (typeof document.execCommand === 'function') {
          document.execCommand('copy');
        }
        document.body.removeChild(tmp);
      } catch {
        // Ignore clipboard errors in headless mocks
      }
    }

    function handleCopyClick() {
      const text = elPreviewTextarea.value || '';
      const meta = getActiveSceneMeta();
      copyTextToClipboard(text);
      showToast('コピーしました');
      pushDataLayer({
        event: 'template_copy',
        tab_name: state.activeTab,
        scene_id: meta.sceneId,
        tone: meta.tone
      });
    }

    function scrollToPreview() {
      const reduced =
        typeof global.matchMedia === 'function' &&
        global.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (elPreviewCard && typeof elPreviewCard.scrollIntoView === 'function') {
        elPreviewCard.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      }
      if (elPreviewHeading && typeof elPreviewHeading.focus === 'function') {
        elPreviewHeading.focus({ preventScroll: true });
      }
    }

    function renderStickyBar(charLen, isDesc) {
      if (!elMobileStickyBar) return;
      const meta = getActiveSceneMeta();
      const visible = !previewVisible;

      clearEl(elMobileStickyBar);
      elMobileStickyBar.classList.toggle('is-hidden', !visible);
      elMobileStickyBar.setAttribute('aria-hidden', String(!visible));

      const info = createEl('div', { className: 'sticky-bar-info' });
      info.appendChild(createEl('div', { className: 'sticky-bar-label', text: meta.label }));

      const lenStr = charLen.toLocaleString('ja-JP');
      const isOverLimit = isDesc && charLen > DATA.MAX_DESC_CHARS;
      const countText = isDesc
        ? (isOverLimit ? `${lenStr} / 1,000文字（超過）` : `${lenStr} / 1,000文字`)
        : `現在 ${lenStr} 文字`;

      const countLine = createEl('div', {
        className: isOverLimit ? 'sticky-bar-value is-over' : 'sticky-bar-value',
        text: countText
      });
      info.appendChild(countLine);

      const actions = createEl('div', { className: 'sticky-bar-actions' });
      const jumpBtn = createEl('button', {
        className: 'sticky-bar-jump-btn',
        text: previewAboveViewport ? '文章 ↑' : '文章 ↓',
        attrs: { type: 'button', tabindex: visible ? '0' : '-1' }
      });
      jumpBtn.addEventListener('click', scrollToPreview);

      const copyBtn = createEl('button', {
        className: 'sticky-bar-btn',
        text: 'コピー',
        attrs: { type: 'button', tabindex: visible ? '0' : '-1' }
      });
      copyBtn.addEventListener('click', handleCopyClick);

      actions.appendChild(jumpBtn);
      actions.appendChild(copyBtn);
      elMobileStickyBar.appendChild(info);
      elMobileStickyBar.appendChild(actions);
    }

    function setupPreviewObserver() {
      const target = elCopyBtn || elPreviewCard;
      if (!elMobileStickyBar || !target || typeof global.IntersectionObserver !== 'function') {
        return;
      }
      if (previewObserver) previewObserver.disconnect();
      previewObserver = new global.IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            previewVisible = Boolean(entry.isIntersecting);
            previewAboveViewport =
              !entry.isIntersecting &&
              Boolean(entry.boundingClientRect && entry.boundingClientRect.top < 0);
            updateCharAndStickyUI();
          }
        },
        { threshold: 0.05 }
      );
      previewObserver.observe(target);
    }

    // --- Render Input Controls ---

    function renderMainTabs() {
      for (const btn of elMainTabs) {
        const tabId = btn.getAttribute('data-tab');
        const active = tabId === state.activeTab;
        btn.classList.toggle('tab-active', active);
        btn.setAttribute('aria-selected', String(active));
      }
      for (const [tabId, panel] of Object.entries(elPanels)) {
        if (!panel) continue;
        panel.hidden = tabId !== state.activeTab;
      }
    }

    function renderCategories() {
      clearEl(elCategoryPills);
      for (const cat of DATA.CATEGORIES) {
        const active = cat.id === state.categoryId;
        const btn = createEl('button', {
          className: active ? 'pill-btn is-active' : 'pill-btn',
          text: cat.label,
          attrs: {
            type: 'button',
            'data-category': cat.id,
            'aria-pressed': String(active)
          }
        });
        btn.addEventListener('click', () => {
          state.categoryId = cat.id;
          renderCategories();
          renderCategoryFields();
          refreshPreviewFromState();
        });
        elCategoryPills.appendChild(btn);
      }
    }

    function renderCategoryFields() {
      if (!elCategoryFields) return;
      clearEl(elCategoryFields);
      const cat = CATEGORY_MAP.get(state.categoryId) || DATA.CATEGORIES[0];

      for (const field of cat.fields) {
        const wrap = createEl('div', { className: 'sub-field' });
        const inputId = `cat-field-${field.key}`;
        wrap.appendChild(
          createEl('label', {
            className: 'sub-label',
            text: `${field.label}（任意）`,
            attrs: { for: inputId }
          })
        );
        const input = createEl('input', {
          className: 'text-input',
          attrs: {
            id: inputId,
            type: 'text',
            placeholder: field.placeholder,
            maxlength: '120',
            'data-field-key': field.key
          }
        });
        input.value = state.categoryFields[field.key] || '';
        bindFocusSelectAll(input, false);
        input.addEventListener('input', () => {
          state.categoryFields[field.key] = input.value;
          refreshPreviewFromState();
        });
        wrap.appendChild(input);
        elCategoryFields.appendChild(wrap);
      }
    }

    function renderConditions() {
      if (!elConditionPills) return;
      clearEl(elConditionPills);
      for (const cond of DATA.ITEM_CONDITIONS) {
        const active = cond === state.itemCondition;
        const btn = createEl('button', {
          className: active ? 'pill-btn is-active' : 'pill-btn',
          text: cond,
          attrs: { type: 'button', 'aria-pressed': String(active) }
        });
        btn.addEventListener('click', () => {
          state.itemCondition = cond;
          renderConditions();
          refreshPreviewFromState();
        });
        elConditionPills.appendChild(btn);
      }
    }

    function renderChips() {
      if (!elConditionChips) return;
      clearEl(elConditionChips);
      const activeSet = new Set(state.chips);
      for (const chip of DATA.CONDITION_CHIPS) {
        const active = activeSet.has(chip.id);
        const btn = createEl('button', {
          className: active ? 'chip-btn is-active' : 'chip-btn',
          text: chip.label,
          attrs: {
            type: 'button',
            'data-chip': chip.id,
            'aria-pressed': String(active)
          }
        });
        btn.addEventListener('click', () => {
          const next = new Set(state.chips);
          if (next.has(chip.id)) {
            next.delete(chip.id);
          } else {
            const def = CHIP_MAP.get(chip.id);
            if (def && def.exclusiveWith) {
              next.delete(def.exclusiveWith);
            }
            next.add(chip.id);
          }
          state.chips = Array.from(next);
          renderChips();
          refreshPreviewFromState();
        });
        elConditionChips.appendChild(btn);
      }
    }

    function renderShippingOptions(selectEl) {
      if (!selectEl) return;
      clearEl(selectEl);
      for (const m of DATA.SHIPPING_METHODS) {
        const opt = createEl('option', {
          text: m.label,
          attrs: { value: m.id }
        });
        selectEl.appendChild(opt);
      }
      selectEl.value = state.shippingId;
    }

    function renderReplyTones() {
      if (!elReplyTones) return;
      clearEl(elReplyTones);
      for (const t of DATA.REPLY_TONES) {
        const active = t.id === state.replyTone;
        const btn = createEl('button', {
          className: active ? 'mode-btn tab-active' : 'mode-btn',
          text: t.label,
          attrs: {
            type: 'button',
            'data-tone': t.id,
            'aria-pressed': String(active)
          }
        });
        btn.addEventListener('click', () => {
          state.replyTone = t.id;
          renderReplyTones();
          refreshPreviewFromState();
        });
        elReplyTones.appendChild(btn);
      }
    }

    function renderReplyScenes() {
      if (!elReplyScenes) return;
      clearEl(elReplyScenes);
      for (const sc of DATA.REPLY_SCENES) {
        const active = sc.id === state.replyScene;
        const btn = createEl('button', {
          className: active ? 'pill-btn is-active' : 'pill-btn',
          text: sc.label,
          attrs: {
            type: 'button',
            'data-scene': sc.id,
            'aria-pressed': String(active)
          }
        });
        btn.addEventListener('click', () => {
          state.replyScene = sc.id;
          renderReplyScenes();
          renderReplyDynamicFields();
          refreshPreviewFromState();
        });
        elReplyScenes.appendChild(btn);
      }
    }

    function buildNumericSceneInput(opts) {
      const wrap = createEl('div', { className: 'dynamic-field-box' });
      wrap.appendChild(
        createEl('label', {
          className: 'sub-label',
          text: opts.label,
          attrs: { for: opts.id }
        })
      );

      const box = createEl('div', { className: 'amount-box' });
      const input = createEl('input', {
        className: 'num-input num-input-sm',
        attrs: {
          id: opts.id,
          type: 'text',
          inputmode: 'numeric',
          pattern: '[0-9]*',
          placeholder: opts.placeholder
        }
      });
      input.value = formatWithCommas(state[opts.stateKey]);
      bindFocusSelectAll(input, true);

      let handoffLinkEl = null;
      input.addEventListener('input', () => {
        state[opts.stateKey] = input.value;
        if (handoffLinkEl) {
          handoffLinkEl.setAttribute('href', buildProfitHandoffUrl(state[opts.stateKey]));
        }
        if (typeof opts.onInputChange === 'function') {
          opts.onInputChange(input.value);
        }
        refreshPreviewFromState();
      });

      box.appendChild(input);
      box.appendChild(createEl('span', { className: 'unit-suffix', text: '円' }));
      wrap.appendChild(box);

      if (opts.showProfitLink) {
        const linkRow = createEl('div', { className: 'sister-link-inline' });
        handoffLinkEl = createEl('a', {
          text: '値下げ後の手取り利益を確認 →',
          attrs: {
            id: 'profit-handoff-link',
            href: buildProfitHandoffUrl(state[opts.stateKey])
          }
        });
        linkRow.appendChild(handoffLinkEl);
        wrap.appendChild(linkRow);
      }

      return wrap;
    }

    function renderReplyDynamicFields() {
      if (!elReplyDynamicFields) return;
      clearEl(elReplyDynamicFields);
      const scene = state.replyScene;

      if (scene === 'decline_discount') {
        const wrap = createEl('div', { className: 'dynamic-field-box' });
        wrap.appendChild(createEl('span', { className: 'sub-label', text: 'お断りの理由' }));
        const grid = createEl('div', { className: 'pill-grid' });
        for (const r of DATA.DECLINE_REASONS) {
          const active = r.id === state.declineReason;
          const btn = createEl('button', {
            className: active ? 'pill-btn is-active' : 'pill-btn',
            text: r.label,
            attrs: { type: 'button', 'aria-pressed': String(active) }
          });
          btn.addEventListener('click', () => {
            state.declineReason = r.id;
            renderReplyDynamicFields();
            refreshPreviewFromState();
          });
          grid.appendChild(btn);
        }
        wrap.appendChild(grid);
        elReplyDynamicFields.appendChild(wrap);
        return;
      }

      if (scene === 'accept_discount') {
        elReplyDynamicFields.appendChild(
          buildNumericSceneInput({
            id: 'input-accept-price',
            label: '承諾する値下げ後価格（任意・空欄でも自動調整）',
            placeholder: '例：1800',
            stateKey: 'acceptPrice',
            showProfitLink: true
          })
        );
        return;
      }

      if (scene === 'counter_offer') {
        elReplyDynamicFields.appendChild(
          buildNumericSceneInput({
            id: 'input-counter-price',
            label: '提案する価格（任意・空欄でも自動調整）',
            placeholder: '例：2200',
            stateKey: 'counterPrice',
            showProfitLink: true
          })
        );
        return;
      }

      if (scene === 'bundle_discount') {
        const presetWrap = createEl('div', { className: 'dynamic-field-box' });
        presetWrap.appendChild(createEl('span', { className: 'sub-label', text: '値引き額クイック選択（タップで切替）' }));
        const presetGrid = createEl('div', { className: 'preset-mini-grid', attrs: { id: 'bundle-presets' } });
        const presetButtons = [];

        function syncBundlePresets() {
          const normalized = normalizeDigits(state.bundleAmount);
          for (const entry of presetButtons) {
            const active = normalized === entry.value;
            entry.btn.className = active ? 'chip-btn is-active' : 'chip-btn';
            entry.btn.setAttribute('aria-pressed', String(active));
          }
        }

        const presets = DATA.BUNDLE_DISCOUNT_PRESETS || [];
        for (const preset of presets) {
          const btn = createEl('button', {
            className: 'chip-btn',
            text: preset.label,
            attrs: {
              type: 'button',
              'data-bundle-preset': preset.value
            }
          });
          btn.addEventListener('click', () => {
            state.bundleAmount = preset.value;
            const amountInput = document.getElementById('input-bundle-amount');
            if (amountInput) {
              amountInput.value = formatWithCommas(preset.value);
            }
            syncBundlePresets();
            refreshPreviewFromState();
          });
          presetButtons.push({ value: preset.value, btn });
          presetGrid.appendChild(btn);
        }

        syncBundlePresets();
        presetWrap.appendChild(presetGrid);
        elReplyDynamicFields.appendChild(presetWrap);

        elReplyDynamicFields.appendChild(
          buildNumericSceneInput({
            id: 'input-bundle-amount',
            label: 'まとめ買いお値引き額（任意・空欄で送料分）',
            placeholder: '例：300',
            stateKey: 'bundleAmount',
            showProfitLink: false,
            onInputChange: syncBundlePresets
          })
        );
        return;
      }

      if (scene === 'answer_question') {
        const wrap = createEl('div', { className: 'dynamic-field-box' });
        wrap.appendChild(
          createEl('label', {
            className: 'sub-label',
            text: '回答内容（任意・空欄でもそのまま使えます）',
            attrs: { for: 'input-question-answer' }
          })
        );
        const input = createEl('input', {
          className: 'text-input',
          attrs: {
            id: 'input-question-answer',
            type: 'text',
            placeholder: '例：着丈約65cm、目立つ毛玉はありません',
            maxlength: '200'
          }
        });
        input.value = state.questionAnswer;
        bindFocusSelectAll(input, false);
        input.addEventListener('input', () => {
          state.questionAnswer = input.value;
          refreshPreviewFromState();
        });
        wrap.appendChild(input);
        elReplyDynamicFields.appendChild(wrap);
      }
    }

    function renderTradeRoles() {
      if (!elTradeRoles) return;
      clearEl(elTradeRoles);
      for (const r of DATA.TRADE_ROLES) {
        const active = r.id === state.tradeRole;
        const btn = createEl('button', {
          className: active ? 'mode-btn tab-active' : 'mode-btn',
          text: r.label,
          attrs: {
            type: 'button',
            'data-role': r.id,
            'aria-pressed': String(active)
          }
        });
        btn.addEventListener('click', () => {
          state.tradeRole = r.id;
          renderTradeRoles();
          renderTradeScenes();
          renderTradeDynamicFields();
          refreshPreviewFromState();
        });
        elTradeRoles.appendChild(btn);
      }
    }

    function renderTradeScenes() {
      if (!elTradeScenes) return;
      clearEl(elTradeScenes);
      const isBuyer = state.tradeRole === 'buyer';
      const scenes = isBuyer ? DATA.BUYER_SCENES : DATA.SELLER_SCENES;
      const activeKey = isBuyer ? state.buyerScene : state.sellerScene;

      for (const sc of scenes) {
        const active = sc.id === activeKey;
        const btn = createEl('button', {
          className: active ? 'pill-btn is-active' : 'pill-btn',
          text: sc.label,
          attrs: {
            type: 'button',
            'data-trade-scene': sc.id,
            'aria-pressed': String(active)
          }
        });
        btn.addEventListener('click', () => {
          if (isBuyer) {
            state.buyerScene = sc.id;
          } else {
            state.sellerScene = sc.id;
          }
          renderTradeScenes();
          renderTradeDynamicFields();
          refreshPreviewFromState();
        });
        elTradeScenes.appendChild(btn);
      }
    }

    function renderTradeDynamicFields() {
      if (!elTradeDynamicFields) return;
      clearEl(elTradeDynamicFields);

      if (state.tradeRole === 'seller') {
        if (state.sellerScene === 'seller_thanks' || state.sellerScene === 'seller_delay') {
          const wrap = createEl('div', { className: 'dynamic-field-box' });
          wrap.appendChild(createEl('span', { className: 'sub-label', text: '発送予定の目安' }));
          const grid = createEl('div', { className: 'pill-grid' });
          for (const eta of DATA.ETA_OPTIONS) {
            const active = eta === state.tradeEta;
            const btn = createEl('button', {
              className: active ? 'pill-btn is-active' : 'pill-btn',
              text: eta,
              attrs: { type: 'button', 'aria-pressed': String(active) }
            });
            btn.addEventListener('click', () => {
              state.tradeEta = eta;
              renderTradeDynamicFields();
              refreshPreviewFromState();
            });
            grid.appendChild(btn);
          }
          wrap.appendChild(grid);
          elTradeDynamicFields.appendChild(wrap);
          return;
        }

        if (state.sellerScene === 'seller_shipped') {
          const wrap = createEl('div', { className: 'dynamic-field-box' });
          wrap.appendChild(
            createEl('label', {
              className: 'sub-label',
              text: '発送した配送方法（到着目安も連動）',
              attrs: { for: 'trade-shipping-select' }
            })
          );
          const select = createEl('select', {
            className: 'select-input',
            attrs: { id: 'trade-shipping-select' }
          });
          renderShippingOptions(select);
          select.addEventListener('change', () => {
            state.shippingId = VALID_SHIPPING_IDS.has(select.value) ? select.value : 'nekopos';
            if (elShippingSelect) elShippingSelect.value = state.shippingId;
            refreshPreviewFromState();
          });
          wrap.appendChild(select);
          elTradeDynamicFields.appendChild(wrap);
          return;
        }

        if (state.sellerScene === 'seller_review') {
          const wrap = createEl('div', { className: 'dynamic-field-box' });
          wrap.appendChild(createEl('span', { className: 'sub-label', text: '評価文のテイスト' }));
          const grid = createEl('div', { className: 'pill-grid' });
          for (const st of DATA.REVIEW_STYLES_SELLER) {
            const active = st.id === state.sellerReviewStyle;
            const btn = createEl('button', {
              className: active ? 'pill-btn is-active' : 'pill-btn',
              text: st.label,
              attrs: { type: 'button', 'aria-pressed': String(active) }
            });
            btn.addEventListener('click', () => {
              state.sellerReviewStyle = st.id;
              renderTradeDynamicFields();
              refreshPreviewFromState();
            });
            grid.appendChild(btn);
          }
          wrap.appendChild(grid);
          elTradeDynamicFields.appendChild(wrap);
          return;
        }
      }

      if (state.buyerScene === 'buyer_greeting') {
        const wrap = createEl('div', { className: 'dynamic-field-box' });
        wrap.appendChild(createEl('span', { className: 'sub-label', text: 'お支払い状況' }));
        const grid = createEl('div', { className: 'pill-grid' });
        for (const p of DATA.BUYER_PAYMENT_TYPES) {
          const active = p.id === state.buyerPaymentType;
          const btn = createEl('button', {
            className: active ? 'pill-btn is-active' : 'pill-btn',
            text: p.label,
            attrs: { type: 'button', 'aria-pressed': String(active) }
          });
          btn.addEventListener('click', () => {
            state.buyerPaymentType = p.id;
            renderTradeDynamicFields();
            refreshPreviewFromState();
          });
          grid.appendChild(btn);
        }
        wrap.appendChild(grid);
        elTradeDynamicFields.appendChild(wrap);
        return;
      }

      const wrap = createEl('div', { className: 'dynamic-field-box' });
      wrap.appendChild(createEl('span', { className: 'sub-label', text: '評価コメントの焦点' }));
      const grid = createEl('div', { className: 'pill-grid' });
      for (const st of DATA.REVIEW_STYLES_BUYER) {
        const active = st.id === state.buyerReviewStyle;
        const btn = createEl('button', {
          className: active ? 'pill-btn is-active' : 'pill-btn',
          text: st.label,
          attrs: { type: 'button', 'aria-pressed': String(active) }
        });
        btn.addEventListener('click', () => {
          state.buyerReviewStyle = st.id;
          renderTradeDynamicFields();
          refreshPreviewFromState();
        });
        grid.appendChild(btn);
      }
      wrap.appendChild(grid);
      elTradeDynamicFields.appendChild(wrap);
    }

    function renderAll() {
      renderMainTabs();
      renderCategories();
      renderCategoryFields();
      renderConditions();
      renderChips();
      renderShippingOptions(elShippingSelect);
      if (elItemName) elItemName.value = state.itemName;
      if (elExtraMemo) elExtraMemo.value = state.extraMemo;
      if (elSavePrefs) elSavePrefs.checked = state.savePrefs;
      renderReplyTones();
      renderReplyScenes();
      renderReplyDynamicFields();
      renderTradeRoles();
      renderTradeScenes();
      renderTradeDynamicFields();
      refreshPreviewFromState();
    }

    // --- Event Wiring ---

    for (const btn of elMainTabs) {
      btn.addEventListener('click', () => {
        const tabId = btn.getAttribute('data-tab');
        if (!DATA.TABS.includes(tabId) || state.activeTab === tabId) return;
        state.activeTab = tabId;
        renderMainTabs();
        refreshPreviewFromState();
      });
    }

    if (elItemName) {
      bindFocusSelectAll(elItemName, false);
      elItemName.addEventListener('input', () => {
        state.itemName = elItemName.value;
        refreshPreviewFromState();
      });
    }

    if (elShippingSelect) {
      elShippingSelect.addEventListener('change', () => {
        state.shippingId = VALID_SHIPPING_IDS.has(elShippingSelect.value)
          ? elShippingSelect.value
          : 'nekopos';
        const tradeShip = document.getElementById('trade-shipping-select');
        if (tradeShip) tradeShip.value = state.shippingId;
        refreshPreviewFromState();
      });
    }

    if (elExtraMemo) {
      elExtraMemo.addEventListener('input', () => {
        state.extraMemo = elExtraMemo.value;
        refreshPreviewFromState();
      });
    }

    if (elSavePrefs) {
      elSavePrefs.addEventListener('change', () => {
        state.savePrefs = Boolean(elSavePrefs.checked);
        persistPrefsIfEnabled();
      });
    }

    if (elCloseAdvancedBtn && elDescAdvanced) {
      elCloseAdvancedBtn.addEventListener('click', () => {
        elDescAdvanced.open = false;
      });
    }

    elPreviewTextarea.addEventListener('input', () => {
      state.isManualEdited = true;
      updateCharAndStickyUI();
    });

    if (elReapplyTemplateBtn) {
      elReapplyTemplateBtn.addEventListener('click', () => {
        refreshPreviewFromState();
      });
    }

    if (elCopyBtn) {
      elCopyBtn.addEventListener('click', handleCopyClick);
    }

    if (elResetBtn) {
      elResetBtn.addEventListener('click', () => {
        const currentTab = state.activeTab;
        const keepSave = state.savePrefs;
        Object.assign(state, createDefaultState(), {
          activeTab: currentTab,
          savePrefs: keepSave
        });
        renderAll();
        showToast('入力条件をリセットしました');
      });
    }

    for (const trig of elFaqTriggers) {
      trig.addEventListener('click', () => {
        const expanded = trig.getAttribute('aria-expanded') === 'true';
        const panelId = trig.getAttribute('aria-controls');
        const panel = panelId ? document.getElementById(panelId) : null;
        trig.setAttribute('aria-expanded', String(!expanded));
        if (panel) panel.hidden = expanded;
      });
    }

    const prLinks = Array.from(document.querySelectorAll('#pr-section a[data-pr-item]'));
    for (const a of prLinks) {
      a.addEventListener('click', () => {
        pushDataLayer({
          event: 'outbound_pr_click',
          item_name: a.getAttribute('data-pr-item') || '',
          store: a.getAttribute('data-pr-store') || ''
        });
      });
    }

    renderAll();
    setupPreviewObserver();

    return {
      getState: () => state,
      normalizeDigits,
      parsePositiveInt,
      formatWithCommas,
      buildProfitHandoffUrl,
      loadUrlOverrides,
      refreshPreviewFromState
    };
  }

  global.MINATO_TEMPLATE_APP = Object.freeze({
    STORAGE_KEY,
    normalizeDigits,
    parsePositiveInt,
    formatWithCommas,
    buildProfitHandoffUrl,
    loadUrlOverrides,
    initApp
  });

  if (typeof document !== 'undefined' && DATA) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initApp);
    } else {
      initApp();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
