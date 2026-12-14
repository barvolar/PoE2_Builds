import { readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import test from 'node:test';
import assert from 'node:assert/strict';
import { POB2_XML_LIMIT, readPob2Build } from '../src/import/pob2.mjs';

const fixture = suffix => readFileSync(new URL('./fixtures/pob2-v025.' + suffix, import.meta.url), 'utf8');
const xml = fixture('xml'), code = fixture('txt');
const pack = text => deflateSync(text).toString('base64url');
const expectWarning = (dto, key) => assert(dto.warnings.some(w => w.code === key), 'missing warning ' + key);
const doc = body => '<PathOfBuilding2><Build level="20"/>' + body + '</PathOfBuilding2>';

test('reads actual pinned PoB2 serializer output without applying stats or configuration', async () => {
  const out = await readPob2Build(xml);
  assert.deepEqual(out.character, { level: 31, className: 'Witch', ascendancyName: 'Infernalist', mainSocketGroup: 1, targetVersion: '0_1' });
  assert.deepEqual(out.source, { kind: 'pob2-xml', xml });
  assert.equal(out.items.activeSetId, '3');
  assert.equal(out.items.weaponSet, 2);
  assert.deepEqual(out.items.sets[1].slots[1], { name: 'Weapon 1 Swap', itemId: '1', active: null, note: 'Тест & резерв' });
  assert.equal(out.items.byId['1'].raw, 'Rarity: RARE\nFixture Wand\nAttuned Wand\nImplicits: 0\nAdds 2 to 2 Physical Damage to Spells');
  const active = out.skills.sets[0].groups[0];
  assert.equal(out.skills.activeSetId, '4');
  assert.equal(active.mainActiveSkill, 2);
  assert.deepEqual(active.weaponSets, [false, true, false]);
  assert.equal(active.gems[0].gemId, 'Metadata/Items/Gem/SkillGemFireball');
  assert.equal(active.gems[0].skillId, 'FireballPlayer');
  assert.equal(active.gems[0].variantId, 'Fireball');
  assert.equal(active.gems[0].level, 6);
  assert.equal(active.gems[0].quality, 10);
  assert.equal(active.gems[1].enabled, false);
  assert.equal(out.trees.activeSpecIndex, 1);
  const tree = out.trees.specs[0];
  assert.equal(tree.treeVersion, '1_0');
  assert.equal(tree.compatible, true);
  assert.equal(tree.allocationReadable, true);
  assert.equal(tree.ascendancyInternalId, 'Witch1');
  assert.deepEqual(tree.nodes, ['4739', '18845']);
  assert.deepEqual(tree.weaponSets, [[], ['18845'], []]);
  expectWarning(out, 'weapon-passives');
  expectWarning(out, 'combat-config');
  expectWarning(out, 'other-item-sets');
});

test('decodes the zlib + Base64URL PoB2 code with or without padding and line wrapping', async () => {
  const out = await readPob2Build(code);
  assert.deepEqual(out.source, { kind: 'pob2-code', xml });
  assert.deepEqual(await readPob2Build(code.trim().replace(/=+$/, '').replace(/.{1,76}/g, '$&\r\n')), out);
});

test('treats a different build targetVersion separately from the tree version', async () => {
  const mismatch = await readPob2Build(xml, { expectedTreeVersion: '0_4' });
  assert.equal(mismatch.trees.specs[0].compatible, false);
  expectWarning(mismatch, 'tree-version');
  const badSplit = await readPob2Build(xml.replace('<WeaponSet2 nodes="18845"/>', '<WeaponSet2 nodes="999999"/>'));
  assert.equal(badSplit.trees.specs[0].allocationReadable, false);
  expectWarning(badSplit, 'tree-allocation');
  const old = await readPob2Build(xml.replace(' nodes="4739,18845"', ''));
  assert.equal(old.trees.specs[0].allocationReadable, false);
  assert.match(old.source.xml, /fixture-not-a-link/);
  const manual = await readPob2Build(xml.replace('<WeaponSet2 nodes="18845"/>', '<WeaponSet3 nodes="18845"/>'));
  assert.deepEqual(manual.trees.specs[0].weaponSets, [[], [], ['18845']]);
});

test('preserves unknown sections, data and markup as source text without executing or retrieving anything', async () => {
  const input = doc('<Unknown href="https://invalid.invalid/"><![CDATA[<script>globalThis.problem=true</script>]]></Unknown>');
  const out = await readPob2Build(input);
  assert.equal(out.source.xml, input);
  assert.equal(globalThis.problem, undefined);
  const attrs = doc('<Skills><SkillSet id="1" title="&#x1F31F; &amp;amp;"/></Skills>');
  assert.equal((await readPob2Build(attrs)).skills.sets[0].title, '🌟 &amp;');
  const inherited = doc('<Items><Item id="1" __proto__="isolated">test</Item></Items>');
  const dto = await readPob2Build(inherited);
  assert.equal(dto.items.byId['__proto__'], undefined);
  assert.equal(dto.items.byId['1'].attributes.__proto__, 'isolated');
  assert.equal(Object.getPrototypeOf(dto.items.byId['1'].attributes), Object.prototype);
});

test('rejects links, PoB1, DTD, external entities, processing instructions, and invalid XML', async () => {
  for (const bad of [
    'https://pobb.in/example',
    'https://example.test/PathOfBuilding2.xml',
    '<PathOfBuilding><Build/></PathOfBuilding>',
    '<!DOCTYPE PathOfBuilding2 SYSTEM "file:///etc/passwd">' + doc(''),
    '<!DOCTYPE PathOfBuilding2 [<!ENTITY zz SYSTEM "https://invalid.invalid/zz">]>' + doc('&zz;'),
    '<?xml-stylesheet type="text/xsl" href="https://invalid.invalid/zz"?>' + doc(''),
    doc('<Unknown text="&zz;"/>'),
    doc('<Unknown text="&#0;"/>'),
    doc('<Unknown xmlns="urn:bogus"/>'),
    doc('<Unknown a="1" a="2"/>'),
    doc('<Unknown><Extra></Unknown>'),
    doc('') + doc(''),
    '<PathOfBuilding2/>',
    '<PathOfBuilding2><Build/><Build/></PathOfBuilding2>',
    doc('<Items><Item id="1">first</Item><Item id="1">second</Item></Items>'),
    doc('<Tree>' + '<Spec>'.repeat(33) + '</Spec>'.repeat(33) + '</Tree>'),
    doc('<A/>'.repeat(18000)),
  ]) await assert.rejects(() => readPob2Build(bad), Error, bad.slice(0, 100));
});

test('checks both byte lengths and canceling streamed decompression of a compressible oversized input', async () => {
  const multibyte = doc('<Notes>' + 'й'.repeat(POB2_XML_LIMIT / 2) + '</Notes>');
  const excessive = pack(doc('<Notes>' + 'a'.repeat(POB2_XML_LIMIT + 10) + '</Notes>'));
  assert(excessive.length < 2000);
  await assert.rejects(() => readPob2Build(multibyte), /размер/);
  await assert.rejects(() => readPob2Build(excessive), /размер/);
  await assert.rejects(() => readPob2Build('a'.repeat(701000)), /размер/);
  await assert.rejects(() => readPob2Build(pack(Buffer.from([0xff, 0xc3, 0xa9]))), /повреждён/);
  await assert.rejects(() => readPob2Build(code.trim().slice(0, -30)), /повреждён/);
});

test('preserves suspicious or unsupported variant fields and emits warnings for missing targets', async () => {
  const input = doc('<Items activeItemSet="404"><Item id="1" variant="2" variantAlt2="3">Some item\n<ModRange id="1" range="0.5"/></Item>'
    + '<ItemSet id="5"><Slot name="Boots" itemId="999"/></ItemSet></Items>'
    + '<Skills activeSkillSet="404"><SkillSet id="1" title="one"/><SkillSet id="2" title="two"/></Skills>');
  const out = await readPob2Build(input);
  assert.equal(out.items.byId['1'].raw, 'Some item');
  assert.deepEqual(out.items.byId['1'].modRanges, [{ id: '1', range: '0.5' }]);
  assert.equal(out.items.byId['1'].attributes.variantAlt2, '3');
  for (const key of ['dangling-item-id', 'item-variants', 'active-items', 'active-skills', 'other-skill-sets']) expectWarning(out, key);
});
