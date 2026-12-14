// Experimental direct-hit model; not GGG engine verified.
export function skillCoefficient(skill,level){
 if(!skill||!Number.isInteger(level)||level<skill.minLevel||level>=skill.minLevel+skill.coefficients.length)throw Error("Уровень камня вне проверенной таблицы");
 return skill.coefficients[level-skill.minLevel]/100;
}

export function skillDamage(skill,p){
 const types=["physical","fire","cold","lightning","chaos"];
 const finite=(v,min,max)=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max;
 if(!finite(p.globalIncreased,-100,100000)||!finite(p.globalMore,0,100)||!finite(p.critChance,0,100)||!finite(p.critMultiplier,1,100)||!finite(p.hitChance,0,100)||!finite(p.cycleTime,.001,3600)||!Number.isInteger(p.hits)||!finite(p.hits,1,10000))throw Error("Некорректные параметры");
 let coef=skillCoefficient(skill,p.level), conversion=skill.id==="charged-slash"?.75:0, stageFactor=1, dualFactor=1;
 if(skill.id==="worldcutter"){if(!Number.isInteger(p.stage)||!finite(p.stage,1,3))throw Error("Стадия 1–3");stageFactor=1+1.5*(p.stage-1)}
 if(p.dual){if(!["cyclone","charged-slash"].includes(skill.id))throw Error("Режим двух мечей не смоделирован для этого умения");if(skill.id==="charged-slash")dualFactor=p.readied?.8:.7}
 const base={},output={};
 for(const t of types){const a=p.weapon[t]||[0,0];if(!Array.isArray(a)||a.length!==2||!finite(a[0],0,1e9)||!finite(a[1],a[0],1e9))throw Error("Некорректный диапазон "+t);base[t]=(a[0]+a[1])/2}
 const moved=base.physical*conversion;base.physical-=moved;base.lightning+=moved;
 for(const t of types){const inc=p.typeIncreased?.[t]??0,factor=p.effective?.[t]??1;if(!finite(inc,-100,100000)||1+(p.globalIncreased+inc)/100<0||!finite(factor,0,10))throw Error("Некорректный множитель "+t);output[t]=base[t]*coef*stageFactor*dualFactor*(1+(p.globalIncreased+inc)/100)*p.globalMore*factor}
 const nonCrit=Object.values(output).reduce((a,b)=>a+b,0), expectedHit=nonCrit*(1+p.critChance/100*(p.critMultiplier-1))*p.hitChance/100;
 // Eviscerate ramp is an additive-per-previous-strike interpretation; actual strike sequence must be supplied.
 const total=expectedHit*(skill.id==="eviscerate"?p.hits+.05*p.hits*(p.hits-1)/2:p.hits);
 return {nonCrit,expectedHit,total,dps:total/p.cycleTime,components:output,coefficient:coef,stageFactor};
}
