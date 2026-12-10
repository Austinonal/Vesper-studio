const test = require("node:test"), assert = require("node:assert/strict");
const {handStep, handPinch, handToScreen} = require("../hands.js");
// A hand: wrist at (0.5, 0.8), middle knuckle 0.2 above it, thumb tip and index tip placed by the test.
const handAt = (x, y, gap, gesture = "") => {
  const lm = Array.from({length: 21}, () => ({x: 0.5, y: 0.7}));
  lm[0] = {x: 0.5, y: 0.8}; lm[9] = {x: 0.5, y: 0.6}; lm[8] = {x, y}; lm[4] = {x: x + gap, y};
  return {lm, gesture};
};

test("pinch is relative to the palm and the picture is mirrored", () => {
  assert.ok(Math.abs(handPinch(handAt(0.5, 0.5, 0.02).lm) - 0.1) < 1e-9);
  assert.deepEqual(handToScreen({x: 0.85, y: 0.15}, 1000, 500), [0, 0]);
  assert.deepEqual(handToScreen({x: 0.15, y: 0.85}, 1000, 500), [1000, 500]);
  assert.deepEqual(handToScreen({x: 2, y: -1}, 1000, 500), [0, 0], "clamped to the screen");
});

test("pinch and release in place clicks where the pinch began; pinch and move scrolls instead", () => {
  const s = {}, step = (h, t = 0) => handStep(s, h, t, 1000, 500).map(a => a[0]);
  assert.deepEqual(step(handAt(0.5, 0.5, 0.2)), ["move"]);
  assert.deepEqual(step(handAt(0.5, 0.5, 0.02)), ["move", "down"]);
  assert.deepEqual(step(handAt(0.5, 0.5, 0.2)), ["move", "up", "click"]);
  step(handAt(0.5, 0.5, 0.02));
  let out = [];
  for (let i = 0; i < 8; i++) out.push(...handStep(s, handAt(0.5, 0.5 - i * 0.03, 0.02), 0, 1000, 500));
  const scroll = out.filter(a => a[0] === "scroll");
  assert.ok(scroll.length && scroll.every(a => a[1] > 0), "moving the hand up scrolls down the page");
  assert.deepEqual(step(handAt(0.5, 0.3, 0.2)), ["move", "up"], "no click after a drag");
  assert.deepEqual(handStep(s, null, 0, 1000, 500), [], "no hand, nothing");
});

test("an open palm or a fist held for 0.9 s fires once; a fist holds the cursor still", () => {
  const s = {}, names = out => out.map(a => a[0]);
  handStep(s, handAt(0.5, 0.5, 0.2, "Open_Palm"), 0, 1000, 500);
  assert.deepEqual(names(handStep(s, handAt(0.5, 0.5, 0.2, "Open_Palm"), 500, 1000, 500)), ["move"]);
  assert.deepEqual(names(handStep(s, handAt(0.5, 0.5, 0.2, "Open_Palm"), 950, 1000, 500)), ["move", "palette"]);
  assert.deepEqual(names(handStep(s, handAt(0.5, 0.5, 0.2, "Open_Palm"), 2000, 1000, 500)), ["move"], "only once per hold");
  const x = s.x;
  handStep(s, handAt(0.2, 0.2, 0.01, "Closed_Fist"), 3000, 1000, 500);
  assert.equal(s.x, x, "cursor stays");
  assert.ok(!s.pinched, "a fist is not a pinch");
  assert.deepEqual(names(handStep(s, handAt(0.2, 0.2, 0.01, "Closed_Fist"), 3950, 1000, 500)), ["move", "close"]);
});
