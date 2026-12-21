import ActivityApp from "../apps/activity-app.mjs";
import TargetingHelper from "../apps/targeting-helper.mjs";
import ActivityModel from "../data/activities/activity.mjs";
import AutomationStepModel from "../data/activities/automation-step.mjs";
import WWRoll from "../dice/roll.mjs";
import { enemiesOrAllies } from "./utils.mjs";

export class Activity {
  constructor(options) {
    // Handle steps
    const realSteps = options.steps.map(step => step instanceof AutomationStepModel ? step.toObject() : step);
    const artificialSteps = [];

    // Add Weapon artificial steps
    if (foundry.utils.getProperty(options.item, 'system.subtype') === 'weapon') {
      const attack = options.item.system.attack;

      // Step 1: Target
      artificialSteps.push({
        operation: 'target',
        label: "WW.Attack.Label",
        targeting: {
          range: attack.range,
          useReach: !attack.range
        }
      })

      // Step 2: Roll
      artificialSteps.push({
        operation: 'roll',
        label: "WW.Attack.Label",
        roll: attack.roll
      })
      
      // Step 3: Damage
      artificialSteps.push({
        operation: 'damage',
        condition: 'rollSuccess',
        label: "WW.Attack.Label",
        instant: {
          value: attack.damage
        }
      })
    }

    const system = {
      ...options,
      steps: [...artificialSteps, ...realSteps]
    };
    
    const { args = {}, actor, item = null, steps, message = {}, title } = system;
    const sys = actor.system;

    // Arguments
    /*args.noRoll ??= roll.attribute?.key ? false : true;
    args.noTargeting ??= targeting?.operation === 'target' ? false : true;
    args.noArea ??= targeting?.operation === 'placeArea' ? false : true;*/
    
    // Create system object
    this.system = new ActivityModel({
      steps, title, message,
    })

    // Add document and data references
    foundry.utils.mergeObject(this, {
      actor, item,
      token: item?.inferToken ?? actor?.inferToken,
      lastTargets: { all: [], valid: [], invalid: [] },
      skipApp: args.skipApp ?? !!(args.noRoll && args.noTargeting && args.noArea)
    })

    // Add item properties
    if (item) {
      const { isAttack, isMeleeAttack, isRangedAttack, isWeapon, isSpell, magical } = item?.system;
      this.itemProperties = {
        isAttack, isMeleeAttack, isRangedAttack, isWeapon, isSpell,
        isMagical: magical,
        isBrutal: item.system.traits?.has("brutal") ?? false,
        isVersatile: item.system.traits?.has("versatile") ?? false
      };
    }
    
    // Add more data to steps
    if (this.system.steps && this.system.steps.length) for (const [idx, step] of this.system.steps.entries()) {
      step.index = idx;
      step.number = idx + 1;

      // Roll
      if (step.operation === 'roll' || step.operation === 'requestRoll') {
        const roll = step.roll;
        const attribute = roll.attribute;
        
        // Attribute Modifier
        roll.mod ??= sys.attributes[attribute]?.mod ? game.weirdwizard.utils.plusify(sys.attributes[attribute].mod) : '+0';
        
        step.rollBreakdown = {
          boons: {
            actor: sys.boons,
            fromEffects: sys.boons.selfRoll[step.roll.attribute], // Conditional boons should be added here later
            forAttacks: sys.boons.selfRoll.attacks,
            forMeleeAttacks: sys.boons.selfRoll.meleeAttacks,
            forRangedAttacks: sys.boons.selfRoll.rangedAttacks,
            forSpells: sys.boons.selfRoll.spells,
            fixed: step.roll.boons ?? 0,
            applyAttack: item ? this.itemProperties.isAttack : false,
            applyMeleeAttack: item ? this.itemProperties.isMeleeAttack : false,
            applyRangedAttack: item ? this.itemProperties.isRangedAttack : false,
            applySpell: item ? this.itemProperties.isSpell : false,
            situational: 0
          }
        }

        if (step.operation === 'requestRoll') {
          step.requestBreakdown = {
            requested: false,
            results: {}
          }
        }
      } else if (step.operation === 'damage') {
        // Item variables
        if (item) foundry.utils.mergeObject(step.instant, {
          label: item.name
        })
        
        // Actor Variables
        if (actor) foundry.utils.mergeObject(step.instant, {
          bonusDamage: actor.system.stats.bonusdamage,
          usedBonusDamage: actor.system.stats.bonusdamage,
          attackDice: actor.system.extraDamage?.attacks?.dice ?? 0,
          attackMod: actor.system.extraDamage?.attacks?.mod ?? 0,
          applyAttackDice: true,
          applyAttackMod: true
        })

        // Count extra damage dice
        this.updateDamageExpression(step);
      }
    }
  }

