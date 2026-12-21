import AutomationStepModel from '../data/activities/automation-step.mjs';
import { makeBooField, makeIntField, makeNullIntField } from '../data/field-presets.mjs';
import WWRoll from '../dice/roll.mjs';
import { getAutomationStepSummary, makeRollStepExpression, plusify } from '../helpers/utils.mjs';
import TargetingHelper from './targeting-helper.mjs';

// Similar syntax to importing, but note that
// this is object destructuring rather than an actual import
const ApplicationV2 = foundry.applications?.api?.ApplicationV2 ?? (class {});
const HandlebarsApplicationMixin = foundry.applications?.api?.HandlebarsApplicationMixin ?? (cls => cls);

/**
 * A powerful general app to handle general activity use and dice rolling.
 * @extends {ApplicationV2}
*/
export default class ActivityApp extends HandlebarsApplicationMixin(ApplicationV2) {
  debounceRender = foundry.utils.debounce(this.render, 50);
  
  constructor(options={}) {
    super(options); // Required for "this." to work
    
    // Minimize related Actor sheet
    if (options.actor) options.actor.sheet.minimize();

    // Register Activity App in the Activity
    options.app = this;

    // Enable token targeting listener
    Hooks.on("targetToken", () => this.debounceRender() );
  }

  static DEFAULT_OPTIONS = {
    classes: ['weirdwizard', 'activity-app'],
    window: {
      icon: 'fa-regular fa-dice-d20',
      resizable: true,
      contentTag: "form",
      contentClasses: ["standard-form"]
    },
    actions: {
      // General actions
      messageMode: ActivityApp.#onChangeMessageMode,
      nextStep: ActivityApp.#onNextStep,

      // Targeting & Area
      selectTargets: ActivityApp.#selectTargets,
      targetingRestriction: ActivityApp.#onChangeTargetingRestriction,
      placeArea: ActivityApp.#placeArea,

      // Roll & Request
      situationalBoonsUp: ActivityApp.#onChangeSituationalBoons,
      situationalBoonsDown: ActivityApp.#onChangeSituationalBoons,
      requestRolls: ActivityApp.#onRequestRolls,

      // Instant Effects
      bonusDamageDown: ActivityApp.#onBonusDamageChanged,
      bonusDamageUp: ActivityApp.#onBonusDamageChanged
    },
    position: {
      width: 425,
      height: "auto"
    }
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  _initializeApplicationOptions(options) {
    this.activity = options;
    this.actor = options.actor;
    this.item = options.item;
    this.token = options.actor;
    this.currentIdx = 0;

    return options = super._initializeApplicationOptions(options);
  }

  /* -------------------------------------------- */

  static PARTS = {
    rail: {
      template: 'systems/weirdwizard/templates/apps/activity/steps-rail.hbs'
    },
    step: {
      template: 'systems/weirdwizard/templates/apps/activity/step.hbs',
      scrollable: ['.standard-form'],
      templates: [
        'systems/weirdwizard/templates/apps/activity/steps/roll.hbs',
        'systems/weirdwizard/templates/apps/activity/steps/parts/roll-details.hbs',
        'systems/weirdwizard/templates/apps/activity/steps/roll-request.hbs',
        "systems/weirdwizard/templates/apps/activity/steps/parts/roll-request-status.hbs",
        'systems/weirdwizard/templates/apps/activity/steps/targeting.hbs',
        'systems/weirdwizard/templates/apps/activity/steps/parts/targets-box.hbs',
        'systems/weirdwizard/templates/apps/activity/steps/area.hbs',
        'systems/weirdwizard/templates/apps/activity/steps/parts/area-info.hbs',
        'systems/weirdwizard/templates/apps/activity/steps/instant-effect.hbs',
        'systems/weirdwizard/templates/apps/activity/steps/parts/damage-details.hbs',
        'systems/weirdwizard/templates/apps/activity/steps/affliction.hbs',
      ]
    },
    footer: {
      template: 'systems/weirdwizard/templates/apps/activity/footer.hbs'
    }
  }

  /* -------------------------------------------- */

  /** @override */
  get title() {
    const { constructor: id, name, type } = this.options.item ?? this.options.actor;
    const { title } = this.options.system;
    
    return !!title ? title : `${_loc("WW.Activity.Label")}: ${name ?? id}`;
  }

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  async _prepareContext(options = {}) {
    const fields = (new AutomationStepModel).schema.fields;
    const afflictions = game.settings.get('weirdwizard', 'availableAfflictions');
    
    const context = {
      ...await super._prepareContext(options),
      ...this.activity,
      lastResolvedRoll: this.activity.lastResolvedRoll,
      lastResolvedRollRequest: this.activity.lastResolvedRollRequest,
      afflictionIcons: Object.fromEntries(Object.entries(afflictions).map(([k, { img }]) => [k, img])),
      
      fields,
      intField: makeIntField(),
      nullIntField: makeNullIntField(),
      booField: makeBooField()
    };
    
    const item = context.item;
    const sys = context.actor.system;
    const steps = context.system.steps;

    // Prepare steps
    if (steps && steps.length) for (const [idx, step] of steps.entries()) {
      // Prepare Roll and Roll Request
      if (step.operation === 'roll' || step.operation === 'requestRoll') {
        // Attribute variables
        const { attribute, against } = step.roll;
        const { flatMod } = step.rollBreakdown;
        const attMod = sys.attributes[attribute]?.mod ? plusify(sys.attributes[attribute].mod) : '+0';
        const attLabel = _loc(CONFIG.WW.ROLL_ATTRIBUTES[attribute]);

        // Prepare attribute display
        const attDisplay = (attLabel ? `${attLabel} (${attMod})` : '1d20 + 0') + (flatMod ? ` + ${flatMod}` : '');

        // Boons
        const boonsB = step.rollBreakdown.boons;
        
        // Calculate and display final boons
        let boonsFinal = 0;

        if (boonsB.situational) boonsFinal += boonsB.situational; // Add situational boons input value
        if (boonsB.fromEffects) boonsFinal += boonsB.fromEffects; // If there are boons or banes applied by Active Effects, add it
        if (boonsB.applyAttack && boonsB.forAttacks) boonsFinal += boonsB.forAttacks;
        if (boonsB.applyMeleeAttack && boonsB.forMeleeAttacks) boonsFinal += boonsB.forMeleeAttacks;
        if (boonsB.applyRangedAttack && boonsB.forRangedAttacks) boonsFinal += boonsB.forRangedAttacks;
        if (boonsB.applySpell && boonsB.forSpells) boonsFinal += boonsB.forSpells;
        if (boonsB.fixed) boonsFinal += boonsB.fixed; // If there are fixed boons or banes, add it
        
        // Prepare boons display
        let boonsDisplay = '';

        if (boonsFinal > 1) {
          boonsDisplay = " " + _loc("WW.Boons.With") + " " + parseInt(boonsFinal) + " " + _loc("WW.Boons.Boons");
        } else if (boonsFinal > 0) {
          boonsDisplay = " " + _loc("WW.Boons.With") + " " + parseInt(boonsFinal) + " " + _loc("WW.Boons.Boon");
        } else if (boonsFinal < -1) {
          boonsDisplay = " " + _loc("WW.Boons.With") + " " + boonsFinal * -1 + " " + _loc("WW.Boons.Banes");
        } else if (boonsFinal < 0) {
          boonsDisplay = " " + _loc("WW.Boons.With") + " " + boonsFinal * -1 + " " + _loc("WW.Boons.Bane");
        }

        // Merge boons
        foundry.utils.mergeObject(step.rollBreakdown.boons, {
          final: boonsFinal,
          abs: Math.abs(boonsFinal),
          display: plusify(boonsFinal)
        });

        // Prepare against display
        const customTn = step.roll.againstCustomTn;
        let againstDisplay = ` ${_loc('WW.Roll.Against.Label').toLowerCase()} `;
        
        if (customTn) againstDisplay += customTn;
        else if (against) {
          switch (against) {
            case 'def': {
              againstDisplay += _loc('WW.Defense.Label');
              break;
            }
            case 'str': {
              againstDisplay += _loc('WW.Attributes.Strength');
              break;
            }
            case 'agi': {
              againstDisplay += _loc('WW.Attributes.Agility');
              break;
            }
            case 'int': {
              againstDisplay += _loc('WW.Attributes.Intellect');
              break;
            }
            case 'wil': {
              againstDisplay += _loc('WW.Attributes.Will');
              break;
            }
          }
        } else againstDisplay = '';

        // Merge roll breakdown
        foundry.utils.mergeObject(step.rollBreakdown, {
          flatModAbs: Math.abs(step.rollBreakdown.flatMod ?? 0),
          attribute: {
            mod: attMod,
            icon: CONFIG.WW.ATTRIBUTE_ICONS[attribute] ?? null,  
            label: attLabel
          },
          against: {
            tn: step.roll.againstCustomTn ?? 10,
            icon: CONFIG.WW.ATTRIBUTE_ICONS[against] ?? 'systems/weirdwizard/assets/ui/badges/octagonal.svg',
            label: CONFIG.WW.ROLL_AGAINST[against]
          }
        });

        // Prepare expression
        step.rollBreakdown.expression = makeRollStepExpression(step)/*attDisplay + boonsDisplay + againstDisplay*/;
      }

      // Prepare Roll Request
      if (step.operation === 'requestRoll') {
        // Prepare Roll Request breakdown
        const valid = [];
        const results = step.requestBreakdown.results;
        
        this.targets.valid.forEach(tar => {
          const targetResults = results?.[tar.id];

          valid.push({
            img: tar.img,
            name: tar.name,
            user: targetResults?.user ?? null,
            roll: targetResults?.roll ? WWRoll.fromData(targetResults?.roll) : null
          })
        });

        step.requestBreakdownDisplay = valid;
      }

      // Prepare Instant Effect & Affliction
      if (['damage', 'heal', 'healthLose', 'healthRegain', 'affliction'].includes(step.operation)) {
        const lastRequest = this.activity.lastResolvedRollRequest;

        // Prepare Last Roll Request breakdown display
        if (lastRequest.results) {
          const lastBreakdown = [];

          lastRequest.results.forEach(roll => {
            const actor = fromUuidSync(roll.options.actorUuid);

            lastBreakdown.push({
              roll,
              img: actor.img,
              name: actor.name
            })
          });

          step.requestBreakdownDisplay = lastBreakdown;
        }
      }

      // Restrictions
      step.restrictions = Object.entries(CONFIG.WW.AUTOMATION_STEP_RESTRICTIONS).map(([action, label]) => {
        return {label, action, active: action === step.restriction};
      });

      // Does it need a message to be resolved?
      step.needMessage = !['target', 'placeArea'].includes(step.operation);

      // Set render variables
      step.summary = getAutomationStepSummary(step);
      step.icon = CONFIG.WW.AUTOMATION_STEP_ICONS[step.operation];
      step.nextLabel = CONFIG.WW.AUTOMATION_STEP_NEXT_LABELS[step.operation] ?? null;
      step.nextIcon = CONFIG.WW.AUTOMATION_STEP_NEXT_ICONS[step.operation] ?? null;
    }

    context.currentIdx = this.currentIdx;
    context.currentStep = this.currentStep;

    // Prepare targets
    context.needTargets = this.needTargets;

    // Prepare valid targets
    if (this.targets.valid.length) {
      const valid = [];
      
      this.targets.valid.forEach(tar => {
        // Boons against count
        let boonsAgainst = 0;
        //if (tar.boonsAgainst) boonsAgainst += tar.boonsAgainst[against.key]; // Must be fixed later
        if (item) {
          if (context.itemProperties.isAttack) boonsAgainst += tar.boonsAgainst.fromAttacks;
          if (context.itemProperties.isMeleeAttack) boonsAgainst += tar.boonsAgainst.fromMeleeAttacks;
          if (context.itemProperties.isRangedAttack) boonsAgainst += tar.boonsAgainst.fromRangedAttacks;
          if (context.itemProperties.isSpell) boonsAgainst += tar.boonsAgainst.fromSpells;
          if (context.itemProperties.isMagical) boonsAgainst += tar.boonsAgainst.fromMagical + tar.boons.resistMagical;
        }

        valid.push({
          img: tar.img,
          name: tar.name,
          boonsAgainst: boonsAgainst,
          boonsIcon: `systems/weirdwizard/assets/icons/rolling-${boonsAgainst > 0 ? 'boons' : 'banes'}-colored.svg`,
          boonsTip: boonsAgainst > 0 ? _loc('WW.Boons.ExtraBoons') : _loc('WW.Boons.ExtraBanes'),
          againstNo: tar.againstNo,
          //autoSuccess: against.key ? !!tar.autoSuccessAgainst?.[against.key] : false // Must be fixed later
        })

      });

      context.validTargets = valid;
    }

    // Prepare invalid targets
    if (this.targets.invalid.length) {
      const invalid = [];
      
      this.targets.invalid.forEach(tar => {
        invalid.push({
          img: tar.img,
          name: tar.name
        })
      });

      context.invalidTargets = invalid;
    }
    
    // Message Modes
    const messageMode = game.settings.get("core", "messageMode");
    context.messageModes = Object.entries(CONFIG.ChatMessage.modes).map(([action, {label, icon}]) => {
      return {icon, label, action, active: action === messageMode};
    });

    // Dropdown select options
    context.attributeMods = Object.fromEntries(Object.entries(CONFIG.WW.ROLL_ATTRIBUTES).map(([key, loc]) => {
      const attributes = context.actor.system.attributes;
      const label = `${_loc(loc)} (${plusify(attributes[key]?.mod) ?? '+0'})`;

      return [key, key ? label : _loc(loc)];
    }));

    context.againstKeys = CONFIG.WW.ROLL_AGAINST;
    
    return context;
  }

  /* -------------------------------------------- */
  /*  General actions                             */
  /* -------------------------------------------- */

  async nextStep() {
    await this.activity.resolveStep(this.currentStep);
    this.currentIdx++;
    
    if (this.currentIdx > this.activity.system.steps.length - 1) {
      this.finished = true;
      this.close();
    } else {
      await this.render(); // First re-render is need to update the displayed info
      await this.maximize();
      this.render(); // Second re-render is needed to ensure the app's height is reset to "auto"
    }
  }

  /* -------------------------------------------- */

  /**
   * Handle next step transition.
   * @type {ApplicationClickAction}
   */
  static async #onNextStep(event, target) {
    this.nextStep();
  }

