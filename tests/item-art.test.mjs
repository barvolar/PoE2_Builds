import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parseEquipment} from '../src/import/equipment.mjs';
import {resolveItemArt,itemArtCatalog} from '../src/data/item-art.mjs';
const sample=JSON.parse(await readFile(new URL('../data/presets/verified-starter.json',import.meta.url),'utf8'));
test('every equipped starter item resolves to verified original artwork',()=>{
 assert.equal(Object.keys(sample.items).length,5);
 for(const [slot,raw] of Object.entries(sample.items)){
  const art=resolveItemArt(parseEquipment(raw));assert.ok(art,slot);
  assert.match(art.url,/^https:\/\/cdn\.poe2db\.tw\/image\/Art\/2DItems\/.+\.webp$/);
 }
});
test('unknown, mismatched and unverified unique items do not show misleading art',()=>{
 assert.equal(resolveItemArt(null),null);
 assert.equal(resolveItemArt({itemClass:'Шлемы',rarity:'Редкий',name:'Неизвестный',base:'Широкий меч'}),null);
 assert.equal(resolveItemArt({itemClass:'Одноручные мечи',rarity:'Уникальный',name:'Неизвестный',base:'Широкий меч'}),null);
 assert.equal(resolveItemArt({itemClass:'Одноручные мечи',rarity:'Rare',name:'Широкий меч',base:'Неизвестный'}),null);
});
test('Russian magic affixes and English base names resolve',()=>{
 assert.equal(resolveItemArt({itemClass:'Двуручные мечи',rarity:'Волшебный',name:'Рассекающий Ржавый длинный меч впитывания'}).names[1],'Corroded Longsword');
 assert.equal(resolveItemArt({itemClass:'Two Handed Swords',rarity:'Normal',name:'Corroded Longsword'}).names[0],'Ржавый длинный меч');
 assert.equal(new Set(itemArtCatalog.map(r=>r.url)).size,itemArtCatalog.length);
});

test('unique art is matched by unique name and not by normal base name',()=>{
 const art=resolveItemArt({itemClass:'Одноручные мечи',rarity:'Уникальный',name:'Зелёный бивень',base:'Алтарный меч'});
 assert.ok(art?.unique);
 assert.match(art.url,/Greentusk\.webp$/);
 assert.equal(resolveItemArt({itemClass:'Одноручные мечи',rarity:'Редкий',name:'Зелёный бивень',base:'Алтарный меч'}),null);
});
test('unverified magic item does not inherit a partial base match',()=>{
 assert.equal(resolveItemArt({itemClass:'Одноручные мечи',rarity:'Волшебный',name:'Рассекающий Обугленный короткий меч впитывания'}),null);
});