  /* -------------------------------------------- */
  /*  Getters                                     */
  /* -------------------------------------------- */

  get lastResolvedRoll() {
    const step = this.system.steps.find(step => step.resolved && step.operation === "roll");
    
    return { step, results: step?.rollsArray ?? null }
  }

  /* -------------------------------------------- */

  get lastResolvedRollRequest() {
    const step = this.system.steps.find(step => step.resolved && step.operation === "requestRoll");
    const results = [];

    if (step?.requestBreakdown) {
      for (const result of Object.values(step.requestBreakdown.results)) {
        results.push(WWRoll.fromData(result.roll))
      }
    }
    
    return {
      step, results,
      breakdown: step?.requestBreakdown ?? null
    }
  }

  /* -------------------------------------------- */
  /*  Methods                                     */
  /* -------------------------------------------- */

  getLastRelevantRollsArray(step) {
    return step.condition.includes('rollRequest') ? this.lastResolvedRollRequest.results : this.lastResolvedRoll.results;
  }

  /* -------------------------------------------- */

  findCommonUuid = (rolls, target) => rolls.find(roll => {
    const opts = roll.options;
    const rollTarget = opts.target;
    const rollActorUuid = opts.actorUuid;
    const targetToken = fromUuidSync(target.uuid);
    const targetActor = targetToken.actor;

    // Compare and return result
    if (rollTarget?.uuid === target.uuid) return true;
    if (rollActorUuid === targetActor.uuid) return true;
    return false;
  });

  /* -------------------------------------------- */

  updateDamageExpression(step) {
    const { applyVersatileBonus, applyAttackDice, applyAttackMod, otherDice, otherMod, usedBonusDamage } = step.instant;
    const { isAttack, isBrutal } = this.itemProperties;
    let diceCount = 0;
    
    if (applyVersatileBonus) diceCount += 1;
    if (applyAttackDice) diceCount += this.actor ? this.actor.system.extraDamage.attacks.dice : 0;
    if (otherDice) diceCount += otherDice;

    // Count extra damage modifier
    let modCount = 0;

    if (applyAttackMod) modCount += this.actor ? this.actor.system.extraDamage.attacks.mod : 0;
    if (otherMod) modCount += otherMod;

    // Create final dice expression
    const addDice = function (value, exp) {
      const prefix = exp ? ' + ' : '';
      return prefix + value + 'd6';
    }

    let exp = step.instant.value;
    if (isAttack && usedBonusDamage) exp += addDice(usedBonusDamage, exp);
    if (diceCount) exp += addDice(diceCount, exp);
    if (modCount) exp += (exp ? ' + ' : '') + modCount;

    // Apply Brutal reroll 1 indicator
    if (isBrutal) exp = exp.replaceAll('d6', 'd6r1');

    // Display final expression
    step.instant.expression = exp;
    //parent.querySelector('.roll-expression').innerHTML = this.finalExp;
  }

  /* -------------------------------------------- */

