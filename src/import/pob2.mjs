// PoB2 v0.25.0 SaveDB/ImportTab compatible local reader. No HTTP, DOM, or side effects.
export const POB2_XML_LIMIT = 1024 * 1024;
const CODE_LIMIT = 700000;
const MAX_ELEMENTS = 18000;
const MAX_DEPTH = 32;
const MAX_ATTRS = 72;
const XML_SPACE = /^[ \t\r\n]*$/;
const BAD_XML_CHAR = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/u;

function fail(message) { throw new Error(message); }
function tooBig() { return fail('Файл PoB2 превышает допустимый размер (до 1 МБ XML).'); }
function checkSize(xml) {
  if (xml.length > POB2_XML_LIMIT || new TextEncoder().encode(xml).length > POB2_XML_LIMIT) tooBig();
}

async function decodeCode(input) {
  const code = input.replace(/[ \t\r\n]/g, '');
  if (code.length > CODE_LIMIT) tooBig();
  if (!/^[A-Za-z0-9_-]+={0,2}$/.test(code)) fail('Ожидается код билда PoB2 или XML. Ссылки пока не поддерживаются.');
  const chars = code.replace(/=+$/, '').replaceAll('-', '+').replaceAll('_', '/');
  const padding = (4 - chars.length % 4) % 4;
  if (padding === 3 || (code.endsWith('=') && code.length - chars.length !== padding)) fail('Повреждённый код PoB2.');
  let bytes;
  try { bytes = Uint8Array.from(atob(chars + '='.repeat(padding)), c => c.charCodeAt(0)); }
  catch { fail('Повреждённый код PoB2.'); }
  if (typeof DecompressionStream !== 'function') fail('Этот браузер не умеет раскрывать код PoB2. Импортируйте XML.');
  // Only collect bounded streamed output; do not inflate with Response(...).text().
  // Keep the input chunks small as well; one highly compressible chunk can
  // otherwise produce a large burst within a native transform before cancellation.
  let offset = 0;
  const chunks = new ReadableStream({
    pull(controller) {
      if (offset >= bytes.length) controller.close();
      else { controller.enqueue(bytes.subarray(offset, offset + 512)); offset += 512; }
    },
  });
  const reader = chunks.pipeThrough(new DecompressionStream('deflate')).getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  let size = 0, xml = '', exceedsLimit = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.byteLength > POB2_XML_LIMIT) {
        exceedsLimit = true;
        await reader.cancel().catch(() => {});
        tooBig();
      }
      size += value.byteLength;
      xml += decoder.decode(value, { stream: true });
    }
    return xml + decoder.decode();
  } catch (error) {
    await reader.cancel().catch(() => {});
    if (exceedsLimit) throw error;
    fail('Код PoB2 повреждён или использует неподдерживаемое сжатие.');
  } finally { reader.releaseLock(); }
}

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function xmlDecode(value) {
  return value.replace(/&(?:([A-Za-z]+|#[0-9]+|#x[0-9a-fA-F]+);)?/g, (_, key) => {
    if (key && Object.hasOwn(entities, key)) return entities[key];
    if (key?.startsWith('#')) {
      const point = key.startsWith('#x') ? Number.parseInt(key.slice(2), 16) : Number(key.slice(1));
      if (point <= 0x10ffff) {
        const char = String.fromCodePoint(point);
        if (!BAD_XML_CHAR.test(char)) return char;
      }
    }
    fail('Неподдерживаемая символьная ссылка XML.');
  });
}

// Only the flat XML vocabulary written by PoB2: no namespaces, DTD, external
// entities, or arbitrary processing instructions. Never inserts input into a DOM.
function parseXml(xml) {
  if (BAD_XML_CHAR.test(xml)) fail('Недопустимый символ XML.');
  xml = xml.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const declaration = /^<\?xml[ \t\n]+version[ \t\n]*=[ \t\n]*(["'])1\.0\1(?:[ \t\n]+encoding[ \t\n]*=[ \t\n]*(["'])UTF-8\2)?[ \t\n]*\?>/i;
  let pos = xml.match(declaration)?.[0].length ?? 0;
  const stack = [];
  let root = null, count = 0;
  const name = /[A-Za-z_][A-Za-z_0-9.-]*/y;
  const ws = /[ \t\n]+/y;
  function consume(regex) { regex.lastIndex = pos; const m = regex.exec(xml); if (m) pos = regex.lastIndex; return m?.[0]; }
  function syntax() { fail('Некорректная структура XML PoB2.'); }
  function addText(s, cdata = false) {
    if (!stack.length) { if (!XML_SPACE.test(s)) syntax(); return; }
    if (!cdata && s.includes(']]>')) syntax();
    if (s) stack.at(-1).parts.push(cdata ? s : xmlDecode(s));
  }
  while (pos < xml.length) {
    const lt = xml.indexOf('<', pos);
    if (lt < 0) { addText(xml.slice(pos)); break; }
    if (lt > pos) addText(xml.slice(pos, lt));
    pos = lt;
    if (xml.startsWith('<!--', pos)) {
      const end = xml.indexOf('--', pos + 4);
      if (end < 0 || xml[end + 2] !== '>') syntax();
      pos = end + 3; continue;
    }
    if (xml.startsWith('<![CDATA[', pos)) {
      const end = xml.indexOf(']]>', pos + 9);
      if (!stack.length || end < 0) syntax();
      addText(xml.slice(pos + 9, end), true); pos = end + 3; continue;
    }
    if (xml.startsWith('<!', pos) || xml.startsWith('<?', pos)) fail('Объявления и команды XML не поддерживаются.');
    if (xml.startsWith('</', pos)) {
      pos += 2; const tag = consume(name); consume(ws);
      if (!tag || xml[pos++] !== '>' || stack.pop()?.tag !== tag) syntax();
      continue;
    }
    pos++;
    const tag = consume(name);
    if (!tag || ++count > MAX_ELEMENTS || stack.length >= MAX_DEPTH) syntax();
    const el = { tag, attrs: Object.create(null), children: [], parts: [] };
    for (let attrCount = 0;; attrCount++) {
      const spaced = consume(ws);
      const leaf = xml.startsWith('/>', pos);
      if (leaf || xml[pos] === '>') {
        pos += leaf ? 2 : 1;
        if (stack.length) stack.at(-1).children.push(el);
        else { if (root) syntax(); root = el; }
        if (!leaf) stack.push(el);
        break;
      }
      const key = consume(name);
      if (!spaced || !key || key === 'xmlns' || attrCount >= MAX_ATTRS || Object.hasOwn(el.attrs, key)) syntax();
      consume(ws); if (xml[pos++] !== '=') syntax(); consume(ws);
      const q = xml[pos++];
      if (q !== '"' && q !== "'") syntax();
      const end = xml.indexOf(q, pos);
      if (end < 0) syntax();
      const value = xml.slice(pos, end);
      if (value.includes('<')) syntax();
      // PoB's serializer writes literal line breaks in string attributes; keep them.
      el.attrs[key] = xmlDecode(value);
      pos = end + 1;
    }
  }
  if (!root || stack.length) syntax();
  return root;
}

const attr = (el, key) => el?.attrs[key] ?? null;
const kids = (el, tag) => el?.children.filter(n => n.tag === tag) ?? [];
const directText = el => el?.parts.join('').trim() ?? '';
const int = s => /^\d{1,15}$/.test(s ?? '') ? Number(s) : null;
const flag = s => s === 'true' ? true : s === 'false' ? false : null;
const strId = s => /^\d{1,15}$/.test(s ?? '') ? s : null;
function section(el, tag) {
  const n = kids(el, tag);
  if (n.length > 1) fail('В XML PoB2 повторяется раздел ' + tag + '.');
  return n[0];
}
function distinct(records, label) {
  const ids = new Set();
  for (const { id } of records) {
    if (!id || ids.has(id)) fail('Некорректный или повторяющийся идентификатор: ' + label + '.');
    ids.add(id);
  }
  return records;
}

/** Read a direct PoB2 code or UTF-8 XML. No URL fetching; applies no changes.
 * The DTO is a projection; all original data remain in source.xml as text.
 * Tree membership is not validated against the planner's graph here.
 */
export async function readPob2Build(input, { expectedTreeVersion = '1_0' } = {}) {
  if (typeof input !== 'string' || input.length > POB2_XML_LIMIT) tooBig();
  if (!input.trim()) fail('Вставьте код PoB2 или выберите XML.');
  const kind = input.trimStart().startsWith('<') ? 'pob2-xml' : 'pob2-code';
  const xml = kind === 'pob2-xml' ? input : await decodeCode(input);
  checkSize(xml);
  const root = parseXml(xml);
  if (root.tag !== 'PathOfBuilding2') fail('Это не билд Path of Building 2.');
  const build = section(root, 'Build');
  if (!build) fail('В билде PoB2 нет раздела Build.');
  const itemRoot = section(root, 'Items'), skillRoot = section(root, 'Skills'), treeRoot = section(root, 'Tree');
  const cfg = section(root, 'Config');
  const warnings = [];
  const warn = (code, message) => { if (!warnings.some(w => w.code === code)) warnings.push({ code, message }); };
  function listNodes(raw) {
    if (raw === null || raw === '') return [];
    const ids = raw.split(',').map(s => s.trim());
    if (ids.length > 2048 || ids.some(id => !strId(id)) || new Set(ids).size !== ids.length) {
      warn('unreadable-nodes', 'Некорректный список пассивов оставлен только в исходнике.');
      return [];
    }
    return ids;
  }
  const byId = Object.create(null);
  for (const it of distinct(kids(itemRoot, 'Item').map(n => ({
    id: strId(attr(n, 'id')), raw: directText(n), variant: int(attr(n, 'variant')),
    modRanges: kids(n, 'ModRange').map(m => ({ id: strId(attr(m, 'id')), range: attr(m, 'range') })),
    attributes: { ...n.attrs },
  })), 'Item')) byId[it.id] = it;
  const itemSets = distinct(kids(itemRoot, 'ItemSet').map(n => ({
    id: strId(attr(n, 'id')), title: attr(n, 'title'), weaponSet: int(attr(n, 'weaponSet')),
    slots: kids(n, 'Slot').map(s => ({
      name: attr(s, 'name'), itemId: strId(attr(s, 'itemId')), active: flag(attr(s, 'active')), note: attr(s, 'note'),
    })),
  })), 'ItemSet');
  if (itemSets.some(n => n.slots.some(s => s.itemId && s.itemId !== '0' && !Object.hasOwn(byId, s.itemId))))
    warn('dangling-item-id', 'Некоторые слоты ссылаются на отсутствующие предметы.');
  if (itemSets.length > 1)
    warn('other-item-sets', 'В исходнике есть дополнительные наборы предметов.');
  if (Object.values(byId).some(item => item.variant !== null || item.modRanges.length ||
    Object.keys(item.attributes).some(name => /^variantAlt/.test(name))))
    warn('item-variants', 'Параметры вариантов и диапазоны модов PoB2 сохранены, но не пересчитываются автоматически.');
  const skillSets = distinct(kids(skillRoot, 'SkillSet').map(n => ({
    id: strId(attr(n, 'id')), title: attr(n, 'title'),
    groups: kids(n, 'Skill').map(s => ({
      label: attr(s, 'label'), slot: attr(s, 'slot'), source: attr(s, 'source'),
      enabled: flag(attr(s, 'enabled')), removed: flag(attr(s, 'removed')),
      mainActiveSkill: int(attr(s, 'mainActiveSkill')),
      weaponSets: [1, 2, 3].map(i => flag(attr(s, 'set' + i))),
      gems: kids(s, 'Gem').map(g => ({
        name: attr(g, 'nameSpec'), skillId: attr(g, 'skillId'), gemId: attr(g, 'gemId'), variantId: attr(g, 'variantId'),
        level: int(attr(g, 'level')), quality: int(attr(g, 'quality')), enabled: flag(attr(g, 'enabled')),
        attributes: { ...g.attrs },
      })),
    })),
  })), 'SkillSet');
  if (skillSets.length > 1) warn('other-skill-sets', 'В исходнике есть дополнительные наборы умений.');
  const specs = kids(treeRoot, 'Spec').map(n => {
    const treeVersion = attr(n, 'treeVersion'), rawNodes = attr(n, 'nodes');
    const nodes = listNodes(rawNodes);
    const weaponSets = [1, 2, 3].map(i => listNodes(attr(section(n, 'WeaponSet' + i), 'nodes')));
    const masteryEffects = attr(n, 'masteryEffects');
    const sockets = kids(section(n, 'Sockets'), 'Socket')
      .map(s => ({ nodeId: strId(attr(s, 'nodeId')), itemId: strId(attr(s, 'itemId')) }));
    const overrides = section(n, 'Overrides')?.children.map(o => ({ element: o.tag, attributes: { ...o.attrs } })) ?? [];
    const split = weaponSets.flat();
    const compatible = treeVersion !== null && treeVersion === expectedTreeVersion;
    const allocationReadable = rawNodes !== null &&
      (rawNodes === '' || nodes.length > 0) &&
      split.every(i => nodes.includes(i)) && new Set(split).size === split.length &&
      [1, 2, 3].every(i => {
        const s = section(n, 'WeaponSet' + i);
        return !s || attr(s, 'nodes') === '' || weaponSets[i - 1].length > 0;
      }) && !n.children.some(s => /^WeaponSet\d+$/.test(s.tag) && !/^WeaponSet[123]$/.test(s.tag));
    if (!compatible) warn('tree-version', 'Версия дерева PoB2 отличается или неизвестна: перенос узлов требует проверки.');
    if (!allocationReadable) warn('tree-allocation', 'Распределение дерева неоднозначно; оно сохранено только в исходнике.');
    if (sockets.length || overrides.length || masteryEffects || attr(n, 'secondaryAscendClassId') &&
      attr(n, 'secondaryAscendClassId') !== '0' && attr(n, 'secondaryAscendClassId') !== 'nil')
      warn('complex-tree', 'Самоцветы, мастерства и специальные замены узлов требуют отдельной проверки.');
    if (split.length) warn('weapon-passives', 'Пассивы комплектов оружия нельзя засчитывать как обычные узлы.');
    return {
      title: attr(n, 'title'), treeVersion, compatible, allocationReadable,
      classId: int(attr(n, 'classId')), classInternalId: int(attr(n, 'classInternalId')),
      ascendancyId: int(attr(n, 'ascendClassId')), ascendancyInternalId: attr(n, 'ascendancyInternalId'),
      nodes, weaponSets, sockets, masteryEffects, overrides,
    };
  });
  if (specs.length > 1) warn('other-tree-specs', 'В исходнике есть дополнительные варианты дерева.');
  if (kids(cfg, 'ConfigSet').some(c => kids(c, 'Input').length))
    warn('combat-config', 'Условия боя PoB2 сохранены, но не применяются к расчётам этого планировщика.');
  if (kids(build, 'PlayerStat').length || kids(build, 'FullDPSSkill').length)
    warn('calculated-stats', 'Готовые показатели PoB2 не импортируются как результаты расчёта планировщика.');
  let activeSpecIndex = int(attr(treeRoot, 'activeSpec'));
  if (activeSpecIndex !== null && (activeSpecIndex < 1 || activeSpecIndex > specs.length)) {
    warn('active-tree', 'Активный вариант дерева не найден.'); activeSpecIndex = null;
  }
  const activeItemSet = strId(attr(itemRoot, 'activeItemSet'));
  const activeSkillSet = strId(attr(skillRoot, 'activeSkillSet'));
  if (activeItemSet && !itemSets.some(s => s.id === activeItemSet)) warn('active-items', 'Активный набор предметов не найден.');
  if (activeSkillSet && !skillSets.some(s => s.id === activeSkillSet)) warn('active-skills', 'Активный набор умений не найден.');
  return {
    character: {
      level: int(attr(build, 'level')), className: attr(build, 'className'), ascendancyName: attr(build, 'ascendClassName'),
      mainSocketGroup: int(attr(build, 'mainSocketGroup')), targetVersion: attr(build, 'targetVersion'),
    },
    items: { activeSetId: activeItemSet, weaponSet: int(attr(itemRoot, 'weaponSet')), byId, sets: itemSets },
    skills: { activeSetId: activeSkillSet, sets: skillSets },
    trees: { activeSpecIndex, specs },
    source: { kind, xml }, warnings,
  };
}
