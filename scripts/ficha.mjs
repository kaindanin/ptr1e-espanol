const templates = new Set([
  "trainer-sheet.hbs", "trainer-sheet-compact.hbs",
  "pokemon-sheet.hbs", "pokemon-sheet-compact.hbs"
].map(name => `systems/ptu/static/templates/actor/${name}`));

const headerLabels = new Map([
  ["dex-screen", ["Dex", "Pokédex"]],
  ["party-screen", ["Party", "Equipo"]],
  ["training-screen", ["Training", "Entrenamiento"]],
  ["heal-character", ["Heal", "Curar"]],
  ["open-notes", ["Notes", "Notas"]],
  ["configure-creature", ["Configure", "Configurar"]]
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
  if (app.template === partyTemplate && isSpanishPTR()) labels = partyHeaderLabels;
  else if (isSpeciesSheet(app) || isPTRMoveSheet(app)) {
    labels = speciesHeaderLabels;
  }
  else if (isActorSheet(app)) labels = headerLabels;
  if (!labels) return;
  for (const button of buttons) {
    const translation = labels.get(button.class)
      ?? (button.class === "to-chat" ? labels.get(".to-chat") : undefined);
    if (translation && button.label === translation[0]) button.label = translation[1];
  }
});

Hooks.on("renderActorSheet", (app, html) => {
  if (!isActorSheet(app)) return;
  const root = html?.querySelectorAll ? html : html?.[0];
  if (!root?.querySelectorAll) return;
  if (app.actor.type === "character") {
    translateTrainerSheet(root);
    translateTrainerDetails(root);
  }
  translateHeader(app, headerLabels);
  if (isTargetVersion()) {
    translatePTRControls(root);
    translateActorMoveControls(root, app);
  }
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
  if (!isSpanishPTR()) return;
  const root = html?.querySelectorAll ? html : html?.[0];
  if (!root?.querySelectorAll) return;
  if (isTargetVersion() && sheetItem(app)?.documentName === "Item"
    && root.querySelector("nav.tabs")) translatePTRControls(root);
  if (!isSpeciesSheet(app)) return;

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
  ["Hide Owned", "Ocultar capturados"], ["Settings", "Ajustes"],
  ["This item has automation!", "Este elemento tiene automatización."],
  ["This item has disabled automation!", "La automatización de este elemento está desactivada."],
  ["Condition Overriden", "Condición sustituida"],
  ["Move to Available", "Mover a disponibles"],
  ["Trainer Image", "Imagen del entrenador"], ["Feature Item", "Rasgo"],
  ["Edge Item", "Umbral"], ["Roll Table", "Tabla de tirada"],
  ["Standard Action", "Acción estándar"], ["Shift Action", "Acción de desplazamiento"],
  ["Swift Action", "Acción rápida"], ["Feats", "Rasgos"], ["Abilities", "Habilidades"],
  ["Moves", "Movimientos"], ["Items", "Objetos"],
  ["Toggle Acted", "Marcar o desmarcar como actuado"]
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

  if (isTargetVersion()) translatePTRControls(root);
  for (const input of root.querySelectorAll('input[placeholder="Name"], input[placeholder="Search"]')) {
    input.placeholder = input.placeholder === "Name" ? "Nombre" : "Buscar";
  }
  translateText(root, applicationLabels.get(template) ?? []);
  if (app.template === partyTemplate) translatePartySheet(app, root);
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

const partyTemplate = templatePrefix + "apps/party-sheet.hbs";
const partyHeaderLabels = new Map([["party-download", ["Download Party", "Descargar equipo"]]]);

const statLabels = [
  ["hp", "PS"], ["atk", "ATQ"], ["def", "DEF"], ["spatk", "ATQ ESP"],
  ["spdef", "DEF ESP"], ["spd", "VEL"]
];

function translateTrainerDetails(root) {
  translateText(root, [
    [".item-list-header .item-amount > h4", "Slots used:", "Espacios usados:"],
    [".swsh-header > h3, .swsh-header > b", "HP Guidelines", "Referencias de PS"],
    ['.hp-guidelines label[for="1/10th"]', "Tick", "Fracción de PS"],
    ...["1/16", "1/10", "1/8", "3/10", "1/4"].map(fraction =>
      [`.hp-guidelines label[for="${fraction}th"]`, fraction + "th", fraction]),
    ...statLabels.flatMap(([key, label]) => {
      const selector = `.stats.key label[for="system.stats.${key}.value"], .stats.key label[for="system.stats.${key}.base"]`;
      return [[selector, key, label], [selector, key.toUpperCase(), label]];
    })
  ]);
  for (const option of root.querySelectorAll('select[name^="system.background."] option')) {
    // HTML options must have an explicit value before their text is changed.
    if (!option.hasAttribute("value") || !/^[a-z]+(?:Ed)?$/.test(option.value)) continue;
    const key = `PTU.Skills.${option.value}`;
    const label = game.i18n.localize(key);
    if (label !== key) option.textContent = label;
  }
  for (const element of root.querySelectorAll('.tab[data-tab="contests"] .header-item.item')) {
    const original = element.textContent.trim();
    if (!["Cool", "Tough", "Beauty", "Smart", "Cute"].includes(original)) continue;
    element.textContent = game.i18n.localize(`PTU.Contests.${original}`);
  }

  const struggleHeading = game.i18n.localize("ITEM.TypeStrugglePlural");
  for (const heading of root.querySelectorAll('.tab[data-tab="moves"] .item-list-header')) {
    if (heading.querySelector("h3.title")?.textContent.trim() !== struggleHeading) continue;
    const list = heading.nextElementSibling;
    if (!list?.matches("ol.move-list")) continue;
    for (const name of list.querySelectorAll(":scope > li .move-info > .item-name > h4")) {
      if (/^Struggle \([^)]+\)$/.test(name.textContent.trim())) {
        name.textContent = name.textContent.replace("Struggle", "Forcejeo");
      }
    }

  }
}



function translatePartySheet(app, root) {
  translateHeader(app, partyHeaderLabels);
  rememberOpenPartyFolders(app);
  for (const box of root.querySelectorAll(".party-list.droppable[data-party-status]")) {
    const [original, label] = partyGroups.get(box.dataset.partyStatus) ?? [];
    if (!label || !box.previousElementSibling?.matches("h3")) continue;
    translateText(box.parentElement, [[":scope > h3", original, label]]);
  }
  for (const element of root.querySelectorAll(".party-item .labels > small, h3 > span")) {
    for (const node of element.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE) continue;
      node.textContent = node.textContent.replace(/^\s*Level: (?=\d)/, "Nivel: ")
        .replace(/^\s*Average Level: (?=\d)/, "Nivel medio: ");
    }
  }
}

const partyGroups = new Map([
  ["party", ["Party", "Equipo"]], ["boxed", ["Boxed", "En caja"]],
  ["available", ["Available", "Disponibles"]]
]);

const directoryButtons = [
  ["#actors .ptu-button-row button.import-party", "Import Party", "Importar equipo"],
  ["#actors .ptu-button-row button.mass-generator", "Pkmn Generator", "Generador Pokémon"],
  ["#actors .ptu-button-row button.quick-build", "NPC Quick Build", "Creación rápida de PNJ"],
  ["#actors .ptu-button-row button.pokemon-training", "Pokemon Training", "Entrenamiento Pokémon"],
  ["#items .directory-header button.mass-import", "Mass Import", "Importación masiva"],
  [".compendium-sidebar .directory-footer button.compendium-browser-btn",
    "Compendium Browser", "Explorador de compendios"]
];

const knownPartyFolders = new Map();
const partyFolderNames = new Map([["Party", "Equipo"], ["Box", "Caja"]]);
const packFolderNames = new Map([
  ["Automation & Information", ["Automatización e información", ["journals", "references", "macros", "effects"]]],
  ["Items", ["Objetos", ["abilities", "capabilities", "items", "moves", "edges", "feats", "poke-edges", "species", "spirit-actions"]]],
  ["Rolltables", ["Tablas de tiradas", ["habitats", "rolltables"]]]
]);

function refreshDirectoryFolders() {
  if (!isSpanishPTR()) return;
  for (const root of document.querySelectorAll("#actors, #journal, #compendium, .actors-sidebar, .compendium-sidebar")) {
    translateDirectoryFolders(root);
  }
}

function rememberOpenPartyFolders(app) {
  const trainerFolder = app.trainer?.folder;
  if (app.trainer?.type !== "character" || !trainerFolder?.id
    || app.folders?.root?.id !== trainerFolder.id) return;

  // PTR renders again after assigning each asynchronously created folder.
  for (const [key, name] of [["party", "Party"], ["box", "Box"]]) {
    const folder = app.folders[key];
    if (folder?.type === "Actor" && folder.name === name && folder.id
      && folder.folder?.id === trainerFolder.id) {
      knownPartyFolders.set(folder.id, trainerFolder.id);
    }
  }
  refreshDirectoryFolders();
}

function isTrainerPartyFolder(folder, parent) {
  // Before the party sheet has been opened, resolve exactly the folder PTR
  // would use for a trainer in this parent, including empty folders.
  if (!parent.contents?.some(actor => actor.type === "character" && actor.folder?.id === parent.id)) return false;
  const target = parent.children?.find(child => child.folder?.name === folder.name)?.folder
    ?? game.folders.find(candidate => candidate.name === folder.name && candidate._source?.folder === parent.id);
  return target?.id === folder.id;
}

function packFolderDisplayName(folder) {
  const rule = packFolderNames.get(folder?.name);
  if (!rule || folder.type !== "Compendium" || folder.folder || !isTargetVersion()) return;
  const [label, packIds] = rule;
  // Match a real shipped PTR pack in the folder (or a descendant), not an
  // unrelated folder which happens to have the same generic English name.
  for (const id of packIds) {
    let parent = game.packs.get(`ptu.${id}`)?.folder;
    for (let depth = 0; parent && depth <= 8; depth++, parent = parent.folder) {
      if (parent.id === folder.id) return label;
    }
  }
}

function folderDisplayName(folder) {
  if (folder?.type === "JournalEntry" && folder.name === "Actor Notes"
    && folder.id === game.settings.get("ptu", "worldNotesFolder")) return "Notas de actores";
  if (folder?.type === "Compendium") return packFolderDisplayName(folder);
  if (folder?.type !== "Actor" || !partyFolderNames.has(folder.name) || !folder.folder?.id) return;

  const parent = folder.folder;
  const assigned = folder.contents?.some(actor => {
    const state = actor.flags?.ptu?.party;
    if (actor.type !== "pokemon" || !state?.trainer || Boolean(state.boxed) !== (folder.name === "Box")) return false;
    const owner = game.actors.get(state.trainer);
    return owner?.type === "character" && owner.folder?.id === parent.id;
  });
  if (assigned || knownPartyFolders.get(folder.id) === parent.id || (isTargetVersion() && isTrainerPartyFolder(folder, parent))) {
    return partyFolderNames.get(folder.name);
  }
}

function translateDirectoryFolders(root) {
  for (const row of root.querySelectorAll(".directory-item.folder[data-entry-id], .directory-item.folder[data-folder-id]")) {
    const id = row.dataset.entryId ?? row.dataset.folderId;
    const folder = game.folders.get(id);
    const label = folderDisplayName(folder);
    if (label) translateText(row, [[":scope > .folder-header .folder-name", folder.name, label]]);
  }
}