  /**
   * Handle the use of an Activity.
   * @param {ActivityOptions} options
   * @returns {ActivityConfig}
   */
  async use() {
    const { actor, item } = this;
    const system = this.system;
    const { skipApp, targeting, steps } = system;
    
    // Open or skip ActivityApp app
    let cancel = false;
    
    if (skipApp || !steps.length) { // Skip Activity app, but maybe open a helper
      await this.resolveSteps();

      // Prompt Area placement
      /*if (targeting?.operation === 'placeArea' || (targeting?.operation === 'target' && targeting?.method === 'area')) {
        const area = await item.placeArea({ originApp: actor.sheet });

        if (!area) cancel = true;
        
      // Open Targeting Helper
      } else if (targeting?.operation === 'target') {
        const helperOptions = {
          originApp: actor.sheet,
          actor,
          item,
          cancelable: true
        };
        const targetingHelper = await TargetingHelper.wait(helperOptions);

        if (targetingHelper.cancel) cancel = true;
      }*/
    } else { // Open Activity app
      const appFinished = await ActivityApp.wait(this);
      
      cancel = !appFinished;
    }

    // Cancel Activity if app was aborted, otherwise proceed
    if (cancel) return;

    return this.system;
  }

  /* -------------------------------------------- */

  async resolveSteps() {
    for (const [idx, step] of this.system.steps) {
      await this.resolveStep(step);
    }
  }

  /* -------------------------------------------- */

  async resolveStep(step) {
    switch (step.operation) {
      case 'target': await this.setLastTargets(step); break;
      case 'roll': await this.rollDice(step); break;
      case 'requestRoll': break; // Skip
      case 'damage':
      case 'heal':
      case 'healthLose':
      case 'healthRegain': await this.resolveInstantEffect(step); break;
      case 'affliction': await this.resolveAffliction(step); break;
      //case 'activeEffect': await this.resolveActiveEffect(step); break;
      default: break;
    }

    step.resolved = true;
  }

  /* -------------------------------------------- */

  async setLastTargets(step) {
    this.lastTargets = this.getTargets(step);
  }

  /* -------------------------------------------- */

  getTargets(step) {
    const all = [], valid = [], invalid = [];
    const restriction = step.restriction ?? 'any';

    // Validate disposition
    function validateDispo(tokenDispo) {
      if (restriction === 'allies' && tokenDispo === 1) return true;
      else if (restriction === 'enemies' && tokenDispo === -1) return true;
      else if (restriction === 'any') return true;
      else return false;
    }

    // If Targeting Method is Self, infer token and target it
    const item = this.item;
    if (item?.system?.targeting?.method === 'self' && item?.inferToken) canvas.tokens.setTargets([item.inferToken.object.id]);

    // Loop through targets
    game.user.targets.forEach(target => {
      const tokenDoc = target.document;
      const actor = tokenDoc.actor;
      const sys = actor?.system;

      // Prepare shared actor data
      const targetData = {
        id: target.id,
        uuid: tokenDoc.uuid,
        img: tokenDoc.texture.src,
        name: game.weirdwizard.utils.getAlias({ token: tokenDoc, actor: actor }),
        dispostion: tokenDoc.disposition,
        isCreature: actor.type === 'character' || actor.type === 'npc'
      };

      // Add Creature specific data
      if (targetData.isCreature) foundry.utils.mergeObject(targetData, {
        attributes: sys.attributes,
        defense: sys.stats.defense.total,
        againstNo: step.roll.against === 'def' ? sys.stats.defense.total : (step.roll.against ? sys.attributes[step.roll.against]?.value : null),
        boons: sys.boons.selfRoll,
        boonsAgainst: sys.boons.against,
        autoSuccessAgainst: sys.autoSuccess.against
      })

      // Push to correct arrays
      all.push(targetData);

      if (targetData.isCreature && validateDispo(tokenDoc.disposition)) valid.push(targetData);
      else invalid.push(targetData);
    });

    return { all, valid, invalid };
  }

  /* -------------------------------------------- */
  /*  Attribute & Luck Roll Resolution            */
  /* -------------------------------------------- */

