import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  APP_BAR_BASE,
  PERFORATION_CENTER_SPACING,
  PERFORATION_DIAMETER,
  POSTMARK_DATE_FONT,
  POSTMARK_MAX_FONT_MULTIPLIER,
  POSTMARK_MIN_FONT_SCALE,
  POSTMARK_PREVIOUS_DATE_FONT,
  POSTMARK_ROTATION_DEG,
  TAB_ROW_BASE,
  TEAR_RADIUS,
  cappedTextLineHeight,
  postmarkDiameter,
  recordStubWidth,
  structuralSize,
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
  assert.equal(postmarkDiameter(2), 66);
  assert.equal(TEAR_RADIUS, 7);
  assert.equal(PERFORATION_DIAMETER, 2);
  assert.equal(PERFORATION_CENTER_SPACING, 5);
  assert.equal(POSTMARK_ROTATION_DEG, -8);
  assert.equal(POSTMARK_PREVIOUS_DATE_FONT, POSTMARK_DATE_FONT - 1);
  assert.equal(POSTMARK_MAX_FONT_MULTIPLIER, 1.15);
  assert.equal(POSTMARK_MIN_FONT_SCALE, 0.8);
  assert.equal(structuralSize(APP_BAR_BASE, 1), 52);
  assert.equal(structuralSize(APP_BAR_BASE, 1.3), 67.6);
  assert.equal(structuralSize(APP_BAR_BASE, 2), 67.6);
  assert.equal(structuralSize(TAB_ROW_BASE, 1.3), 83.2);
  assert.equal(cappedTextLineHeight(30, 1, true), 30);
  assert.equal(cappedTextLineHeight(30, 1.3, true), 30);
  assert.equal(cappedTextLineHeight(30, 2, true), 19.5);
  assert.equal(cappedTextLineHeight(30, 1.3, false), 39);
});
