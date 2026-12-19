'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function loadTemplates() {
  const code = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'templates.js'), 'utf8');
  const ctx = { window: {} };
  ctx.globalThis = ctx.window;
  vm.runInNewContext(code, ctx);
  return ctx.window.MINATO_TEMPLATE_DATA;
}

test('templates.js: data structure and frozen exports', () => {
  const DATA = loadTemplates();
  assert.ok(DATA);
  assert.ok(Object.isFrozen(DATA));
  assert.equal(DATA.CATEGORIES.length, 5);
  assert.equal(DATA.ITEM_CONDITIONS.length, 5);
  assert.equal(DATA.CONDITION_CHIPS.length, 8);
  assert.equal(DATA.CONDITION_CHIPS.every((c) => c.defaultOn === false), true, 'all chips must default OFF');
  assert.deepEqual(Array.from(DATA.SAFE_PERSIST_CHIP_IDS), ['no_smoke', 'no_pet', 'waterproof', 'instant_buy']);
  assert.equal(DATA.SHIPPING_METHODS.length, 9);
  assert.equal(DATA.REPLY_TONES.length, 3);
  assert.equal(DATA.REPLY_SCENES.length, 8);
  assert.equal(DATA.REPLY_SCENES[0].id, 'thanks_comment');
  assert.equal(DATA.SELLER_SCENES.length, 4);
  assert.equal(DATA.BUYER_SCENES.length, 2);
});

test('generateDescription: unselected initial state makes zero unverified claims', () => {
  const DATA = loadTemplates();
  const safeOut = DATA.generateDescription({});
  assert.ok(safeOut.includes('ご覧いただきありがとうございます。'));
  assert.ok(safeOut.includes('詳細は写真をご確認ください。'));
  assert.ok(safeOut.includes('丁寧に梱包して発送します。'));
  assert.ok(safeOut.includes('ご不明な点がありましたら、お気軽にコメントください。'));
  assert.ok(safeOut.includes('どうぞよろしくお願いいたします。'));

  for (const unverified of ['目立った傷や汚れなし', '喫煙者なし', 'ペットなし', 'ネコポス', '匿名配送', '即購入OK', '1〜2日以内', 'OPP袋']) {
    assert.equal(safeOut.includes(unverified), false, `default copy must not assert ${unverified}`);
  }
});

test('generateDescription: generates clean copy across all 5 categories and chips', () => {
  const DATA = loadTemplates();

  for (const cat of DATA.CATEGORIES) {
    const sampleFields = {};
    for (const f of cat.fields) {
      sampleFields[f.key] = `テスト${f.label}`;
    }

    const out = DATA.generateDescription({
      categoryId: cat.id,
      itemName: 'テスト商品名',
      itemCondition: DATA.ITEM_CONDITIONS[1],
      chips: ['instant_buy', 'anonymous', 'ship_24h', 'no_smoke', 'waterproof', 'price_ok'],
      categoryFields: sampleFields,
      shippingId: 'post_mini',
      extraMemo: '補足テストメッセージ'
    });

    assert.ok(out.includes('「テスト商品名」の出品です。'));
    assert.ok(out.includes('未使用に近い'));
    assert.ok(out.includes('ゆうパケットポストmini'));
    assert.ok(out.includes('24時間以内'));
    assert.ok(out.includes('喫煙者なし'));
    assert.ok(out.includes('OPP袋'));
    assert.ok(out.includes('即購入OK'));
    assert.ok(out.includes('お値下げのご相談'));
    assert.ok(out.includes('補足テストメッセージ'));
    for (const f of cat.fields) {
      assert.ok(out.includes(`・${f.label}：テスト${f.label}`));
    }
    assert.equal(out.includes('undefined'), false);
    assert.equal(out.includes('NaN'), false);
  }
});

test('generateReply: generates all 8 scenes x 3 tones = 24 combinations cleanly with honest commitment wording', () => {
  const DATA = loadTemplates();
  let count = 0;

  for (const sc of DATA.REPLY_SCENES) {
    for (const tone of DATA.REPLY_TONES) {
      const out = DATA.generateReply({
        replyScene: sc.id,
        replyTone: tone.id,
        declineReason: 'market_price',
        acceptPrice: '1,850',
        counterPrice: '２２００',
        bundleAmount: '400',
        questionAnswer: '着丈65cmです'
      });

      assert.ok(out.length > 20, `${sc.id}/${tone.id} should produce non-empty text`);
      assert.equal(out.includes('undefined'), false);
      assert.equal(out.includes('NaN'), false);

      if (sc.id === 'accept_discount') {
        assert.ok(out.includes('1,850円'));
        assert.ok(out.includes('これから'), 'accept_discount must state future price change');
        assert.equal(out.includes('変更いたしました'), false);
        assert.equal(out.includes('変更しました'), false);
      }
      if (sc.id === 'counter_offer') assert.ok(out.includes('2,200円'));
      if (sc.id === 'bundle_discount') assert.ok(out.includes('400円'));
      if (sc.id === 'answer_question') assert.ok(out.includes('着丈65cmです'));
      count += 1;
    }
  }
  assert.equal(count, 24);

  // decline_discount with unselected declineReason omits reason phrase
  const noReason = DATA.generateReply({ replyScene: 'decline_discount', replyTone: 'polite', declineReason: '' });
  assert.equal(noReason.includes('出品したばかり'), false);
});