  /**
   * Perform rolls for a Step.
   * @param {AutomationStepModel} step
   */
  async rollDice(step) {
    const { actor, item } = this;
    const { attribute, against } = step.roll;
    const { attribute: attributeB, boons: boonsB, flatMod } = step.rollBreakdown;

    // Proceed to roll
    const rollData = actor.getRollData();
    const rollOptions = {
      actor, item,
      actorUuid: actor.uuid,
      template: "systems/weirdwizard/templates/sidebar/chat/roll.hbs",
      originUuid: item ? item.uuid : actor.uuid, // TODO: Replace with item/actor
      attribute: attribute,
      against: against
    };
    const rollsArray = [];
    const autoFailure = actor.system.autoFail;

    // Calculate final boons
    let boonsDisplay = "0";
    let boonsFinal = 0;

    if (boonsB.situational) boonsFinal += boonsB.situational; // Add situational boons input value
    if (boonsB.fromEffects) boonsFinal += boonsB.fromEffects; // If there are boons or banes applied by Active Effects, add it
    if (boonsB.applyAttack && boonsB.forAttacks) boonsFinal += boonsB.forAttacks;
    if (boonsB.applyMeleeAttack && boonsB.forMeleeAttacks) boonsFinal += boonsB.forMeleeAttacks;
    if (boonsB.applyRangedAttack && boonsB.forRangedAttacks) boonsFinal += boonsB.forRangedAttacks;
    if (boonsB.applySpell && boonsB.forSpells) boonsFinal += boonsB.forSpells;
    if (boonsB.fixed) boonsFinal += boonsB.fixed; // If there are fixed boons or banes, add it

    step.rollBreakdown.boons.final = boonsFinal;

    // Check if user has valid targets
    const validTargets = this.lastTargets.valid;

    if (!!validTargets.length && against) { // If Action is Targeted and Against is filled: perform one separate roll for each target
      for (const tar of validTargets) {
        // Set boons text
        let boonsAgainst = 0;
        if (tar.boonsAgainst) boonsAgainst += tar.boonsAgainst[against];
        if (this.itemProperties.isAttack) boonsAgainst += tar.boonsAgainst.fromAttacks;
        if (this.itemProperties.isMeleeAttack) boonsAgainst += tar.boonsAgainst.fromMeleeAttacks;
        if (this.itemProperties.isRangedAttack) boonsAgainst += tar.boonsAgainst.fromRangedAttacks;
        if (this.itemProperties.isSpell) boonsAgainst += tar.boonsAgainst.fromSpells;
        if (this.itemProperties.isMagical) boonsAgainst += tar.boonsAgainst.fromMagical;

        const boonsNo = parseInt(boonsB.final) + boonsAgainst;

        if (boonsNo != 0) {
          boonsDisplay = (boonsNo < 0 ? "" : "+") + boonsNo + "d6kh"
        } else {
          boonsDisplay = "";
        };

        // Determine the rollFormula
        const rollFormula = [
          "1d20",
          (attribute && attribute !== 'luck') ? `${attributeB.mod}[${_loc(CONFIG.WW.ATTRIBUTES_SHORT[attribute])}]` : null,
          flatMod ? flatMod + `[${_loc("WW.Roll.Flat")}]` : null,
          boonsDisplay ? boonsDisplay + `[${_loc(boonsB.final < 0 ? "WW.Roll.Banes" : "WW.Roll.Boons")}]` : null
        ].filterJoin(" + ");

        // Determine target number
        const targetNo = against === 'def' ? tar.defense : tar.attributes[against].value;

        const autoSuccess = against ? !!tar.autoSuccessAgainst?.[against] : false;
        
        // Construct the Roll instance and evaluate the roll
        const roll = await new WWRoll(rollFormula, rollData, {
          ... rollOptions,
          target: tar,
          targetNo,
          autoSuccess,
          autoFailure
        }).evaluate();
        
        // Prepare DSN data
        const index = validTargets.findIndex(obj => { return obj.id === tar.id; });
        this.prepareDSN(roll, index);

        // Push roll to roll array
        rollsArray.push(roll);
      }

    } else { // No targets and Against is false: perform a SINGLE ROLL for all targets
      // Set boons text
      if (boonsB.final != 0) { boonsDisplay = boonsB.final + "d6kh" } else { boonsDisplay = ""; };
      
      // Determine the rollFormula
      const rollFormula = [
        "1d20",
        (attribute && attribute !== 'luck') ? `${attributeB.mod}[${_loc(CONFIG.WW.ATTRIBUTES_SHORT[attribute])}]` : null,
        flatMod ? flatMod + `[${_loc("WW.Roll.Flat")}]` : null,
        boonsDisplay ? boonsDisplay + `[${_loc(boonsB.final < 0 ? "WW.Roll.Banes" : "WW.Roll.Boons")}]` : null
      ].filterJoin(" + ");

      // Set targetNo to the custom; 10 is used otherwise
      const targetNo = against.customTn ?? 10;
      
      // Construct the Roll instance and evaluate the roll
      const roll = new WWRoll(rollFormula, rollData, {
        ... rollOptions,
        targetNo,
        autoFailure
      });
      await roll.evaluate();
      
      // Prepare DSN data
      this.prepareDSN(roll, 0);

      // Push roll to roll array
      rollsArray.push(roll);
    }

    // Record final rolls array and send roll message
    step.rollsArray = rollsArray;
    await this.sendRollMessage(step);
  }

