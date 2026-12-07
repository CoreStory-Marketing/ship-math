
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const telemetry = require('../src/pages/input-telemetry.js');

function fakeClock() {
  let now = 0;
  let nextId = 1;
  const timers = new Map();

  function setTimeout(fn, delay) {
    const id = nextId++;
    timers.set(id, { due: now + delay, fn });
    return id;
  }

  function clearTimeout(id) {
    timers.delete(id);
  }

  function advance(ms) {
    const target = now + ms;
    while (true) {
      let dueId = null;
      let due = Infinity;
      for (const [id, timer] of timers) {
        if (timer.due <= target && timer.due < due) {
          due = timer.due;
          dueId = id;
        }
      }
      if (dueId === null) break;
      const timer = timers.get(dueId);
      timers.delete(dueId);
      now = timer.due;
      timer.fn();
    }
    now = target;
  }

  return { setTimeout, clearTimeout, advance };
}

test('continuous drag emits leading intent and one settled bucket per control', () => {
  const clock = fakeClock();
  const events = [];
  const sampler = telemetry.create({
    delay: 400,
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    capture: (control_id, value_bucket) => events.push({ control_id, value_bucket })
  });

  sampler.input('rate', '76-125');
  assert.deepEqual(events, [{ control_id: 'rate', value_bucket: '76-125' }]);

  clock.advance(250);
  sampler.input('rate', '126-200');
  clock.advance(250);
  sampler.input('rate', '201+');
  assert.equal(events.length, 1, 'drag must not emit a row for every native input event');

  clock.advance(399);
  assert.equal(events.length, 1);
  clock.advance(1);
  assert.deepEqual(events, [
    { control_id: 'rate', value_bucket: '76-125' },
    { control_id: 'rate', value_bucket: '201+' }
  ]);
});

test('settled capture can synchronously begin a new input sequence', () => {
  const clock = fakeClock();
  const events = [];
  let sampler;
  sampler = telemetry.create({
    delay: 400,
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    capture: (control_id, value_bucket) => {
      events.push({ control_id, value_bucket });
      if (events.length === 2) sampler.input(control_id, 'follow-up');
    }
  });

  sampler.input('rate', 'first');
  clock.advance(400);
  assert.deepEqual(events, [
    { control_id: 'rate', value_bucket: 'first' },
    { control_id: 'rate', value_bucket: 'first' },
    { control_id: 'rate', value_bucket: 'follow-up' }
  ]);

  clock.advance(400);
  assert.deepEqual(events.at(-1), { control_id: 'rate', value_bucket: 'follow-up' });
});


test('withdrawal cancels deferred input without replay on a new sequence', () => {
  const clock = fakeClock(), events = [];
  const sampler = telemetry.create({ delay: 400, setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout, capture: (id, bucket) => events.push(bucket) });
  sampler.input('points', 'old'); sampler.cancel(); clock.advance(1000);
  assert.deepEqual(events, ['old']);
  sampler.input('points', 'new'); clock.advance(400);
  assert.deepEqual(events, ['old', 'new', 'new']);
});