"""Generate synthetic test data with real PoB2 v0.25.0 save methods.

Usage: python generate-pob2-v025.py /path/to/pinned/PoB2/source
Requires Python Lupa with LuaJIT 2.1, but not the graphical PoB2 runtime.
Run only against trusted upstream source pinned to commit
9a094f80853e72e5ca4a71530363dd5ea478dcb0. No user build is involved.
"""
import pathlib
import re
import sys
import zlib
from base64 import urlsafe_b64encode
from lupa.luajit21 import LuaRuntime

upstream = pathlib.Path(sys.argv[1]).resolve()
out = pathlib.Path(__file__).parent
runtime = LuaRuntime(unpack_returned_tuples=True)
xml_file = str(upstream / "runtime/lua/xml.lua")
runtime.globals().xml_file = xml_file
runtime.execute("""
t_insert = table.insert
function pairsSortByKey(t)
 local keys = {}
 for k in pairs(t) do table.insert(keys, k) end
 table.sort(keys)
 local i = 0
 return function() i = i + 1; local k = keys[i]; if k then return k, t[k] end end
end
common = {xml=dofile(xml_file)}
buildMode = {}; PassiveSpecClass = {}; ItemsTabClass = {}; SkillsTabClass = {};
TreeTabClass = {}; ConfigTabClass = {};
""")
for file, fn in [
    ("Modules/Build.lua", "buildMode:Save"),
    ("Modules/Build.lua", "buildMode:SaveDB"),
    ("Classes/PassiveSpec.lua", "PassiveSpecClass:Save"),
    ("Classes/TreeTab.lua", "TreeTabClass:Save"),
    ("Classes/ItemsTab.lua", "ItemsTabClass:Save"),
    ("Classes/SkillsTab.lua", "SkillsTabClass:Save"),
    ("Classes/ConfigTab.lua", "ConfigTabClass:Save"),
]:
    source = (upstream / "src" / file).read_text()
    pattern = r"^function " + re.escape(fn) + r"\([^\n]*\)\n.*?^end$"
    runtime.execute(re.search(pattern, source, re.M | re.S)[0])

runtime.execute("""
local a = {allocMode=0}
local b = {allocMode=2}
local spec = setmetatable({
 title="Дерево & роли", treeVersion="1_0", curClassId=1, curAscendClassId=1,
 curClassName="Witch", curAscendClassName="Infernalist", curSecondaryAscendClassId=0,
 tree={classes={[1]={integerId=1,classes={[1]={internalId="Witch1"}}}}},
 allocNodes={[4739]=a,[18845]=b}, nodes={[4739]=a,[18845]=b},
 masterySelections={}, jewels={}, nodeNotes={[4739]="Сохранить текст <узла>."},
 EncodeURL=function() return "https://www.pathofexile.com/passive-skill-tree/fixture-not-a-link" end,
}, {__index=PassiveSpecClass})
local treeTab=setmetatable({activeSpec=1,specList={spec}}, {__index=TreeTabClass})

local dataItem = {
 raw="Rarity: RARE\\nFixture Wand\\nAttuned Wand\\nImplicits: 0\\nAdds 2 to 2 Physical Damage to Spells",
 buffModLines={}, enchantModLines={}, runeModLines={}, implicitModLines={},
 explicitModLines={}, BuildAndParseRaw=function() end,
}
local empty = {selItemId=0}
local slot = {selItemId=1,note="Тест & резерв"}
local itemsTab=setmetatable({
 activeItemSetId=3,activeItemSet={weaponSet=2}, itemOrderList={1}, items={[1]=dataItem},
 itemSetOrderList={1,3}, orderedSlots={{slotName="Weapon 1"},{slotName="Weapon 1 Swap"},{slotName="Weapon 1 Set 3"}},
 itemSets={
  [1]={title="Несвязанный набор",weaponSet=1,["Weapon 1"]=slot,["Weapon 1 Swap"]=empty,["Weapon 1 Set 3"]=empty},
  [3]={title="Акт 3",weaponSet=2,["Weapon 1"]=empty,["Weapon 1 Swap"]=slot,["Weapon 1 Set 3"]=empty},
 }, runeSlotOrder={}, tradeQuery={},
}, {__index=ItemsTabClass})

local skill = {enabled=true,label="Огонь",set1=false,set2=true,set3=false,mainActiveSkill=2,mainActiveSkillCalcs=2,
 gemList={
  {nameSpec="Fireball",skillId="FireballPlayer",gemData={gameId="Metadata/Items/Gem/SkillGemFireball",variantId="Fireball"},
    level=6,quality=10,enabled=true,note="набор & эффект"},
  {nameSpec="Controlled Destruction",skillId="SupportControlledDestructionPlayer",
    gemData={gameId="Metadata/Items/Gems/SupportGemControlledDestruction",variantId="ControlledDestructionSupport"},
    level=1,quality=0,enabled=false},
 }}
local skillsTab=setmetatable({
 activeSkillSetId=4, defaultGemLevel="normalMaximum", defaultGemQuality=0,
 skillSetOrderList={4}, skillSets={[4]={title="Акт 3",socketGroupList={skill}}},
}, {__index=SkillsTabClass})
local configTab=setmetatable({
 activeConfigSetId=1,configSetOrderList={1}, configSets={[1]={title="Проверка",input={enemyArmour=1000},placeholder={}}},
 GetDefaultState=function() return nil end,
}, {__index=ConfigTabClass})
local build=setmetatable({
 targetVersion="0_1",viewMode="TREE",characterLevel=31,characterLevelAutoMode=false, mainSocketGroup=1,
 spec=spec,spectreList={},beastList={},displayStats={},extraSaveStats={},
 calcsTab={mainEnv={},mainOutput={},calcsOutput={}},
 timelessData={jewelType={},conquerorType={},jewelSocket={},fallbackWeightMode={}},
 savers={Tree=treeTab,Items=itemsTab,Skills=skillsTab,Config=configTab},
}, {__index=buildMode})
fixture=build:SaveDB("code")
""")
xml = runtime.globals().fixture.encode("utf-8")
(out / "pob2-v025.xml").write_bytes(xml)
(out / "pob2-v025.txt").write_bytes(urlsafe_b64encode(zlib.compress(xml)) + b"\n")
