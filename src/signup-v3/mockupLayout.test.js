import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const screen = readFileSync(new URL('./screens.jsx', import.meta.url), 'utf8');
const ui = readFileSync(new URL('./ui.jsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('./ev3.css', import.meta.url), 'utf8');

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
  assert.match(screen, /mailto:hello@shifocrm\.uz/);
  assert.ok(screen.includes('https://t.me/' + 'shi' + 'focrm'));
  assert.match(screen, /label="Foydalanuvchi nomi"/);
  assert.equal(screen.includes('Google hisob orqali'), false);
});
