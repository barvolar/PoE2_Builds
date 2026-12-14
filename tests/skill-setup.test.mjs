import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {slots} from '../src/store/profiles.mjs';
import {defaultBuild,validateWorkspace} from '../src/store/workspace.mjs';
import {addCalculationSkill,addUnmodeledSkill,calculationProfile,getActiveSkill,selectActiveSkill,setSkillEnabled,validateSkillSetup} from '../src/store/skill-setup.mjs';
const catalog=JSON.parse(await readFile(new URL('../data/catalog.json',import.meta.url)));
const starter=JSON.parse(await readFile(new URL('../data/presets/verified-starter.json',import.meta.url)));
const models=catalog.skills;

test('legacy saves migrate only their configured skill, with matching level, support and selected hand',()=>{
 const legacy={...starter,weaponSlot:'set3off',mode:'projectiles'};
 const setup=validateSkillSetup(undefined,legacy,models);
 assert.equal(setup.set,'set3');
 assert.deepEqual(setup.sets.set1.groups,[]);
 assert.equal(setup.sets.set3.groups.length,1);
 assert.equal(getActiveSkill(setup).settings.support,true);
 assert.equal(getActiveSkill(setup).settings.weaponSlot,'set3off');
 assert.equal(calculationProfile({...legacy,skillSetup:setup}).mode,'projectiles');
});

test('each kit and profile maintains active group and its own calculation options',()=>{
 const model=id=>models.find(x=>x.id===id);
 const p=defaultBuild('a','A');
 assert.equal(getActiveSkill(p.skillSetup),null);
 assert.throws(()=>calculationProfile(p),/Нет активных/);
 addCalculationSkill(p.skillSetup,model('charged-slash'));
 getActiveSkill(p.skillSetup).settings.mode='ready';
 addCalculationSkill(p.skillSetup,model('cyclone'));
 assert.equal(calculationProfile(p).skill,'cyclone');
 selectActiveSkill(p.skillSetup,'charged-slash');
 assert.equal(calculationProfile(p).mode,'ready');
 p.skillSetup.set='set2';addCalculationSkill(p.skillSetup,model('worldcutter'));
 assert.equal(calculationProfile(p).weaponSlot,'set2main');
 assert.throws(()=>selectActiveSkill(p.skillSetup,'charged-slash'),/не активно/);
 const exported={schema:1,treeCommit:'test',active:'a',profiles:[p,defaultBuild('b','B')]};
 const [q,other]=validateWorkspace(JSON.parse(JSON.stringify(exported)),slots,models).profiles;
 assert.equal(calculationProfile(q).skill,'worldcutter');
 assert.equal(getActiveSkill(other.skillSetup),null);
 q.skillSetup.set='set1';assert.equal(calculationProfile(q).mode,'ready');
 assert.deepEqual(q.skillSetup.sets.set1.groups.map(g=>g.id),['charged-slash','cyclone']);
 setSkillEnabled(q.skillSetup,'charged-slash',false);
 assert.equal(calculationProfile(q).skill,'cyclone');
 setSkillEnabled(q.skillSetup,'cyclone',false);
 assert.equal(getActiveSkill(q.skillSetup),null);
});

test('explicit unmodeled active survives JSON; no false fallback model or support entry',()=>{
 const p=defaultBuild('a','A');
 addCalculationSkill(p.skillSetup,models[0]);
 addUnmodeledSkill(p.skillSetup,'custom_test','Ледяная бомба',models);
 assert.throws(()=>addUnmodeledSkill(p.skillSetup,'custom_support','Elemental Armament I',models),/не поддержки/);
 assert.throws(()=>addUnmodeledSkill(p.skillSetup,'custom_support','Камень поддержки',models),/не поддержки/);
 const setup=validateSkillSetup(JSON.parse(JSON.stringify(p.skillSetup)),p,models);
 assert.equal(getActiveSkill(setup).name,'Ледяная бомба');
 assert.throws(()=>calculationProfile({...p,skillSetup:setup}),/нет модели DPS/);
 setSkillEnabled(setup,'custom_test',false);
 assert.equal(getActiveSkill(setup).id,models[0].id);
});

test('rejects imported calculation options referencing a different weapon set',()=>{
 const p=defaultBuild('a','A');addCalculationSkill(p.skillSetup,models[0]);
 getActiveSkill(p.skillSetup).settings.weaponSlot='set2main';
 assert.throws(()=>validateSkillSetup(p.skillSetup,p,models),/Некорректные настройки умения/);
});
