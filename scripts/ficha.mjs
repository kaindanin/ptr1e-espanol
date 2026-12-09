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

function rememberOpenPartyFolders(app) {
  const trainerFolder = app.trainer?.folder;
  if (app.trainer?.type !== "character" || !trainerFolder?.id
    || app.folders?.root?.id !== trainerFolder.id) return;

  // PTR renders again after assigning each asynchronously created folder.
  for (const [key, name] of [["party", "Party"], ["box", "Box"]]) {
    const folder = app.folders[key];
    if (folder?.type === "Actor" && folder.name === name && folder.id
      && folder.folder?.id === trainerFolder.id) {
      knownPartyFolders.set(folder.id, name);
    }
  }
  const actorsDirectory = document.querySelector("#sidebar #actors");
  if (actorsDirectory) translateDirectoryFolders(actorsDirectory);
}

function folderDisplayName(folder) {
  if (folder?.type === "JournalEntry" && folder.name === "Actor Notes"
    && folder.id === game.settings.get("ptu", "worldNotesFolder")) return "Notas de actores";
  if (folder?.type !== "Actor" || !["Party", "Box"].includes(folder.name) || !folder.folder?.id) return;

  // 4.4.3 has no provenance flag on folders. Use the trainer and boxed flags
  // on Pokémon, plus the shared parent folder, to identify folders used by PTR.
  const trainer = folder.contents?.some(actor => {
    const state = actor.flags?.ptu?.party;
    if (actor.type !== "pokemon" || !state?.trainer || Boolean(state.boxed) !== (folder.name === "Box")) return false;
    const owner = game.actors.get(state.trainer);
    return owner?.type === "character" && owner.folder?.id === folder.folder.id;
  });
  if (trainer) knownPartyFolders.set(folder.id, folder.name);
  if (knownPartyFolders.get(folder.id) === folder.name) return folder.name === "Box" ? "Caja" : "Equipo";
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
    if (sidebar && sidebar !== root) translateDirectoryFolders(sidebar);
  });
});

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
