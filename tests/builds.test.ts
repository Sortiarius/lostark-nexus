import { test } from 'node:test';
import assert from 'node:assert/strict';
import { equivalentSectionId } from '../src/lib/builds.ts';

const sections = [
  { id: 'overview', level: 2 },
  { id: 'skills', level: 2 },
  { id: 'core', level: 3 },
  { id: 'detail', level: 4 },
  { id: 'counter', level: 3 },
  { id: 'dps', level: 2 },
];

test('matches the same section id', () => {
  assert.equal(equivalentSectionId(sections, 'dps', ['overview', 'dps']), 'dps');
  assert.equal(equivalentSectionId(sections, 'counter', ['skills', 'counter']), 'counter');
});

test('falls back to enclosing sections only, never siblings', () => {
  assert.equal(equivalentSectionId(sections, 'counter', ['overview', 'skills', 'core', 'detail']), 'skills');
  assert.equal(equivalentSectionId(sections, 'detail', ['skills', 'core']), 'core');
});

test('returns undefined without a match', () => {
  assert.equal(equivalentSectionId(sections, 'dps', ['overview', 'skills']), undefined);
  assert.equal(equivalentSectionId(sections, 'counter', ['overview']), undefined);
  assert.equal(equivalentSectionId(sections, 'unknown', ['overview']), undefined);
});
