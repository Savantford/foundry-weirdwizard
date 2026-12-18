console.log('SWW | Initializing weirdwizard.mjs...')

// Import document classes
import WWActor from './documents/actor.mjs';
import WWItem from './documents/item.mjs';
import WWActiveEffect from './documents/active-effect.mjs';
import WWJournalPage from './documents/journal-page.mjs';
import WWTokenDocument from './documents/token.mjs';
import WWCombat from './documents/combat.mjs';
import WWCombatant from './documents/combatant.mjs';
import WWCombatantGroup from './documents/combatant-group.mjs';
import WWChatMessage from './documents/chat-message.mjs';

// Import data models
import CharacterModel from './data/actors/character.mjs';
import NpcModel from './data/actors/npc.mjs';
import GroupModel from './data/actors/group.mjs';
import EquipmentModel from './data/items/equipment.mjs';
import TalentModel from './data/items/talent.mjs';
import SpellModel from './data/items/spell.mjs';
import AncestryModel from './data/journal/ancestry.mjs';
import ProfessionModel from './data/journal/profession.mjs';
import PathModel from './data/journal/path.mjs';
import TraditionModel from './data/journal/tradition.mjs';
import BaseEffectModel from './data/effects/base-effect.mjs';
import BenefitEffectModel from './data/effects/benefit-effect.mjs';

// Import sheet classes
import WWCharacterSheet from './sheets/actors/character-sheet.mjs';
import WWNpcSheet from './sheets/actors/npc-sheet.mjs';
import WWGroupSheet from './sheets/actors/group-sheet.mjs';
import WWEquipmentSheet from './sheets/items/equipment-sheet.mjs';
import WWTalentSheet from './sheets/items/talent-sheet.mjs';
import WWSpellSheet from './sheets/items/spell-sheet.mjs';
import { WWJournalEntrySheet } from './sheets/journal/journal-entry-sheet.mjs';
import WWAncestrySheet from './sheets/journal/ancestry-sheet.mjs';
import WWPathSheet from './sheets/journal/path-sheet.mjs';
import WWProfessionSheet from './sheets/journal/profession-sheet.mjs';
import WWTraditionSheet from './sheets/journal/tradition-sheet.mjs';
import WWActiveEffectConfig from './sheets/configs/active-effect-config.mjs';
import WWRollTableSheet from './sheets/roll-table-sheet.mjs';

// Import sidebar related classes
import WWCombatTracker from './sidebar/combat-tracker.mjs';
import WWCombatantGroupConfig from './sheets/configs/combatant-group-config.mjs';
import { initChatListeners } from './sidebar/chat-listeners.mjs';

// Import UI apps
import WWRoll from './dice/roll.mjs';
import CompendiumIndex from './apps/compendium-index.mjs';
import SageTools from './ui/sage-tools.mjs';
import QuestCalendar from './ui/quest-calendar.mjs';

// Import canvas-related classes
import WWToken from './canvas/token.mjs';

// Import helper/utility classes and constants.
import { WW } from './constants/config.mjs';
import { DEFAULT_ENTRIES } from './constants/default-entries.mjs';
import { DefaultAfflictions } from './constants/default-afflictions.mjs';
import registerSystemSettings from './helpers/system-settings.mjs';
import addCustomEnrichers from './helpers/enrichers.mjs';
import registerWWTours from './tours/registration.mjs';
import * as utils from './helpers/utils.mjs';
import { initializeEffectLookups } from './helpers/effect-presets.mjs';
import { addFormattingOptions } from './helpers/text-editor.mjs';
import * as migrationsReference from './helpers/migrations.mjs';
import WWSocketHandler from './helpers/sockets.mjs';

/* -------------------------------------------- */
/*  Init Hook                                   */
/* -------------------------------------------- */

