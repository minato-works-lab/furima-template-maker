'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('index.html: GSC, GTM (head+noscript), CSP, JSON-LD, PR links, and privacy wording', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const templatesJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'templates.js'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'app.js'), 'utf8');

  assert.ok(html.includes('<meta name="google-site-verification" content="q5-9e9ZIeL9qII5chOtDqOf5WzGTGsuzAVTVW-B_Khg" />'));
  assert.ok(html.includes('https://www.googletagmanager.com/gtm.js?id=GTM-KCWZ9M5N'));
  assert.ok(html.includes('https://www.googletagmanager.com/ns.html?id=GTM-KCWZ9M5N'));
  assert.ok(html.includes('http-equiv="Content-Security-Policy"'));
  assert.ok(html.includes('frame-src https://www.googletagmanager.com'));
  assert.ok(!html.includes('cdn.tailwindcss.com'));

  // Privacy alignment per ui-design-rollout-guide.md
  assert.ok(html.includes('https://minato-works-lab.github.io/privacy.html'));
  assert.ok(html.includes('この端末内（ブラウザ）のみに保存'));
  assert.equal(html.includes('外部送信なし'), false, 'Should not use overbroad 外部送信なし wording');

  // Cross-tool links & mid-form new-tab helper safety
  assert.ok(html.includes('https://minato-works-lab.github.io/'));
  assert.ok(html.includes('https://minato-works-lab.github.io/furima-shipping-calc/'));
  assert.ok(html.includes('https://minato-works-lab.github.io/furima-profit-calc/'));
  assert.ok(html.includes('id="shipping-helper-link" href="https://minato-works-lab.github.io/furima-shipping-calc/" target="_blank" rel="noopener noreferrer"'));

  // PR compliance
  assert.ok(html.includes('class="pr-badge">PR</span>'));
  assert.ok(html.includes('rel="noopener noreferrer sponsored"'));

  // JSON-LD WebApplication + FAQPage (6 FAQs)
  const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ldMatch);
  const ld = JSON.parse(ldMatch[1]);
  assert.equal(ld['@graph'].length, 2);
  assert.equal(ld['@graph'][0]['@type'], 'WebApplication');
  assert.equal(ld['@graph'][1]['@type'], 'FAQPage');
  assert.equal(ld['@graph'][1].mainEntity.length, 6);

  // Zero innerHTML / eval / new Function in JS
  for (const [name, src] of [
    ['templates.js', templatesJs],
    ['app.js', appJs]
  ]) {
    assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|\beval\s*\(|new Function/.test(src), `${name}: prohibited DOM/eval API`);
  }
});

test('CSS & static SEO assets: favicon.svg, ogp.png (1200x630), robots.txt, sitemap.xml, responsive header', () => {
  const css = fs.readFileSync(path.join(ROOT, 'assets', 'css', 'style.css'), 'utf8');
  assert.ok(css.includes('position: static;'));
  assert.ok(css.includes('@media (min-width: 1024px)'));
  assert.ok(css.includes('prefers-reduced-motion: reduce'));
  assert.ok(css.includes('env(safe-area-inset-bottom'));

  const svg = fs.readFileSync(path.join(ROOT, 'assets', 'img', 'favicon.svg'), 'utf8');
  assert.ok(svg.includes('<svg'));
  assert.ok(!/<script|onload=|javascript:|foreignObject/i.test(svg));

  const png = fs.readFileSync(path.join(ROOT, 'assets', 'img', 'ogp.png'));
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);

  const robots = fs.readFileSync(path.join(ROOT, 'robots.txt'), 'utf8');
  assert.ok(robots.includes('Allow: /'));
  assert.ok(robots.includes('Sitemap: https://minato-works-lab.github.io/furima-template-maker/sitemap.xml'));

  const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  assert.ok(sitemap.includes('<loc>https://minato-works-lab.github.io/furima-template-maker/</loc>'));
  assert.ok(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/.test(sitemap));
});