  /* -------------------------------------------- */

  /**
   * Handle changing the message mode.
   * @type {ApplicationClickAction}
   */
  static #onChangeMessageMode(event, target) {
    const mode = target.dataset.mode;
    game.settings.set("core", "messageMode", mode);
    this.render();
  }

  /* -------------------------------------------- */
  /*  Targeting & Area actions                    */
  /* -------------------------------------------- */

  /**
   * Prompt target selection.
   */
  static async #selectTargets() {
    const context = {
      originApp: this,
      actor: this.actor,
      item: this.item,
      step: this.currentStep
    }

    // Activate TargetingHelper app
    await TargetingHelper.wait(context);

    this.nextStep();
  }

  /* -------------------------------------------- */

  /**
   * Scene region selection.
   */
  static async #placeArea(event, button) {
    const step = this.currentStep
    
    await this.item.placeArea({
      originApp: this,
      step
    });

    this.nextStep();
  }

  /* -------------------------------------------- */

  /**
   * Handle changing the targeting restriction.
   * @type {ApplicationClickAction}
   */
  static #onChangeTargetingRestriction(event, button) {
    const restriction = button.dataset.restriction;
    this.currentStep.restriction = restriction;
    this.render();
  }

  /* -------------------------------------------- */
  /*  Roll & Request Actions                      */
  /* -------------------------------------------- */

  /**
   * @param {PointerEvent} event - The originating click event
   * @param {HTMLElement} target - the capturing HTML element which defined a [data-action]
  */
  static #onChangeSituationalBoons(event, target) {
    const action = target.dataset.action;
    const boons = this.activity.system.steps[this.currentIdx].rollBreakdown.boons;
    
    if (action === 'situationalBoonsUp') {
      boons.situational++;
    } else {
      boons.situational--;
    }
    
    this.render();
  }

  /* -------------------------------------------- */

  /**
   * @param {PointerEvent} event - The originating click event
   * @param {HTMLElement} target - the capturing HTML element which defined a [data-action]
  */
  static async #onRequestRolls(event, target) {
    await this.activity.requestRolls(this.currentStep);

    this.render();
  }

  /* -------------------------------------------- */
  /*  Instant Effect Actions                      */
  /* -------------------------------------------- */

  static #onBonusDamageChanged(event, button) {
    const parent = button.closest('.adjustment-widget');
    const action = button.dataset.action;
    const instant = this.currentStep.instant;
    
    switch (action) {
      case 'bonusDamageUp': {
        if (event.shiftKey) {
          instant.usedBonusDamage = instant.bonusDamage; break;
        } else {
          instant.usedBonusDamage++; break;
        }
      }

      case 'bonusDamageDown': {
        if (event.shiftKey) {
          instant.usedBonusDamage = 0; break;
        } else {
          instant.usedBonusDamage--; break;
        }
      }
    }
    
    this.activity.updateDamageExpression(this.currentStep);
    this.render();
  }

  /* -------------------------------------------- */
  /*  Lifecycle & Form handling                   */
  /* -------------------------------------------- */

  #resolvers = Promise.withResolvers();

  get promise() { return this.#resolvers.promise; };

  /* -------------------------------------------- */

  /**
   * Create an Activity app instance and wait for it to be closed or confirmed.
   * @param system
   * @returns {Promise<any>}
   */

  static async wait(options) {
    const app = new this(options);
    app.render(true);
    return app.promise;
  }

  /* -------------------------------------------- */

  /** @inheritdoc */
  async _onChangeForm(formConfig, event) {
    super._onChangeForm(formConfig, event);

    // Get form data
    const form = this.element.querySelector('form');
    const formData = foundry.utils.expandObject(new foundry.applications.ux.FormDataExtended(form).object);
    const formSteps = formData.steps;
    const activitySteps = this.activity.system.steps;
    await foundry.utils.mergeObject(activitySteps, formSteps, { recursive: true });

    // Merge system with formData
    this.activity.system.updateSource({ 'steps': activitySteps });

    // Update damage expression
    if (this.currentStep.operation === 'damage') this.activity.updateDamageExpression(this.currentStep);

    // Ensures the next input can be selected before re-rendering, maintaining focus while transitioning inputs.
    setTimeout(() => this.render(), 20);
  }
  
  /* -------------------------------------------- */

  /**
   * @param {PointerEvent} event - The originating click event
   * @param {HTMLElement} target - the capturing HTML element which defined a [data-action]
   * @this {ActivityApp}
   */
  /*static async #confirm(event, target) {
    this.#resolvers.resolve(this.activity.system);
    this.close();
  }*/

  /* -------------------------------------------- */

  /** @override */
  _onClose(options) {
    // Return finished status
    this.#resolvers.resolve(this.finished);

    // Turn off targeting hook
    Hooks.off('targetToken');

    // Close Targeting Helper
    if (this.targetingHelper) this.targetingHelper.close();

    // Maximize related Actor sheet
    if (this.actor) this.actor.sheet.maximize();
  }

  /* -------------------------------------------- */
  /*  Getters                                     */
  /* -------------------------------------------- */

  get currentStep() {
    return this.activity.system.steps[this.currentIdx];
  }
  
  /* -------------------------------------------- */

  /**
   * Check if activty still needs targets.
   * @returns {boolean} Need targets?
  */ 
  get needTargets() {
    /*// Check if an against attribute is checked
    if (this.system?.against) return true;
  
    // Check if any Active Effect needs tokens as targets
    if (this.effects) {
      for (const e of this.effects) {
        if (e.target != 'none') return true;
      }
    }
  
    // Check if any Active Effect needs tokens as targets
    if (this.system?.instant) {
      for (const e of this.system.instant) {
        if (e.target != 'none') return true;
      }
    }*/

    // Check automation steps
    const stepsNeeded = Object.keys(CONFIG.WW.AUTOMATION_STEP_OPERATIONS).filter(x => !['target', 'placeArea'].includes(x));
    const nextSteps = this.activity.system.steps.slice(this.currentIdx + 1);
    
    for (const step of nextSteps) {
      if (stepsNeeded.includes(step.operation)) return true;
    }
    
    return false;
  }

  /* -------------------------------------------- */

  get targets() {
    return this.activity.getTargets(this.currentStep);
  }

  /* -------------------------------------------- */

  get actEffs() {
    return this.activity.getActiveEffects(this.activity.system);
  }
}