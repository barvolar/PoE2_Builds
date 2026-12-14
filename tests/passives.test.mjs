import test from 'node:test';import assert from 'node:assert/strict';import {summarizePassives} from '../src/engine/passives.mjs';const sample=[{"id":"1","name":"Test","stats":["10% increased [Attack] Damage","12% increased [Melee] Damage","5% increased [Physical] Damage","8% increased [ElementalDamage|Elemental Damage]","4% increased [Attack] Speed","7% increased Damage with Two Handed Weapons","15% increased Attack Damage while moving","+5 to Strength","Minions deal 50% increased Damage"]}];
test("global unconditional only",()=>assert.equal((()=>summarizePassives(sample).global===22)(),true));
test("types",()=>assert.equal((()=>summarizePassives(sample).types.physical===5&&summarizePassives(sample).types.lightning===8)(),true));
test("attack speed separate",()=>assert.equal((()=>summarizePassives(sample).attackSpeed===4&&summarizePassives(sample).notApplied.some(x=>x.text.includes("Attack Speed")))(),true));
test("two-hand gating",()=>assert.equal((()=>summarizePassives(sample,"two-hand").global===29)(),true));
test("one-hand gating",()=>assert.equal((()=>summarizePassives(sample,"one-hand").global===22)(),true));
test("conditional ignored",()=>assert.equal((()=>summarizePassives(sample).notApplied.some(x=>x.text.includes("while moving")))(),true));
test("minion ignored",()=>assert.equal((()=>summarizePassives(sample).notApplied.some(x=>x.text.includes("Minions")))(),true));
test("empty",()=>assert.equal((()=>summarizePassives([]).global===0)(),true));
