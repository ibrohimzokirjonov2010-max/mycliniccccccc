import assert from 'node:assert/strict';
import test from 'node:test';
import { applyViewportFill, measureViewportFill } from './viewportFill.js';

test('measureViewportFill uses the tallest visible viewport so iOS cannot leave a short canvas', () => {
  const win = {
    innerHeight: 778,
    visualViewport: { height: 812, offsetTop: 0 },
    document: { documentElement: { clientHeight: 778 } },
  };
  assert.equal(measureViewportFill(win), 812);
});

test('applyViewportFill writes --app-vvh for the canvas CSS', () => {
  const props = {};
  const win = {
    innerHeight: 844,
    visualViewport: { height: 844, offsetTop: 0 },
    document: {
      documentElement: {
        clientHeight: 844,
        style: { setProperty: (key, value) => { props[key] = value; } },
      },
    },
  };
  assert.equal(applyViewportFill(win), 844);
  assert.equal(props['--app-vvh'], '844px');
});