Hooks.once('init', function () {
  // Add utility classes to the global game object so that they're more easily
  // accessible in global contexts.
  game.weirdwizard = {
    WWActor,
    WWItem,
    utils
  };
  
  // Add custom constants for configuration.
  CONFIG.WW = WW;
  CONFIG.WW.DEFAULT_ENTRIES = DEFAULT_ENTRIES;

  // Initialize socket handler
  game.system.socketHandler = new WWSocketHandler();

  // Active Effect expiration
  CONFIG.ActiveEffect.expiryAction = 'delete'; // Delete when expired
  CONFIG.ActiveEffect.expiryEvents.luckEnds = 'WW.Effect.Duration.Expiry.LuckEnds'; // Register Luck ends event
  
  // Define custom Document classes
  CONFIG.Actor.documentClass = WWActor;
  CONFIG.Actor.defaultType = 'npc';
  CONFIG.Item.documentClass = WWItem;
  CONFIG.JournalEntryPage.documentClass = WWJournalPage;
  CONFIG.ActiveEffect.documentClass = WWActiveEffect;
  CONFIG.ActiveEffect.defaultType = 'base';
  CONFIG.Combat.documentClass = WWCombat;
  CONFIG.Combatant.documentClass = WWCombatant;
  CONFIG.CombatantGroup.documentClass = WWCombatantGroup;
  CONFIG.ChatMessage.documentClass = WWChatMessage;
  CONFIG.Token.documentClass = WWTokenDocument;

  // Register Actor and Item data models
  CONFIG.Actor.dataModels.character = CharacterModel;
  CONFIG.Actor.dataModels.npc = NpcModel;
  CONFIG.Actor.dataModels.group = GroupModel;
  CONFIG.Item.dataModels.equipment = EquipmentModel;
  CONFIG.Item.dataModels.talent = TalentModel;
  CONFIG.Item.dataModels.spell = SpellModel;

  // Active Effect data models
  CONFIG.ActiveEffect.dataModels.base = BaseEffectModel;
  CONFIG.ActiveEffect.dataModels.benefit = BenefitEffectModel;
  CONFIG.ActiveEffect.dataModels.affliction = BaseEffectModel;
  CONFIG.ActiveEffect.dataModels.sense = BaseEffectModel;

  // Journal Entry Page data models
  CONFIG.JournalEntryPage.dataModels.ancestry = AncestryModel;
  CONFIG.JournalEntryPage.dataModels.path = PathModel;
  CONFIG.JournalEntryPage.dataModels.profession = ProfessionModel;
  CONFIG.JournalEntryPage.dataModels.tradition = TraditionModel;
  
  // Register actor Sheet classes
  const Actors = foundry.documents.collections.Actors;

  Actors.registerSheet('weirdwizard', WWCharacterSheet, {
    types: ['character'],
    makeDefault: true,
    label: 'WW.System.Sheet.Character'
  });
  Actors.registerSheet('weirdwizard', WWNpcSheet, {
    types: ['npc'],
    makeDefault: true,
    label: 'WW.System.Sheet.NPC'
  });
  Actors.registerSheet('weirdwizard', WWGroupSheet, {
    types: ['group'],
    makeDefault: true,
    label: 'WW.System.Sheet.group'
  });

  // Register item Sheet classes
  const Items = foundry.documents.collections.Items;

  Items.registerSheet('weirdwizard', WWEquipmentSheet, {
    types: ['equipment'],
    makeDefault: true,
    label: 'WW.System.Sheet.Equipment'
  });
  Items.registerSheet('weirdwizard', WWTalentSheet, {
    types: ['talent'],
    makeDefault: true,
    label: 'WW.System.Sheet.Talent'
  });
  Items.registerSheet('weirdwizard', WWSpellSheet, {
    types: ['spell'],
    makeDefault: true,
    label: 'WW.System.Sheet.Spell'
  });

  // Register Journal Page Sheet classes
  const DocumentSheetConfig = foundry.applications.apps.DocumentSheetConfig;

  DocumentSheetConfig.registerSheet(JournalEntryPage, 'weirdwizard', WWAncestrySheet, {
    types: ['ancestry'],
    makeDefault: true,
    label: 'WW.System.Sheet.Ancestry'
  });
  DocumentSheetConfig.registerSheet(JournalEntryPage, 'weirdwizard', WWPathSheet, {
    types: ['path'],
    makeDefault: true,
    label: 'WW.System.Sheet.Path'
  });
  DocumentSheetConfig.registerSheet(JournalEntryPage, 'weirdwizard', WWProfessionSheet, {
    types: ['profession'],
    makeDefault: true,
    label: 'WW.System.Sheet.Profession'
  });
  DocumentSheetConfig.registerSheet(JournalEntryPage, 'weirdwizard', WWTraditionSheet, {
    types: ['tradition'],
    makeDefault: true,
    label: 'WW.System.Sheet.Tradition'
  });
  
  // Register custom document config sheets
  DocumentSheetConfig.registerSheet(ActiveEffect, 'weirdwizard', WWActiveEffectConfig, {
    makeDefault: true
  });
  DocumentSheetConfig.registerSheet(JournalEntry, 'weirdwizard', WWJournalEntrySheet, {
    makeDefault: true
  });
  DocumentSheetConfig.registerSheet(CombatantGroup, 'weirdwizard', WWCombatantGroupConfig, {
    makeDefault: true,
    label: "WW.CombatantGroup",
  });
  DocumentSheetConfig.registerSheet(RollTable, 'weirdwizard', WWRollTableSheet, {
    makeDefault: true
  });
  //DocumentSheetConfig.registerSheet(Folder, 'weirdwizard', WWFolderConfig, {makeDefault: true}); - does not work, maybe in v13. see renderFolderConfig hook

  // Register custom Sidebar elements
  CONFIG.ui.combat = WWCombatTracker;
  
  // Disable legacy pre-V11 behavior of item effects being stored on actor.effects. Use actor.appliedEffects instead for all effects
  CONFIG.ActiveEffect.legacyTransferral = false;

  // Register custom Object classes (placeables)
  CONFIG.Token.objectClass = WWToken;

  // Define token resources/bars
  CONFIG.Actor.trackableAttributes = {
    Character: {
      bar: ['stats.damage'],
      value: ['stats.defense.total']
    },
    NPC: {
      bar: ['stats.damage'],
      value: ['stats.defense.total']
    }
  };

  // Set default current turn token ring
  if (CONFIG.Combat.fallbackTurnMarker !== 'systems/weirdwizard/assets/decorations/stars/turn-indicator.webp')
  CONFIG.Combat.fallbackTurnMarker = 'systems/weirdwizard/assets/decorations/stars/turn-indicator.webp';

  // Register custom Roll subclass
  CONFIG.Dice.rolls.unshift(WWRoll);

  // Define Compendium.index fields
  CompendiumIndex.defineCompendiumIndexFields();

  // Initialize Afflictions
  CONFIG.WW.DEFAULT_AFFLICTIONS = DefaultAfflictions.buildAll();

  // Register system settings
  registerSystemSettings();

  // Preload common Handlebars partials
  foundry.applications.handlebars.loadTemplates({
    listEntry: "systems/weirdwizard/templates/generic/list-entry.hbs",
    listEntryPreview: "systems/weirdwizard/templates/generic/list-entry-preview.hbs"
  })

  // Register custom handlebars helpers
  Handlebars.registerHelper({
    ww: {
      field: (schema, path) => schema.getFieldForProperty(path),
    }
  });

  // Canvas related settings and classes
  
  // Adjusting "Blink (Teleport)" to just be "Teleport" and maintain its use elsewhere
  const td = foundry.documents.TokenDocument;
  const speed0 = ['held', 'stunned', 'unconscious'];

  // Optional chaining on canSelect until https://github.com/foundryvtt/foundryvtt/issues/12603 is resolved
  foundry.utils.mergeObject(CONFIG.Token.movement.actions, {
    /** @type {TokenMovementActionConfig} */
    /* Main modes of locomotion */
    walk: {
      order: 0,
      canSelect: (token) => !(token instanceof td) || !token.hasAnyStatusEffect([... speed0, "prone"]),
    },

    crawl: {
      order: 1,
      canSelect: (token) => token instanceof td && token.hasStatusEffect("prone") && !token.hasAnyStatusEffect(speed0),
      getCostFunction: () => cost => cost * 2 // Default is * 1
    },

    /* Special modes */
    fly: {
      order: 2,
      canSelect: (token) => token instanceof td && token.movementTraits.has("fly") && !token.hasAnyStatusEffect([... speed0, "prone"]),
      getCostFunction: () => cost => cost * 0.5 // Default is * 1
    },

    teleport: {  
      ...CONFIG.Token.movement.actions.blink,
      label: "TOKEN.MOVEMENT.ACTIONS.teleport.label",
      order: 3,
      canSelect: (token) => token instanceof td && token.movementTraits.has("teleport") && !token.hasAnyStatusEffect([... speed0, "prone"]),
      getCostFunction: (token, _options) => cost => cost * 0 // No cost
    },
    blink: _del,

    burrow: {
      order: 4,
      canSelect: (token) => token instanceof td && token.movementTraits.has("burrower") && !token.hasAnyStatusEffect([... speed0, "prone"]),
      getCostFunction: () => cost => cost * 2 // Default is * 1
    },

    /* Situational modes */
    climb: {
      order: 5,
      canSelect: (token) => !(token instanceof td) || !token.hasAnyStatusEffect([... speed0, "prone"]),
      getCostFunction: (token, _options) => cost => cost * (token.movementTraits.has("climber") ? 1 : 2) // Cheaper for Climbers
    },

    descend: {
      label: "TOKEN.MOVEMENT.ACTIONS.descend.label",
      icon: "fa-solid fa-arrow-down",
      img: "icons/svg/down.svg",
      order: 6,
      canSelect: (token) => !(token instanceof td) || !token.hasAnyStatusEffect([... speed0, "prone"]),
      getCostFunction: () => cost => cost * 0.5
    },

    jump: {
      order: 7,
      canSelect: (token) => !(token instanceof td) || !token.hasAnyStatusEffect([... speed0, "prone"]),
      getCostFunction: () => () => cost * 0 // default is * 2; should be a flat 2, but it's not possible to track as the cost is per step
    },

    retreat: {
      label: "TOKEN.MOVEMENT.ACTIONS.retreat.label",
      icon: "fa-solid fa-person-walking-arrow-loop-left",
      img: "icons/svg/door-exit.svg",
      order: 8,
      canSelect: (token) => !(token instanceof td) || !token.hasAnyStatusEffect([... speed0, "prone"]),
      getCostFunction: () => cost => cost + 1
    },

    sneak: {
      label: "TOKEN.MOVEMENT.ACTIONS.sneak.label",
      icon: "fa-solid fa-eye-low-vision",
      img: "icons/svg/blind.svg",
      order: 9,
      canSelect: (token) => !(token instanceof td) || !token.hasAnyStatusEffect([... speed0, "prone"]),
      getCostFunction: (token, _options) => cost => cost * (token.movementTraits.has("silent") ? 1 : 2) // Cheaper for Silent
    },

    swim: {
      order: 10,
      canSelect: (token) => !(token instanceof td) || !token.hasAnyStatusEffect([... speed0, "prone"]),
      getCostFunction: (token, _options) => cost => cost * (token.movementTraits.has("swimmer") ? 1 : 2) // Cheaper for Swimmer
    }
  }, { applyOperators: true });
});

