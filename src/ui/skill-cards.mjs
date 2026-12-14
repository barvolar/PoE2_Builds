/**
 * Compact list of supported calculation models, not a list of equipped gems.
 * Caller owns build state, weapon/level controls, and the verified art mapping.
 */
export function renderSkillCards(container, {skills, selectedId, supportEnabled, icons = {}, onSelect}) {
  const document = container.ownerDocument;
  const previous = document.activeElement;
  const restoreFocus = previous?.matches('button[data-skill-id]') && container.contains(previous);
  let selectedCard;
  const cards = skills.map(({id, name, type}) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'skill-card';
    card.dataset.skillId = id;
    const selected = id === selectedId;
    card.setAttribute('aria-pressed', String(selected));
    if (selected) selectedCard = card;

    const heading = document.createElement('span');
    heading.className = 'skill-card-heading';
    const icon = Object.hasOwn(icons, id) ? icons[id] : null;
    if (typeof icon === 'string' && icon.trim()) {
      const art = document.createElement('img');
      art.className = 'skill-card-icon';
      art.width = art.height = 32;
      art.alt = '';
      art.decoding = 'async';
      art.referrerPolicy = 'no-referrer';
      art.addEventListener('error', () => art.remove(), {once: true});
      art.src = icon;
      heading.append(art);
    }

    const captions = document.createElement('span');
    captions.className = 'skill-card-captions';
    const title = document.createElement('strong');
    title.className = 'skill-card-title';
    title.textContent = name;
    const category = document.createElement('span');
    category.className = 'skill-card-type';
    category.textContent = type || 'Активное умение';
    captions.append(title, category);
    heading.append(captions);
    card.append(heading);

    if (selected && supportEnabled) {
      const supports = document.createElement('span');
      supports.className = 'skill-card-supports';
      const support = document.createElement('span');
      support.className = 'skill-card-support';
      support.textContent = 'Elemental Armament I';
      supports.append(support);
      card.append(supports);
    }

    card.addEventListener('click', () => { if (!selected) onSelect(id); });
    return card;
  });
  container.replaceChildren(...cards);
  if (restoreFocus) (selectedCard ?? cards[0])?.focus({preventScroll: true});
}
