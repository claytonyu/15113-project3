import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cameraOffset } from '../../src/ui/camera.ts';

test('the camera centers the target when the map is larger than the view', () => {
  // Map 1000px, view 400px, target at 500px: map shifts so 500 lands at 200.
  assert.equal(cameraOffset(500, 1000, 400), -300);
});

test('the camera stops at the map edges', () => {
  assert.equal(cameraOffset(20, 1000, 400), 0);
  assert.equal(cameraOffset(990, 1000, 400), -600);
});

test('the start inset lets the first tiles scroll clear of the overlay', () => {
  assert.equal(cameraOffset(20, 1000, 400, 60), 60);
  // The far edge and the middle are unaffected.
  assert.equal(cameraOffset(990, 1000, 400, 60), -600);
  assert.equal(cameraOffset(500, 1000, 400, 60), -300);
});

test('a map smaller than the view is centered after the inset', () => {
  assert.equal(cameraOffset(50, 200, 400), 100);
  assert.equal(cameraOffset(50, 200, 400, 60), 130);
});