  /* -------------------------------------------- */

  prepareDSN(roll, index) {
    for (let i = 0; i < roll.dice.length; i++) {
      roll.dice[i].options.rollOrder = index;

      const exp = roll.dice[i].expression;
      if (exp.includes('d20')) {
        roll.dice[i].options.appearance = {
          colorset: 'wwd20',
          texture: 'stars',
          material: 'metal',
          font: 'Amiri',
          foreground: '#FFAE00', // Label Color
          background: "#AE00FF", // Dice Color
          outline: '#FF7B00',
          edge: '#FFAE00',
          material: 'metal',
          font: 'Amiri',
          default: true
        };
      }

      if (exp.includes('d6')) {
        const sub = roll.formula.substring(0, roll.formula.indexOf(exp)).trim();
        const sign = sub.slice(-1);

        if (sign === '+') { // Boon dice
          roll.dice[i].options.appearance = {
            colorset: 'wwboon',
            texture: 'stars',
            material: 'metal',
            font: 'Amiri',
            foreground: '#FFAE00', // Label Color
            background: "#4394FE", // Dice Color
            outline: '#FF7B00',
            edge: '#FFAE00',
            material: 'metal',
            font: 'Amiri'
          };

        } else if (sign === '-') { // Bane dice
          roll.dice[i].options.appearance = {
            colorset: 'wwbane',
            texture: 'stars',
            material: 'metal',
            font: 'Amiri',
            foreground: '#FFAE00', // Label Color
            background: "#C70000", // Dice Color
            outline: '#FF7B00',
            edge: '#FFAE00',
            material: 'metal',
            font: 'Amiri'
          };
        }
      }
    }
  }

  /* -------------------------------------------- */
  
  /**
   * Create a Chat Message for a Roll Step.
   */
  async sendRollMessage(step) {
    const { actor, item } = this;
    const message = this.system.message;
    
    const messageData = {
      ...message,
      type: 'd20-roll',
      rolls: [...step.rollsArray],
      speaker: game.weirdwizard.utils.getSpeaker({ actor }),
      sound: CONFIG.sounds.dice,
      'flags.weirdwizard': {
        icon: message.icon ?? (item?.img ?? null),
        item: item?.uuid,
        emptyContent: !message.content ?? true
      }
    }
    
    // Apply roll mode and send to chat
    await ChatMessage.applyMode(messageData, game.settings.get('core', 'messageMode'));
    await ChatMessage.create(messageData);
  }

  /* -------------------------------------------- */
  /*  Roll Request Resolution                     */
  /* -------------------------------------------- */

