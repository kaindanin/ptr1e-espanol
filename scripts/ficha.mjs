const templates = new Set([
  "trainer-sheet.hbs", "trainer-sheet-compact.hbs",
  "pokemon-sheet.hbs", "pokemon-sheet-compact.hbs"
].map(name => `systems/ptu/static/templates/actor/${name}`));

const headerLabels = new Map([
  ["dex-screen", ["Dex", "Pokédex"]],
  ["party-screen", ["Party", "Equipo"]],
  ["training-screen", ["Training", "Entrenamiento"]],
  ["heal-character", ["Heal", "Curar"]]
]);

const health = [
  ["system.tempHp.value", "Temp HP", "PS temporales"],
  ["system.health.value", "Current HP", "PS actuales"],
  ["system.health.max", "Max HP", "PS máximos"]
];

function isSpanishPTR(app) {
  return globalThis.game?.system?.id === "ptu"
    && globalThis.game?.i18n?.lang === "es"
    && ["character", "pokemon"].includes(app?.actor?.type)
    && templates.has(app.template);
}

Hooks.on("getApplicationHeaderButtons", (app, buttons) => {
  if (!isSpanishPTR(app) || !Array.isArray(buttons)) return;
  for (const button of buttons) {
    const translation = headerLabels.get(button.class);
    if (translation && button.label === translation[0]) button.label = translation[1];
  }
});

Hooks.on("renderActorSheet", (app, html) => {
  if (!isSpanishPTR(app)) return;
  const root = html?.querySelectorAll ? html : html?.[0];
  if (!root?.querySelectorAll) return;
  for (const box of root.querySelectorAll(".swsh-box")) {
    const body = box.querySelector(":scope > .swsh-body");
    if (!body) continue;
    const inputs = health.map(([name]) => body.querySelector(`input[name="${name}"]`));
    if (inputs.some(input => !input)) continue;
    const row = body.previousElementSibling;
    if (!row?.matches(".swsh-header")) continue;
    for (const [index, [, original, translation]] of health.entries()) {
      const field = inputs[index];
      if (field.getAttribute("placeholder") === original) field.setAttribute("placeholder", translation);
      const cell = row.children[index];
      if (!cell) continue;
      const label = cell.querySelector(":scope > b") ?? cell;
      for (const node of label.childNodes) {
        if (node.nodeType === Node.TEXT_NODE && node.textContent.trim() === original) {
          node.textContent = node.textContent.replace(original, translation);
        }
      }
    }
  }
});

Hooks.on("renderItemSheet", (app, html) => {
  if (globalThis.game?.system?.id !== "ptu" || globalThis.game?.i18n?.lang !== "es"
    || app.item?.type !== "species"
    || app.template !== "systems/ptu/static/templates/item/species-sheet.hbs") return;

  const root = html?.querySelectorAll ? html : html?.[0];
  if (!root?.querySelectorAll) return;

  const names = new Map();
  for (const row of root.querySelectorAll(
    '.tab[data-tab="moves"] li.move-item[data-item-uuid], '
    + '.tab[data-tab="abilities"] li.ability-item[data-item-uuid], '
    + '.tab[data-tab="capabilities"] li.capability-item[data-item-uuid]'
  )) {
    const uuid = row.dataset.itemUuid;
    const label = row.querySelector(":scope > .item-name > h4");
    if (!uuid || !label) continue;

    if (!names.has(uuid)) names.set(uuid, resolveSpeciesItemName(uuid));
    void names.get(uuid).then(name => {
      if (name) label.textContent = name;
    });
  }
});

async function resolveSpeciesItemName(uuid) {
  try {
    const document = await foundry.utils.fromUuid(uuid);
    return document?.name?.trim();
  } catch {
    // A missing or inaccessible link keeps the label supplied by PTR.
    return undefined;
  }
}