Hooks.on("renderAbstractSidebarTab", (app, html) => {
  if (!isSpanishPTR()) return;
  // The system appends its buttons in another listener for this same event.
  queueMicrotask(() => {
    const sidebar = document.querySelector("#sidebar");
    if (sidebar) translateText(sidebar, directoryButtons);
    const root = html?.querySelectorAll ? html : html?.[0];
    if (root?.querySelectorAll) translateDirectoryFolders(root);
    refreshDirectoryFolders();
  });
});

for (const hook of ["renderActorDirectory", "renderCompendiumDirectory"]) {
  Hooks.on(hook, (app, html) => {
    if (!isSpanishPTR()) return;
    const root = html?.querySelectorAll ? html : html?.[0];
    if (root?.querySelectorAll) translateDirectoryFolders(root);
  });
}

Hooks.once("ready", () => {
  if (isSpanishPTR()) queueMicrotask(refreshDirectoryFolders);
});
for (const hook of ["createFolder", "updateFolder", "deleteFolder"]) {
  Hooks.on(hook, (folder) => {
    if (!isSpanishPTR() || !["Actor", "Compendium"].includes(folder.type)) return;
    // The normal sidebar render also reapplies the labels with the new DOM.
    queueMicrotask(refreshDirectoryFolders);
  });
  if (hook === "deleteFolder") Hooks.on(hook, folder => knownPartyFolders.delete(folder.id));
}

Hooks.on("renderDialog", (app, html) => {
  if (!isSpanishPTR() || app.title !== "Overwrite Party") return;
  const root = html?.querySelectorAll ? html : html?.[0];
  if (!root?.querySelectorAll) return;
  const message = "It appears you're trying to import a party that already exists. Would you like to overwrite it?";
  const content = root.querySelector(".dialog-content");
  if (content?.textContent.trim() !== message) return;
  translateText(root, [[".dialog-content, .dialog-content > p", message,
    "Ya existe un equipo con esos datos. ¿Quieres sobrescribirlo?"]]);
  const frame = app.element?.querySelectorAll ? app.element : app.element?.[0];
  if (frame?.querySelectorAll) translateText(frame, [[".window-header .window-title", "Overwrite Party", "Sobrescribir equipo"]]);
});

function isTargetVersion() {
  return game.system.version === "4.4.3";
}

const embeddedItemLabels = new Map([
  ["move", "movimiento"], ["feat", "rasgo"], ["edge", "umbral"],
  ["item", "objeto"], ["capability", "capacidad"], ["ability", "habilidad"],
  ["pokeedge", "umbral Pokémon"], ["effect", "efecto"], ["condition", "condición"],
  ["reference", "referencia"], ["spiritaction", "acción de espíritu"],
  ["contestmove", "movimiento de concurso"], ["dexentry", "entrada de la Pokédex"]
]);
const feminineTypes = new Set(["capability", "ability", "condition", "reference", "spiritaction", "dexentry"]);

Hooks.once("ready", () => {
  if (!isSpanishPTR() || !isTargetVersion()) return;
  const classes = CONFIG.PTU?.Actor?.sheetClasses;
  for (const type of ["character", "pokemon"]) {
    const prototype = classes?.[type]?.prototype;
    const create = prototype?._onItemCreate;
    if (typeof create !== "function") continue;
    prototype._onItemCreate = function (event) {
      const itemType = event.currentTarget?.dataset.type;
      const noun = embeddedItemLabels.get(itemType);
      if (!isActorSheet(this) || !noun || !event.currentTarget?.matches(".item-create")) {
        return create.call(this, event);
      }
      const actor = this.actor;
      const expected = "New " + game.i18n.localize(`TYPES.Item.${itemType}`);
      const name = (feminineTypes.has(itemType) ? "Nueva " : "Nuevo ") + noun;
      // The official 4.4.3 method only uses the actor's createEmbeddedDocuments.
      // Give this single click a receiver with the same creation call and a localized name.
      const receiver = Object.create(this);
      Object.defineProperty(receiver, "actor", { value: {
        createEmbeddedDocuments(documentName, data, ...options) {
          const [item] = data;
          if (documentName === "Item" && data.length === 1 && item.type === itemType && item.name === expected) {
            data = [{ ...item, name }];
          }
          return actor.createEmbeddedDocuments(documentName, data, ...options);
        }
      } });
      return create.call(receiver, event);
    };
  }
});

const controlVerbs = new Map([
  ["item-create", ["Add", "Añadir"]], ["item-edit", ["Edit", "Editar"]],
  ["item-delete", ["Delete", "Eliminar"]], ["item-to-chat", ["Send", "Enviar al chat"]]
]);

const moveWords = new Map([
  ["Physical", "Físico"], ["Special", "Especial"], ["Status", "Estado"],
  ["At-Will", "A voluntad"], ["Melee", "Cuerpo a cuerpo"], ["Self", "Propio"],
  ["Burst", "Estallido"], ["Blast", "Explosión"], ["Cone", "Cono"],
  ["Line", "Línea"], ["Close Blast", "Explosión cercana"], ["Ranged Blast", "Explosión a distancia"],
  ["Untyped", "Sin tipo"], ["Priority", "Prioridad"]
]);

const moveTypes = new Set([
  "Normal", "Fighting", "Flying", "Poison", "Ground", "Rock", "Bug", "Ghost", "Steel",
  "Fire", "Water", "Grass", "Electric", "Psychic", "Ice", "Dragon", "Dark", "Fairy", "Nuclear", "Shadow"
]);

function moveDisplay(original) {
  return original.split(/(,\s*)/).map(part => {
    const term = part.trim();
    const word = moveWords.get(term);
    if (word) return part.replace(term, word);
    if (/^\d+ Targets?$/i.test(term)) return part.replace(/Targets?/i, term.startsWith("1 ") ? "objetivo" : "objetivos");
    if (/^Range \d+$/i.test(term)) return part.replace(/Range/i, game.i18n.localize("ITEM.Range"));
    if (/^DB: \d+/.test(term)) return part.replace("DB:", game.i18n.localize("ITEM.DamageBase") + ":");
    if (/^AC: \d+/.test(term)) return part.replace("AC:", game.i18n.localize("ITEM.AC") + ":");
    const frequency = term.match(/^(?:(\d+)x )?(Scene|Daily|S|D)(?: x(\d+))?$/i);
    if (frequency) {
      const amount = frequency[1] ?? frequency[3] ?? "1";
      return part.replace(term, amount + "× por " + (/^(Scene|S)$/i.test(frequency[2]) ? "escena" : "día"));
    }
    if (term === "EOT") return part.replace(term, "Cada dos turnos");
    const typeName = moveTypes.has(term) && game.i18n.localize("PTU.Type." + term.toLowerCase());
    if (typeName && !typeName.startsWith("PTU.Type.")) return part.replace(term, typeName);
    return part;
  }).join("");
}

function moveTooltip(original) {
  const target = original.match(/^This move can target (\d+) targets? at once\.?$/);
  if (target) return `Este movimiento puede alcanzar ${target[1]} ${target[1] === "1" ? "objetivo" : "objetivos"} a la vez.`;
  const range = original.match(/^The range of the move is (\d+)m\.$/);
  if (range) return `El alcance del movimiento es de ${range[1]} m.`;
  const damage = original.match(/^This move has a Damage Base of (\d+) \((.*)\)\.$/);
  if (damage) return `Este movimiento tiene un daño base de ${damage[1]} (${damage[2]}).`;
  if (original === "This move has Priority") return "Este movimiento tiene prioridad.";
  return moveDisplay(original);
}

const menuRoots = new WeakSet();

function translateActorMoveControls(root, app) {
  for (const label of root.querySelectorAll(
    ".move-list .move-tags > .tag > span, .tab.moves li.item > .item-name > span.readable"
  )) {
    const text = label.textContent;
    const translated = moveDisplay(text);
    if (translated !== text) label.textContent = translated;
  }
  for (const element of root.querySelectorAll(".move-list .move-tags > .tag, .move-list .move-tags > .tag > img[title]")) {
    if (element.title) element.title = moveTooltip(element.title);
    const tooltip = globalThis.jQuery?.(element);
    if (element.classList.contains("tooltipstered") && tooltip?.tooltipster) {
      const current = tooltip.tooltipster("content");
      if (typeof current !== "string") continue;
      const translated = moveTooltip(current);
      if (current !== translated) tooltip.tooltipster("content", translated);
    }
  }
  if (app.actor.type !== "pokemon" || menuRoots.has(root)) return;
  menuRoots.add(root);
  root.addEventListener("contextmenu", event => {
    const row = event.target.closest(".move-item");
    if (!row) return;
    queueMicrotask(() => translateText(row, [
      ["#context-menu .context-item", "Edit", "Editar"],
      ["#context-menu .context-item", "Delete", "Eliminar"],
      ["#context-menu .context-item", "Send to Chat", "Enviar al chat"],
      ["#context-menu .context-item", "Roll", "Tirar"]
    ]));
  });
}

function sheetItem(app) {
  return app.item ?? app.document ?? app.object;
}

