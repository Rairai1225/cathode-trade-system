const assert = require('node:assert/strict');
const test = require('node:test');

const {
  preserveScrollOnReturn,
  scrollTabToTop,
  scrollToTop
} = require('./pageScroll');

test('scrollToTop safely returns when wx is unavailable', () => {
  const previousWx = global.wx;

  delete global.wx;
  assert.doesNotThrow(() => scrollToTop());

  if (previousWx !== undefined) {
    global.wx = previousWx;
  }
});

test('scrollToTop schedules one zero-duration scroll after the current render', () => {
  const previousWx = global.wx;
  const calls = [];
  let nextTickCalls = 0;

  global.wx = {
    nextTick(callback) {
      nextTickCalls += 1;
      callback();
    },
    pageScrollTo(options) {
      calls.push(options);
    }
  };

  scrollToTop();

  assert.equal(nextTickCalls, 1);
  assert.deepEqual(calls, [{ scrollTop: 0, duration: 0 }]);

  if (previousWx === undefined) {
    delete global.wx;
  } else {
    global.wx = previousWx;
  }
});

test('scrollTabToTop preserves the current position once after returning from a detail page', () => {
  const previousWx = global.wx;
  const calls = [];
  const page = {};

  global.wx = {
    nextTick(callback) {
      callback();
    },
    pageScrollTo(options) {
      calls.push(options);
    }
  };

  preserveScrollOnReturn(page);

  assert.equal(scrollTabToTop(page), false);
  assert.deepEqual(calls, []);
  assert.equal(scrollTabToTop(page), true);
  assert.deepEqual(calls, [{ scrollTop: 0, duration: 0 }]);

  if (previousWx === undefined) {
    delete global.wx;
  } else {
    global.wx = previousWx;
  }
});
