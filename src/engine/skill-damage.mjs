// Experimental direct-hit model; not GGG engine verified.
export function skillCoefficient(skill,level,mode='base'){
 if(!skill||!Number.isInteger(level)||level<skill.minLevel||level>=skill.minLevel+skill.coefficients.length)throw Error("Уровень камня вне проверенной таблицы");
 const table=skill.id==='charged-slash'&&mode==='projectiles'?skill.projectileCoefficients:skill.id==='charged-slash'&&mode==='ready'?skill.readyCoefficients:skill.coefficients;
 if(!table||!Number.isFinite(table[level-skill.minLevel]))throw Error('Коэффициент режима неизвестен');
 return table[level-skill.minLevel]/100;
}

export function skillDamage(skill,p){
 const types=["physical","fire","cold","lightning","chaos"];
 const finite=(v,min,max)=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max;
 if(!finite(p.globalIncreased,-100,100000)||!finite(p.globalMore,0,100)||!finite(p.critChance,0,100)||!finite(p.critMultiplier,1,100)||!finite(p.hitChance,0,100)||!finite(p.cycleTime,.001,3600)||!Number.isInteger(p.hits)||!finite(p.hits,1,10000))throw Error("Некорректные параметры");
 const mode=skill.id==='charged-slash'?(p.mode??(p.readied?'ready':'base')):'base';
 if(!['base','ready','projectiles'].includes(mode))throw Error('Неизвестный режим');
 if(p.elementalArmament!==undefined&&typeof p.elementalArmament!=='boolean')throw Error('Некорректная поддержка');
 let coef=skillCoefficient(skill,p.level,mode), conversion=skill.id==='charged-slash'?(mode==='projectiles'?1:.75):0, stageFactor=1, dualFactor=1;
 const attackSpeedFactor=skill.id==='charged-slash'?(mode==='base'?1.15:mode==='ready'?.6:1):null;
 if(skill.id==="worldcutter"){if(!Number.isInteger(p.stage)||!finite(p.stage,1,3))throw Error("Стадия 1–3");stageFactor=1+1.5*(p.stage-1)}
 if(p.dual){if(!["cyclone","charged-slash"].includes(skill.id))throw Error("Режим двух мечей не смоделирован для этого умения");if(skill.id==="charged-slash"){if(mode==="projectiles")throw Error("Снаряды с двумя мечами пока не моделируются");dualFactor=mode==="ready"?.8:.7}}
 const base={},ranges={},output={},outputRanges={};
 for(const t of types){const a=p.weapon[t]||[0,0];if(!Array.isArray(a)||a.length!==2||!finite(a[0],0,1e9)||!finite(a[1],a[0],1e9))throw Error("Некорректный диапазон "+t);const extra=p.added?.[t]??[0,0];if(!Array.isArray(extra)||extra.length!==2||!finite(extra[0],0,1e9)||!finite(extra[1],extra[0],1e9))throw Error("Некорректный дополнительный урон "+t);ranges[t]=[a[0]+extra[0],a[1]+extra[1]];base[t]=(ranges[t][0]+ranges[t][1])/2}
 const moved=base.physical*conversion;base.physical-=moved;base.lightning+=moved;
 const physicalBefore=[...ranges.physical];ranges.physical=physicalBefore.map(x=>x*(1-conversion));ranges.lightning=ranges.lightning.map((x,i)=>x+physicalBefore[i]*conversion);
 for(const t of types){const inc=p.typeIncreased?.[t]??0,factor=p.effective?.[t]??1;if(!finite(inc,-100,100000)||1+(p.globalIncreased+inc)/100<0||!finite(factor,0,10))throw Error("Некорректный множитель "+t);const multiplier=coef*stageFactor*dualFactor*(1+(p.globalIncreased+inc)/100)*p.globalMore*factor*(p.elementalArmament&&["fire","cold","lightning"].includes(t)?1.2:1);output[t]=base[t]*multiplier;outputRanges[t]=ranges[t].map(x=>x*multiplier)}
 const nonCrit=Object.values(output).reduce((a,b)=>a+b,0), expectedHit=nonCrit*(1+p.critChance/100*(p.critMultiplier-1))*p.hitChance/100;
 // Eviscerate ramp is an additive-per-previous-strike interpretation; actual strike sequence must be supplied.
 const total=expectedHit*(skill.id==="eviscerate"?p.hits+.05*p.hits*(p.hits-1)/2:p.hits);
 return {nonCrit,expectedHit,total,dps:total/p.cycleTime,components:output,ranges:outputRanges,coefficient:coef,stageFactor,attackSpeedFactor,mode};
}