function isPTRMoveSheet(app) {
  if (!isSpanishPTR() || !isTargetVersion() || sheetItem(app)?.type !== "move") return false;
  const SheetClass = globalThis.CONFIG?.PTU?.Item?.sheetClasses?.move;
  return (typeof SheetClass === "function" && app instanceof SheetClass)
    || /(?:^|\/)systems\/ptu\/static\/templates\/item\/move-sheet\.hbs(?:[?#].*)?$/.test(app.template ?? "");
}

function localizeRenderedMoveSheet(app, html) {
  if (!isSpanishPTR() || !isTargetVersion() || sheetItem(app)?.type !== "move") return;
  const root = html?.querySelectorAll ? html : html?.[0];
  // Match the PTR move form even when the sheet supplies an alternate template URL.
  if (!root?.querySelectorAll || !root.querySelector(".overview .move-other-info")
    || !root.querySelector('.details label[for="system.damageBase"], .details label[for="system.ac"]')) return;

  translateTabs(root, staticTabs);
  translatePTRControls(root);
  translateMoveSheet(root, app);

  // The inner form can be rendered before the outer window is attached.
  queueMicrotask(() => {
    const frame = root.closest?.(".window-app") ?? app.element?.[0] ?? app.element;
    if (!frame?.querySelectorAll) return;
    const control = '.window-header :is(.header-button, .header-control):is(.to-chat, [class~=".to-chat"])';
    translateText(frame, [[control + ", " + control + " > span", "Send to Chat", "Enviar al chat"]]);
    for (const button of frame.querySelectorAll(control)) {
      for (const attribute of ["title", "aria-label", "data-tooltip"]) {
        if (button.getAttribute(attribute) === "Send to Chat") button.setAttribute(attribute, "Enviar al chat");
      }
    }
  });
}

Hooks.on("renderPTUMoveSheet", localizeRenderedMoveSheet);
Hooks.on("renderItemSheet", localizeRenderedMoveSheet);

function translateMoveSheet(root, app) {
  const origin = root.querySelector('.origin-box input[placeholder="Origin"]');
  if (origin) origin.placeholder = "Origen";
  translateText(root, [
    ...[["AC", "AC"], ["FREQ", "Frequency"], ["RANGE", "Range"], ["DB", "DamageBase"],
      ["CONTEST", "ContestType"], ["KEYWORDS", "Keywords"]].map(([text, key]) =>
      [".move-other-info > span", text, game.i18n.localize("ITEM." + key)]),
    ['.details label[for="system.damageBase"]', "DB", game.i18n.localize("ITEM.DamageBase")]
  ]);
  const type = String(sheetItem(app).system?.type).toLowerCase();
  if (type !== "untyped" && type !== "null") return;
  const banner = root.querySelector(".overview .move-type > .type-select");
  if (banner) {
    banner.style.backgroundImage = "none";
    banner.textContent = "Sin tipo";
  }
  const select = root.querySelector('.details select[data-target="system.type"]');
  if (select) {
    for (const option of select.options) {
      if (option.hasAttribute("value") && ["Untyped", "null"].includes(option.value)) option.textContent = "Sin tipo";
    }
  }
}

const controlAttributes = ["title", "data-tooltip", "aria-label"];
const actionButtons = [
  ["button.use", "Use", "Usar"],
  ["button", "Apply Capture", "Aplicar captura"],
  ["button", "Contested-Check", "Tirada enfrentada"],
  ["button", "Contested Check", "Tirada enfrentada"]
];

function controlLabel(element, original) {
  if (original === "Settings" && element.getAttribute("data-setting") === "columns") {
    return "Configurar columnas";
  }
  if (original.startsWith("PTU.NpcQuickBuild.")) {
    const translated = game.i18n.localize(original);
    if (translated !== original) return translated;
  }
  const fixed = controlTitles.get(original);
  if (fixed) return fixed;
  for (const [cls, [verb, translation]] of controlVerbs) {
    if (!element.classList.contains(cls) || !original.startsWith(verb + " ")) continue;
    if (cls === "item-to-chat" && /^Send (?:[a-z]+ )?to chat$/i.test(original)) return translation;
    const noun = embeddedItemLabels.get(original.slice(verb.length + 1).toLowerCase());
    if (noun) return translation + " " + noun;
  }

  // Translate the action phrase while retaining the document name verbatim.
  if (element.matches(".tag.tooltip") && original.startsWith("Granted by ")) {
    return "Concedido por " + original.slice("Granted by ".length);
  }
  if (element.matches("img.dice, .action") && original.startsWith("Roll ")) {
    return "Tirar " + original.slice("Roll ".length);
  }
  const db = original.match(/^Damage Base (\d+)$/);
  if (db) return game.i18n.localize("ITEM.DamageBase") + " " + db[1];
}

function translatePTRControls(root) {
  const selector = [
    "a.item-control", "a.sluggify", "a.effect-to-chat", "a.effect-delete",
    "nav.tabs a", "button", "img.dice", ".tag.tooltip", ".action",
    "input[name='system.boss.bars']", "[title^='PTU.NpcQuickBuild.']"
  ].join(", ");
  for (const element of root.querySelectorAll(selector)) {
    let spokenLabel;
    for (const attribute of controlAttributes) {
      const original = element.getAttribute(attribute);
      if (!original) continue;
      const translated = controlLabel(element, original.trim());
      if (!translated) continue;
      element.setAttribute(attribute, translated);
      spokenLabel ??= translated;
    }
    if (element.classList.contains("tooltipstered")) {
      const tooltip = globalThis.jQuery?.(element);
      if (tooltip?.tooltipster) {
        const current = tooltip.tooltipster("content");
        if (typeof current === "string") {
          const translated = controlLabel(element, current.trim());
          if (translated) {
            tooltip.tooltipster("content", translated);
            spokenLabel ??= translated;
          }
        }
      }
    }
    if (spokenLabel && element.matches("a.item-control, button")
      && !element.textContent.trim() && !element.getAttribute("aria-label")) {
      element.setAttribute("aria-label", spokenLabel);
    }
  }
  translateText(root, actionButtons);
}

Hooks.on("renderApplicationV2", (app, html) => {
  if (!isSpanishPTR() || !isTargetVersion()) return;
  const parts = Object.values(app.constructor?.PARTS ?? {});
  if (!parts.some(({ template }) => template?.startsWith(templatePrefix))) return;
  if (html?.querySelectorAll) translatePTRControls(html);
});

Hooks.on("renderCombatTracker", (app, html) => {
  if (!isSpanishPTR() || !isTargetVersion()) return;
  const root = html?.querySelectorAll ? html : html?.[0];
  if (!root?.querySelectorAll) return;
  translateText(root, [["button[aria-label='Toggle Acted']", "Toggle Acted", "Marcar o desmarcar como actuado"]]);
  for (const button of root.querySelectorAll('button[aria-label="Toggle Acted"]')) {
    button.setAttribute("aria-label", "Marcar o desmarcar como actuado");
  }
});

function translateAccuracyPrompt(app, html) {
  if (!isSpanishPTR() || !isTargetVersion() || app.title !== "Accuracy Modifier") return;
  const root = html?.querySelectorAll ? html : html?.[0];
  if (!root?.querySelector('input[name="accuracy-modifier"]')) return;
  const frame = root.closest?.(".window-app, .application") ?? app.element?.[0] ?? app.element;
  if (frame?.querySelectorAll) {
    translateText(frame, [[".window-header .window-title", "Accuracy Modifier", "Modificador de precisión"]]);
  }
}
Hooks.on("renderDialog", translateAccuracyPrompt);
Hooks.on("renderDialogV2", translateAccuracyPrompt);

const ptrErrorMessages = new Map([
  ['No folder found for world notes; Please ask your GM to login and not to delete the folder "Actor Notes"',
    'No se encontró la carpeta de notas. Pide al director de juego que inicie sesión y conserve la carpeta de notas de actores.'],
  ["Invalid file type. Please select a PTU Party file.", "Tipo de archivo incorrecto. Selecciona un archivo de equipo de PTR."],
  ["Please enable at least one species compendium from the Compendium Browser settings.",
    "Activa al menos un compendio de especies en los ajustes del explorador de compendios."],
  ["Could not generate the NPC! Check the dev console for more details.",
    "No se pudo generar el PNJ. Consulta la consola para ver los detalles."],
  ["Error creating party Pokemon, some automations may not function properly; view console error log for details",
    "No se pudieron crear todos los Pokémon del equipo. Algunas automatizaciones pueden fallar. Consulta la consola para ver los detalles."]
]);

Hooks.once("ready", () => {
  if (!isSpanishPTR() || !isTargetVersion()) return;
  const notifications = globalThis.ui?.notifications;
  if (typeof notifications?.error !== "function") return;
  const error = notifications.error;
  notifications.error = function (message, ...options) {
    return error.call(this, isSpanishPTR() ? ptrErrorMessages.get(message) ?? message : message, ...options);
  };
});

const habitatPack = "ptu.habitats";
const habitatSource = /^Compendium\.ptu\.habitats\.RollTable\.([A-Za-z0-9]{16})$/;

// FNV-1a (64 bit) of UTF-8 table ID, result ID, and original name, separated
// by NUL characters. Table names use an empty result ID. Derived from the
// active LevelDB records of the official PTR 4.4.3 pack. No text is bundled.
// This is an equality fingerprint, not a security mechanism.
const habitatFingerprints = new Set(`
  00034ab543e890ac 000481635385b312 0010f2c486b15783 0031ecb8dd1b2295 006b71fafa07207a 008164236ae5002c
  008d6cea43184caf 00b6263a206d7e86 00fd4aa2a4e41ff7 010e6688eec697be 01c9ee47f2e1d1ae 01de18356f96573f
  01e1719d04e2adf1 01fdfceb508bafa6 0207d469747b19a8 023c9a26b626730a 0250ae62b80a3876 026135025a58f1e1
  0289177203520e36 02b13d2fd187fe94 02ffa6586e4d1a9a 034ec4f9a652e50f 03716cbb80c0e89c 0373af9f6b00ffc7
  03dec69023943163 041d122214bf2f18 0436566a09e93fe2 04627c21240913ec 046be134667426d1 048f85d9d6f6e51e
  04d8546a8ebbbd1c 04d93c82539a65af 04df31a043da5f51 04ea05f6d66e19e8 04f275c4d28ec8f7 051d6ca2338cbec9
  056f23bac2930c59 0586006e8aed8da6 05ad638fd501e870 05d1075c2d71cd0f 05feaa73a2ebcc71 0656f2d24b11bfe7
  065c931fa91280cc 06aa664a70479be1 06c25e06f970fdb3 06c68099e8d8f7cf 06ec8aee1731ef12 06f2f3939bbde225
  071ed8bd202327cc 072dfdf719b718ab 07837a1d112f0b1b 07a7b417605be289 07c13b8ff230b218 07c77cc236f40059
  07cddcdf4ca566a7 0804e75371c480f9 08287374860bd08d 08a63a2446758910 08ad25b19a7239e6 08afe2a7ca224942
  08f0aef91325290a 093bcaeb8c835d6e 09400ad28b1cc99d 09437c7b8dc64825 0958a510eea536e1 095e901554fc1770
  0977397c9f31d32b 09a48a9ac6ae5d15 09b7682399edce46 09c6b458ce605c8a 0a2cda1f2ead41f2 0a75cfc5e46efda7
  0a76ed4fe315f198 0a7bccdb12af6a9e 0a8086cb1ab84748 0aa179d385af4977 0aafa8d869ecff74 0ac868d06546232f
  0addc243e1858081 0aea87e6240e1590 0b0b84ae2f364263 0b33fdb51f866b58 0bac1c113aae8ecb 0bba1b4a707b753f
  0bf91fd31328917d 0c09f9c073b848da 0c338e33bab241bd 0c3ba543f07d781d 0c535e187041a79e 0c61c1b51889a517
  0c9e7c7ac7fd7f51 0caa74e3f81b1698 0cc5b0bac72d6d4d 0cc786da7d2b6fee 0d31aab84b197f93 0d323aa632dea11d
  0d6a61b15fa44246 0da340a5d4be15c5 0db6830e01f75ecd 0dfe8c286e1123b2 0e1fce8ff8720bf7 0e24891b53528f1a
  0e258ad64fa66720 0e26783ca969bf43 0e3ee3f01d2a6c3e 0e466dc79c789024 0e90414e75a294e1 0e93de46e79b6bcc
  0eae5909d7f8751c 0ed5259d78a6112e 0ef07d99b38bb246 0efc1b655eac29dc 0f09420ab391ff86 0f4b21decf9e46ac
  0f6b9349102c1052 0fe1e6ba51b19203 104d3b8578078d7a 106ef5fbba82b0f3 107c587ce535acfc 10886fd1bc68edcb
  10aae0d3d10208e7 10c8d2208cda73ed 110460fabb47bdf7 113a52ff4bf650f3 11604fc3f290bd37 11a6b0356eac2d02
  11b544b1f2d57a44 11df05ae0e852b9f 122c223f4d86dc95 125326ed179a1a84 125da38f3e24e4ae 12658dd71669f900
  12d80d84a9514fed 12e100bd5dd0f0a9 12f782cfbe0d7a54 12f7cdaed73be46f 13082127261cdc2a 133a326d6f9308fd
  1343570f9aa1e2e6 1369c62b0aea3ed7 13739b30cf0b97de 13a97bf04f581af0 13c756af781d4e7e 13efff73b63b5220
  13f9aec4aa52876d 14642f0d4e5b327a 14685b46b5902266 1490554d79e4c022 14cc1bb7083cf6cc 14e75f5cf1e2fb3a
  14f2788c88406718 1501e4e1771a6c29 1580744b0d62e136 16326864cb98ceb4 1638b8effffc68e1 1645e92bca8794f0
  16a2ed4c786c7eb9 16de3b7ca9c04363 1707605abd041940 172b9df10817e09f 17594e184300ff3c 179322b678b94019
  179d163d34fae65d 17aeb898a76a6230 1820100484726561 1832aa0c6dd22b88 1842b901c5e3745d 18694f8603c3f4d8
  1880c0b45f741bcb 189034876e8b1180 189afaa11f1cfe76 18d655fa45df156e 18da80beb5fc26f8 18eb3a9b97760028
  190e1f5c6cb70ea4 19166edbc4701bea 19411b38ee455e11 19543353436c9c32 198bffc071d93de9 1990b5a24d37a8b3
  199e38bae7c447f5 19a2412a41478aaa 19adc8cf4f63dea8 19ce93371d06276d 19e27151bf9ba32e 19e82a9bac6700d7
  1a0146d56d685014 1a3138040faf17ad 1a62d68bb1b25dab 1a7020a35d4123a7 1a87760a86def0ab 1aa1e9c76fa5fb14
  1aad79dbd5d49d0c 1abd010cf48e6bc1 1ac510b54fffb855 1acd7e1a91408b98 1b06be7f6bb06567 1b61dc2ea14056dd
  1b6557bf02c80d20 1be2b591eea6cb2b 1bf9e1cd913c98d5 1c0f046a4dc8dd08 1c1a2c1e334a7448 1c47e223b39c31e5
  1c5efa510cdedef9 1c5f3735e9aa4dc5 1c7a6bd1e6f3da50 1c88b8146bb0b04c 1ca4430a2842ff91 1cafde91fb50c593
  1cba5157fb98aadf 1d1d0c2e9b934e86 1d302e1b923e87ab 1d47c0bb6088220a 1d49edef0af5e838 1d75c1bb867009f7
  1d996e32d83f3887 1e03c32e61c5ea8b 1e06394499954114 1e1f3472447fa6fa 1e6764887aa05130 1e74bbb776d34d22
  1e8f416fef9c4efe 1e94705d19ef0f8b 1ebd5d5e0790596d 1ef904aaeec1849e 1efcda6d2ea47f1c 1efd98c69b6fd65a
  1f083ab8b56df15d 1f30b6b93c8277a6 1f3d51989dc3f6ce 1f4f4a7df55537d4 1f5862a8aadf5539 1f7496a3d7d1cd88
  1f89ce814dd11c49 1fcd4a209facd5bf 1ff2abef33ee97bb 1ff5a0eacbf9e54d 1ff8ec06ecb43bb5 203e79a06423fc21
  206936b7f35f60b6 207729e44a7aa442 209c3d2f15fcf9f7 20c23b2e0f6cf1e5 20e2028a37d973a2 20e8c1115f83235e
  21492a26c7f73722 215e0f74095747f1 21a22d60a33c8b55 21c15a67e7a96de2 21cef074510ec078 21d3a189f930784c
  21df9e5c8b050c2e 21ebce9433a6b495 222994f662d25bc7 222c1786663ac9ab 223623df01b3f3d6 22454863a50e9630
  2246066ba5024841 224cedda66881e68 225de6728bde32dd 227ccefba34e5e71 227dbe308a7e624f 2286a4b483958284
  228a45a4fb01f191 23201158f9ccda00 232c00c1aef4f69c 232dcdd63a5488d3 2388def4a38c46cb 2396b5f1f868d357
  23acc8416b00b9fb 23f1230ff8bfccdb 23f36a075012d4a9 242725dfd50d459b 2479e26103aef07e 247a4bda1e731987
  24911a6a901ce6ab 24b3c423259bb5ca 2542d339ff821023 255017fb15218a39 255dcb237cc716b6 25651195ef6618fd
  25733128b9c2bfe5 257a569ca08ba5aa 25b2cba1817b1cfd 25b7f6fcbb5ff41b 25bb61f4eb6654d4 25de55a74791e55f
  25e78eadb258add0 25ee5894116805e8 2632c053b2e38457 266980ef0a04c0f2 2672a9b0a74018d8 2680c0aacad7da00
  26a456648141cb2d 26b2e5455af15257 27032a7b256ad1e4 272b085fc5734258 272e534305280329 2764fd9ee498380b
  276f82ae1d6300cd 2770a0971a8ea1ab 27b9b5f82c5e8694 2820412b1645506d 2848f53fa9238a82 288e07ae1ff10bc1
  28aedc3572302049 28c96346395f5b75 28ce7725623c4ae8 29084961975c828b 297f4e2c72967606 299c18d1df51864e
  2a026bfaa42b55d4 2a112d09b0f9fa82 2a3c44eefb24470a 2a62a7de1450eada 2a8a7619496d4a63 2ae28d67c699df16
  2b071f4fbf7c0420 2b145ce4f23757b2 2b49d8b022fd3365 2b6bef154a8e9317 2b976189994753e1 2bd4df4cdefc0c8c
  2bec1b52bdc4ccc2 2c026bb1791ac3db 2c207a5392302445 2c5af1ce2ac0be56 2c5f0d6b08ed8463 2c66a816bfc35e0c
  2c7e9834f8c9f011 2ce67798fccdfede 2d3beae5a7d069fb 2d42c1de59527fc1 2db31d62c90a127a 2dfededdcf857ee4
  2e18b9f7d383289c 2e425c1c802b7f8a 2ea04e880ef4352c 2eb4f3b96335369d 2eb876af91294fe5 2ecbd6632d7dfeb3
  2ed349d0393afde6 2ed7a676a3ad6102 2f13af91f8c4d2b3 2f18021fd5ba2676 2f880cf218029c1d 2fc2779ba03fe1d2
  300bc3e1309e363d 303c6a9b1f737b9b 30431bb00242b90f 307093194f5d5979 308b75cdbf9d00b4 308bccd2628952f2
  309bab818f83aaab 30dd28927d0aba1d 30e740505631ccb1 30f2ffcfe119f0eb 310025601d5fdfae 31006d59cd51b3b0
  31035924c8fe49f3 315a7b8bb82dd62a 316dddde3d5d68fc 316ef01fa1f1c901 3171c442ea7a74bc 318f8a9dcbbcd0f7
  31e4635d02b97821 31ede84ded9c6441 3225e8464b2e6a3b 329f7c3d7dbe454f 32a6315ea6b0b5eb 32b51ee5fd4aff7b
  32c9b8d7af6313f5 33010d6dc09e1267 3306af759edca4cc 3365e8fa8ae8c231 3366101910508fcf 336dee59e64b49e9
  3372ece65754b4cd 3389557b79d9bbee 339c95c6823f77af 339d7a943f0ef39a 33a2934b79f5ce1d 33bebb1f43640474
  33c9cc443180de3b 33d9903e765ab73e 340cae5d0d671105 34109191e8c3de43 342f39d6e4762f93 3445c5937954b442
  347b6313e1b0f396 3482aa89860a49b4 348c967a76ceee32 34a1d718d800f5d5 34bf0dbc40df7391 34fc397ed8e94fc8
  3508108b1f4050b4 3557a841af4cd214 355f3ddd201021da 3560ba40840e1b17 35633d372510bad9 359e77f53b2a7a93
  35b0d9c841daaca1 35f706ad4271b83d 35fe5ea48a3ae667 3618508c3e3ef30c 3681fe2006a06cd6 368f13a57da57fa6
  368f246a52031081 36a0ada71627f341 36c61fde8bf5705d 36e7bde73f219c4d 36f8474179d2ef69 376ba5a393e3e853
  37a0cfafe7c34d4a 37aedb17f2d081b7 37c3f1186b2532d2 37f3a7d910948d0c 380d74b0a2b2719e 387a21e10c36c9c2
  38988a5d475c2196 397a5768bb9b8878 39b35bc238369bd9 39c7354a56a39f08 3a29e77752fb7ea0 3a4e5d8ca44d0886
  3a664a4f37204f04 3a6911f7bb6f8468 3a947ce7a9a5bd23 3a9c72e60401d483 3aa602af62efb524 3ab0aef5346e090f
  3ab4e98cf55916ce 3b1bd8539e706f03 3b4ad61851132624 3b6baad271d36dc2 3b7ad70cb44cb02d 3b7e0d11487a6b86
  3b7f1b868e28920a 3b83c24b84bde6b0 3b8bda282ac8eb4e 3bd79d2257610ec9 3c0826ffc530bec0 3c2960eeb8e4a819
  3c5836e67b816f44 3c60364c6627c4f1 3c699b548a388d10 3c6f6cd27e02a1e6 3c7b9793933ce6bb 3c8537ad8dc2a358
  3ca82bddbb34e824 3ccf38269534a2c5 3cf1f7f7c0c11488 3cfc53f36872e308 3d2738c995f2dd97 3d2f0b7e278004ad
  3d605e69a78ecd2d 3dc78f00bd0d7f56 3e0fd29fc975edec 3e189733e011adbc 3e322916c9c4c7e9 3e3356df37a2423d
  3e3ac9e2335b7520 3e6104285d39986e 3e70ee8403a5da67 3ebdbdaa7fd52fa3 3f40f0f481bd1a8f 3f428fa037d14699
  3f4731b73d9b4bb6 3f556391a642a719 3f570784a731de8e 3f5ddbd39acb9485 3f6dc75624a88198 3fa33a01b827e772
  3fa48368a2e14793 3fa529718c8ca459 3feb16cc0ade1108 4000009b5c3d3665 401228cb4cceb053 4030cc58bd9a8647
  403c4707910a898c 404441cbc9d23fb3 405de69255d415d1 4095c4d37d21f208 40c479a4ed5cb50d 40ced720605197ce
  417a9dc8b5768d24 418bc165d0da8861 41b1f661286cc22b 41ed418580314c5e 4207eb2ddcb2a859 42190fcf862b3539
  421c3d4f0a292a45 4222e49045bdef65 42f146c56c007e0a 430f74cb36de5030 4335dd1e9dbba240 436876f6e4a1c1c3
  438f1a12e0211b39 43a1a5a11b819cf9 43b1e0fb87222d63 43c9844db0dbaccf 43e2cc411725b2bd 43e7c219685e81a6
  43f608fd814d3e4d 440483efc818fd9e 44521e61b32e4cff 445d7d4908c2714d 44649f728770c4c5 4486db0534b2409a
  44c114ca3473258a 44e3234b290ceca1 44f998459b1a3aa0 451291bfd811988e 4521162f74bce9ee 4547183d64187631
  4583c390dddf5f5e 45a56038d304307f 45b279d7847e46ec 45c3a3ab4d2534e6 45d0835b88b6c14e 45d4187e221128ce
  45fcc4130519e9cb 46171a94e1674a12 461ef8e1394493e3 463587cdf24d04a6 467d5e11d58d53d2 468bbad95e95db02
  4698438f80d2f20d 469e51d82e3aafb6 46a3f44ad98a6b48 46ae3190bb1ed14b 46b1fec7b8a4d1c9 46c3afb04c117143
  46deec4c73db0f28 46df925757eda628 47239d22c9202c5e 47991130d162191e 47ca79af4b522a9c 47d483738fcd7ae0
  47dfd6f4519cdd43 480dfa4a0bf29dd6 481ea2719b44b5b0 48305554d4b9ac0c 483ac78ef69ad0c5 485ca28e736a9bf5
  488c4285845c03d2 48f02c610dc467dc 48fabd74b08d059e 4909c7c19575153d 491fb80279b92d42 4946612997afdbdc
  49591146db4898a4 499a519527130cd1 49b4e315720532b2 49b527d43a389053 49b74d2d6e72a818 49cfd0c067b8b9e6
  4a0929b5fabc61f4 4a8bd80c768e62a3 4a92e9b273fe9a0b 4a9385467c88842f 4ab97512bab2771c 4ac340b591740be3
  4ae74eff5e649bcd 4af66b1f1159e6d0 4b2920ba93eee722 4b50d8fb049c2d1f 4b644a1482eb0d34 4b6d85d0458898bd
  4b6ff0df4556b569 4b7805299d30679d 4b83cb2c19230f89 4b9a5e133cd6b188 4bd60669223db2ec 4c0719482c5290c7
  4c14800729bbbf58 4c3026985b1ef1c5 4c454f5171608b2d 4c46eec42d472507 4c4b9b4657f57c1b 4c6753559a6d1d49
  4c6908ca1c4b3291 4c86a697411fbff0 4c87af26d09a9085 4ca12f1b3ae69259 4cc152069e242b39 4cccf900726a7121
  4cd433bad5a49bae 4cdef3f72d1b60dc 4ced612af1b28d80 4d077c4830286c89 4d23373ad15b2ec0 4d5880a40dc6c206
  4d7a7866699ad77e 4d8243a4cbac98ef 4dd6914a5c8564cc 4df19e36d1f4a039 4e1594bd841b77d3 4e32bca3d0b53d11
  4e4af3435d5fe9f2 4e7e815d1d7c5470 4e82bdef40c07528 4e9cd22b014715ff 4ebf1506daf5a971 4f25bb6a9b7eaf87
  4f419b922ff543eb 4f73928fc5972357 4fa279881afc9234 4fa56fcaa99957f2 4faf1dbc959ce06b 4fcecae17cbeae91
  4fcf3541f6f91c77 4fee4e536ae636e6 4ffc01569ba1c77b 503a962f8dfbbfdd 5057fd36623cd8c4 505b5bd58654c1aa
  50c1fda2c714e273 50c8866583019656 50e23149443ada9b 50eef84a8da6730f 514d1383b722b362 51507c120d4b55a2
  5150d7e193ecc686 5189e38cefdd5921 51987df4815da410 51995572327a44e7 51d2c42da88e8168 51fac3b07b8ca22f
  522f09a5a3a68ed3 5238630500b46980 524bce5dfbd0bbfd 524d4aca515f5c97 525019cedbe1bcf1 52937479b2e0225d
  532b47b3b0b9b2cc 533ed77584c59a48 5397a338b8e74edd 53bf1e3e6200bbb7 53cc84dc11136f3a 53d9656c2250779c
  5417578686a83068 54486752479542dc 54608809c86091ce 549b4475ece5eaa1 54a98d2ecc802497 54b1b519da9757eb
  54d91aef7063c1ab 551e21412c7537ea 5526699889ee65b9 553d6527f0197576 554d8561ff2bdcd3 55711fb6c7c4bef3
  55958817f5536130 55b9558882d2de5e 55bfcee9fc49106e 55e87d482d2cc7f0 561237fd517aab53 5627d610994a9339
  56318eb4cde250a0 5635155ffb9bef50 56757445f0f65943 57168ebcf5736640 575dafbe64839b56 5783a09362375e42
  57bc2d3ea3ff34c7 57c852e1a051ef74 580c2f48c1c8e3f8 580d36a93cdfc768 5821842f3889a106 582fd5c68c3a97b0
  58308595452bc7cf 584983aa9892ab35 5856df3b6a108488 58754176cd52e9d6 58feb7549e976e7a 59033aef4fcabbed
  5912cf1d7a4d24b7 595a424db5c96f4f 597e6f5b4fb7c7f6 5999856cbad09dcb 59b8c98530d3beca 59c9d72c00e11351
  59d433a5bcd72a13 59f4660e14205e94 5a046029bcf0b5c9 5a1c5a1e21e5b1a2 5a28d08b780cf01a 5a431f16f0985319
  5a5022cc8d20c397 5a60b63d3551eb04 5a77b1c5432b8061 5a7fabb0629f0c22 5a9762dd1024c5bc 5adc87a187157116
  5aea99d610dc5333 5b0b86056ac17e4e 5b781ad1aa2c3ee9 5b8fe6c3353d253c 5ba7f21aebe6c81b 5bbbdfd0fd9952a4
  5c579324f103ef46 5c606ce8b3efdcba 5c76dcd6e6a4d4b7 5c88f8a69c4fde56 5ca8eaf157111777 5cb9bf8c269d2517
  5cc3f9a7ad1623cb 5cfa0bf03eed0ce2 5d9263a2c9955836 5e077c4c6f9fef6a 5e15dcab61ff7b5f 5e68502d342fbdb2
  5e7a284591738ebb 5e83107495b72cec 5e9997ea9a836eaf 5ea03cfb9d5fadb9 5ec2079f4605aa30 5eecd613e79d5999
  5f1ff8e18244f915 5f2192ca6c6458f4 5f3246a8722a122f 5f5d25ddc3d28ce0 5f7c1d49ec037fb7 5f7c3db97fd8d4c6
  5fca9d1827e35c8e 600b9eae1374e1fb 605d54baa6999438 60b5d8fd96973814 60ca343d811666c4 60e79871d265d7ad
  60e9135051032167 61020dd8fec0076b 61530a0894db0afc 615608a8d421447f 6172aac76124a5b0 6188380abf47506c
  61a6025e8c75451c 61d483953642e655 61e155e6fe4f7794 61e6f18f2daccb43 61fca7c5518d8887 6213e0774769eaa9
  627350d8c236e217 6275cabe8922ce40 62870838d266b386 629b977e02dfa3b4 629bd88ebe33ca13 62cc7fc7e711dae5
  62fdac88a208595f 6312d82d63ed878d 6337bd1bb75874c8 634d396f2f5058f9 634d9c15d88167b1 637dda9c9c07dea8
  6399f62ee0e5303f 63a32c52b22ed5c0 63b6e0d3f8de1df6 6424fa733219166d 64251718f6e0218d 64a0cc39302939c7
  64c546d416bb0bd8 64e4e75f9235d79d 6508a9e152cf85b2 650e6342112ce81c 65223cf2ce002710 652b3ff79eabc412
  65357608c9e9caf3 653b27e7cc1305d3 65499a65a963105e 6554e95833b1324e 65b118237f15a10f 65e5c573feaf9144
  66719cd8f1245280 667d6a6f17aec915 66b8a1c6d322ab05 66c285bfe482459e 6715d730f6e852c5 673d6c9eef271025
  67410ed19c766418 6747df020080b817 675c3fc7af0cb89c 677c2ad897263559 678d87e947c08cc5 6797a64a819ba380
  67b23f1bd9744a3c 67e58ad92b56d908 67fe58c701d06e1b 680f4a1920c35543 68478dcee0b2e43f 685b33f81584e549
  68a00e6b9f4bd419 694236c0b983ad2a 698141db5e926787 6992bbd84b4862c7 6a085e9115d2f312 6a2e645f6afff77c
  6a3914ee7e9fce69 6a5f34bbe6f964ec 6a5f3910101c316f 6a7857e3206665ef 6a9ecfb99504f993 6a9edad54023a0c4
  6aa0c13ce2d97db9 6ab51646e4137a9d 6abc7535dc791ae9 6ad38e2040910212 6b8a5301f1536de1 6bcad4c41fae49eb
  6bdf1522f0723e02 6be08da54b166e16 6bf658351e46648b 6c195454bfe9c117 6c4ade1e134bfc55 6c56035f1816d5d7
  6c60f0a86be7615f 6c74002cb8ea8dcc 6cb5cadc6e3ae5fe 6cd778217dd324a9 6cfe28924db25e7c 6d009f35d4a8a36c
  6d058a270471cad3 6d0b47442ebb131d 6d1352ba5c6306a7 6d1907e5d9220d52 6d33ba6080641749 6d3b0e2b5e15c607
  6d45210fe1375c77 6d5b632409a64b4e 6d6db87fef66628d 6d7414dfe826bedd 6d813e6076cad31d 6d96d55119895952
  6ddc26d9f005a778 6de4fab1386a165b 6e00008840003da3 6e15a3456a1da4a2 6e232bbd88ed3f8a 6e5d3e73a4b705ba
  6e64782e0131826b 6e7c7dc0f1bd31c2 6e8a67f336140519 6e9123b3f781ac6f 6eddd08c91bd0dd0 6f005a1fa50ce8ce
  6f276706eaa5e965 6f3dd4d618c592d9 6f9815b41813c3f3 6fbad26919faf77a 701fc14f10f9eed3 709da79572e86571
  71138e434084f762 714793ba826de1bc 7159a0eecf53ea0a 715a0d991d18730a 71889c3664ed027c 71cb3b8463667312
  71e1dfaf5b83b8c9 71fb28463397cf9b 721bf131a7d9cfef 7242f1910acef9f4 724a04431bdab9f0 725a37d4fef880cc
  725d072c19a77b70 725e9c49b8322a96 7271fb47b04547e1 729a8c5265e4c729 72b95aff7c58f6d3 72db7fe59575554d
  72eff52049600165 72f23266db3327aa 72ffe550cebb2188 7328924dc9d8f321 7350747fd2fddd12 737b1a42d5115966
  739a92c87ba2418c 73ad12833212cd34 73b3398ee01d61c7 73bef7fe2bfc61b9 73c1cf041b404d0a 73d33cda42908125
  73ef821d5368f29c 74319186ba596665 744d70d8b39da1ef 7470cee5ab3bb13e 7474d7108cbdffd6 747c4f13511c2040
  748987e0ff61ef39 748f632626e50a01 749e6a203188d2df 74c0bef2cc5c94d2 74e57b2957e887a8 750cfc274898182f
  75348598d640e96e 755c5a2868d64944 75634772be6b0e53 7578583b019876fc 758660e5aacdbc58 7599763a9be21dc2
  759cc0704d6dfb8f 75a2b76846234e8b 75a4068769555d1c 75efc124b23c0718 75f35f987abda870 75f6265edfc3a101
  75fa3f6c6c33b861 7629d1cbfe6566b9 763a84d77b0e4a11 7665e34e29270a72 7687951abf2eb0c1 76ef110e2fe165c0
  77053de6f343977c 7750098c6f6a0b9c 775162dd2e42d32f 77616dfd198de8f4 7785826fd53b63be 77a7ce54023959cb
  780267573a2142a0 782cbf0619222932 787cf138f55b6d66 7892e4281a5e3272 78ac3f141e3a14eb 78bb83ecd1f71176
  78c510433bd35340 78cad83a4a0ad47e 78f0076ff3e53a64 7903f090e740f8c6 7904a8547d6ca1e8 7911fff1167b4a00
  791e96402b69ecaa 7921e89950843b97 793f1faa0507f8c2 794cf48394b5091c 7958aeac1cb16e24 797c34988ca5f728
  79a7acd0ca404721 79c7dbf3a07a31f3 7a170dd91313ea49 7a279ec7e535f66c 7a32ede301a5f6c0 7a4b793cd47cbfda
  7a7a9db9805e7a36 7acf3839feb913c0 7b08c86cab83e920 7b1503bda51ad58a 7b2a9841f4882fb9 7b645e1b8cc6def6
  7b6ab1129281f628 7b7f05b20d390716 7ba46e26ae3e3bce 7bc0c8df374efa32 7bf27b2b6cc40d66 7c266873000e9d63
  7c326b8497a9be9c 7c32a6e9d0214126 7c3bd18c0f5b1e5f 7c48104978fba33f 7c4d5737cc706123 7c7a9146e88b58aa
  7c93b7ebc6bd03a6 7c9488825420cb07 7cb9e01c11009cf5 7cd63d6d5382e8f4 7d15cf7d0cc9e110 7d39d00cd67d9a15
  7d47868a103ac44e 7d6374bdf506088e 7da937ccede05a6a 7df30d0188575701 7e202c8d6601384e 7e24bdf69f875bd4
  7e2a7f6f83c36538 7e3be7ce6f346cae 7e45676e198cea1d 7e52b6c5af20728e 7e541ee6d32b03a4 7ea513c6a8e5a01e
  7ea5a5822c7b7ba3 7eb664223929d52e 7eeb90d042a51f90 7eebef1478703065 7f12358509b54d26 7f438aa6aea2739a
  7f504874d6a2e4ed 7f71cdc92ea9fc07 7ffe356025bc6160 800be06ed3b212d7 803548909a99abb6 804342da8217e9b4
  8094f7c260840a0a 80f72d0a811676f3 816ee6facdf3615c 8181981510a53f04 8194cdc77e6f2aea 8197213c3e1ad3b4
  81f35989be02fbbd 81fda41e35a0ebef 823ea65184a8bb2e 823ec3ecc08be5c0 82513716c1b43369 82750d2ed05e5066
  827f765eb3531532 82af7d9c0e17982e 82bfe7e7eb7e33ac 82c2b6df769a4f3b 82d3286dd9e0fda3 833cf4e3906f7f1b
  83c4c37a19271140 83d8cd6b6ca45d6c 83fbb27ddf4eb575 840a3a98abbb4b48 841f2bbfaf9596ae 84991fe546119f51
  84a751f44bfed3dd 84faa88015bdf175 8508f09a79f4fd44 85127a370e3deb5a 855d725d0e6e7a9e 8566a4f758bbdc71
  8570c40243843ee6 8580100a732f7c05 8596d0cc1caa8e19 859efc51281ee350 85f7ab9a0e7e42ac 85fd7ffeec8da102
  860f33ee3c8e3cd2 86157138545121d6 863727456f2887a4 8641cad218af2b52 8654fffe8e4df8dd 866c2a07488d62b5
  86810373cc515ec9 869a568a6c8cc1d3 86a4c5d607f4b9aa 86ddd497d1849a76 8706230092655b59 8741b070913de045
  874756694e8f3779 87753cc4f2a26916 879c866858532a2c 87a8aa0831402711 87cb9b7a86ce21ce 87da063cc97a0ee3
  87df24c5932f279e 87e20ed8e93d1950 87ed37dd955854bf 880e33d2956a0d55 8825d842e83acb3a 88397621df85f539
  88672283a32a4025 887468fd6e9d0e21 888bb13eb966fb62 88d1167918f686a0 8903dd17a853f341 89343823cb6727a6
  8988664b548813c2 89b3357e0d40ddd5 89d043578db39d09 89fdbb355e2a1802 8a0ce21931af42ad 8a4589e235270eff
  8a6897019887f6f2 8a781c3894a7936a 8ab7f0235b1fb07a 8ac0e04c35963118 8acd988f5be205e8 8b33b039d305faa3
  8b59b63b95a46783 8b938094f7cefae1 8b942225b87ab623 8bb1cda216f3693f 8be3efd3c5014c24 8be5a8f7eb785b19
  8c07a20f4464c13b 8c1c84a67c60f051 8c314ad11123c695 8c3b475eeeb76111 8c5964f456623649 8ca4f050d8f48aba
  8caa9bb4c79477c5 8cff8006e6d85428 8d0d4665714370b2 8d28b0ee10df417d 8e23071f67728858 8e255ecb6e4478fa
  8e7f508e61d39a82 8ebf2500c56efbe1 8f1176f4ac0d8752 8f360ed144168e94 8fc040188ce280ee 8fc4b4306341aadb
  90001b3c76276458 90342d1ac3097858 904968bb5cda92d5 90695ac400c00923 9069c58a6be5630c 907d4da09c13c89c
  909b1687c5301243 90f7757aeed822ca 911889c8f52735fb 9134cabc544d5998 9157a6e372a83964 9157b4094f593223
  916e8abdc737c843 91a3fb4b4c7c2b5e 91b6b2c82bec839e 923b40a655cdb6f4 92527b3b7f2e2db7 9275da859bc509b8
  92aa86a180197605 92cb7ba12b2bec37 92e145792dedfe23 9319be4415e73c19 93422866d49dab2c 936e6c3d4f8bbbf8
  938c39a8ed65daad 938e23ee2c7c04be 93df6cc79a52e34b 93e7d6a9b14c533b 93eebfaea16e67b0 93f079852bcc315c
  9405b6332fcc37ad 942e8be2910baba4 9447a9cd220834fb 9453258b6641dd1f 94818e4be31c08ab 94890829f45a525a
  94b82af5c65a6863 94c94d9a57c0ac7d 950a2f813ebd0a4e 9524d173c3a5db71 95367de24a137a69 953e58c72df1fbdf
  957fd2a550adb7c9 95eb88fc70fcf3cd 95ef5d7bf8f2cab3 95f672536f802ddd 9601b3a68ad3a53a 9619184c04836b14
  9660076a60b2f369 966e80ba3b2e1155 9715c524faed6c80 972ffea5aa11a35a 973cbb0874b267f5 97482922b7001ccc
  97503bf1e5e0849a 97525d6bc7865058 976674f06d04ef73 9767ace00fd61d26 976b3a19b4d753be 97ae9ee3ae2805d5
  981379a595feebd7 9822f7e337c683ec 9834705190b5a17b 98685bedf2244317 987f6a24b1d4c6db 989f558143361637
  98b5f4545f83bd21 98c54f9a72cfcaab 98c6d45acca2f189 9911300337e06a13 998e813c2122aa2e 99c0b6c8a3a60e0d
  99e63748a24c7801 9a1b160160e2c581 9a3bbd1ac3583625 9a3e4992d4d57706 9a74eba7e91115e7 9a85e6abbcd9ae9f
  9a8c8092532e40fb 9a98672fa40e948c 9aa04dac0513c93f 9ac93c9d6ef3e284 9ad2507347ccb2e5 9ad874b1c803d97a
  9adcbf53b88b5e6e 9b129f55f9275c4a 9b2149a657f03b58 9ba92530b10f9c1b 9bf61d9c378f1225 9c39a62ee37c7733
  9c3d07b06b9b41cf 9c3e10668d3a4ab2 9c454921ba527ff7 9c5596cc3391bc1d 9c89eda4294e5495 9c8ec0b89c600cb5
  9cb4971f8350427e 9cb4a41562fb39e9 9cd68e0e0c044fbc 9d69f896ac422789 9d9b4cdc324a0cd1 9dd579f79613a351
  9ddb0f9753ab2373 9e02722521d21b75 9e136ce6b2e0e3a1 9e569be45b83d76b 9e69df2662118f42 9efb2f4295557f9b
  9f2396e9da268d94 9f4791fbbdb0d681 9f4bad9703cb5cac 9f55c1f0c6044b13 9f87d95353fac892 9fec9d09f21e42e6
  a00cdfe849c8d66c a018e67dd401518f a03afddfd6970cde a05a527fadd88b32 a05d12981ca6bc25 a063bbf9aae2133d
  a06de92e0e93cec9 a08070f6494c089c a0a687248867861c a0ac5d9f5364f8d3 a13a648e80c895e0 a1b6e01a26afe666
  a1e9778cf637850a a201ff7771ad3bda a20f7fa4b4951da3 a21e76653d75cbcf a22ec56561e34bfe a24b19f2ca3d2d19
  a28e693f2ba1388d a29336c7a9971a08 a2a6b549c9c4b6a1 a2dfd7688cf41224 a30ecaf3a8c914d1 a33b9b70e0c09f81
  a3ab1e65f74793f1 a3c016113336ece3 a3f4e3d2f6f44cd7 a4377e5484665653 a43f677f5504c1d3 a46358d10d444cef
  a46a1a12c225ff2d a47106600555cb3e a499e93f7070164e a4aaaed3410ae869 a4bab690c96228e5 a4bb055f586839c2
  a4d5138c760d0e1a a4e8785ec110d1bd a4fb7c4831f14320 a56b714ca5126a0d a59d5819d436d680 a5cc7dfb9c6d04ce
  a5efe0ac7ffc18ff a643cf1c5a174762 a64bc8f88ebe2ab0 a65b82797a805b58 a6be4a8aa784f4aa a6e87620b17651bb
  a71607f25d10956e a74099be52111fb2 a770bd89728e3085 a777eebf1adc846b a77a27dc221fec90 a7a23b129c600967
  a7f31a4c68906be2 a7f9822948eba86f a80b711d66c01662 a81883946514d5cf a819a27808f4be5b a82b840753e894c9
  a8370b70e505dc98 a87f2f07689aac20 a8ba6b6e24453152 a8e0116363ad8b53 a8e58f2191cef0f8 a8fb7cb0ae19ffe6
  a8fca89d55cd0723 a98207b771f7eeaa a98d8854ddb03346 a9965b0250c4a658 a9ad5e8d588fea9a a9b7a43f0beb9ff9
  a9e6bc0b4b4d5565 a9ed5aed49eb8c74 aa27370d829fc439 aa8bb2de9fa5751f aa973e4fd772f34f aac03095aa9c85a9
  aae80178c2f049c3 aafef68ea725b27a ab183bf6a22c4343 ab31a122633a610b ab3202eddf221d4e ab773bca0535b799
  abd438f140c0a24c ac5cf9142273fab1 ac7c4bd6726c9e27 ac7ceccf65ad1e51 ac9efc26f12ce451 acb29f4031426966
  acce9865538906ac ad558021ee2eeaf7 ad571951c7be5f36 ad7040877356fdf5 ad78b5e499c53b00 ad9044da3dd82e3d
  ad97dc09f44b7a72 ada00dbfcc620ac5 adbb334b33291dfd addc2bd899b916eb adfe1a0e5a497fca ae6bbfded1151104
  aeb4e60ac6368f43 aec11fadb81e4d18 aece94d91fa2e1b2 af488eadca8cae10 afa5f2092d6a2c6b afc9b9dbbeddb6d0
  afd3e70315ca4c3e afde37b42a051a9b afeff99f9e3e8e97 afff6ff67a1ba9ff b064c8937cdf868c b097a4c99f3f277c
  b09ec8dbb3691aca b0df53e490b05986 b0e94c8bb1db1c9a b0f5aee36c6b4151 b11abf5e6f947536 b15934528841c60f
  b1695585469e3745 b189f2f62efffc84 b1f943f75c7f3c85 b1ff061d7aef1d6d b20aba8cb0cbedf2 b20efe89d2aac699
  b21cdbbb0b8f4805 b226debeb28fc55c b22bb16d6b9744f0 b243b70d7be70f23 b2495d2f8be9c74b b27322ca8d42580e
  b28d24a6de259a35 b293608d38a5e6b2 b29f9f2d8aa972cb b2a266d53b25258a b323921cbcad6fa0 b325c7b47c8f7a5b
  b32b94e399908ca5 b3859181513d6625 b38c494781edfe66 b3a00199e3339549 b3fac0481b3f39a7 b401ae886356a1d4
  b40a06aa0d5de53b b416b547b9b242d6 b432c63ffb9075e4 b43556b59d4a7175 b4358a31efe3657d b447a23b1a853618
  b46e965e406a8328 b49e103780fb2409 b4a421dcfc5631a3 b4c22814039f340f b4d62f9510f38111 b4d72a25c1569d65
  b4fecf57062f2967 b539e5e014d84c56 b53d7ae38d827b33 b55dc373fcd79f9b b57f12fe682476a7 b597441635af3b61
  b5a8df50cefabe20 b5bb191954af8da8 b5e2f70b8ab2913a b5ecc2d836edd4f7 b5efa39df84cda69 b5f8cba5951c7668
  b5fd6f71a650eeab b60e8ddbdb45c2e3 b6600abb5a4a9f2c b66388bffa3d18ec b681abaa70efbee6 b6931c38105015de
  b6ab8f32095a5351 b6df8b620e705f9e b70d8659c09bc37e b7201d496d0a4011 b73d724f9c20f34e b761d660d23581da
  b7ce71eb809947ec b83d3473f50d31f4 b867b6c28e44f3ac b87565bf277705c9 b88a2d7d37998ff3 b88bf61f8b4eb3a0
  b8ac3a759e3252d2 b8b28cab3c892540 b8bc0d2d8be8ca2a b8c44ef3765b474a b8cbb0ebf49f8ded b90252f816689b07
  b90e5c14e156ccd7 b9163a9576ae1597 b9209bfbf5556b2c b9349bd993015098 b944f146af498c79 b948ba7de9dd3fd8
  b95afe877d02c040 b9901274d8780e2f b99daddacac2eb80 ba0809a3bc73224a ba22808cb8881b36 ba409c56bb221ce2
  ba4586186b35f75d ba4c2905adcebdf7 ba5b2c8fb8935a5b ba6f0f24b9958e50 babaa21817951bdb bacd29bdc7480b9f
  bb3774f6e9c7ade9 bb59ffd3e76ad884 bb70bb838f0d2fed bb9311e0b52d0ce6 bbe2c38ec4184ab4 bbef92569764e266
  bc01479a24c5d5b8 bc57c50c83d2e3ba bc879e8625e98790 bcae33a4f5ef9b9a bcbb8db4d347d473 bd2dc4c62a055eab
  bd30c5750fd35417 bd7f05e9567d1713 bdbfb057488dcdd0 bdc04dafa3d27ea9 bdc7ca7f823bcebe bdf813c9ed29527f
  be10b4d8414c18e2 be19d8a5aabd0766 be485b1db83cd8b5 be630cf8eaf2d2e8 be712aa279791923 be8c93cf41f87a30
  be912d019e7cd048 beaa9c947af8ba1a bf029f9b7c1b6c85 bf0703c8d760e30c bf1fcb83d3da0f08 bf8afc3244d39fae
  bf8b32911b4e1ecd bfb0e26abc4bea43 bfb524052ce82907 bfcc93bd4aa22c70 bfec87656e20eb74 c0095898e3e077e7
  c00a70bb5a119a0a c0359f41ca190b78 c036c6888a275502 c057dedfee99de0f c06d7eb1a4dab3e2 c09983e27fff478b
  c09d0740a405d1ad c0d7b56c8887b3ee c0de1e2d793d272e c10f81c2a6ec3195 c14b4eaa9b33ce72 c156049c2863aa12
  c1936395046cdc02 c19da0cd36c01d40 c1e62f187e0cb09f c1e8be25e1166973 c1ef4dfb2d28c263 c2073286e1c8a7a2
  c2243b14489e4e20 c22c4faf47c69c32 c272386a759f1856 c27e57c17d8b3924 c2a2e1aef62ccd4a c2ae9bbc1a28a155
  c2e89659c14fea67 c3389f3980aba86a c33e9a9beb888268 c33eba04cf827b4a c35e69f0136e85f4 c361dc4bf3e30133
  c39562ca47077a56 c3a243afbe4751ec c3adf0f3089c12dc c3d47bd024b5815c c3dfc5527a70f9f8 c409b7ab578c3b64
  c423d3a1cb9924ef c4349a914e645833 c4442477a0515546 c46a9ae6fb75afc0 c4aaee141c6fdd5e c4b8826a1f743d11
  c5736e483c440e2a c58a8142444dbf1b c5bcad588d5088fa c6222100c644e298 c628e7b1fffddae0 c639452980e95731
  c6bb3596a1a1ae98 c6e36ad8a6045a39 c71ab18f396da544 c73066c45f61ae9f c736bebd4527572b c753a635b9b5a33f
  c75d5d17466d4d3b c76fe5ff6fb545b8 c78d37373ed67b6e c7bb8e94e204823c c7f892de171c764c c8161178a1c59258
  c824adf6b2da4595 c8c0bb21b206ff30 c8cfa93af3bca71e c8dcfc6792e2a416 c8e1e4ff0a89c60a c930cd5597be718b
  c978f393390eb341 ca108465e7d602f6 ca33f034ce5cad23 ca480dec6eb74038 ca4fef4952a98853 cb13756d6ccd284d
  cb4094ff43621564 cb5132a7820f48ce cb52cc2582f9ad75 cb7680a1b7981acd cb9e573bdf3d3b81 cbcb961d913b84ff
  cbe71c945d8c3890 cbf3b2608e1c47a9 cc17c898472a54a3 cc37d0f4ac875f23 cc39533edb8fdaa3 cc5789708683d059
  cc72428e47990af7 cc75090509cbc2b7 cc99094caaebda9e cd14750d6de2b8ea cd17fad7f401960f cd412e9962adf923
  cd5d56ec8df63e39 cd5ef5e8133c6b7a cd648f290e3e8fa8 cd65d611ddae301e cda2376ca4acc972 ce3ac85b61f28062
  ce52ae6f93409c77 ce542283c5ec8802 ce5ac613a582205f ce936d1ca8a0ec63 cea4b496c5193cfb cecd1523cdf67a76
  cecf2c76a1948dbb ceded88854f3ddfb cee116a026e57f00 cf18be8ff2fca0ba cf611766986c8a63 cf64705fe5a33cdd
  cf72209413b78289 cf7ba46698e09a49 cf8f8c6c2c6af006 cf9960dd665d7514 cfb7a2b6076c65c5 cfd15c804e602e02
  cfd1a0791e7d6c4f cfd46f8caaf4cb6c cffad1365aca0698 d00c11ea9dc9747a d04ac29c3838c353 d05e1c0dd147dbc3
  d07b02ff93f15fbe d07dc6ffd1a4dc6b d0918e330481ae07 d0d41a914efb314f d0dc3259e49c62e8 d13ccdf079e42fd8
  d152c7de2fcc8a57 d16c02059dd872a9 d18a7d8dce0f03e8 d1994474e5098bb1 d2041148e036d2b2 d2132660837f1ec9
  d239923b8a2d2240 d26e9547a5363de7 d28213fb7a4341fa d284eb091e4495b7 d2891aad3726689f d2d1afb87271b7ef
  d2ef24a448f14c81 d34cae971c4a5698 d34ffbb360887f11 d368203ddb2627b5 d3ae210d4648444d d3b1733cb24450b0
  d3d48573d2a87a21 d3fbcd013963a491 d40726a9e94abb04 d42122a08848125a d42a7648f56618d6 d43a616c8a873409
  d43ae30099d8bdbb d43d3fd263d16c52 d4737240006c395b d48bee6d6e8d682b d48ce42a9f9e8b2d d4a6dfd744ffc435
  d4fbcb411ac51ec8 d539976e0abe4438 d54220ee0a3f34b0 d573f2f10eaef142 d580d4d121855b2b d58335ead6283150
  d5a8a344d6bd6ba6 d5c382a3a09ad503 d60d8ad436609d2a d63ae6b474701c72 d64ccc9986721387 d663c072c7769709
  d66ebc10362dfe66 d673de0a3cd93034 d692358863da31a8 d6a0b10bc10f11c4 d6b108c5f9e9443c d6d64bb0d2270dd3
  d6dd18a9ac2a2c3a d7178c121b5b5238 d7284551b2827563 d72e08f510554fa9 d73141aa494bf459 d741c3d00685f2a3
  d745f5b7a9909d03 d76974ac86b9746a d77e61677d8db446 d788e01ead35e0a4 d7a68ff905d4a4b5 d7d8f0583f6424e4
  d810dae74653261f d813abeab203d6cc d848347f0c903811 d84b7ec14f2e34ca d85de2a909218d75 d87dea6bde650755
  d8b0645407600709 d8b98004587708ed d8bed2077926c42e d8fb7f15dab4a616 d90c266cd0e74707 d9298aeaec239132
  d9e4575142a4932a d9edde12661e9bb0 d9fd343a36ed6873 da02d4e23d4aa539 da450c8aa3bdab5a da60fbdc81b6537c
  da75a130b472bb65 da8a7c4ce5eb0377 da928691ec7cb328 dadb0d13307b2aa3 dadc0e1ec6fd4ca9 db0bd0650edcc5aa
  db15e50857e9d246 db39b2549981713c db4f7e9d8835e62d db6eb59d51869e27 db8726865b23f04a db930a06888433de
  dbae6001d6e85f25 dbcc06dac7042373 dbe46c91b8f61445 dbea1e3f4f6533d0 dc25775dabdef9bf dc3af8a683f1b575
  dc58381a2a32229b dcedc1d42a13e66a dd0c486c11528ef1 dd456a83e7e7d3dd dd594d4d3b891361 dd6901902f4207ea
  dd694386068ab4e6 dd70b1523424b575 dd852ed8736da8f3 ddbf8d2e4c211394 ddc014dc300b2c77 ddc5184c34c3ff5e
  ddd2b7f69652d11d dde0daf8fcbf68ec de0e265751e5ece3 de61e1316dee3862 de64ed297c69bc29 de704b355d0d4ffa
  de85aa2cbcd5c962 de9a2c8eed783397 deaeaebecf54ddcc deb6fd598da4dbef debe2189b951440b dec496587774b6cc
  dee41950480b3493 dee877caa64247c1 deffd6c743fd0b87 df219e195baafb9c df52d3e61dd5d093 df79108b54b1122d
  df925762f5b529c7 dfa207fc1d303aa3 dfc21be8f56e24ce dfd539676859f51a dfef8eea2b65cd5f e00e74d7d32b5fe6
  e0378ef33c6c40b6 e05245a678882733 e08c0ea6596a2467 e0a527293da2af6a e0aa6190e3019fb6 e0f3bbd122f7e7e2
  e0f419fc9b80ae2f e110aa79835fe630 e131fa4de623d9f4 e138c7b8bfac52d1 e15601fa8c5f7726 e1608f0cc7ab90a2
  e177260bd2fca61f e18de40ab1ae90cc e1969e70881a7873 e1cf2a823f7fd1cc e1e8cbf974538d9e e1f7f210bfb7cdbe
  e21406074291c699 e2652c1a0373282e e27c65a3662f3a59 e28697843b823192 e2b08525afb0e2e6 e2bde7bcb7567ac8
  e2be4f7b9ec09a88 e2ccaec500a1fa54 e2cd675127ce21ae e2fc057c4175c6e2 e35d130172b3dfe4 e385a090b71b9dd9
  e38ecadc42646812 e4029e6822b82270 e40d9564907583f2 e42168b1eca56f10 e424142d8d9b7c44 e441ab2808ea7915
  e48346f9ea62317b e484631d3a1065f5 e4d70cdc3792c95b e4e3b83e6d413289 e4f5c5ad86c74538 e51186aed5297fa4
  e570aea1fff8ee37 e582aada782163b1 e59f2e15516ec100 e5d4df22a684c343 e5e50f52e3bc96f1 e608c47967bb2a41
  e64d6a9c934275be e65fb7833012b576 e66076af6bf8a2e3 e667a2fa50d8b431 e66a101960376d8b e67d0e522b566c6f
  e6eb8073702c597e e6edd1d9afedfc64 e71d375a6e6e5355 e734f14ce7655660 e73638789946a321 e75757f5ea252569
  e759570b3a23c81a e766f4cd19ee2105 e7767947ba1b1023 e784285338400251 e7a5c4756f321477 e7acb384c4fd236f
  e7afbf865245b3aa e7b973491b7ce6ae e7c1b5492d37303b e7d6c314d11da834 e7f46a7732a7af24 e827829c84bc7386
  e85d27cabc945b29 e89574ffbd3a1bb8 e8a3290175fb3125 e8d15ed307691ce4 e8f4011d21d1c993 e92e58522acef200
  e935caba1257d03b e98c80e4e372b28a e999d6b45b793c0c e9ad9031332d0d0d e9adb4e11e5f5a27 e9b968e4cb791093
  e9d960d8e2ad96a1 ea08f0c59631952f ea274dae01e11aac ea64fe0379cf1d7b ea734e6275eec43f ea808be5695d080e
  eaa8512ad6594cd3 eadc5e5425cbd89f eb2930d3e8b6b59c eb84687249923379 eb8a51648c46080b eba809b86dc2e7bb
  ebb56412ecf37a7c ebe07efb42de260a ec207fff119f99d6 ec6fdc912fc75013 ec922417e60d6326 ecaa92c5ccc8286e
  ece6a5e99d038893 ece83986004814b4 ed3ef97fd79e13c7 ed5a85794fc0dd7d ed762accce7189b9 eda36ad5b391c88e
  edb78ece1f2a6b52 edc15c48f3300fd7 edcc16ad07b85de8 edd33329574ece29 edd9bc76dee0e6ed ede04f38e8d5c956
  ede70106274d13b5 edef083cb055c65e ee177744ef18ff88 ee19c766990d816c ee4b0ca5d3c3e140 ee4dbd857d16a980
  ee67c94657430e7f eea2d423205e286d eeb68d1f6825034d eee7bccdc6f82537 eef8abbe5ddd6c72 ef9169beb2dfa8c0
  ef9fc1177093c848 efa02a33e42423e3 efbb83129030d9d8 efbce357360d1879 efe9b5006cc87592 f026caeea1b12338
  f074847a7a60b1fa f0779652d00bce37 f0a75c8ab3408a38 f0bc77b57959c5b6 f0ed88f7abf20ce7 f0f09b1b4f4a3d5b
  f10235f83d664c97 f11b541f0e43537c f120f2b6d7fff528 f139053cebbaedcb f13ed3dbeb36f109 f1703f66dfd1bc05
  f17f1198bf698460 f1b63d0f35d4fe2d f1c7375791fd7448 f1c9b5e88e853190 f1e439448c356bd5 f22a77807b5d5f3d
  f266db96c9513905 f27342a27a52ac83 f273577f0cf53b37 f28b02e5a7640c27 f29b43bc473d1ae9 f2a665ebef3e7a7d
  f2b5552738d00ad9 f2dc2cb173c8f13d f2ee121048d41b54 f3521ce114e5e299 f37c377444768dfa f4271afcad71f8d8
  f44b0ec3bd093d2f f4719bcaddfc2596 f487d30fa23fc56e f49f5a2c5fff0a23 f4c1667bbf35ae5c f4f087101cc072d6
  f543ca021d0f140d f56a17b85fd56942 f56b261bdfe03084 f5a38df6153f6cc5 f5b62c8669590982 f5dfe08f15354d15
  f6083d1cc5aaf89d f61a6b5ff988e25a f622e1ff515614c3 f67a1f983a7afe36 f69c45986fa83e4d f6a648df5532a9c0
  f6e8303c327dc391 f6f2e1423c81ab95 f70d6165b3e3af59 f715112624980e14 f7786970b193b410 f7e7abdcd4d2b579
  f8281f9ad5fc12df f838a95ceb6af37d f83c3556041d6a49 f89200dbf8200f11 f8a552836098a592 f8a6b4ba4819d3f4
  f8d9d98da43ddb68 f90620b9d84de1e9 f92682ad6aaa78c4 f9284c23ad21a3d0 f96029a28853be39 f967e9bc7ba050f0
  f995e0a0bc934358 f9a893ec8f9e3dca f9af59e37697db1b f9ea72d9ed6e1c98 f9f6f3a4d65b4799 f9fc78f5dc1f1512
  fa0486fa48f63a11 fa14db4a246336cc fa18b21b97a86c8b fa3b1d141b6b8899 fa509e975d8e757b fa5461dc109c7b39
  fa68bd57880164fa fa81a09d132634ee fafb673e763d28b3 fafc1d6974b25fc3 fb152651adf2f5bf fb40e958bdc6901d
  fb513f08fa98902a fb6c68de2ad9907f fb716ab847a9687b fb76416d2b3ac703 fba2be5af48c69fa fbac013a3a1c76dc
  fbb7df5000ab996c fbe3b9f42b1350a1 fc4616b9aa374197 fc49275876376df3 fc54c77e4b5ee4c6 fc6580fba0757473
  fc82820cc1d7a277 fcd37ebfbfe9fc61 fd0b2b166c07c3c0 fd0d5a248bd96178 fd171f63411a45df fd202e14d0b657d2
  fd29bd4f593400e3 fd93e0b7c2067d0e fd9da4aa0c2f9667 fda71b45997cb216 fe28ce974a5ca40e fe30e06d631c8eb0
  fe3a26e2be45bf1a fe4c151cf616a645 fe577f52bda4a8e5 fe622aff2c111d9e fe66d2b5ab335f64 fe7a57a07f4f0bf8
  fea8f2e20ddbc69c ff070ebad7c06659 ff51c29108194783 ff8badd7a06a8e83 ffc017a47143024a fff57449d24bcfc2
`.trim().split(/\s+/));

function isOriginalHabitatText(tableId, resultId, name) {
  if (typeof name !== "string" || !name) return false;
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(tableId + "\0" + resultId + "\0" + name)) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  }
  return habitatFingerprints.has(hash.toString(16).padStart(16, "0"));
}

