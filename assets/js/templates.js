(function (global) {
  'use strict';

  const TABS = Object.freeze(['desc', 'reply', 'trade']);
  const MAX_DESC_CHARS = 1000;
  const MIN_PRICE = 300;
  const MAX_PRICE = 9999999;

  const CATEGORIES = Object.freeze([
    Object.freeze({
      id: 'fashion',
      label: '洋服・ファッション',
      fields: Object.freeze([
        Object.freeze({ key: 'brand', label: 'ブランド名', placeholder: '例：UNIQLO / ZARA' }),
        Object.freeze({ key: 'size', label: 'サイズ（表記・平置き目安）', placeholder: '例：Mサイズ（着丈65cm・身幅52cm）' }),
        Object.freeze({ key: 'material', label: 'カラー・素材', placeholder: '例：ネイビー / 綿100%' }),
        Object.freeze({ key: 'wearCount', label: '着用・使用回数', placeholder: '例：試着のみ / 2〜3回着用' })
      ])
    }),
    Object.freeze({
      id: 'book_game',
      label: '本・マンガ・ゲーム',
      fields: Object.freeze([
        Object.freeze({ key: 'volume', label: '巻数・セット内容', placeholder: '例：1〜10巻セット / ソフトのみ' }),
        Object.freeze({ key: 'bonus', label: '帯・特典・シリアル', placeholder: '例：初版帯付き / 特典コード未使用' }),
        Object.freeze({ key: 'conditionDetail', label: '日焼け・書き込み・動作', placeholder: '例：日焼け・書き込みなし / 読込確認済' })
      ])
    }),
    Object.freeze({
      id: 'gadget',
      label: '家電・ガジェット',
      fields: Object.freeze([
        Object.freeze({ key: 'model', label: 'メーカー・型番', placeholder: '例：Sony WF-1000XM5' }),
        Object.freeze({ key: 'operationCheck', label: '動作確認状況', placeholder: '例：出品前に充電・Bluetooth接続確認済' }),
        Object.freeze({ key: 'accessories', label: '付属品（箱・ケーブル等）', placeholder: '例：本体・充電ケーブル・外箱あり' }),
        Object.freeze({ key: 'usagePeriod', label: '使用期間・購入時期', placeholder: '例：2026年夏購入・約半年使用' })
      ])
    }),
    Object.freeze({
      id: 'cosme_goods',
      label: 'コスメ・雑貨',
      fields: Object.freeze([
        Object.freeze({ key: 'brand', label: 'ブランド・品番/香り', placeholder: '例：Dior 001 / 無香料' }),
        Object.freeze({ key: 'remaining', label: '残量目安', placeholder: '例：約8割 / 未使用（撮影のため開封）' }),
        Object.freeze({ key: 'openedDate', label: '購入・開封時期', placeholder: '例：2026年11月購入・未開封' })
      ])
    }),
    Object.freeze({
      id: 'general',
      label: '汎用',
      fields: Object.freeze([
        Object.freeze({ key: 'spec', label: 'サイズ・仕様', placeholder: '例：約20×15cm / カラー：ホワイト' }),
        Object.freeze({ key: 'usagePeriod', label: '使用期間・保管状態', placeholder: '例：数回使用後、自宅暗所にて保管' })
      ])
    })
  ]);

  const ITEM_CONDITIONS = Object.freeze([
    '新品、未使用',
    '未使用に近い',
    '目立った傷や汚れなし',
    'やや傷や汚れあり',
    '傷や汚れあり'
  ]);

  const CONDITION_CHIPS = Object.freeze([
    Object.freeze({ id: 'instant_buy', label: '即購入OK', defaultOn: false, exclusiveWith: null }),
    Object.freeze({ id: 'anonymous', label: '匿名配送', defaultOn: false, exclusiveWith: null }),
    Object.freeze({ id: 'ship_24h', label: '24時間以内発送', defaultOn: false, exclusiveWith: null }),
    Object.freeze({ id: 'no_smoke', label: '喫煙者なし', defaultOn: false, exclusiveWith: null }),
    Object.freeze({ id: 'no_pet', label: 'ペットなし', defaultOn: false, exclusiveWith: null }),
    Object.freeze({ id: 'waterproof', label: '防水梱包', defaultOn: false, exclusiveWith: null }),
    Object.freeze({ id: 'price_ok', label: '値下げ交渉可', defaultOn: false, exclusiveWith: 'price_ng' }),
    Object.freeze({ id: 'price_ng', label: '値下げ不可', defaultOn: false, exclusiveWith: 'price_ok' })
  ]);

  const SAFE_PERSIST_CHIP_IDS = Object.freeze(['no_smoke', 'no_pet', 'waterproof', 'instant_buy']);

  // Method IDs synchronized with furima-shipping-calc & furima-profit-calc
  const SHIPPING_METHODS = Object.freeze([
    Object.freeze({ id: 'post_mini', label: 'ゆうパケットポストmini', eta: '2〜4日程度' }),
    Object.freeze({ id: 'nekopos', label: 'ネコポス', eta: '1〜2日程度' }),
    Object.freeze({ id: 'post_seal', label: 'ゆうパケットポスト', eta: '2〜4日程度' }),
    Object.freeze({ id: 'compact', label: '宅急便コンパクト', eta: '1〜2日程度' }),
    Object.freeze({ id: 'yuplus', label: 'ゆうパケットプラス', eta: '2〜4日程度' }),
    Object.freeze({ id: 'tak60', label: '宅急便・ゆうパック（60サイズ）', eta: '1〜2日程度' }),
    Object.freeze({ id: 'tak80', label: '宅急便・ゆうパック（80サイズ）', eta: '1〜2日程度' }),
    Object.freeze({ id: 'tak100', label: '宅急便・ゆうパック（100サイズ）', eta: '1〜2日程度' }),
    Object.freeze({ id: 'undecided', label: '未定（匿名配送予定）', eta: '2〜4日程度' })
  ]);

  const REPLY_TONES = Object.freeze([
    Object.freeze({ id: 'polite', label: '丁寧（標準）' }),
    Object.freeze({ id: 'soft', label: 'やわらかめ' }),
    Object.freeze({ id: 'firm', label: '簡潔・きっぱり' })
  ]);

  const REPLY_SCENES = Object.freeze([
    Object.freeze({ id: 'thanks_comment', label: 'コメントのお礼', fields: Object.freeze([]) }),
    Object.freeze({ id: 'decline_discount', label: '値下げ交渉を断る', fields: Object.freeze(['declineReason']) }),
    Object.freeze({ id: 'accept_discount', label: '値下げを承諾する', fields: Object.freeze(['acceptPrice']) }),
    Object.freeze({ id: 'counter_offer', label: '希望額との間を提案', fields: Object.freeze(['counterPrice']) }),
    Object.freeze({ id: 'bundle_discount', label: 'まとめ買い割引案内', fields: Object.freeze(['bundleAmount']) }),
    Object.freeze({ id: 'decline_reserve', label: '専用・取り置き辞退', fields: Object.freeze([]) }),
    Object.freeze({ id: 'answer_question', label: '採寸・状態質問に回答', fields: Object.freeze(['questionAnswer']) }),
    Object.freeze({ id: 'close_comment', label: '返信後・検討終了対応', fields: Object.freeze([]) })
  ]);

  const DECLINE_REASONS = Object.freeze([
    Object.freeze({ id: 'just_listed', label: '出品したばかり', phrase: '出品したばかりのため' }),
    Object.freeze({ id: 'market_price', label: '相場価格を維持', phrase: '相場を踏まえた価格設定のため' }),
    Object.freeze({ id: 'shipping_included', label: '送料・手数料込み', phrase: '送料込みの限界価格で出品しているため' })
  ]);

  const TRADE_ROLES = Object.freeze([
    Object.freeze({ id: 'seller', label: '出品者用' }),
    Object.freeze({ id: 'buyer', label: '購入者用' })
  ]);

  const SELLER_SCENES = Object.freeze([
    Object.freeze({ id: 'seller_thanks', label: '購入お礼＋発送目安' }),
    Object.freeze({ id: 'seller_shipped', label: '発送完了連絡' }),
    Object.freeze({ id: 'seller_delay', label: '発送遅延のお詫び' }),
    Object.freeze({ id: 'seller_review', label: '受取評価コメント' })
  ]);

  const BUYER_SCENES = Object.freeze([
    Object.freeze({ id: 'buyer_greeting', label: '購入後の挨拶' }),
    Object.freeze({ id: 'buyer_review', label: '受取評価コメント' })
  ]);

  const ETA_OPTIONS = Object.freeze(['本日中', '明日', '1〜2日以内', '2〜3日以内']);

  const REVIEW_STYLES_SELLER = Object.freeze([
    Object.freeze({ id: 'polite', label: '丁寧版' }),
    Object.freeze({ id: 'simple', label: 'シンプル版' })
  ]);

  const BUYER_PAYMENT_TYPES = Object.freeze([
    Object.freeze({ id: 'paid', label: '即時決済済み' }),
    Object.freeze({ id: 'atm', label: 'コンビニ・ATM払い予定' })
  ]);

  const BUNDLE_DISCOUNT_PRESETS = Object.freeze([
    Object.freeze({ value: '', label: '送料分（指定なし）' }),
    Object.freeze({ value: '100', label: '100円' }),
    Object.freeze({ value: '200', label: '200円' }),
    Object.freeze({ value: '300', label: '300円' }),
    Object.freeze({ value: '500', label: '500円' })
  ]);

  const REVIEW_STYLES_BUYER = Object.freeze([
    Object.freeze({ id: 'packing', label: '丁寧梱包・感謝' }),
    Object.freeze({ id: 'fast', label: '迅速発送・感謝' }),
    Object.freeze({ id: 'simple', label: 'シンプル版' })
  ]);

  const CATEGORY_MAP = new Map(CATEGORIES.map((c) => [c.id, c]));
  const SHIPPING_MAP = new Map(SHIPPING_METHODS.map((s) => [s.id, s]));
  const DECLINE_REASON_MAP = new Map(DECLINE_REASONS.map((r) => [r.id, r]));

  function formatYenText(rawValue, fallbackText) {
    if (rawValue === null || rawValue === undefined || rawValue === '') {
      return fallbackText;
    }
    const digits = String(rawValue)
      .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
      .replace(/[^\d]/g, '');
    if (!digits) return fallbackText;
    const num = Number(digits);
    if (!Number.isFinite(num) || num <= 0) return fallbackText;
    return `${num.toLocaleString('ja-JP')}円`;
  }

  function generateDescription(state) {
    const safeState = state || {};
    const cat = CATEGORY_MAP.get(safeState.categoryId) || CATEGORIES[0];
    const itemName = String(safeState.itemName || '').trim();
    const condition = ITEM_CONDITIONS.includes(safeState.itemCondition)
      ? safeState.itemCondition
      : '';
    const chips = new Set(Array.isArray(safeState.chips) ? safeState.chips : []);
    const customFields = safeState.categoryFields && typeof safeState.categoryFields === 'object'
      ? safeState.categoryFields
      : {};
    const shipping = safeState.shippingId ? (SHIPPING_MAP.get(safeState.shippingId) || null) : null;
    const extraMemo = String(safeState.extraMemo || '').trim();

    const lines = [];
    if (itemName) {
      lines.push(`ご覧いただきありがとうございます。\n「${itemName}」の出品です。`);
    } else {
      lines.push('ご覧いただきありがとうございます。');
    }

    const detailLines = [];
    for (const f of cat.fields) {
      const val = String(customFields[f.key] || '').trim();
      if (val) {
        detailLines.push(`・${f.label}：${val}`);
      }
    }
    if (condition) {
      detailLines.push(`・商品の状態：${condition}`);
    }

    const envNotes = [];
    if (chips.has('no_smoke')) envNotes.push('喫煙者なし');
    if (chips.has('no_pet')) envNotes.push('ペットなし');
    if (envNotes.length > 0) {
      detailLines.push(`・保管環境：${envNotes.join('／')}の環境で保管しています。`);
    }

    lines.push('');
    lines.push('■ 商品情報');
    if (detailLines.length > 0) {
      lines.push(detailLines.join('\n'));
    } else {
      lines.push('詳細は写真をご確認ください。');
    }

    lines.push('');
    lines.push('■ 梱包・発送について');
    const packNotes = [];
    if (chips.has('waterproof')) {
      packNotes.push('水濡れ対策のOPP袋・緩衝材で丁寧に梱包して発送します。');
    } else {
      packNotes.push('丁寧に梱包して発送します。');
    }

    let methodPart = '';
    if (shipping) {
      const anonSuffix = chips.has('anonymous') && !shipping.label.includes('匿名') ? '（匿名配送）' : '';
      methodPart = `${shipping.label}${anonSuffix}`;
    } else if (chips.has('anonymous')) {
      methodPart = '匿名配送';
    }
    const timingPart = chips.has('ship_24h') ? 'ご購入後24時間以内に発送予定です。' : '';

    if (methodPart && timingPart) {
      packNotes.push(`発送方法：${methodPart}／${timingPart}`);
    } else if (methodPart) {
      packNotes.push(`発送方法：${methodPart}で発送予定です。`);
    } else if (timingPart) {
      packNotes.push(timingPart);
    }
    lines.push(packNotes.join('\n'));

    if (extraMemo) {
      lines.push('');
      lines.push('■ 補足事項');
      lines.push(extraMemo);
    }

    lines.push('');
    lines.push('■ ご購入にあたって');
    const closingNotes = [];
    if (chips.has('instant_buy')) {
      closingNotes.push('・コメントなしの即購入OKです。');
    }
    if (chips.has('price_ok')) {
      closingNotes.push('・お値下げのご相談も常識の範囲内で承りますので、ご希望金額をお知らせください。');
    } else if (chips.has('price_ng')) {
      closingNotes.push('・恐れ入りますが、現時点でお値下げ交渉はご遠慮いただいております。');
    }
    if (closingNotes.length === 0) {
      closingNotes.push('ご不明な点がありましたら、お気軽にコメントください。');
    }
    lines.push(closingNotes.join('\n'));
    lines.push('');
    lines.push('どうぞよろしくお願いいたします。');

    return lines.join('\n');
  }

  function generateReply(state) {
    const safeState = state || {};
    const sceneId = safeState.replyScene || 'thanks_comment';
    const tone = ['polite', 'soft', 'firm'].includes(safeState.replyTone)
      ? safeState.replyTone
      : 'polite';
    const reasonObj = safeState.declineReason
      ? (DECLINE_REASON_MAP.get(safeState.declineReason) || null)
      : null;
    const reasonPrefix = reasonObj ? reasonObj.phrase : '';
    const acceptPriceText = formatYenText(safeState.acceptPrice, '');
    const counterPriceText = formatYenText(safeState.counterPrice, '');
    const bundleAmountText = formatYenText(safeState.bundleAmount, '');
    const answerDetail = String(safeState.questionAnswer || '').trim();

    const templates = {
      thanks_comment: {
        polite: 'コメントありがとうございます。\nご検討いただけますと幸いです。',
        soft: 'コメントありがとうございます！\nよろしければぜひご検討ください。',
        firm: 'コメントありがとうございます。ご検討よろしくお願いいたします。'
      },
      decline_discount: {
        polite: `コメントありがとうございます。\n恐れ入りますが、${reasonPrefix}現在のお値下げは難しい状況です。\nご希望に添えず申し訳ございませんが、現在の価格にてご検討いただけますと幸いです。`,
        soft: `コメントありがとうございます！せっかくお声がけいただいたのですが、${reasonPrefix}もう少し今の価格で様子を見たいと考えております。\nご希望に添えずすみませんが、よろしければ引き続きご検討ください。`,
        firm: `コメントありがとうございます。\n申し訳ありませんが、${reasonPrefix}現在お値下げはいたしかねます。現在の価格にてご検討ください。`
      },
      accept_discount: acceptPriceText
        ? {
            polite: `コメントありがとうございます。\nご提示いただきました${acceptPriceText}でのお値下げ、承知いたしました。\nこれから価格を変更いたしますので、ご確認のうえお手続きいただけますと幸いです。どうぞよろしくお願いいたします。`,
            soft: `コメントありがとうございます！${acceptPriceText}へのお値下げ大丈夫ですよ。\nこれからお値段を変更しますので、ご確認のうえご購入手続きをお願いいたします！`,
            firm: `コメントありがとうございます。\nこれから${acceptPriceText}へ価格を変更いたします。ご確認のうえご購入手続きをお願いいたします。`
          }
        : {
            polite: `コメントありがとうございます。\nご提示いただきました金額でのお値下げ、承知いたしました。\nこれから価格を変更いたしますので、ご確認のうえお手続きいただけますと幸いです。どうぞよろしくお願いいたします。`,
            soft: `コメントありがとうございます！ご希望の金額へのお値下げ大丈夫ですよ。\nこれからお値段を変更しますので、ご確認のうえご購入手続きをお願いいたします！`,
            firm: `コメントありがとうございます。\nこれからご希望の価格へ変更いたします。ご確認のうえご購入手続きをお願いいたします。`
          },
      counter_offer: counterPriceText
        ? {
            polite: `コメントありがとうございます。\n大変恐縮ですがご希望額までは難しく、間を取って${counterPriceText}まででしたらお値下げ可能です。\nこちらのお値段でご検討いただけますと幸いです。よろしくお願いいたします。`,
            soft: `コメントありがとうございます！ご希望の金額までは少し厳しいのですが、${counterPriceText}まででしたらなんとかお値下げできそうです。\nよろしければぜひご検討ください！`,
            firm: `コメントありがとうございます。\nご希望額での対応は難しいため、${counterPriceText}までのお値下げとさせてください。ご検討いただけますと幸いです。`
          }
        : {
            polite: `コメントありがとうございます。\n大変恐縮ですがご希望額までの大幅なお値下げは難しく、お気持ち程度のお値引きでしたら対応可能です。\nよろしければご希望の上限額をお知らせいただけますと幸いです。よろしくお願いいたします。`,
            soft: `コメントありがとうございます！ご希望の金額までは少し厳しいのですが、お気持ち程度でしたらお値下げできそうです。\nよろしければご予算を教えていただけますか？ご検討よろしくお願いいたします！`,
            firm: `コメントありがとうございます。\nご希望額での対応は難しいため、お気持ち程度のお値下げでのご検討をお願いいたします。`
          },
      bundle_discount: bundleAmountText
        ? {
            polite: `まとめ買いをご検討いただきありがとうございます。\n同梱にて発送できるため、合計金額より${bundleAmountText}お値引きして専用ページをお作りできます。\nご希望の際はご購入前にお知らせいただけますでしょうか。よろしくお願いいたします。`,
            soft: `おまとめでのご検討ありがとうございます！一緒に発送できますので、合計から${bundleAmountText}お値引きさせていただきますね。\nよろしければおまとめページをお作りしますのでお声がけください！`,
            firm: `まとめ買いのご相談ありがとうございます。\n同梱発送により合計から${bundleAmountText}お値引き可能です。ご希望の場合はご購入前にお知らせください。`
          }
        : {
            polite: `まとめ買いをご検討いただきありがとうございます。\n同梱にて発送できるため、浮いた送料分をお値引きして専用ページをお作りできます。\nご希望の商品をコメントでお知らせいただけますでしょうか。よろしくお願いいたします。`,
            soft: `おまとめでのご検討ありがとうございます！一緒に発送できますので、送料分をお値引きさせていただきますね。\nご希望の商品を教えていただければおまとめページをお作りします！`,
            firm: `まとめ買いのご相談ありがとうございます。\n同梱発送により送料分のお値引きが可能です。ご希望の商品をコメントにてお知らせください。`
          },
      decline_reserve: {
        polite: `お問い合わせありがとうございます。\n大変申し訳ございませんが、メルカリ等のルールおよびトラブル防止の観点から、専用出品・お取り置きは行っておりません。\nどなたでも先に購入された方を優先とさせていただいておりますので、何卒ご了承ください。`,
        soft: `コメントありがとうございます！申し訳ないのですが、専用ページやお取り置きはトラブル防止のためお受けしていないんです。\nそのまま先着順でのご案内となりますので、もしタイミングが合いましたらよろしくお願いいたします。`,
        firm: `恐れ入りますが、トラブル防止のため専用出品・お取り置きには対応しておりません。先着順でのご購入をお願いいたします。`
      },
      answer_question: answerDetail
        ? {
            polite: `ご質問ありがとうございます。\nお問い合わせいただいた件ですが、${answerDetail}となります。\nその他ご不明点がありましたら、お気軽にコメントください。ご検討よろしくお願いいたします。`,
            soft: `ご質問ありがとうございます！確認したところ、${answerDetail}でした。\nほかにも気になる点がありましたら遠慮なくお聞きくださいね。よろしくお願いいたします！`,
            firm: `ご質問ありがとうございます。確認結果は以下の通りです。\n・${answerDetail}\n上記をご確認のうえご検討ください。`
          }
        : {
            polite: `ご質問ありがとうございます。\nお問い合わせいただいた件につきまして確認いたしましたところ、使用に支障のあるダメージはなく良好な状態です。\nその他気になる点や追加写真のご希望がありましたら、お気軽にコメントください。ご検討よろしくお願いいたします。`,
            soft: `ご質問ありがとうございます！確認したところ、目立つ問題はなく状態は良好でした。\nほかにも気になる点や見たい部分がありましたら遠慮なくお聞きくださいね。よろしくお願いいたします！`,
            firm: `ご質問ありがとうございます。確認したところ、使用に支障のある不具合や目立つダメージはありません。\n上記をご確認のうえご検討ください。`
          },
      close_comment: {
        polite: `ご返信いただきありがとうございます。\nまたご縁がございましたら、その際はどうぞよろしくお願いいたします。`,
        soft: `お返事ありがとうございます！また機会がありましたら、ぜひよろしくお願いいたします。`,
        firm: `ご連絡ありがとうございます。承知いたしました。`
      }
    };

    const sceneSet = templates[sceneId] || templates.thanks_comment;
    return sceneSet[tone] || sceneSet.polite;
  }

  function generateTradeMessage(state) {
    const safeState = state || {};
    const role = safeState.tradeRole === 'buyer' ? 'buyer' : 'seller';
    const shipping = safeState.shippingId ? (SHIPPING_MAP.get(safeState.shippingId) || null) : null;
    const eta = ETA_OPTIONS.includes(safeState.tradeEta) ? safeState.tradeEta : '';

    if (role === 'seller') {
      const sceneId = safeState.sellerScene || 'seller_thanks';
      const style = safeState.sellerReviewStyle === 'simple' ? 'simple' : 'polite';

      if (sceneId === 'seller_thanks') {
        if (eta) {
          return `このたびはご購入いただき、ありがとうございます。\n発送は${eta}を予定しております。発送が完了しましたら改めてご連絡いたしますので、お取引終了までどうぞよろしくお願いいたします。`;
        }
        return 'このたびはご購入いただき、ありがとうございます。\n発送の準備を進めてまいります。\nお取引終了まで、どうぞよろしくお願いいたします。';
      }
      if (sceneId === 'seller_shipped') {
        if (!shipping || shipping.id === 'undecided') {
          return 'お待たせいたしました！先ほど発送手続きを完了いたしました。\n到着まで通常2〜4日程度かかります。商品が届きましたらご確認のうえ受取評価をお願いいたします。';
        }
        return `お待たせいたしました！先ほど${shipping.label}にて発送手続きを完了いたしました。\n到着まで通常${shipping.eta}ほどかかります。商品が届きましたらご確認のうえ受取評価をお願いいたします。`;
      }
      if (sceneId === 'seller_delay') {
        if (eta) {
          return `このたびはご購入いただきありがとうございます。\n大変申し訳ございませんが、都合により予定していた発送が遅れております。現在${eta}の発送に向けて準備を進めておりますので、今しばらくお待ちいただけますと幸いです。\nお待たせしてしまい誠に申し訳ございません。発送完了次第すぐにご連絡いたします。`;
        }
        return 'このたびはご購入いただきありがとうございます。\n大変申し訳ございませんが、都合により予定していた発送が遅れております。現在発送に向けて準備を進めておりますので、今しばらくお待ちいただけますと幸いです。\nお待たせしてしまい誠に申し訳ございません。発送完了次第すぐにご連絡いたします。';
      }
      if (sceneId === 'seller_review') {
        if (style === 'simple') {
          return 'このたびはお取引ありがとうございました。スムーズで安心できるお取引でした。またご縁がありましたらよろしくお願いいたします！';
        }
        return 'このたびはスムーズかつ丁寧なお取引をいただき誠にありがとうございました。終始安心してお取引を進めることができました。また機会がございましたら、ぜひよろしくお願いいたします。';
      }
    }

    const buyerScene = safeState.buyerScene || 'buyer_greeting';
    const paymentType = safeState.buyerPaymentType === 'atm' ? 'atm' : 'paid';
    const buyerReviewStyle = safeState.buyerReviewStyle || 'packing';

    if (buyerScene === 'buyer_greeting') {
      if (paymentType === 'atm') {
        return 'このたびは購入させていただきました。お支払いはコンビニ／ATMより本日〜明日中に完了予定です。\nお支払い完了後、改めてご連絡いたしますので、短い間ですがどうぞよろしくお願いいたします。';
      }
      return 'このたびは購入させていただきました。決済手続きは完了しております。\nお取引終了までどうぞよろしくお願いいたします。';
    }

    if (buyerReviewStyle === 'simple') {
      return '商品が無事に届きました！迅速で丁寧なご対応ありがとうございました。また機会がありましたらよろしくお願いいたします。';
    }
    if (buyerReviewStyle === 'fast') {
      return '本日商品を受け取りました！とても迅速に発送していただき助かりました。大切に使わせていただきます。またご縁がありましたらよろしくお願いいたします。';
    }
    return '本日商品が無事に届きました！とても丁寧に梱包していただき、商品の保存状態も大変良好で安心いたしました。気持ちの良いお取引をありがとうございました。';
  }

  global.MINATO_TEMPLATE_DATA = Object.freeze({
    TABS,
    MAX_DESC_CHARS,
    MIN_PRICE,
    MAX_PRICE,
    CATEGORIES,
    ITEM_CONDITIONS,
    CONDITION_CHIPS,
    SAFE_PERSIST_CHIP_IDS,
    SHIPPING_METHODS,
    REPLY_TONES,
    REPLY_SCENES,
    DECLINE_REASONS,
    TRADE_ROLES,
    SELLER_SCENES,
    BUYER_SCENES,
    ETA_OPTIONS,
    REVIEW_STYLES_SELLER,
    BUYER_PAYMENT_TYPES,
    REVIEW_STYLES_BUYER,
    BUNDLE_DISCOUNT_PRESETS,
    formatYenText,
    generateDescription,
    generateReply,
    generateTradeMessage
  });
})(typeof window !== 'undefined' ? window : globalThis);