/* -------------------------------------------- */
/*  Ready Hook                                  */
/* -------------------------------------------- */

Hooks.once('ready', function (app, html) {
  // Include steps that need to happen after Foundry has fully loaded here.

  // Register Tours
  registerWWTours();

  // Append data migration functions to game.system.migrations so tye can be used for manual forced migrations
  const { fullMigration, ...migrations} = migrationsReference;
  game.system.migrations = migrations;

  // Check and run full data migration if needed
  fullMigration();

  // Post a welcome message if needed
  utils.handleWelcomeMessage();
});

/* -------------------------------------------- */
/*  Setup Hook                                  */
/* -------------------------------------------- */

/**
 * This function runs after game data has been requested and loaded from the servers, so entities exist
 */
Hooks.once('setup', function () {
  // Get WW status effects (Afflictions)
  
  const oldEffects = [... CONFIG.statusEffects];
  const afflictions = game.settings.get('weirdwizard', 'availableAfflictions');
  const statusEffects = [... Object.values(afflictions)];

  // Add invisible and dead status to the list of statusEffects
  statusEffects.push(oldEffects.find(e => e.id === 'invisible'));
  statusEffects.push(oldEffects.find(e => e.id === 'dead'));

  // Assign to CONFIG
  CONFIG.statusEffects = statusEffects;

  // Assign blinded as the BLIND special status effect
  CONFIG.specialStatusEffects.BLIND = 'blinded';

  // Add custom enrichers
  addCustomEnrichers();
});