function getHabitatTranslation(table) {
  if (!isSpanishPTR() || !isTargetVersion() || !game.modules.get("babele")?.active
    || table?.documentName !== "RollTable" || table.pack) return;
  const source = table._stats?.compendiumSource;
  const legacy = table.getFlag("core", "sourceId");
  if (source && legacy && source !== legacy) return;
  const id = habitatSource.exec(source || legacy || "")?.[1];
  if (!id) return;
  const pack = game.babele?.packs?.get(habitatPack);
  if (!pack?.translated) return;
  const originalTitle = isOriginalHabitatText(id, "", table.name);
  const entry = pack.translationsFor?.({ _id: id, ...(originalTitle ? { name: table.name } : {}) });
  if (!entry) return;
  return { id, entry, originalTitle };
}

function habitatPlainLabel(value) {
  return typeof value === "string" && value.trim() && !/[<>\n\r]/.test(value) ? value.trim() : undefined;
}

function habitatResultLabel(id, results, result) {
  const name = result?._source?.name ?? result?.name;
  if (!results || !result?.id || !Object.hasOwn(results, result.id)
    || !isOriginalHabitatText(id, result.id, name)) return;
  const value = results[result.id];
  const label = habitatPlainLabel(typeof value === "string" ? value : value?.name ?? value?.description);
  if (label && label !== name) return { name, label };
}

