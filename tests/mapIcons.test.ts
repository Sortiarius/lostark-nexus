import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveMapIcon } from '../src/lib/mapIcons.ts';
import { plainText, richSegments } from '../src/lib/richText.ts';

const url = (id: string) => `https://cdn.ags.lol/icon/minimap_symbol_${id}.png`;

test('resolves names in any spelling, ids and full slugs', () => {
  for (const ref of ['legion-raid', 'Legion Raid', '1_370', 'Minimap_Symbol_1_370']) {
    const { name, id, src, warning } = resolveMapIcon(ref);
    assert.deepEqual([name, id, src, warning], ['Legion Raid', '1_370', url('1_370'), undefined]);
  }
  assert.equal(resolveMapIcon('chefs-kitchen').name, "Chef's Kitchen");
});

test('keeps the referenced name when icons are shared', () => {
  assert.deepEqual([resolveMapIcon('chaos-rift').name, resolveMapIcon('chaos-rift').id], ['Chaos Rift', '1_38']);
  assert.equal(resolveMapIcon('1_38').name, 'Chaos Dungeon');
  assert.equal(resolveMapIcon('ark-grid-mercenary').id, resolveMapIcon('ark-grid-expert').id);
});

test('warns about unknown and ambiguous names', () => {
  assert.match(resolveMapIcon('').warning ?? '', /without a name or id/);
  const unknown = resolveMapIcon('nope');
  assert.equal(unknown.src, undefined);
  assert.match(unknown.warning ?? '', /no minimap icon/);
  assert.match(resolveMapIcon('normal-quest').warning ?? '', /several icons/);
  assert.equal(resolveMapIcon('ark-grid-expert').warning, undefined);
});

test('parses [[icon:…]] references', () => {
  assert.deepEqual(richSegments('Go to [[icon:legion-raid]] now'), [
    { type: 'text', value: 'Go to ' },
    { type: 'icon', id: 'legion-raid', label: undefined },
    { type: 'text', value: ' now' },
  ]);
  assert.deepEqual(richSegments('[[icon:1_370|nolabel]]'), [{ type: 'icon', id: '1_370', label: false }]);
});

test('reduces [[icon:…]] references to readable text', () => {
  assert.equal(plainText('[[icon:legion-raid]] and [[icon:chaos-rift|Rifts]]'), 'Legion Raid and Rifts');
  assert.equal(plainText('[[icon:legion-raid|nolabel]]Raid'), 'Raid');
});
