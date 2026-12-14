-- Fixture based on Path of Building Community v0.25.0 spec/System/TestOffence_spec.lua.
-- Copyright (c) 2016 David Gowor. MIT notice and source: see docs/POB_ENGINE.md.
io.read=function() return nil end
dofile('HeadlessWrapper.lua')
assert(newBuild, 'upstream failed to boot')
newBuild()
build.itemsTab:CreateDisplayItemFromRaw('New Item\nAttuned Wand\nAdds 2 to 2 Physical Damage to Spells')
build.itemsTab:AddDisplayItem()
build.skillsTab:PasteSocketGroup('Fireball 20/0  1')
build.configTab.input.customMods='25% of Physical Damage Converted to Cold Damage'
build.configTab:BuildModList()
runCallback('OnFrame')
local o=assert(build.calcsTab.mainOutput)
assert(o.PhysicalMinBase==2 and o.ColdSummedMinBase==0.5)
assert(type(o.TotalDPS)=='number' and o.TotalDPS>0)
print(require('dkjson').encode({engine='PoB2',rev='9a094f80853e72e5ca4a71530363dd5ea478dcb0',hitDps=o.TotalDPS,physicalMinBase=o.PhysicalMinBase,coldSummedMinBase=o.ColdSummedMinBase}))