function localizeHabitatTitle(root, selector, table, translation) {
  if (!translation.originalTitle) return;
  const label = habitatPlainLabel(translation.entry.name);
  if (label && label !== table.name) translateText(root, [[selector, table.name, label]]);
}

function localizeHabitatDirectory(html) {
  const root = html?.querySelectorAll ? html : html?.[0];
  if (!isSpanishPTR() || !isTargetVersion() || !root?.querySelectorAll) return;
  for (const row of root.querySelectorAll(".directory-item.document[data-entry-id], .directory-item.document[data-document-id]")) {
    const table = game.tables.get(row.dataset.entryId ?? row.dataset.documentId);
    const translation = getHabitatTranslation(table);
    if (translation) localizeHabitatTitle(row,
      ".entry-name, .entry-name > a, .document-name, .document-name > a", table, translation);
  }
}

Hooks.on("renderRollTableDirectory", (app, html) => localizeHabitatDirectory(html));
Hooks.on("renderApplicationV2", (app, html) => {
  const root = html?.querySelectorAll ? html : html?.[0];
  const directory = root?.matches?.("#tables.tables-sidebar") ? root : root?.querySelector?.("#tables.tables-sidebar");
  if (directory) localizeHabitatDirectory(directory);
});
Hooks.on("babele.ready", () => {
  const directory = document.querySelector("#tables.tables-sidebar");
  if (directory) localizeHabitatDirectory(directory);
});

