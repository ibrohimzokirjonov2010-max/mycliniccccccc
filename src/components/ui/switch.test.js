import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { switchKnobFits, switchKnobStyle, switchTrackStyle, SWITCH_ON } from './switchMetrics.js';

test('the shared switch stays a fixed green track with a smaller knob', () => {
  for (const checked of [false, true]) {
    assert.equal(switchKnobFits(checked), true);
    const track = switchTrackStyle(checked, false);
    const knob = switchKnobStyle(checked);
    assert.equal(track.width, 40);
    assert.equal(track.height, 22);
    assert.equal(track.minHeight, 22);
    assert.equal(track.maxHeight, 22);
    assert.equal(track.flexShrink, 0);
    assert.ok(knob.height < track.height);
    assert.ok(knob.width < track.width);
  }
  assert.equal(switchTrackStyle(true, false).background, SWITCH_ON);
  assert.equal(switchTrackStyle(false, true).cursor, 'not-allowed');
  assert.equal(switchTrackStyle(false, true).opacity, 0.45);

  const source = fs.readFileSync(new URL('./switch.jsx', import.meta.url), 'utf8');
  assert.match(source, /@radix-ui\/react-switch/);
  assert.match(source, /switchTrackStyle/);
  assert.match(source, /switchKnobStyle/);

  const css = fs.readFileSync(new URL('../../index.css', import.meta.url), 'utf8');
  assert.match(css, /button:not\(\.odontogram-tooth\):not\(\.compact-hit\):not\(\[role="switch"\]\)/);
});
