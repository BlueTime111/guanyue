import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  PERFORATION_CENTER_SPACING,
  PERFORATION_DIAMETER,
  POSTMARK_ROTATION_DEG,
  TEAR_RADIUS,
  postmarkDiameter,
  recordStubWidth,
  ticketScale,
} from './ticket.ts';

test('票根结构尺寸按字号倍数夹在 1 和 1.3', () => {
  assert.equal(ticketScale(0.8), 1);
  assert.equal(ticketScale(1), 1);
  assert.equal(ticketScale(1.3), 1.3);
  assert.equal(ticketScale(2), 1.3);
  assert.equal(recordStubWidth(1), 56);
  assert.equal(recordStubWidth(1.3), 62);
  assert.equal(recordStubWidth(2), 62);
  assert.equal(postmarkDiameter(1), 58);
  assert.equal(postmarkDiameter(1.3), 66);
  assert.equal(TEAR_RADIUS, 7);
  assert.equal(PERFORATION_DIAMETER, 2);
  assert.equal(PERFORATION_CENTER_SPACING, 5);
  assert.equal(POSTMARK_ROTATION_DEG, -8);
});