function localizeHabitatSheet(app, html) {
  const table = app.document ?? app.object;
  const translated = getHabitatTranslation(table);
  const root = html?.querySelectorAll ? html : html?.[0];
  if (!translated || !root?.querySelectorAll) return;

  const frame = root.closest?.(".window-app, .application") ?? app.element?.[0] ?? app.element;
  if (frame?.querySelectorAll && translated.originalTitle) {
    localizeHabitatTitle(frame, ".sheet-header > h1", table, translated);
    const label = habitatPlainLabel(translated.entry.name);
    const title = frame.querySelector(".window-header .window-title");
    const suffix = ": " + table.name;
    if (label && label !== table.name && title?.textContent.endsWith(suffix)) {
      title.textContent = title.textContent.slice(0, -table.name.length) + label;
    }
  }

  for (const row of root.querySelectorAll("[data-result-id], .table-result[data-id], .table-result[data-entry-id]")) {
    const id = row.dataset.resultId ?? row.dataset.id ?? row.dataset.entryId;
    const result = table.results.get(id);
    const display = habitatResultLabel(translated.id, translated.entry.results, result);
    if (!display) continue;

    // Only replace an exact display label. Keep the anchor and any form fields.
    translateText(row, [[
      ".result-name, .result-name > :is(a, strong, span), .result-text, .result-details > :is(strong, h3, h4)",
      display.name, display.label
    ]]);
    if (result.documentUuid) {
      for (const link of row.querySelectorAll("a.content-link[data-uuid]")) {
        if (link.dataset.uuid !== result.documentUuid) continue;
        for (const node of link.childNodes) {
          if (node.nodeType === Node.TEXT_NODE && node.textContent.trim() === display.name) {
            node.textContent = node.textContent.replace(display.name, display.label);
          }
        }
      }
    }
  }
}

Hooks.on("renderRollTableConfig", localizeHabitatSheet);
Hooks.on("renderRollTableSheet", localizeHabitatSheet);
Hooks.on("renderApplicationV2", localizeHabitatSheet);