  /**
   * Request rolls for a Step.
   * @param {AutomationStepModel} step
   */
  async requestRolls(step) {
    const activeUsers = game.users.filter(u => u.active).map(u => u.id);
    const users = Object.fromEntries(activeUsers.map(k => [k, []]));

    // Set targets and get valid
    await this.setLastTargets(step);
    const validTargets = this.lastTargets.valid;
    
    if (!validTargets.length) return ui.notifications.warn(_loc('WW.Activity.Target.None'));
    
    // Create roll request query object
    for (const target of validTargets) {
      const token = await fromUuid(target.uuid);

      const checkUser = user => {
        if (!game.user.active) return false;
        
        // Check conditions
        if (user.character === token.actor) return true;
        if (token.testUserPermission(user, CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER)) return true;
        if (user.isActiveGM) return true;
        if (user.isGM) return true;
        return false;
      }

      const designated = game.users.getDesignatedUser(checkUser);
      users[designated.id].push(target);
    }

    // Query users
    const promises = [];
    step.requestBreakdown.requested = true;

    for (const [userId, targets] of Object.entries(users)) {
      if (!targets.length) continue;
      
      const user = await game.users.get(userId);

      // Request rolls and register them
      const query = await this.queryUser(user, step, targets);
      //promises.push(query);
    }

    //const test = await Promise.all(promises);
    //this.lastRollRequestBreakdown = test;
    ui.notifications.info(_loc("WW.Roll.Request.AllDone"));
  }

  /* -------------------------------------------- */

  async queryUser(user, step, targets) {
    // Update designated user display
    for (const target of targets) {
      step.requestBreakdown.results[target.id] = {
        user,
        roll: null
      };
    }

    this.app.render();

    // Process queries
    for (const target of targets) {
      // Send query
      const roll = await user.query(
        'weirdwizard',
        { type: "requestRoll", target, roll: step.roll },
        { timeout: 60 * 1000 }
      );
      
      // Record result
      step.requestBreakdown.results[target.id].roll = roll;
      
      this.app.render();
    }

    ui.notifications.info(_loc("WW.Roll.Request.UserDone", { user: user.name }));
  }

  /* -------------------------------------------- */
  /*  Instant Effect & Affliction Resolution      */
  /* -------------------------------------------- */

  async resolveInstantEffect(step) {
    const { actor, item } = this;
    const origin = item ?? actor;

    const operationToAction = {
      'damage': 'applyDamage',
      'heal': 'applyHealing',
      'healthLose': 'applyHealthLoss',
      'healthRegain': 'applyHealthRegain'
    }

    const data = {
      actor, item,
      condition: step.condition,
      value: step.instant.expression ?? step.instant.value,
      originUuid: origin.uuid,
      action: operationToAction[step.operation]
    }

    // Prepare Flavor
    const originLabel = `<span class="owner-only">${origin.name}</span><span class="non-owner-only">? ? ?</span>`;
    const flavor = _loc(CONFIG.WW.INSTANT_EFFECT_MESSAGE_LABELS[step.operation], { origin: originLabel }) ?? originLabel;
    
    // Prepare rolls array
    const rollsArray = [];
    const rolls = this.getLastRelevantRollsArray(step);

    const makeRoll = async target => await new WWRoll(data.value, actor.getRollData(), {
      template: "systems/weirdwizard/templates/sidebar/chat/roll.hbs",
      originUuid: origin.uuid,
      target,
      dataset: {
        ... data,
        conditionRollOutcome: rolls.length && target ? this.findCommonUuid(rolls, target)?.outcome : null
      }
    }).evaluate();

    for (const target of this.lastTargets.valid) {
      if (this.validateTarget(step, target)) rollsArray.push(await makeRoll(target));
    }

    if (!rollsArray.length) rollsArray.push(await makeRoll());

    // Record rolls array
    step.rollsArray = rollsArray;
    
    // Prepare message data
    const messageData = {
      type: 'd6-roll',
      rolls: [... rollsArray],
      speaker: game.weirdwizard.utils.getSpeaker({ actor }),
      flavor,
      content: '',
      sound: CONFIG.sounds.dice,
      'flags.weirdwizard': {
        icon: item?.img,
        item: item?.uuid,
        emptyContent: true
      }
    };
    console.log(messageData)
    
    // Send message
    await ChatMessage.applyMode(messageData, game.settings.get('core', 'messageMode'));
    await ChatMessage.create(messageData);
  }

