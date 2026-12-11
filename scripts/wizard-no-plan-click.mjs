import { chromium } from 'playwright';
import { planAdvanceDecision } from '../src/lib/wizardPlanAdvance.js';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 400, height: 800 } });
await page.exposeFunction('decide', (serviceCount, price) => planAdvanceDecision({ serviceCount, price }));
await page.setContent(`<!doctype html><body style="margin:0">
  <p id="step">2</p>
  <button id="finish" data-testid="wizard-save-plan" style="position:absolute;left:40px;top:80px;width:220px;height:48px">Keyingi: Yakunlash</button>
  <script>
    document.getElementById('finish').addEventListener('click', async () => {
      const decision = await window.decide(0, 0);
      if (!decision.createPlan) document.getElementById('step').textContent = String(decision.step);
    });
  </script>
</body>`);
const box = await page.locator('[data-testid="wizard-save-plan"]').boundingBox();
await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
await page.waitForFunction(() => document.getElementById('step').textContent === '3');
const step = await page.locator('#step').textContent();
if (step !== '3') throw new Error(`expected step 3, got ${step}`);
await browser.close();
console.log('no-plan click reached step 3');
