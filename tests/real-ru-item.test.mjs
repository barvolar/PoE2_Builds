import test from 'node:test';
import assert from 'node:assert/strict';
import {parseEquipment,weaponSummary,transferableWeapon} from '../src/import/equipment.mjs';
const raw="Класс предмета: Двуручные мечи\nРедкость: Волшебный\nРассекающий Ржавый длинный меч впитывания\n--------\nФизический урон: 12-21 (augmented)\nШанс крит. попадания: 5.00%\nАтак в секунду: 1.30\n--------\nУровень предмета: 3\n--------\n{ Префикс \"Рассекающий\" (Уровень: 9) — Урон, Физический, Атака }\nДобавляет от 3(2-3) до 7(5-7) физического урона\n{ Суффикс \"впитывания\" (Уровень: 8) — Мана }\nДарует 2(2-3) маны за каждого убитого врага";
test('Actual Russian client: magic two-handed sword, advanced affix descriptions',()=>{
 const p=parseEquipment(raw);
 assert.equal(p.itemClass,'Двуручные мечи');
 assert.equal(p.rarity,'Волшебный');
 assert.equal(p.name,'Рассекающий Ржавый длинный меч впитывания');
 assert.equal(p.itemLevel,3);
 assert.deepEqual(p.damage.physical,[12,21]);
 assert.equal(p.crit,5);
 assert.equal(p.aps,1.3);
 assert.deepEqual(p.warnings,[]);
 assert.equal(p.unparsed.length,4);
 assert.ok(p.unparsed.some(x=>x.includes('3(2-3)')));
 assert.ok(p.unparsed.some(x=>x.includes('2(2-3) маны')));
});
test('Actual Russian client: no double counting of local added damage',()=>{
 const p=parseEquipment(raw),w=weaponSummary(p);
 assert.ok(Math.abs(w.physical-21.45)<1e-9);
 assert.ok(Math.abs(w.total-21.45)<1e-9);
 assert.deepEqual(transferableWeapon(p),{physical:[12,21],fire:[0,0],cold:[0,0],lightning:[0,0],chaos:[0,0]});
});