/* -------------------------------------------- */
/*  Rendering Hooks                             */
/* -------------------------------------------- */

Hooks.on("renderCompendiumDirectory", (app, html) => {
  CompendiumIndex.injectSidebarButton(html);
})

/* -------------------------------------------- */

Hooks.on('renderChatMessageHTML', (message, html, context) => {
  // Remove html elements meant for owners or non-owners only
  if (!game.user.isOwner) {
    html.querySelector('.owner-only')?.remove();
  } else {
    html.querySelector('.non-owner-only')?.remove();
  }

  // Initialize chat message listeners
  initChatListeners(html, message, context);
});

/* -------------------------------------------- */

// Pretty up the system version display in the settings sidebar.
Hooks.on('renderSettings', (app, html) => {
  const info = html.querySelector('.info');
  const pip = info.querySelector('.info .system .notification-pip');
  info.querySelector('.system').remove();

  // System Info Badge
  const badge = document.createElement('section');
  badge.classList.add('info', 'weirdwizard', 'flexcol');
  badge.innerHTML = `
    <h4 class="divider">${game.i18n.localize('WORLD.FIELDS.system.label')}</h4>

    <img src="systems/weirdwizard/assets/decorations/sww-logo.png" alt="${game.system.title}" data-tooltip="${game.system.title}">

    <p class="subtitle version">Version ${game.system.version}</p>

    <span class="system-links" style="text-align: center;">
      <a href="https://github.com/Savantford/foundry-weirdwizard/releases/${game.system.version}" target="_blank">Patch Notes</a> •
      <a href="https://github.com/Savantford/foundry-weirdwizard/issues" target="_blank">Issues</a> •
      <a href="https://discord.gg/X5XustKpe4" target="_blank">Discord</a>
    </span>
  `;

  if (pip) badge.querySelector('.version').insertAdjacentElement('beforeend', pip);

  info.insertAdjacentElement('afterend', badge);
});

