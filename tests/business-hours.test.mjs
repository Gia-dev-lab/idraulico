import assert from 'node:assert/strict';
import test from 'node:test';
import { getAvailability } from '../src/utils/business-hours.ts';

const weekdayHours = [
  { day: 1, opens: '08:00', closes: '18:00' },
  { day: 2, opens: '08:00', closes: '18:00' },
  { day: 3, opens: '08:00', closes: '18:00' },
  { day: 4, opens: '08:00', closes: '18:00' },
  { day: 5, opens: '08:00', closes: '18:00' },
];

test('reports open during the configured local opening interval', () => {
  const result = getAvailability(weekdayHours, new Date('2026-12-07T08:30:00+01:00'));
  assert.equal(result.state, 'open');
  assert.equal(result.label, 'Pronto intervento attivo');
});

test('treats the closing minute as outside opening hours', () => {
  const result = getAvailability(weekdayHours, new Date('2026-12-07T18:00:00+01:00'));
  assert.equal(result.state, 'closed');
});

test('handles an opening interval that continues past midnight', () => {
  const hours = [{ day: 5, opens: '22:00', closes: '02:00' }];
  const afterMidnight = getAvailability(hours, new Date('2026-12-12T01:00:00+01:00'));
  const atClosing = getAvailability(hours, new Date('2026-12-12T02:00:00+01:00'));
  assert.equal(afterMidnight.state, 'open');
  assert.equal(atClosing.state, 'closed');
});

test('does not imply availability when hours are missing or invalid', () => {
  assert.equal(getAvailability([]).state, 'unconfigured');
  assert.equal(getAvailability([{ day: 7, opens: '09:00', closes: '18:00' }]).state, 'unconfigured');
});
