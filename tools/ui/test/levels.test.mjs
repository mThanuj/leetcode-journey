import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isOverdue, levelWidth, overallPercent, weakest } from '../public/levels.mjs';

test('levelWidth scales a 0-5 level to the bar width and clamps outside the range', () => {
  assert.equal(levelWidth(0), 0);
  assert.equal(levelWidth(3), 60);
  assert.equal(levelWidth(5), 100);
  assert.equal(levelWidth(4, 50), 40);
  assert.equal(levelWidth(-2), 0);
  assert.equal(levelWidth(9), 100);
});

test('overallPercent is the sum of levels over the maximum, rounded', () => {
  const levels = [4, 4, 3, 3, 3, 2].map((level) => ({ level }));
  assert.equal(overallPercent(levels), 63);
  assert.equal(overallPercent([]), 0);
});

test('weakest returns the first subskill with the lowest level, or null', () => {
  const skills = [{ name: 'a', level: 3 }, { name: 'b', level: 2 }, { name: 'c', level: 2 }];
  assert.equal(weakest(skills).name, 'b');
  assert.equal(weakest([]), null);
});

test('isOverdue compares ISO dates and ignores a missing due date', () => {
  assert.equal(isOverdue('2027-01-02', '2027-01-03'), true);
  assert.equal(isOverdue('2027-01-03', '2027-01-03'), false);
  assert.equal(isOverdue(null, '2027-01-03'), false);
});