test('generateTradeMessage: supports safe unselected ETA default, natural wording without 「」, and buyer scenes', () => {
  const DATA = loadTemplates();

  // Safe default when tradeEta is empty -> zero day promise, no 「」
  const safeThanks = DATA.generateTradeMessage({ tradeRole: 'seller', sellerScene: 'seller_thanks' });
  assert.equal(
    safeThanks,
    'このたびはご購入いただき、ありがとうございます。\n発送の準備を進めてまいります。\nお取引終了まで、どうぞよろしくお願いいたします。'
  );
  assert.equal(safeThanks.includes('1〜2日以内'), false);
  assert.equal(safeThanks.includes('「'), false);

  const safeDelay = DATA.generateTradeMessage({ tradeRole: 'seller', sellerScene: 'seller_delay' });
  assert.ok(safeDelay.includes('現在発送に向けて準備を進めております'));
  assert.equal(safeDelay.includes('1〜2日以内'), false);
  assert.equal(safeDelay.includes('「'), false);

  for (const sc of DATA.SELLER_SCENES) {
    const out = DATA.generateTradeMessage({
      tradeRole: 'seller',
      sellerScene: sc.id,
      tradeEta: '本日中',
      shippingId: 'nekopos',
      sellerReviewStyle: 'simple'
    });
    assert.ok(out.length > 20);
    assert.equal(out.includes('undefined'), false);
    assert.equal(out.includes('「'), false);
    assert.equal(out.includes('」'), false);
    if (sc.id === 'seller_thanks') assert.ok(out.includes('発送は本日中を予定しております'));
    if (sc.id === 'seller_delay') assert.ok(out.includes('現在本日中の発送に向けて'));
    if (sc.id === 'seller_shipped') {
      assert.ok(out.includes('先ほどネコポスにて発送手続きを完了いたしました'));
      assert.ok(out.includes('1〜2日程度'));
    }
  }

  for (const sc of DATA.BUYER_SCENES) {
    const out = DATA.generateTradeMessage({
      tradeRole: 'buyer',
      buyerScene: sc.id,
      buyerPaymentType: 'atm',
      buyerReviewStyle: 'fast'
    });
    assert.ok(out.length > 20);
    assert.equal(out.includes('undefined'), false);
    assert.equal(out.includes('「'), false);
    if (sc.id === 'buyer_greeting') assert.ok(out.includes('本日〜明日中に完了予定'));
    if (sc.id === 'buyer_review') assert.ok(out.includes('迅速'));
  }
});

test('Honest fallback: zero placeholder leaks ([], 【】, ◯◯, 〇〇, undefined, NaN) when optional fields are empty', () => {
  const DATA = loadTemplates();
  const forbidden = ['[', ']', '【', '】', '◯', '〇', 'undefined', 'NaN'];

  for (const cat of DATA.CATEGORIES) {
    const out = DATA.generateDescription({ categoryId: cat.id, chips: [] });
    for (const token of forbidden) {
      assert.equal(out.includes(token), false, `desc ${cat.id} leaked ${token}: ${out}`);
    }
  }

  for (const sc of DATA.REPLY_SCENES) {
    for (const tone of DATA.REPLY_TONES) {
      const out = DATA.generateReply({
        replyScene: sc.id,
        replyTone: tone.id,
        acceptPrice: '',
        counterPrice: '',
        bundleAmount: '',
        questionAnswer: ''
      });
      for (const token of forbidden) {
        assert.equal(out.includes(token), false, `reply ${sc.id}/${tone.id} leaked ${token}: ${out}`);
      }
    }
  }

  for (const sc of DATA.SELLER_SCENES) {
    const out = DATA.generateTradeMessage({
      tradeRole: 'seller',
      sellerScene: sc.id,
      shippingId: 'undecided'
    });
    for (const token of forbidden) {
      assert.equal(out.includes(token), false, `seller ${sc.id} leaked ${token}: ${out}`);
    }
    assert.equal(out.includes('「未定'), false);
  }

  for (const sc of DATA.BUYER_SCENES) {
    const out = DATA.generateTradeMessage({
      tradeRole: 'buyer',
      buyerScene: sc.id
    });
    for (const token of forbidden) {
      assert.equal(out.includes(token), false, `buyer ${sc.id} leaked ${token}: ${out}`);
    }
  }
});
