(function (global) {
  'use strict';

  const DATA = global.MINATO_TEMPLATE_DATA;
  const STORAGE_KEY = 'minato_template_maker_v1';
  const SAFE_PERSIST_CHIPS = new Set(
    DATA && Array.isArray(DATA.SAFE_PERSIST_CHIP_IDS)
      ? DATA.SAFE_PERSIST_CHIP_IDS
      : ['no_smoke', 'no_pet', 'waterproof', 'instant_buy']
  );

  const SHORT_CAT_MAP = {
    fashion: '洋服',
    book_game: '本・ゲーム',
    gadget: '家電',
    cosme_goods: 'コスメ',
    general: '汎用'
  };
  const SHORT_COND_MAP = {
    '新品、未使用': '新品',
    '未使用に近い': '未使用に近い',
    '目立った傷や汚れなし': '目立つ傷なし',
    'やや傷や汚れあり': 'やや傷あり',
    '傷や汚れあり': '傷あり'
  };
  const SHORT_CHIP_MAP = {
    instant_buy: '即購入',
    anonymous: '匿名',
    ship_24h: '24h発送',
    no_smoke: '禁煙',
    no_pet: 'ペット無',
    waterproof: '防水',
    price_ok: '値下可',
    price_ng: '値下不可'
  };
  const SHORT_TONE_MAP = {
    polite: '丁寧',
    soft: 'やわらか',
    firm: '簡潔'
  };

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
      itemCondition: '',
      chips: [],
      categoryFieldsByCategory: {},
      shippingId: '',
      extraMemo: '',
      replyTone: 'polite',
      replyScene: 'thanks_comment',
      declineReason: '',
      acceptPrice: '',
      counterPrice: '',
      bundleAmount: '',
      questionAnswer: '',
      tradeRole: 'seller',
      sellerScene: 'seller_thanks',
      buyerScene: 'buyer_greeting',
      tradeEta: '',
      sellerReviewStyle: 'polite',
      buyerPaymentType: 'paid',
      buyerReviewStyle: 'packing',
      isManualEdited: false,
      savePrefs: false,
      restoredFromSaved: false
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
      if (Array.isArray(parsed.chips)) {
        out.chips = parsed.chips.filter((id) => SAFE_PERSIST_CHIPS.has(id));
      }
      // Do NOT restore itemCondition or shippingId — these must stay unselected per item
      out.savePrefs = true;
      out.restoredFromSaved = true;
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

    const elQuickSceneBar = document.getElementById('quick-scene-bar');
    const elReplyTones = document.getElementById('reply-tones');
    const elReplyDynamicFields = document.getElementById('reply-dynamic-fields');

    const elTradeDynamicFields = document.getElementById('trade-dynamic-fields');

    const elPreviewCard = document.getElementById('preview-card');
    const elPreviewHeading = document.getElementById('preview-heading');
    const elCharCountBadge = document.getElementById('char-count-badge');
    const elSavedRestoredBadge = document.getElementById('saved-restored-badge');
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
          chips: state.chips.filter((id) => SAFE_PERSIST_CHIPS.has(id))
        })
      );
    }

    function showToast(msg, undoHandler) {
      if (!elToast) return;
      clearEl(elToast);
      elToast.appendChild(createEl('span', { className: 'toast-msg', text: msg }));
      if (toastTimer) global.clearTimeout(toastTimer);

      const hasUndo = typeof undoHandler === 'function';
      if (hasUndo) {
        const undoBtn = createEl('button', {
          className: 'toast-undo-btn',
          text: '元に戻す',
          attrs: { type: 'button' }
        });
        undoBtn.addEventListener('click', () => {
          if (toastTimer) global.clearTimeout(toastTimer);
          elToast.classList.remove('is-visible');
          undoHandler();
        });
        elToast.appendChild(undoBtn);
      }

      elToast.classList.add('is-visible');
      toastTimer = global.setTimeout(() => {
        elToast.classList.remove('is-visible');
      }, hasUndo ? 6000 : 2200);
    }

    function formatShortShipping(shipId) {
      if (!shipId) return '';
      const ship = DATA.SHIPPING_METHODS.find((s) => s.id === shipId);
      if (!ship) return '';
      return ship.label
        .replace('ゆうパケットポストmini', 'ポストmini')
        .replace('ゆうパケットポスト', 'ポスト')
        .replace('ゆうパケットプラス', 'プラス')
        .replace('宅急便コンパクト', 'コンパクト')
        .replace(/宅急便・ゆうパック（(\d+)サイズ）/, '$1サイズ')
        .replace('未定（匿名配送予定）', '配送未定');
    }

    function buildStickySummary() {
      if (state.activeTab === 'desc') {
        const parts = [];
        if (state.itemCondition && SHORT_COND_MAP[state.itemCondition]) {
          parts.push(SHORT_COND_MAP[state.itemCondition]);
        }
        const shortShip = formatShortShipping(state.shippingId);
        if (shortShip) {
          parts.push(shortShip);
        }
        const activeChips = new Set(state.chips);
        for (const id of ['price_ok', 'price_ng', 'ship_24h', 'anonymous']) {
          if (activeChips.has(id) && SHORT_CHIP_MAP[id]) {
            parts.push(SHORT_CHIP_MAP[id]);
          }
        }
        let savedCount = 0;
        for (const id of ['instant_buy', 'no_smoke', 'no_pet', 'waterproof']) {
          if (activeChips.has(id) && SHORT_CHIP_MAP[id] && savedCount < 2) {
            parts.push(SHORT_CHIP_MAP[id]);
            savedCount += 1;
          }
        }
        if (parts.length === 0) {
          return '基本文（条件未選択）';
        }
        return parts.join('・');
      }

      if (state.activeTab === 'reply') {
        const sc = REPLY_SCENE_MAP.get(state.replyScene) || DATA.REPLY_SCENES[0];
        const shortTone = SHORT_TONE_MAP[state.replyTone] || '丁寧';
        let label = sc.label;
        if (sc.id === 'accept_discount' || sc.id === 'counter_offer') {
          const priceKey = sc.id === 'accept_discount' ? state.acceptPrice : state.counterPrice;
          const priceText = DATA.formatYenText(priceKey, '');
          if (priceText) label = `${sc.label}（${priceText}）`;
        }
        return `${label}・${shortTone}`;
      }

      const list = state.tradeRole === 'buyer' ? BUYER_SCENE_MAP : SELLER_SCENE_MAP;
      const key = state.tradeRole === 'buyer' ? state.buyerScene : state.sellerScene;
      const sc = list.get(key) || (state.tradeRole === 'buyer' ? DATA.BUYER_SCENES[0] : DATA.SELLER_SCENES[0]);
      const roleShort = state.tradeRole === 'buyer' ? '購入者' : '出品者';
      let detail = sc.label;
      if (state.tradeRole === 'seller') {
        if (sc.id === 'seller_shipped') {
          const shortShip = formatShortShipping(state.shippingId);
          if (shortShip) detail = `${sc.label}（${shortShip}）`;
        } else if ((sc.id === 'seller_thanks' || sc.id === 'seller_delay') && state.tradeEta) {
          detail = `${sc.label}（${state.tradeEta}）`;
        }
      }
      return `${roleShort}・${detail}`;
    }

    function getActiveSceneMeta() {
      const summary = buildStickySummary();
      if (state.activeTab === 'desc') {
        const cat = CATEGORY_MAP.get(state.categoryId) || DATA.CATEGORIES[0];
        return { sceneId: `desc_${cat.id}`, label: summary, tone: 'standard' };
      }
      if (state.activeTab === 'reply') {
        const sc = REPLY_SCENE_MAP.get(state.replyScene) || DATA.REPLY_SCENES[0];
        return { sceneId: sc.id, label: summary, tone: state.replyTone };
      }
      const list = state.tradeRole === 'buyer' ? BUYER_SCENE_MAP : SELLER_SCENE_MAP;
      const key = state.tradeRole === 'buyer' ? state.buyerScene : state.sellerScene;
      const sc = list.get(key) || (state.tradeRole === 'buyer' ? DATA.BUYER_SCENES[0] : DATA.SELLER_SCENES[0]);
      return { sceneId: sc.id, label: summary, tone: state.tradeRole };
    }

    function getCategoryFields(catId) {
      return state.categoryFieldsByCategory[catId] || {};
    }

    function cloneCategoryFieldsMap(mapObj) {
      const cloned = {};
      if (!mapObj || typeof mapObj !== 'object') return cloned;
      for (const [k, v] of Object.entries(mapObj)) {
        if (v && typeof v === 'object') {
          cloned[k] = Object.assign({}, v);
        }
      }
      return cloned;
    }

    function generateCurrentText() {
      if (state.activeTab === 'desc') {
        return DATA.generateDescription(
          Object.assign({}, state, { categoryFields: getCategoryFields(state.categoryId) })
        );
      }
      if (state.activeTab === 'reply') return DATA.generateReply(state);
      return DATA.generateTradeMessage(state);
    }

    function updateAdvancedSummary() {
      if (!elAdvancedSummaryMeta) return;
      const cat = CATEGORY_MAP.get(state.categoryId) || DATA.CATEGORIES[0];
      const shortCat = SHORT_CAT_MAP[cat.id] || cat.label.split('・')[0];
      const shortShip = formatShortShipping(state.shippingId) || '配送未選択';
      elAdvancedSummaryMeta.textContent = `${shortCat}・${shortShip}`;
    }

    function autoResizeTextarea() {
      if (!elPreviewTextarea || typeof elPreviewTextarea.scrollHeight !== 'number') return;
      const isDesktop = typeof global.innerWidth === 'number' && global.innerWidth >= 1024;
      const minH = isDesktop ? 300 : 124;
      const prevHeight = typeof elPreviewTextarea.offsetHeight === 'number' ? elPreviewTextarea.offsetHeight : 0;
      const shouldCompensate =
        !isDesktop &&
        prevHeight > 0 &&
        typeof global.scrollY === 'number' &&
        global.scrollY > 0 &&
        typeof global.scrollBy === 'function' &&
        elPreviewCard &&
        typeof elPreviewCard.getBoundingClientRect === 'function' &&
        elPreviewCard.getBoundingClientRect().top < 0;

      elPreviewTextarea.style.height = 'auto';
      const h = elPreviewTextarea.scrollHeight;
      if (h > 0) {
        const nextHeight = Math.max(minH, h + 4);
        elPreviewTextarea.style.height = `${nextHeight}px`;
        if (shouldCompensate) {
          const actualHeight =
            typeof elPreviewTextarea.offsetHeight === 'number'
              ? elPreviewTextarea.offsetHeight
              : nextHeight;
          const delta = actualHeight - prevHeight;
          if (delta !== 0) {
            global.scrollBy(0, delta);
          }
        }
      }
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

      if (elSavedRestoredBadge) {
        elSavedRestoredBadge.hidden = !state.restoredFromSaved || state.activeTab !== 'desc';
      }

      if (elCharLimitNotice) {
        elCharLimitNotice.hidden = !isOverLimit;
        elCharLimitNotice.textContent = isOverLimit
          ? `メルカリの商品説明上限（1,000文字）を ${(len - DATA.MAX_DESC_CHARS).toLocaleString('ja-JP')} 文字超えています。補足や項目を少し削るとそのまま貼り付けられます。`
          : '';
      }

      if (elCopyBtn) {
        elCopyBtn.textContent = isOverLimit ? '上限超過のままコピー' : 'ワンタップでコピー';
        elCopyBtn.classList.toggle('is-over', isOverLimit);
      }

      if (elManualEditRow) {
        elManualEditRow.hidden = !state.isManualEdited;
      }

      renderStickyBar(len, isDesc);
    }

    function refreshPreviewFromState() {
      state.isManualEdited = false;
      elPreviewTextarea.value = generateCurrentText();
      autoResizeTextarea();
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
        className: isOverLimit ? 'sticky-bar-btn is-over' : 'sticky-bar-btn',
        text: isOverLimit ? '超過コピー' : 'コピー',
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
        const currentFields = getCategoryFields(cat.id);
        input.value = currentFields[field.key] || '';
        bindFocusSelectAll(input, false);
        input.addEventListener('input', () => {
          if (!state.categoryFieldsByCategory[cat.id]) {
            state.categoryFieldsByCategory[cat.id] = {};
          }
          state.categoryFieldsByCategory[cat.id][field.key] = input.value;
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
          state.itemCondition = active ? '' : cond;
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
      selectEl.appendChild(
        createEl('option', {
          text: '未選択（文章に入れない）',
          attrs: { value: '' }
        })
      );
      for (const m of DATA.SHIPPING_METHODS) {
        const opt = createEl('option', {
          text: m.label,
          attrs: { value: m.id }
        });
        selectEl.appendChild(opt);
      }
      selectEl.value = state.shippingId || '';
    }

    function renderQuickSceneBar() {
      if (!elQuickSceneBar) return;
      clearEl(elQuickSceneBar);

      if (state.activeTab === 'desc') {
        elQuickSceneBar.hidden = true;
        return;
      }

      elQuickSceneBar.hidden = false;

      if (state.activeTab === 'reply') {
        elQuickSceneBar.appendChild(createEl('div', { className: 'group-label', text: '対応シーンを選ぶ' }));
        const grid = createEl('div', { className: 'scene-chip-grid', attrs: { id: 'reply-scenes' } });
        for (const sc of DATA.REPLY_SCENES) {
          const active = sc.id === state.replyScene;
          const btn = createEl('button', {
            className: active ? 'scene-chip-btn is-active' : 'scene-chip-btn',
            text: sc.label,
            attrs: {
              type: 'button',
              'data-scene': sc.id,
              'aria-pressed': String(active)
            }
          });
          btn.addEventListener('click', () => {
            state.replyScene = sc.id;
            renderQuickSceneBar();
            renderReplyDynamicFields();
            refreshPreviewFromState();
          });
          grid.appendChild(btn);
        }
        elQuickSceneBar.appendChild(grid);
        return;
      }

      // Trade tab: role toggle + scene chips
      const roleWrap = createEl('div', { className: 'quick-role-row' });
      roleWrap.appendChild(createEl('span', { className: 'group-label quick-role-label', text: '立場' }));
      const roleTabs = createEl('div', { className: 'mode-tabs mode-tabs-2 quick-role-tabs', attrs: { id: 'trade-roles' } });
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
          renderQuickSceneBar();
          renderTradeDynamicFields();
          refreshPreviewFromState();
        });
        roleTabs.appendChild(btn);
      }
      roleWrap.appendChild(roleTabs);
      elQuickSceneBar.appendChild(roleWrap);

      elQuickSceneBar.appendChild(createEl('div', { className: 'group-label', text: 'メッセージの種類を選ぶ' }));
      const isBuyer = state.tradeRole === 'buyer';
      const scenes = isBuyer ? DATA.BUYER_SCENES : DATA.SELLER_SCENES;
      const activeKey = isBuyer ? state.buyerScene : state.sellerScene;
      const sceneGrid = createEl('div', { className: 'scene-chip-grid', attrs: { id: 'trade-scenes' } });
      for (const sc of scenes) {
        const active = sc.id === activeKey;
        const btn = createEl('button', {
          className: active ? 'scene-chip-btn is-active' : 'scene-chip-btn',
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
          renderQuickSceneBar();
          renderTradeDynamicFields();
          refreshPreviewFromState();
        });
        sceneGrid.appendChild(btn);
      }
      elQuickSceneBar.appendChild(sceneGrid);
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
          text: '値下げ後の手取り利益を確認（別タブ）→',
          attrs: {
            id: 'profit-handoff-link',
            href: buildProfitHandoffUrl(state[opts.stateKey]),
            target: '_blank',
            rel: 'noopener noreferrer'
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
        wrap.appendChild(createEl('span', { className: 'sub-label', text: 'お断りの理由（任意・選択時のみ追加）' }));
        const grid = createEl('div', { className: 'pill-grid' });
        for (const r of DATA.DECLINE_REASONS) {
          const active = r.id === state.declineReason;
          const btn = createEl('button', {
            className: active ? 'pill-btn is-active' : 'pill-btn',
            text: r.label,
            attrs: { type: 'button', 'aria-pressed': String(active) }
          });
          btn.addEventListener('click', () => {
            state.declineReason = active ? '' : r.id;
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

    function renderTradeDynamicFields() {
      if (!elTradeDynamicFields) return;
      clearEl(elTradeDynamicFields);

      if (state.tradeRole === 'seller') {
        if (state.sellerScene === 'seller_thanks' || state.sellerScene === 'seller_delay') {
          const wrap = createEl('div', { className: 'dynamic-field-box' });
          wrap.appendChild(createEl('span', { className: 'sub-label', text: '発送予定の目安（任意・再タップで解除）' }));
          const grid = createEl('div', { className: 'pill-grid' });
          for (const eta of DATA.ETA_OPTIONS) {
            const active = eta === state.tradeEta;
            const btn = createEl('button', {
              className: active ? 'pill-btn is-active' : 'pill-btn',
              text: eta,
              attrs: { type: 'button', 'aria-pressed': String(active) }
            });
            btn.addEventListener('click', () => {
              state.tradeEta = active ? '' : eta;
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
            state.shippingId = VALID_SHIPPING_IDS.has(select.value) ? select.value : '';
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
      renderQuickSceneBar();
      renderCategories();
      renderCategoryFields();
      renderConditions();
      renderChips();
      renderShippingOptions(elShippingSelect);
      if (elItemName) elItemName.value = state.itemName;
      if (elExtraMemo) elExtraMemo.value = state.extraMemo;
      if (elSavePrefs) elSavePrefs.checked = state.savePrefs;
      renderReplyTones();
      renderReplyDynamicFields();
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
        renderQuickSceneBar();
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
          : '';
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
        if (!state.savePrefs) {
          state.restoredFromSaved = false;
        }
        persistPrefsIfEnabled();
        updateCharAndStickyUI();
      });
    }

    if (elCloseAdvancedBtn && elDescAdvanced) {
      elCloseAdvancedBtn.addEventListener('click', () => {
        elDescAdvanced.open = false;
      });
    }

    elPreviewTextarea.addEventListener('input', () => {
      state.isManualEdited = true;
      autoResizeTextarea();
      updateCharAndStickyUI();
    });

    if (typeof global.addEventListener === 'function') {
      global.addEventListener('resize', autoResizeTextarea);
    }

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
        const snapshot = Object.assign({}, state, {
          chips: [...state.chips],
          categoryFieldsByCategory: cloneCategoryFieldsMap(state.categoryFieldsByCategory)
        });
        if (state.activeTab === 'desc') {
          Object.assign(state, {
            categoryId: 'fashion',
            itemName: '',
            itemCondition: '',
            chips: [],
            categoryFieldsByCategory: {},
            shippingId: '',
            extraMemo: '',
            isManualEdited: false,
            restoredFromSaved: false
          });
        } else if (state.activeTab === 'reply') {
          Object.assign(state, {
            replyTone: 'polite',
            replyScene: 'thanks_comment',
            declineReason: '',
            acceptPrice: '',
            counterPrice: '',
            bundleAmount: '',
            questionAnswer: '',
            isManualEdited: false
          });
        } else {
          Object.assign(state, {
            tradeRole: 'seller',
            sellerScene: 'seller_thanks',
            buyerScene: 'buyer_greeting',
            tradeEta: '',
            shippingId: '',
            sellerReviewStyle: 'polite',
            buyerPaymentType: 'paid',
            buyerReviewStyle: 'packing',
            isManualEdited: false
          });
        }
        renderAll();
        showToast('条件をリセットしました', () => {
          Object.assign(state, snapshot, {
            chips: [...snapshot.chips],
            categoryFieldsByCategory: cloneCategoryFieldsMap(snapshot.categoryFieldsByCategory)
          });
          renderAll();
          showToast('元の条件に戻しました');
        });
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
