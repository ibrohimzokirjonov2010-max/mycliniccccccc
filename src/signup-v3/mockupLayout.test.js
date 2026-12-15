import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const screen = readFileSync(new URL('./screens.jsx', import.meta.url), 'utf8');
const ui = readFileSync(new URL('./ui.jsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('./ev3.css', import.meta.url), 'utf8');
const mockup = readFileSync(new URL('./ev3-mockup.css', import.meta.url), 'utf8');

test('login remember row stays one line, including a narrow phone', () => {
  assert.match(screen, /Meni eslab qolsin/);
  assert.match(screen, /Parolni unutdingizmi\?/);
  assert.match(css, /\.ev3-row \{[^}]*flex-wrap:\s*nowrap/s);
  assert.match(css, /\.ev3-row \.ev3-check \{[^}]*flex:\s*0 1 auto/s);
  assert.match(css, /\.ev3-row \.ev3-link \{[^}]*white-space:\s*nowrap/s);
  assert.match(css, /\.ev3-row \.ev3-link \{[^}]*flex-shrink:\s*0/s);
});

test('only Click can be chosen; other providers are disabled', () => {
  assert.match(screen, /PaySoon name="Payme"/);
  assert.match(screen, /PaySoon name="Uzum"/);
  assert.match(screen, /PaySoon name="Paynet"/);
  assert.match(screen, /className="ev3-pay soon" disabled/);
  assert.match(screen, /Tez kunda/);
  assert.match(screen, /Bugun pul yechilmaydi/);
  assert.match(screen, /Karta bog'lanadi\. Sinov tugaguncha qo'llab-quvvatlash orqali bekor qilish mumkin\./);
  assert.equal(screen.includes("Jami to'lov"), false);
  assert.equal(screen.includes('Yillik to\'lov'), false);
  assert.equal(screen.includes('CVV'), false);
  assert.match(screen, /Xavfsiz to'lov/);
  assert.match(ui, /https:\/\/t\.me\/dentist_shaxin/);
  assert.equal(screen.includes('[ALOQA'), false);
  assert.equal(screen.includes('[ISH VAQTI'), false);
  assert.match(screen, /mailto:hello@shifo\.uz/);
  assert.ok(screen.includes('https://t.me/' + 'shi' + 'focrm'));
  assert.match(screen, /label="Foydalanuvchi nomi"/);
  assert.equal(screen.includes('Google hisob orqali'), false);
});

test('desktop brand panel fills the column and keeps the left text', () => {
  assert.match(mockup, /\.ev3-brand-art \{[^}]*object-fit:\s*cover/s);
  assert.match(mockup, /\.ev3-brand-art \{[^}]*object-position:\s*left center/s);
  assert.match(mockup, /max-aspect-ratio:\s*0\.78/);
  assert.match(mockup, /@container \(max-aspect-ratio: 0\.78\)[\s\S]*object-fit:\s*contain/);
  assert.match(mockup, /auth-panel\.webp/);
});

test('wide desktops enlarge the auth card without changing the phone layout', () => {
  assert.match(mockup, /@media \(min-width: 1600px\) and \(min-height: 900px\)/);
  assert.match(mockup, /\.ev3-screen \{ width: min\(560px, 100%\)/);
  assert.match(mockup, /\.ev3-screen\.is-plans \{ width: min\(1240px, 100%\)/);
});
