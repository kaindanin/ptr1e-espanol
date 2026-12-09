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

function isSpanishPTR() {
  return globalThis.game?.system?.id === "ptu" && globalThis.game?.i18n?.lang === "es";
}

function isActorSheet(app) {
  return isSpanishPTR()
    && ["character", "pokemon"].includes(app?.actor?.type)
    && templates.has(app.template);
}

Hooks.on("getApplicationHeaderButtons", (app, buttons) => {
  if (!Array.isArray(buttons)) return;
  let labels;
  if (isSpeciesSheet(app)) labels = speciesHeaderLabels;
  else if (isActorSheet(app)) labels = headerLabels;
  if (!labels) return;
  for (const button of buttons) {
    const translation = labels.get(button.class);
    if (translation && button.label === translation[0]) button.label = translation[1];
  }
});

Hooks.on("renderActorSheet", (app, html) => {
  if (!isActorSheet(app)) return;
  const root = html?.querySelectorAll ? html : html?.[0];
  if (!root?.querySelectorAll) return;
  if (app.actor.type === "character") translateTrainerSheet(root);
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

function isSpeciesSheet(app) {
  return isSpanishPTR() && app.item?.type === "species"
    && app.template === "systems/ptu/static/templates/item/species-sheet.hbs";
}

Hooks.on("renderItemSheet", (app, html) => {
  if (!isSpeciesSheet(app)) return;

  const root = html?.querySelectorAll ? html : html?.[0];
  if (!root?.querySelectorAll) return;

  translateSpeciesSheet(root);
  const frame = app.element?.querySelectorAll ? app.element : app.element?.[0];
  if (frame?.querySelectorAll) {
    translateText(frame, [
      [".window-header .header-button.to-chat", "Send to Chat", "Enviar al chat"],
      [".window-header .header-button.import", "Import", "Importar"]
    ]);
  }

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

const speciesHeaderLabels = new Map([
  [".to-chat", ["Send to Chat", "Enviar al chat"]],
  ["import", ["Import", "Importar"]]
]);

function translateText(root, labels) {
  for (const [selector, original, translation] of labels) {
    for (const element of root.querySelectorAll(selector)) {
      for (const node of element.childNodes) {
        if (node.nodeType === Node.TEXT_NODE && node.textContent.trim() === original) {
          node.textContent = node.textContent.replace(original, translation);
        }
      }
    }
  }
}

function translateTabs(root, tabs) {
  for (const [tab, original, translation] of tabs) {
    for (const link of root.querySelectorAll(`nav.tabs a[data-tab="${tab}"]`)) {
      if (link.title === original) link.title = translation;
    }
  }
}

function translateSpeciesSheet(root) {
  translateTabs(root, [
    ["overview", "Overview", "Resumen"],
    ["capabilities", "Capabilities & Other", "Capacidades y otros"],
    ["evolutions", "Evolutions", "Evoluciones"],
    ["moves", "Moves", "Movimientos"],
    ["abilities", "Abilities", "Habilidades"],
    ["rules", "Rules", "Reglas"]
  ]);
  translateText(root, [
    [".skills .skill-row > b.skill", "Skill", "Competencia"],
    [".skills .skill-row > b.dice", "Dice", "Dados"],
    [".moves .item-list-header > .move-level > b", "Level", "Nivel"],
    [".evolutions .item-list-header > .evolution-level > b", "Level", "Nivel"],
    [".evolutions .item-list-header > .evolution-restriction > b", "Restriction", "Restricción"],
    [".evolutions .item-list-header > .evolution-item > b", "Item", "Objeto"],
    [".rules .details > .source > label", "Source", "Fuente"],
    [".rules .details > .sourceId > label", "Source ID", "ID de origen"],
    ['.rules .details > .enabled > label[for="system.enabled"]', "Enabled", "Activado"]
  ]);
  const name = root.querySelector('.sheet-body > header input[name="name"]');
  if (name?.placeholder === "Name") name.placeholder = "Nombre";
}

function translateTrainerSheet(root) {
  translateTabs(root, [
    ["stats", "Stats", "Estadísticas"],
    ["inventory", "Inventory", "Inventario"],
    ["features", "Features", "Rasgos"],
    ["combat", "Combat", "Combate"],
    ["moves", "Moves", "Movimientos"],
    ["contests", "Contests", "Concursos"],
    ["dex", "Dex", "Pokédex"],
    ["effects", "Effects", "Efectos"]
  ]);
  const itemPrefix = game.i18n.localize("ITEM.TypeItemPlural") + ": ";
  translateText(root, [
    ['.tab[data-tab="inventory"] .item-list-header > h3.title', itemPrefix + "Equipment", itemPrefix + "Equipamiento"],
    ['.tab[data-tab="inventory"] .item-list-header > h3.title', itemPrefix + "Key", itemPrefix + "Objetos clave"]
  ]);
  for (const control of root.querySelectorAll("a.item-control.item-to-chat[title]")) {
    if (/^Send (?:[a-z]+ )?to chat$/i.test(control.title)) control.title = "Enviar al chat";
  }
  for (const control of root.querySelectorAll('a.item-settings[data-setting="columns"][title="Settings"]')) {
    control.title = "Configurar columnas";
  }
}

Hooks.on("renderInventoryConfigSheet", (app, html) => {
  if (!isSpanishPTR() || app.object?.actor?.type !== "character"
    || app.template !== "systems/ptu/static/templates/config/inventory-config-sheet.hbs") return;
  const root = html?.querySelectorAll ? html : html?.[0];
  if (!root?.querySelectorAll) return;
  translateText(root, [
    ['.swsh-box[data-column="one"] > .swsh-header > b', "Left Column", "Columna izquierda"],
    ['.swsh-box[data-column="two"] > .swsh-header > b', "Right Column", "Columna derecha"],
    ['.swsh-box[data-column="available"] > .swsh-header > b', "Available", "Disponibles"],
    ['li.category[data-category="Equipment"] > .item-name > h4', "Equipment", "Equipamiento"],
    ['li.category[data-category="Key"] > .item-name > h4', "Key", "Objetos clave"]
  ]);
  for (const [selector, label] of [
    [".move-available", "Mover a disponibles"],
    [".move-one", "Mover a la columna izquierda"],
    [".move-two", "Mover a la columna derecha"]
  ]) {
    for (const control of root.querySelectorAll(`a.item-control${selector}[title="Move to Available"]`)) {
      control.title = label;
    }
  }
});
