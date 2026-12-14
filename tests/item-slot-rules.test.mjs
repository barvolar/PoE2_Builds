import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {slots} from '../src/store/profiles.mjs';
import {checkItemSlot,checkEquippedItem,partitionItemsBySlot} from '../src/store/item-slot-rules.mjs';

const item=(itemClass,language='en')=>language==='ru'?'Класс предмета: '+itemClass+'\nРедкость: Редкий\nПроверочный предмет\n--------\nУровень предмета: 10':
 'Item Class: '+itemClass+'\nRarity: Rare\nSample\n--------\nItem Level: 10';
const verified=JSON.parse(await readFile(new URL('../data/presets/verified-starter.json',import.meta.url),'utf8'));
const declared={
 set1main:['One Hand Swords','Одноручные мечи'],set1off:['Tower Shields','Ростовые щиты'],
 set2main:['Bows','Луки'],set2off:['Quivers','Колчаны'],
 set3main:['Talismans','Талисманы'],set3off:['Foci','Фокусы'],
 helmet:['Helmets','Шлемы'],body:['Body Armours','Нательные доспехи'],gloves:['Gloves','Перчатки'],boots:['Boots','Сапоги'],
 belt:['Belts','Пояса'],amulet:['Amulets','Амулеты'],ring1:['Rings','Кольца'],ring2:['Rings','Кольца'],
 charm1:['Charms','Обереги'],charm2:['Charms','Обереги'],charm3:['Charms','Обереги'],
 flaskLife:['Life Flasks','Флаконы жизни'],flaskMana:['Mana Flasks','Флаконы маны'],
};

