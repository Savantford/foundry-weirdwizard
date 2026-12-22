import MultiChoice from '../../apps/multi-choice.mjs';
import AutomationStepModel from '../../data/activities/automation-step.mjs';
import { createActiveEffect, deleteActiveEffect, editActiveEffect, prepareItemEffectCategories } from '../../helpers/effect-actions.mjs';
import { getAutomationStepSummary, inferDataFromKey } from '../../helpers/utils.mjs';
import WWSheetMixin from '../ww-sheet.mjs';

// Similar syntax to importing, but note that
// this is object destructuring rather than an actual import
const ItemSheetV2 = foundry.applications?.sheets?.ItemSheetV2 ?? (class {});

/**
 * Extend the basic ItemSheetV2 with modifications tailored for SotWW
 * @extends {ItemSheetV2}
*/

export default class WWItemSheet extends WWSheetMixin(ItemSheetV2) {

  constructor(options = {}) {
    super(options); // Required for the constructor to work 
  }
  
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ['weirdwizard', 'sheet', 'item'],
    tag: 'form',
    window: {
      icon: 'fa-regular fa-scroll',
      resizable: true,
      contentClasses: ['scrollable'],
      controls: [
        {
          action: "showItemArtwork",
          icon: "fa-solid fa-image",
          label: "WW.Item.ArtworkShow",
          ownership: "OWNER"
        }
      ]
    },
    position: {
      width: 570,
      height: 480
    },
    actions: {
      editImage: this.#onEditImage, // delete in V13; core functionality
      showItemArtwork: this.#onShowItemArtwork,
      traitsMenu: this.#onTraitsMenuOpen,

      attackRiderRemove: this.#onAttackRiderRemove,
      attackRiderAdd: this.#onAttackRiderAdd,

      stepAdd: this.#onStepAdd,
      stepRemove: this.#onStepRemove,
      stepToggle: this.#onStepToggle,
      
      effectCreate: this.#onActiveEffectCreate,
      effectEdit: this.#onActiveEffectEdit,
      effectRemove: this.#onActiveEffectRemove
    },
    form: {
      handler: this.#onSubmitDocumentForm, // delete in v13, core functionality
      submitOnChange: true,
      closeOnSubmit: false
    }
  };

  /** @override */
  static PARTS = {
    sidetabs: { template: 'systems/weirdwizard/templates/generic/side-tabs.hbs' },
    
    details: {
      template: 'systems/weirdwizard/templates/sheets/items/details/tab.hbs',
      templates: [
        'systems/weirdwizard/templates/sheets/items/header.hbs',
        'systems/weirdwizard/templates/sheets/items/details/equipment.hbs',
        'systems/weirdwizard/templates/sheets/items/details/talent.hbs',
        'systems/weirdwizard/templates/sheets/items/details/spell.hbs'
      ],
    },
    automation: {
      template: 'systems/weirdwizard/templates/sheets/items/automation/tab.hbs',
      templates: [
        'systems/weirdwizard/templates/sheets/items/automation/step.hbs',
        'systems/weirdwizard/templates/sheets/items/automation/targeting.hbs',
        'systems/weirdwizard/templates/sheets/items/automation/roll.hbs',
        'systems/weirdwizard/templates/sheets/items/automation/movement.hbs',
        'systems/weirdwizard/templates/sheets/items/automation/area.hbs',
        'systems/weirdwizard/templates/sheets/items/automation/instant-effect.hbs',
        'systems/weirdwizard/templates/sheets/items/automation/affliction.hbs',
        //'systems/weirdwizard/templates/sheets/items/automation/active-effect.hbs',
        //'systems/weirdwizard/templates/sheets/items/automation/list-entry.hbs'
      ]
    },
    effects: {
      template: 'systems/weirdwizard/templates/sheets/items/effects/tab.hbs',
      templates: [
        'systems/weirdwizard/templates/sheets/items/effects/active-effect.hbs'
      ]
    }
  };

  /** @override */
  static TABS = {
    sheet: {
      tabs: [
        {id: 'details',    tooltip: 'WW.Actor.Details',    icon: 'systems/weirdwizard/assets/icons/diploma.svg',     iconType: 'img' },
        {id: 'automation', tooltip: 'WW.Item.Automations', icon: 'systems/weirdwizard/assets/icons/gear-hammer.svg', iconType: 'img' },
        {id: 'effects',    tooltip: 'WW.Effects.Label',    icon: 'icons/svg/aura.svg',                               iconType: 'img' }
      ],
      initial: 'details',
      labelPrefix: "EFFECT.TABS"
    }
  };
  
  /* -------------------------------------------- */

  /**
   * Prepare application rendering context data for a given render request.
   * @param {RenderOptions} options                 Options which configure application rendering behavior
   * @returns {Promise<ApplicationRenderContext>}   Context data for the render operation
   */
  async _prepareContext(options = {}) {
    const context = {
      ...await super._prepareContext(options),

      rollFields: new AutomationStepModel().schema.fields.roll.fields
    }

    const item = this.item, sys = this.item.system, isOwner = this.item.isOwner, TextEditor = foundry.applications.ux.TextEditor.implementation;

    // Ensure isEditMode has a value
    if (this.isEditMode === undefined) this.isEditMode = false;

    context.item = item; // Use a safe clone of the item data for further operations.
    
    context.system = item.system; // Use a safe clone of the item data for further operations.
    context.folder = await item.folder;
    context.flags = item.flags;
    context.dtypes = ['String', 'Number', 'Boolean'];
    context.isEditMode = this.isEditMode;
    
    // Prepare enriched document reference links
    context.grantedBy = await fromUuid(sys.grantedBy) ?
      await TextEditor.enrichHTML(`@UUID[${sys.grantedBy}]`, { secrets: this.item.isOwner }) : null;
    
    context.usedBy = [];
    
    for (const a of sys.usedBy) {
      if (await fromUuid(a)) await context.usedBy.push(await TextEditor.enrichHTML(`@UUID[${a}]`, { secrets: this.item.isOwner }));
    }
    
    // Prepare enriched variables for editor
    context.system.descriptionEnriched = await TextEditor.enrichHTML(context.system.description, { secrets: isOwner, relativeTo: this.document });

    // Record if the item has an actor
    context.hasActor = this.document.actor ? true : false;

    // Prepare attribute labels
    context.system.attributeLabel = CONFIG.WW.ATTRIBUTES[context.system.attribute];

    // Prepare Automation Steps
    const prepareSteps = (rawSteps, indexOffset) => {
      const steps = [];

      for (const [idx, step] of rawSteps.map(step => step.toObject()).entries()) {
        const adjusted = indexOffset ? indexOffset + idx : idx;

        steps.push({
          ...step,
          number: adjusted + 1,
          previous: adjusted -1 >= 0 ? adjusted -1 : null,
          summary: getAutomationStepSummary(step)
        })
      }

      return steps;
    }

    // Prepare artificial steps
    const attack = item.system.attack;

    const artificialSteps = attack ? [
      // Step 1: Target
      new AutomationStepModel({
        operation: 'target',
        label: "WW.Attack.Label",
        targeting: {
          range: attack.range,
          useReach: !attack.range
        }
      }),

      // Step 2: Roll
      new AutomationStepModel({
        operation: 'roll',
        label: "WW.Attack.Label",
        roll: attack.roll
      }),

      // Step 3: Damage
      new AutomationStepModel({
        operation: 'damage',
        label: "WW.Attack.Label",
        instant: {
          value: attack.damage
        }
      })
    ] : [];

    // Prepare displayed steps
    context.artificialSteps = prepareSteps(artificialSteps);
    context.automationSteps = prepareSteps(this.item.system.autoSteps, artificialSteps.length);
    
    // Prepare collapsible open state for steps
    context.stepsOpenState = this.stepsOpenState ??= Object.fromEntries(context.automationSteps.map((_, index) => [index, false]));
    context.artificialStepsOpenState = this.artificialStepsOpenState ??= Object.fromEntries(context.artificialSteps.map((_, index) => [index, false]));

    // Prepare specific dropdown menu objects
    switch (context.item.type) {
      case 'equipment':
        context.subtypes = CONFIG.WW.EQUIPMENT_SUBTYPES;
        context.coins = CONFIG.WW.COINS;
        context.qualities = CONFIG.WW.EQUIPMENT_QUALITIES;
        context.availabilities = CONFIG.WW.EQUIPMENT_AVAILABILITIES;
        context.armorTypes = CONFIG.WW.ARMOR_TYPES;

        if (context.system.subtype == 'armor') {
          context.requirements = CONFIG.WW.EQUIPMENT_REQUIREMENTS;
        }
        
        if (context.system.subtype == 'weapon') {
          context.requirements = CONFIG.WW.EQUIPMENT_REQUIREMENTS;
          context.grips = CONFIG.WW.WEAPON_GRIPS;

          // Weapon Traits
          const options = [];

          for (const [key, data] of Object.entries(CONFIG.WW.WEAPON_TRAITS)) {
            const trait = {
              value: key,
              label: _loc(data.label),
              /*dataset: { tooltip: ['range', 'thrown'].includes(key) ? 'test' : ''}*/
            }
            if (['range', 'thrown'].includes(key)) trait.label += ` ${context.system.attack.range}`;

            options.push(trait);
          }
          
          context.traits = {
            name: 'system.traits',
            field: this.item.system.schema.fields.traits,
            value: context.system.traits,
            options: options
          }

          context.hasTraits = context.system.traits.length ? true : false;
          context.hasRange = context.system.traits.has('range') || context.system.traits.has('thrown');

          // Prepare enriched Attack Riders
          for (const rider of context.system.attack.riders) {
            rider.enriched = await TextEditor.enrichHTML(rider.value, { secrets: isOwner, relativeTo: this.document });
          }
        }

      break;

      case 'talent':
        context.subtypes = CONFIG.WW.TALENT_SUBTYPES;
        context.sources = CONFIG.WW.TALENT_SOURCES;

        // Relative to Level Uses
        context.usesLevelRelative = CONFIG.WW.USES_LEVEL_RELATIVE;
        context.belongsToNPC = (context.hasActor && this.document?.actor?.type === 'npc') ? true : false;
        
        if (context.hasActor && this.document?.actor?.type === 'character') {
          const level = this.document.actor.system.stats.level;
          const half = Math.floor(level / 2) > 0 ? Math.floor(level / 2) : 1;
          let third = 2; 
          
          if ( level < 3 ) {
            third = 1;
          } else if ( level > 6 ) {
            third = 3;
          }

          switch (context.system.uses.levelRelative) {
            case 'full': context.system.uses.max = level; break;
            case 'half': context.system.uses.max = half; break;
            case '1+half': context.system.uses.max = parseInt(1 + half); break;
            case 'third': context.system.uses.max = third; break;
          }
        }
      break;

      case 'spell':
        context.tiers = CONFIG.WW.TIERS;

        context.system.castingEnriched = await TextEditor.enrichHTML(context.system.casting, { secrets: isOwner, relativeTo: this.document });
        context.system.targetEnriched = await TextEditor.enrichHTML(context.system.target, { secrets: isOwner, relativeTo: this.document });
        context.system.durationEnriched = await TextEditor.enrichHTML(context.system.duration, { secrets: isOwner, relativeTo: this.document });
      break;
      
    }
    
    return context;
  }

  /* -------------------------------------------- */

  /** @override */
  async _preparePartContext(partId, context, options) {
    await super._preparePartContext(partId, context, options);

    switch (partId) {
      // Details tab
      case 'details':
        context.tab = context.tabs[partId];
        
        context.detailsPartial = [`systems/weirdwizard/templates/sheets/items/details/${this.item.type}.hbs`];

        // Add Tradition data for Spells
        if (this.item.type === 'spell') context.traditionData = await inferDataFromKey('traditions', this.item.system.tradition);
      break;

      // Automation tab
      case 'automation':
        context.tab = context.tabs[partId];
        
        context.stepFields = (new AutomationStepModel).schema.fields;
      break;
      
      // Effects tab
      case 'effects':
        context.tab = context.tabs[partId];

        // Prepare active effects
        const effectCats = await prepareItemEffectCategories(this.document); /* await is needed, ignore linter */
        
        for (const cat in effectCats) {
          const category = effectCats[cat];
          category.effects = category.effects.toSorted((a, b) => a.sort - b.sort);
          
          for (const e in category.effects) {
            const effect = category.effects[e];
            const system = effect.system;
            effect.triggerLoc = CONFIG.WW.EFFECT_TRIGGERS[system.trigger];
            effect.triggerIcon = CONFIG.WW.EFFECT_TRIGGER_ICONS[system.trigger];
            effect.targetLoc = CONFIG.WW.AUTOMATION_STEP_RESTRICTIONS[system.target];
            effect.targetIcon = CONFIG.WW.EFFECT_TARGET_ICONS[system.target];
          }
        }

        context.effectCategories = effectCats;

        // Prepare effect change labels to display
        context.effectChangeLabels = CONFIG.WW.EFFECT_CHANGE_PRESET_LABELS;
      break;
    }

    return context;
  }

  /* -------------------------------------------- */

  /**
   * Generates the data for the generic tab navigation template
   * @param {string[]} parts An array of named template parts to render
   * @returns {Record<string, Partial<ApplicationTab>>}
   * @protected
   */
  _getTabs(parts) {
    // If you have sub-tabs this is necessary to change
    const tabGroup = 'primary';
    const type = this.document.type;

    // Default tab for first time it's rendered this session
    if (!this.tabGroups[tabGroup]) this.tabGroups[tabGroup] = 'details';
    
    // Assign tab properties
    return parts.reduce((tabs, partId) => {
      
      const tab = {
        cssClass: "",
        group: tabGroup,
        // Matches tab property to
        id: '',
        // Icon svg
        icon: '',
        // Run through localization
        label: ''
      };

      switch (partId) {
        case 'sidetabs':
          return tabs;
        case 'details':
          
        break;
        default: break;
      }

      // Activate tab
      if (this.tabGroups[tabGroup] === tab.id) tab.cssClass = "active";
      if (tab.id) tabs[partId] = tab;

      return tabs;
    }, {});
  }

  /* -------------------------------------------- */

  /**
   * Actions performed after any render of the Application.
   * Post-render steps are not awaited by the render process.
   * @param {ApplicationRenderContext} context      Prepared context data
   * @param {RenderOptions} options                 Provided render options
   * @protected
   */
  async _onRender(context, options) {
    await super._onRender(context, options);

    // Everything below here is only needed if the sheet is editable
    if (!this.isEditable) return;

    // Add dynamic classes to app window
    const item = this.item;
    const window = this.element;
    
    window.classList.toggle('magical', item.system.magical);
    window.classList.toggle('weapon', item.system.subtype === 'weapon');

    // Add weapon trait tooltips
    if (item.system.subtype === 'weapon') {
      const mc = window.querySelector('multi-checkbox[name="system.traits"]');
      const list = mc.querySelectorAll('.checkbox');

      list.forEach(checkbox => {
        const key = checkbox.querySelector('input').value;
        checkbox.dataset.tooltip = `<p>${_loc(CONFIG.WW.WEAPON_TRAITS[key].tip)}</p>`;
        if (key === 'range' || key === 'thrown') checkbox.dataset.tooltipHtml += `<p>${_loc('WW.Targeting.RangeWeaponTip')}</p>`;
      })
    }

    // Create dragDrop flow
    new foundry.applications.ux.DragDrop.implementation({
      dragSelector: ".draggable",
      permissions: {
        dragstart: this._canDragStart.bind(this),
        drop: this._canDragDrop.bind(this)
      },
      callbacks: {
        dragstart: this._onDragStart.bind(this),
        dragover: this._onDragOver.bind(this),
        drop: this._onDrop.bind(this)
      }
    }).bind(this.element);
  }

  /* -------------------------------------------- */
  /*  General Event Listeners and Handlers        */
  /* -------------------------------------------- */

  /**
   * Edit a Document image. - delete in V13; core functionality
   * @this {DocumentSheetV2}
   * @type {ApplicationClickAction}
   */
  static async #onEditImage(_event, target) {
    if ( target.nodeName !== "IMG" ) {
      throw new Error("The editImage action is available only for IMG elements.");
    }
    const attr = target.dataset.edit;
    const current = foundry.utils.getProperty(this.document._source, attr);
    const defaultArtwork = this.document.constructor.getDefaultArtwork?.(this.document._source) ?? {};
    const defaultImage = foundry.utils.getProperty(defaultArtwork, attr);
    
    const fp = new foundry.applications.apps.FilePicker.implementation({
      current,
      type: "image",
      redirectToRoot: defaultImage ? [defaultImage] : [],
      callback: path => {
        target.src = path;
        if ( this.options.form.submitOnChange ) {
          const submit = new Event("submit", {cancelable: true});
          this.element.dispatchEvent(submit);
        }
      },
      top: this.position.top + 40,
      left: this.position.left + 10
    });
    await fp.browse();
  }

  static #onShowItemArtwork(_event, target) {
    const item = this.item;
    // Construct the Application instance
    const ip = new ImagePopout(item.img, {
      window: {
        title: item.name
      },
      uuid: item.uuid
    });

    // Display the image popout
    ip.render(true);
  }

  /**
      * Handle opening of a context menu from a chat button.
      * @param {HTMLElement} element     The element the menu opens on.
    */
  static #onTraitsMenuOpen(event, button) {
    
    // Create MultiChoice instance
    const rect = button.getBoundingClientRect();
    
    new MultiChoice({
      purpose: 'editWeaponTraits',
      document: this.document,
      position: {
        left: rect.right,
        top: rect.top
      },
      sections: [
        {
          title: 'WW.Weapon.Traits.Title',
          choices: CONFIG.WW.WEAPON_TRAITS,
          noCollapse: true
        },
        {
          type: 'attackRider',
          title: 'WW.Attack.Rider',
          attackRider: {
            value: this.document.system.attackRider?.value,
            name: this.document.system.attackRider?.name
          },
          collapsed: true
        }

      ]
    }).render(true);

  }

  static #onAttackRiderAdd(event, button) {
    this.document.update({ 'system.attack.riders': [... foundry.utils.getProperty(this.document, 'system.attack.riders'), {}]});
  }

  /* -------------------------------------------- */

  static #onAttackRiderRemove(event, button) {
    const index = parseInt(button.dataset.stepIndex);
    const arr = foundry.utils.getProperty(this.document, 'system.attack.riders');
    arr.splice(index, 1);
    
    this.document.update({ 'system.attack.riders': arr });
  }

  /* -------------------------------------------- */
  /*  Automation Steps handling actions           */
  /* -------------------------------------------- */

  static #onStepAdd(event, button) {
    this.document.update({ 'system.autoSteps': [... foundry.utils.getProperty(this.document, 'system.autoSteps'), {}]});
  }

  static #onStepRemove(event, button) {
    const index = parseInt(button.dataset.stepIndex);
    const arr = foundry.utils.getProperty(this.document, 'system.autoSteps');
    arr.splice(index, 1);
    
    this.document.update({ 'system.autoSteps': arr });
  }

  static #onStepToggle(event, target) {
    const open = target.parentNode.hasAttribute('open');
    const index = parseInt(target.dataset.stepIndex);
    
    if (target.dataset.artificial) this.artificialStepsOpenState[index] = !open;
    else this.stepsOpenState[index] = !open;
  }

  /* -------------------------------------------- */
  /*  Active Effect handling actions              */
  /* -------------------------------------------- */

  static #onActiveEffectCreate(event, button) {
    const dataset = Object.assign({}, button.dataset);

    createActiveEffect(dataset, this.document);
  }

  static #onActiveEffectEdit(event, button) {
    const effect = this.document.effects.get(button.dataset.effectId);

    editActiveEffect(effect, this.document);
  }

  static #onActiveEffectRemove(event, button) {
    const effect = this.document.effects.get(button.dataset.effectId);

    deleteActiveEffect(effect, this.document);
  }

  /* -------------------------------------------- */
  /*  Form Submission                             */
  /* -------------------------------------------- */

  /**
   * Process form submission for the sheet
   * @this {DocumentSheetV2}                      The handler is called with the application as its bound scope
   * @param {SubmitEvent} event                   The originating form submission event
   * @param {HTMLFormElement} form                The form element that was submitted
   * @param {FormDataExtended} formData           Processed data for the submitted form
   * @returns {Promise<void>}
   */
  static async #onSubmitDocumentForm(event, form, formData) {
    if ( !this.isEditable ) return;
    
    //formData.object['system.stats.damage.value'] = formData.object.damage;
    
    const submitData = this._prepareSubmitData(event, form, formData);
    
    await this._processSubmitData(event, form, submitData);
  }

  /* -------------------------------------------- */
  /*  Drag and Drop                               */
  /* -------------------------------------------- */

  /**
   * Define whether a user is able to begin a dragstart workflow for a given drag selector.
   * @param {string} selector       The candidate HTML selector for dragging
   * @returns {boolean}             Can the current user drag this selector?
   * @protected
   */
  _canDragStart(selector) {
    return this.isEditable;
  }

  /* -------------------------------------------- */

  /**
   * Define whether a user is able to conclude a drag-and-drop workflow for a given drop selector.
   * @param {string} selector       The candidate HTML selector for the drop target
   * @returns {boolean}             Can the current user drop on this selector?
   * @protected
   */
  _canDragDrop(selector) {
    return this.isEditable;
  }

  /* -------------------------------------------- */

  /**
   * An event that occurs when a drag workflow begins for a draggable item on the sheet.
   * @param {DragEvent} event       The initiating drag start event
   * @returns {Promise<void>}
   * @protected
   */
  async _onDragStart(event) {
    const target = event.currentTarget;
    if ( "link" in event.target.dataset ) return;
    let dragData;
    
    // Active Effect
    if ( target.dataset.effectId ) {
      const effect = this.item.effects.get(target.dataset.effectId);
      dragData = effect.toDragData();
    }
    
    // Automation Step
    if ( target.dataset.stepIndex) {
      const step = {...this.item.system.autoSteps[target.dataset.stepIndex]};
      step.itemUuid = this.item.uuid;
      step.index = target.dataset.stepIndex;
      dragData = step;
    }

    // Set data transfer
    if ( !dragData ) return;
    event.dataTransfer.setData("text/plain", JSON.stringify(dragData));
  }

  /* -------------------------------------------- */

  /**
   * An event that occurs when a drag workflow moves over a drop target.
   * @param {DragEvent} event
   * @protected
   */
  _onDragOver(event) {}

  /* -------------------------------------------- */

  /**
   * An event that occurs when data is dropped into a drop target.
   * @param {DragEvent} event
   * @returns {Promise<void>}
   * @protected
   */
  async _onDrop(event) {
    const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
    const actor = this.actor;
    const allowed = Hooks.call("dropItemSheetData", actor, this, data);
    if ( allowed === false ) return;

    // Dropped Documents
    const documentClass = foundry.utils.getDocumentClass(data.type);
    if ( documentClass ) {
      const document = await documentClass.fromDropData(data);
      await this._onDropDocument(event, document);
    }

    // Automation Step
    if ( data.operation && data.restriction ) this._onDropAutomationStep(event, data);
  }

  /* -------------------------------------------- */

  /**
   * @override
   * Handle a dropped document on the ItemSheet
   * @template {Document} TDocument
   * @param {DragEvent} event         The initiating drop event
   * @param {TDocument} document       The resolved Document class
   * @returns {Promise<TDocument|null>} A Document of the same type as the dropped one in case of a successful result,
   *                                    or null in case of failure or no action being taken
   * @protected
   */
  async _onDropDocument(event, document) {
    switch (document.documentName) {
      case "ActiveEffect": return await this._onDropActiveEffect(event, document);
      case "JournalEntryPage": return await this._onDropJournalEntryPage(event, document);
      default: null;
    }
  }

  /* -------------------------------------------- */

  /**
   * Handle a dropped document on the ItemSheet
   * @param {DragEvent} event             The initiating drop event
   * @param {JournalEntryPage} page       The resolved JournalEntryPage class
   * @protected
   */
  async _onDropJournalEntryPage(event, page) {
    if (this.item.type === 'spell' && page.type === 'tradition') await this.item.update({ 'system.tradition': page.uuid });
  }

  /* -------------------------------------------- */

  /**
   * Handle a dropped automation step on the ItemSheet
   * @param {DragEvent} event             The initiating drop event
   * @param {AutomationStepModel} step       The resolved step
   * @protected
   */
  async _onDropAutomationStep(event, step) {
    const { index: originIdx, itemUuid, ...processedStep } = step;
    const steps = this.item.system.autoSteps;
    const targetIdx = event.target.dataset.stepIndex;

    if (this.item.uuid === step.itemUuid) {
      steps.splice(originIdx, 1);
      steps.splice(targetIdx, 0, processedStep);
    } else {
      steps.push(processedStep);
    };

    await this.item.update({ 'system.autoSteps': steps });
  }
}
