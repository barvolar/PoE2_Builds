// Generic single-hit expectation model. No claim of game-specific accuracy.
export function calculateAttack(input) {
  const limits={min:[0,1e9],max:[0,1e9],aps:[0,1000],coefficient:[0,1000],increased:[-100,100000],more:[0,10000],critChance:[0,100],critMultiplier:[100,10000],hitChance:[0,100],effectiveDamageFactor:[0,100]};
  for (const [key,[lo,hi]] of Object.entries(limits)) {
    if (!Number.isFinite(input[key]) || input[key]<lo || input[key]>hi) throw new RangeError("Некорректное значение: "+key);
  }
  if(input.max<input.min) throw new RangeError("Максимум урона меньше минимума");
  const base=(input.min+input.max)/2;
  const damageOnHit=base*input.coefficient/100*(1+input.increased/100)*input.more/100*input.effectiveDamageFactor;
  const averageHit=damageOnHit*(1+input.critChance/100*(input.critMultiplier/100-1));
  return {base,damageOnHit,averageHit,expectedPerAttack:averageHit*input.hitChance/100,dps:averageHit*input.hitChance/100*input.aps};
}