  /* -------------------------------------------- */

  async resolveAffliction(step) {
    // Check valid targets
    for (const target of this.lastTargets.valid) {
      const token = await fromUuid(target.uuid);
      const actor = await token.actor;

      if (this.validateTarget(step, target)) actor.applyAffliction(step.affliction.key);
    }
  }

  /* -------------------------------------------- */

  validateTarget(step, target) {
    const token = fromUuidSync(target.uuid);

    // Determine the data to use
    const rolls = this.getLastRelevantRollsArray(step);
    
    // Add Instant Effects
    const roll = this.findCommonUuid(rolls, target);
    if (!roll) return true;
    
    // Validate condition
    let valid = true;
    
    switch (step.condition) {
      // Roll/Request: Success
      case 'rollSuccess': 
      case 'rollRequestSuccess': valid = roll.isSuccess; break;

      // Roll/Request: Critical Success
      case 'rollCriticalSuccess':
      case 'rollRequestCriticalSuccess': valid = roll.isCriticalSuccess; break;

      // Roll/Request: Failure
      case 'rollFailure':
      case 'rollRequestFailure': valid = roll.isFailure; break;

      // Roll/Request: Critical Failure
      case 'rollCriticalFailure':
      case 'rollRequestCriticalFailure': valid = roll.isCriticalFailure; break;
    }

    // Validate restriction
    if (step.restriction !== enemiesOrAllies(this.token, token)) valid = false;

    return valid;
  }

  /* -------------------------------------------- */
  /*  OBSOLETE?                                   */
  /* -------------------------------------------- */

  getActiveEffects() {
    const effs = {
      onUse: [],
      onSuccess: [],
      onCritical: [],
      onFailure: []
    }
    
    this.item?.effects?.forEach(effect => {
      const e = {...effect};
      e.uuid = effect.uuid;

      switch (e.system.trigger) {
        case 'onUse': {
          effs.onUse.push(e);
          effs.onSuccess.push(e);
          effs.onCritical.push(e);
          effs.onFailure.push(e);
        }; break;
        case 'onSuccess': effs.onSuccess.push(e); effs.onCritical.push(e); break;
        case 'onCritical': effs.onCritical.push(e); break;
        case 'onFailure': effs.onFailure.push(e); break;
      }

    })
    
    return effs;
  }

  /* -------------------------------------------- */

  getInstantEffects() {
    const effs = {
      onUse: [],
      onSuccess: [],
      onCritical: [],
      onFailure: []
    }

    // Return earlier if there is no item
    if (!this.item) return effs;

    // Add Weapon Damage
    const itemSystem = this.item.system;
    const weaponDamage = (itemSystem.subtype === 'weapon' && itemSystem.damage) ? itemSystem.damage : 0;
    
    if (weaponDamage) {
      const eff = {
        label: 'damage',
        item: this.item,
        value: weaponDamage
      };
      
      effs.onSuccess.push(eff);
      effs.onCritical.push(eff);
    }
    
    // Add Instant Effects
    this.item.system.instant.forEach(e => {
      
      if (!e.trigger) e.trigger = e.flags.weirdwizard.trigger;

      switch (e.trigger) {
        case 'onUse': {
          effs.onUse.push(e);
          effs.onSuccess.push(e);
          effs.onCritical.push(e);
          effs.onFailure.push(e);
        }; break;
        case 'onSuccess': effs.onSuccess.push(e); effs.onCritical.push(e); break;
        case 'onCritical': effs.onCritical.push(e); break;
        case 'onFailure': effs.onFailure.push(e); break;
      }

    })
    
    return effs;
  }
}