import {parseEquipment,weaponSummary} from './import/equipment.mjs';
import {slots,readProfiles,writeProfiles,validateProfiles} from './store/profiles.mjs';
const $=id=>document.getElementById(id);
const labels={set1main:'Комплект 1: основная рука',set1off:'Комплект 1: вторая рука',set2main:'Комплект 2: основная рука',set2off:'Комплект 2: вторая рука',set3main:'Комплект 3: основная рука',set3off:'Комплект 3: вторая рука',helmet:'Шлем',body:'Нагрудник',gloves:'Перчатки',boots:'Сапоги',belt:'Пояс',amulet:'Амулет',ring1:'Кольцо 1',ring2:'Кольцо 2',charm1:'Талисман 1',charm2:'Талисман 2',charm3:'Талисман 3',flaskLife:'Флакон здоровья',flaskMana:'Флакон маны'};
let data=readProfiles(),current='set1main';
const active=()=>data.profiles.find(p=>p.id===data.active);
const status=t=>$('status').textContent=t;
const save=()=>{try{writeProfiles(data);status('Сохранено локально')}catch(e){status(e.message)}};
const el=(tag,t)=>{const a=document.createElement(tag);if(t!==undefined)a.textContent=t;return a};
const fmt=v=>v===null||v===undefined?'—':Number(v).toLocaleString('ru-RU',{maximumFractionDigits:2});
function options(select,values){const old=select.value;select.replaceChildren();for(const [v,t] of values){const o=el('option',t);o.value=v;select.append(o)}if([...select.options].some(o=>o.value===old))select.value=old}
function render(){options($('profile'),data.profiles.map(p=>[p.id,p.name]));$('profile').value=data.active;$('delete').disabled=data.profiles.length<=1;$('slots').replaceChildren();for(const id of slots){const b=el('button',labels[id]+(active().items[id]?' ✓':''));b.className='slot'+(id===current?' active':'');b.onclick=()=>{current=id;render()};$('slots').append(b)}$('slotName').textContent=labels[current];$('clipboard').value=active().items[current]||'';preview();compare()}
function preview(){const raw=$('clipboard').value;try{const p=parseEquipment(raw),w=weaponSummary(p);$('preview').textContent=raw?(p.name||'Предмет')+'\n'+(p.itemClass||'')+'\n'+(w?'Физический DPS оружия: '+fmt(w.physical)+'\nСуммарный отображаемый DPS: '+fmt(w.total)+'\n':'')+'Скорость: '+fmt(p.aps)+'; базовый крит: '+fmt(p.crit)+'\n'+(p.warnings.length?'Предупреждения: '+p.warnings.join('; ')+'\n':'')+'Необработанные строки: '+p.unparsed.join('\n'):''}catch(e){$('preview').textContent=e.message}}
function compare(){const parse=id=>{const r=active().items[id];return r?weaponSummary(parseEquipment(r)):null};const a=parse($('a').value),b=parse($('b').value);const box=$('comparison');box.replaceChildren(el('p','A: физ. '+fmt(a?.physical)+' / всего '+fmt(a?.total)),el('p','B: физ. '+fmt(b?.physical)+' / всего '+fmt(b?.total)));if(a&&b&&a.total!==null&&b.total!==null&&a.total>0)box.append(el('strong','B относительно A: '+fmt((b.total/a.total-1)*100)+'%'))}
for(const id of ['a','b'])options($(id),slots.slice(0,6).map(k=>[k,labels[k]]));$('b').value='set2main';$('a').onchange=compare;$('b').onchange=compare;$('clipboard').oninput=preview;
$('save').onclick=()=>{const t=$('clipboard').value;try{parseEquipment(t);active().items[current]=t;save();render()}catch(e){status(e.message)}};
$('clear').onclick=()=>{delete active().items[current];save();render()};
$('profile').onchange=()=>{data.active=$('profile').value;save();render()};
$('new').onclick=()=>{if(data.profiles.length>=30){status('Лимит 30 профилей');return}const name=prompt('Название профиля','Новый билд')?.trim();if(!name||name.length>80)return;const id='p_'+crypto.randomUUID().replaceAll('-','');data.profiles.push({id,name,items:{}});data.active=id;save();render()};
$('rename').onclick=()=>{const n=prompt('Название',active().name)?.trim();if(n&&n.length<=80){active().name=n;save();render()}};
$('delete').onclick=()=>{if(data.profiles.length>1&&confirm('Удалить профиль '+active().name+'?')){data.profiles=data.profiles.filter(p=>p.id!==data.active);data.active=data.profiles[0].id;save();render()}};
$('export').onclick=()=>{const b=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),u=URL.createObjectURL(b),a=el('a');a.href=u;a.download='poe2-gear-profiles.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
$('import').onchange=async()=>{try{const f=$('import').files[0];if(!f)return;if(f.size>8000000)throw Error('Файл слишком большой');const next=validateProfiles(JSON.parse(await f.text()),slots);if(confirm('Заменить все локальные профили?')){data=next;save();render()}}catch(e){status(e.message)}finally{$('import').value=''}};
render();