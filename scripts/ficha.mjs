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
  translateHeader(app, headerLabels);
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
      if (link.dataset.tooltip === original) link.dataset.tooltip = translation;
      // PTR initializes Tooltipster in activateListeners before the render hook.
      const tooltip = globalThis.jQuery?.(link);
      if (link.classList.contains("tooltipstered") && tooltip?.tooltipster
        && tooltip.tooltipster("content") === original) {
        tooltip.tooltipster("content", translation);
      }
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
  const categoryHeadings = '.tab[data-tab="inventory"] .item-list-header > h3.title';
  translateText(root, [...inventoryCategories].flatMap(([original, translation]) => [
    [categoryHeadings, itemPrefix + original, translation],
    [categoryHeadings, original, translation]
  ]));
  translateText(root, [
    ['.tab[data-tab="inventory"] b[for="totalwealth"]', "Total Worth", "Valor total"],
    ['.tab[data-tab="inventory"] h3[for="totalwealth"]',
      "Total Wealth (Including Cost of Items)", "Patrimonio total (incluye el valor de los objetos)"]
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
    ...[...inventoryCategories].map(([original, translation]) =>
      [`li.category[data-category="${original}"] > .item-name > h4`, original, translation])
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

const inventoryCategories = new Map([
  ["Equipment", "Equipamiento"],
  ["Key", "Objetos clave"],
  ["Pokemon Items", "Objetos Pokémon"],
  ["Medical", "Medicinas"],
  ["PokeBalls", "Poké Balls"],
  ["Misc", "Varios"],
  ["TMs", "MT"],
  ["Food", "Comida"],
  ["Money", "Dinero"]
]);

function translateHeader(app, labels) {
  const frame = app.element?.querySelectorAll ? app.element : app.element?.[0];
  if (!frame?.querySelectorAll) return;
  for (const [className, [original, translation]] of labels) {
    const selector = `.window-header .header-button.${className.replace(/^\\./, "")}`;
    translateText(frame, [[selector, original, translation]]);
    for (const control of frame.querySelectorAll(selector)) {
      for (const attribute of ["title", "aria-label", "data-tooltip"]) {
        if (control.getAttribute(attribute) === original) control.setAttribute(attribute, translation);
      }
    }
  }
}

const templatePrefix = "systems/ptu/static/templates/";
const staticTabs = [
  ["overview", "Overview", "Resumen"], ["origin", "Origin", "Origen"],
  ["details", "Details", "Detalles"], ["rules", "Rules", "Reglas"],
  ["stats", "Stats", "Estadísticas"], ["combat", "Combat", "Combate"],
  ["moves", "Moves", "Movimientos"], ["abilities", "Abilities", "Habilidades"],
  ["contests", "Contests", "Concursos"], ["effects", "Effects", "Efectos"],
  ["capabilities", "Capabilities", "Capacidades"], ["extra", "Extra", "Otros"],
  ["spirit", "Friendship & Spirit", "Amistad y espíritu"]
];
const controlTitles = new Map([
  ["Add move", "Añadir movimiento"], ["Edit move", "Editar movimiento"],
  ["Delete move", "Eliminar movimiento"], ["Add Effect", "Añadir efecto"],
  ["Send Effect to chat", "Enviar efecto al chat"], ["Delete Effect", "Eliminar efecto"],
  ["Enable Automation", "Activar automatización"], ["Disable Automation", "Desactivar automatización"],
  ["Equip Item", "Equipar objeto"], ["Unequip Item", "Desequipar objeto"],
  ["Collapse sub-items", "Contraer objetos secundarios"],
  ["Copy to clipboard", "Copiar al portapapeles"],
  ["(Re)generate Slug", "Regenerar slug"], ["Delete Rule", "Eliminar regla"],
  ["Delete Evolution Item", "Eliminar objeto de evolución"],
  ["Sort Name", "Ordenar por nombre"], ["Sort Id", "Ordenar por ID"],
  ["Hide Unknown", "Ocultar desconocidos"], ["Hide Seen", "Ocultar vistos"],
  ["Hide Owned", "Ocultar capturados"]
]);
const applicationTitles = new Map([
  ["config/inventory-config-sheet.hbs", ["Inventory Configuration", "Configuración de inventario"]],
  ["apps/level-up-form.hbs", ["Level-Up Menu!", "Subida de nivel"]],
  ["apps/npc-quick-build-sheet.hbs", ["NPC Quick Build", "Creación rápida de PNJ"]],
  ["apps/party-sheet.hbs", ["Party", "Equipo"]],
  ["apps/species-drag-prompt.hbs", ["Species Drag-In", "Añadir especie"]],
  ["apps/species-mass-generator-sheet.hbs", ["Species Mass-Generator", "Generador masivo de especies"]],
  ["apps/weather.hbs", ["Weather", "Clima"]]
]);

Hooks.on("renderApplication", (app, html) => {
  if (!isSpanishPTR() || !app.template?.startsWith(templatePrefix)) return;
  const template = app.template.slice(templatePrefix.length);
  const root = html?.querySelectorAll ? html : html?.[0];
  if (!root?.querySelectorAll) return;

  if (/^(actor|item)\/[^/]+-sheet(?:-compact)?\.hbs$/.test(template)) {
    translateTabs(root, staticTabs);
    translateText(root, [
      [".rules .details > .source > label", "Source", "Fuente"],
      [".rules .details > .sourceId > label", "Source ID", "ID de origen"],
      ['.rules .details > .enabled > label[for="system.enabled"]', "Enabled", "Activado"],
      [".item-list-header .item-amount > h4", "Slots used:", "Espacios usados:"]
    ]);
    if (template.startsWith("item/")) translateHeader(app, speciesHeaderLabels);
  }

  for (const control of root.querySelectorAll("a.item-control[title], button[title], a.sluggify[title]")) {
    const label = controlTitles.get(control.title);
    if (label) control.title = label;
  }
  for (const input of root.querySelectorAll('input[placeholder="Name"], input[placeholder="Search"]')) {
    input.placeholder = input.placeholder === "Name" ? "Nombre" : "Buscar";
  }
  translateText(root, applicationLabels.get(template) ?? []);
  const title = applicationTitles.get(template);
  const frame = app.element?.querySelectorAll ? app.element : app.element?.[0];
  if (title && frame?.querySelectorAll) translateText(frame, [[".window-header .window-title", ...title]]);
});

const partyLabels = [
  ["h3", "Trainer", "Entrenador"],
  ["small > i", "Drop actors here", "Arrastra actores aquí"],
  ["small > i", "Drop actor here", "Arrastra un actor aquí"]
];
const rollLabels = [
  ["span.mod", "Substitution", "Sustitución"],
  ["span.type", "Roll", "Tirada"],
  ["span.exclude", "Utilize?", "¿Usar?"]
];
const applicationLabels = new Map([
  ["apps/party-sheet.hbs", partyLabels],
  ["apps/pokemon-training-sheet.hbs", [
    ...partyLabels,
    ['label[for="none"]', "None", "Ninguno"],
    ['label[for="agility-training"]', "Agility Training", "Entrenamiento de agilidad"],
    ['label[for="brutal-training"]', "Brutal Training", "Entrenamiento brutal"],
    ['label[for="focused-training"]', "Focused Training", "Entrenamiento de concentración"],
    ['label[for="inspired-training"]', "Inspired Training", "Entrenamiento inspirado"],
    ['button[type="submit"]', "Train!", "¡Entrenar!"]
  ]],
  ["apps/dex-sheet.hbs", [
    [".header-label, .header-label > span", "Search", "Buscar"],
    [".header-label, .header-label > span", "Hide Unknown", "Ocultar desconocidos"],
    [".header-label, .header-label > span", "Hide Seen", "Ocultar vistos"],
    [".header-label, .header-label > span", "Hide Owned", "Ocultar capturados"]
  ]],
  ["chat/check/check-dice-modifiers-dialog.hbs", rollLabels],
  ["chat/check/check-modifiers-dialog.hbs", rollLabels],
  ["chat/damage/damage-modifiers-dialog.hbs", rollLabels]
]);
