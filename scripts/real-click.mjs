/**
 * Real pointer clicks, not element.click().
 * A dialog under body { pointer-events: none } must still receive the click.
 *
 *   node scripts/real-click.mjs
 */
import { chromium } from 'playwright';

const html = `<!doctype html>
<html>
<body style="pointer-events:none; margin:0">
  <div style="position:fixed; inset:0; background:rgba(0,0,0,.2)"></div>
  <div role="dialog" data-state="open" style="position:fixed; inset:40px; background:#fff; z-index:120">
    <button id="save" style="position:absolute; left:40px; bottom:40px; width:160px; height:44px">Saqlash</button>
    <button id="skip" style="position:absolute; left:220px; bottom:40px; width:180px; height:44px">Rejasiz davom etish</button>
    <button id="out" style="position:absolute; right:24px; top:24px; width:120px; height:44px">Chiqish</button>
  </div>
  <style>
    [role="dialog"] { pointer-events: auto !important; }
  </style>
  <script>
    for (const id of ['save', 'skip', 'out']) {
      document.getElementById(id).addEventListener('click', () => {
        document.body.dataset.hit = id;
      });
    }
  </script>
</body>
</html>`;

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.setContent(html);
const ids = ['save', 'skip', 'out'];
const misses = [];
for (const id of ids) {
  const box = await page.locator(`#${id}`).boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const top = await page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    return el ? `${el.id || el.tagName}` : 'none';
  }, { x, y });
  await page.mouse.click(x, y);
  const hit = await page.evaluate(() => document.body.dataset.hit || '');
  if (top !== id || hit !== id) misses.push(`${id} top=${top} hit=${hit}`);
  await page.evaluate(() => { document.body.dataset.hit = ''; });
}
await browser.close();
if (misses.length) {
  console.error(misses.join('\n'));
  process.exit(1);
}
console.log('real clicks hit Saqlash, Rejasiz davom etish, and Chiqish');