/* -------------------------------------------- */

/**
 * A hook event that fires when the ActiveEffectConfig application is rendered
 * @param {ActiveEffectConfig} app      The Application instance being rendered
 * @param {JQuery<HTMLElement>} jquery  The inner HTML of the document that will be displayed and may be modified
 * @param {Record<string, any>} context The object of data used when rendering the application
 */
Hooks.on("renderFolderConfig", async (app, html, context) => {
  const folder = app.document;

  const description = folder.getFlag('weirdwizard', 'description') ?? '';
  const enriched = await foundry.applications.ux.TextEditor.implementation.enrichHTML(description, { secrets: folder.isOwner });

  // Create HTML string, inject it, then set app's position
  const htmlStr = `
    <prose-mirror class="editor prosemirror" name="flags.weirdwizard.description"
      data-document-UUID="${folder.uuid}" value="${description}" toggled compact>
      ${enriched}
    </prose-mirror>`;
  
  html.querySelector('[data-application-part=body]').insertAdjacentHTML('beforeEnd', htmlStr);
  
  // Add weirdwizard class to html and resize app's height
  //html.classList.add('weirdwizard');
  app.setPosition({ width: 435, height: 'auto' });
});

/* -------------------------------------------- */
/*  Misc Hooks                                  */
/* -------------------------------------------- */

Hooks.on('getSceneControlButtons', (controls) => {
  // Add Sage Tools button
  controls['tokens'].tools['sage-tools'] = {
    name: 'sage-tools',
    title: 'Toggle Sage Tools',
    icon: 'fa-solid fa-wand-sparkles',
    visible: game.user.isGM,
    toggle: true,
    onChange: () => SageTools.toggleVis('toggle')
  };
  
  // Add Quest Calendar button
  controls['notes'].tools['quest-calendar'] = {
    name: 'quest-calendar',
    title: 'Toggle Quest Calendar',
    icon: 'fa-solid fa-calendar-clock',
    visible: true,
    toggle: true,
    onChange: () => QuestCalendar.toggleVis('toggle')
  };
  
});

/* -------------------------------------------- */

// On game world time change
Hooks.on('updateWorldTime', (worldTime, dt, options, userId) => {
  if (ui.questcalendar?.rendered) ui.questcalendar.render();
});

/* -------------------------------------------- */

// Add prosemirror dropdown options
Hooks.on("getProseMirrorMenuDropDowns", (menu, dropdowns) => {
  addFormattingOptions(menu, dropdowns);
});

/* -------------------------------------------- */

Hooks.on("preUpdateToken", (token, changed, options, userId) => {
  // Adjust public domain token images
  const img = changed.texture?.src;
  
  if (img?.includes('systems/weirdwizard/assets/public-domain/tokens/')) {
    const scale = img.includes('x1.5') ? 1.5 : 1;
    const adjustments = {
      lockRotation: true,
      texture: { scaleX: scale, scaleY: scale },
      ring: {
        enabled: true,
        subject: { scale: scale },
        effects: img.includes('glowing') ? 17 :  1
      }
    };

    foundry.utils.mergeObject(changed, adjustments);
  }
})

/* -------------------------------------------- */
/*  External Module Hooks                       */
/* -------------------------------------------- */

Hooks.on('diceSoNiceReady', (dice3d) => {
  
  // DSN: Disable simultaneous rolls
  if (game.settings.get('dice-so-nice','enabledSimultaneousRollForMessage')) game.settings.set('dice-so-nice','enabledSimultaneousRollForMessage',false);

  // Disable DsN's automatic parsing of inline rolls - let users enable it
  /*if (isNewerVersion(game.modules.get('dice-so-nice')?.version, "4.1.1")
    && !game.settings.get("archmage", "DsNInlineOverride")) {
    game.settings.set("dice-so-nice", "animateInlineRoll", false);
    game.settings.set("archmage", "DsNInlineOverride", true);
  }*/

});

console.log('SWW | Done initializating weirdwizard.mjs.')