test('exact RU and EN equipment classes checked in every existing slot including all three weapon sets',()=>{
 assert.deepEqual(Object.keys(declared).sort(),[...slots].sort());
 for(const [slot,[en,ru]] of Object.entries(declared)){
  assert.equal(checkItemSlot(slot,item(en)).ok,true,slot+' / '+en);
  assert.equal(checkItemSlot(slot,item(ru,'ru')).ok,true,slot+' / '+ru);
 }
});
test('authentic Russian starter sword/armour keep true slots and cannot cross categories',()=>{
 for(const [slot,raw] of Object.entries(verified.items))assert.equal(checkItemSlot(slot,raw).ok,true,slot);
 assert.equal(checkItemSlot('body',verified.items.set1main).ok,false);
 assert.equal(checkItemSlot('set3main',verified.items.body).ok,false);
 assert.equal(checkItemSlot('helmet',verified.items.gloves).ok,false);
 assert.deepEqual(partitionItemsBySlot(verified.items),{equipped:verified.items,rejected:[]});
});
test('armour, jewellery, charms, and flask types cannot be interchanged',()=>{
 for(const [slot,raw] of [
  ['body',item('Boots')],['flaskLife',item('Mana Flasks')],['flaskMana',item('Флаконы жизни','ru')],
  ['ring1',item('Amulets')],['amulet',item('Кольца','ru')],['belt',item('Обереги','ru')],
  ['charm1',item('Талисманы','ru')],['set1main',item('Обереги','ru')],['charm3',item('Talismans')],
  ['charm2',item('Life Flasks')],['set2off',item('Crossbows')],['set1main',item('Шлемы','ru')]
 ])assert.equal(checkItemSlot(slot,raw).ok,false,slot+' / '+raw);
});
test('1.0 shield subclasses are accepted offhand only, including backward-compatible old Shields',()=>{
 for(const name of ['Shields','Tower Shields','Crest Shields','Targes','Bucklers','Щиты','Ростовые щиты','Гербовые щиты','Тарджеты','Баклеры']){
  const raw=item(name,/[А-я]/.test(name)?'ru':'en');
  assert.equal(checkItemSlot('set2off',raw).ok,true,name);
  assert.equal(checkItemSlot('set2main',raw).ok,false,name);
  assert.equal(checkItemSlot('body',raw).ok,false,name);
 }
});
test('unknown, ambiguous and missing classes are rejected; substring resemblance and item name give no permission',()=>{
 assert.match(checkItemSlot('body','Rarity: Rare\nBody Armour').reason,/Класс предмета/);
 assert.match(checkItemSlot('body',item('Cloth Body Armours Bonus')).reason,/не поддерживается/);
 assert.match(checkItemSlot('body',item('Skill Gems')).reason,/не поддерживается/);
 assert.match(checkItemSlot('body','Item Class: Bows\n'+item('Body Armours')).reason,/несколько/);
 assert.match(checkItemSlot('bad-slot',item('Boots')).reason,/Неизвестный слот/);
 assert.equal(checkItemSlot('flaskLife',item(' LIFE \u00a0  FLASKS ', 'en')).ok,true);
});
test('old invalid slot loadouts partition without losing the exact raw item text',()=>{
 const bad=verified.items.set1main,good=verified.items.body;
 const old={body:bad,helmet:good,set2main:bad};
 const result=partitionItemsBySlot(old);
 assert.deepEqual(result.equipped,{set2main:bad});
 assert.deepEqual(result.rejected.map(x=>[x.slot,x.text]),[['body',bad],['helmet',good]]);
 assert.ok(result.rejected.every(x=>x.reason.includes('нельзя надеть')));
 assert.deepEqual(old,{body:bad,helmet:good,set2main:bad});
});
test('paired checks use the same weapon set and validate the interaction when replacing either hand',()=>{
 const bow=item('Bows'),sword=item('One Hand Swords'),quiver=item('Quivers'),shield=item('Crest Shields');
 assert.equal(checkEquippedItem('set2off',quiver,{set2main:bow}).ok,true);
 assert.match(checkEquippedItem('set2off',quiver,{set1main:bow,set2main:sword}).reason,/вместе с луком/);
 assert.match(checkEquippedItem('set2main',sword,{set2off:quiver}).reason,/вместе с луком/);
 assert.equal(checkEquippedItem('set3main',bow,{set3off:shield}).ok,false);
 assert.equal(checkEquippedItem('set3off',shield,{set3main:sword}).ok,true);
 assert.equal(checkEquippedItem('set1off',sword,{set1main:sword}).ok,true);
 assert.equal(checkEquippedItem('set1off',sword,{set1main:item('Wands')}).ok,false);
 assert.equal(checkEquippedItem('set1off',shield,{set1main:item('Quarterstaves')}).ok,false);
});
test('exceptional hand combinations require explicit passive state',()=>{
 const shield=item('Tower Shields'),greatSword=item('Two Hand Swords'),staff=item('Staves'),focus=item('Foci');
 const talisman=item('Talismans'),sceptre=item('Sceptres'),bow=item('Bows'),wand=item('Wands');
 assert.equal(checkEquippedItem('set1off',greatSword,{set1main:greatSword}).ok,false);
 assert.equal(checkEquippedItem('set1off',shield,{set1main:greatSword},{giantsBlood:true}).ok,true);
 assert.equal(checkEquippedItem('set1off',greatSword,{set1main:greatSword},{giantsBlood:true}).ok,true);
 assert.equal(checkEquippedItem('set1off',focus,{set1main:staff},{instrumentsOfPower:true}).ok,true);
 assert.equal(checkEquippedItem('set1off',sceptre,{set1main:talisman}).ok,false);
 assert.equal(checkEquippedItem('set1off',sceptre,{set1main:talisman},{lordOfTheWilds:true}).ok,true);
 assert.equal(checkEquippedItem('set1off',sceptre.replace('Rare','Unique'),{set1main:talisman},{lordOfTheWilds:true}).ok,false);
 assert.equal(checkEquippedItem('set1off',wand,{set1main:bow}).ok,false);
 assert.equal(checkEquippedItem('set1off',wand,{set1main:bow},{arcaneArchery:true}).ok,true);
});
