import BaseItemModel from './base-item.mjs';

import { makeStrField, makeBooField, makeIntField, makeRequiredStrField, makeFloField, makeHtmlField, makeIdStrField } from '../field-presets.mjs';

export default class EquipmentModel extends BaseItemModel {
  static defineSchema() {
    const fields = foundry.data.fields;

    const schema = {
      ...super.defineSchema(),

      // Add common Equipment fields
      subtype: makeRequiredStrField({ initial: 'generic' }),
      quantity: makeIntField({ initial: 1 }),
      weightUnit: makeIntField({ initial: 1 }),
      heldBy: makeIdStrField(),
      availability: makeRequiredStrField({ initial: 'common' }),
      quality: makeRequiredStrField({ initial: 'standard' }),
      price: new fields.SchemaField({
        value: makeFloField(),
        coin: makeRequiredStrField({ initial: 'sp' })
      }),
      requirements: makeStrField()
    };

    schema.uses.fields.onRest = makeBooField();
    
    // Add subtype specific fields
    schema.armorType = makeRequiredStrField({ initial: 'light' });
    schema.capacity = makeIntField({ initial: 1 });
    //schema.consumableType = makeRequiredStrField({ initial: 'potion' });
    //obj.uses.fields.autoDestroy = makeBooField();

    // Add Weapon fields
    foundry.utils.mergeObject(schema, {
      grip: makeRequiredStrField({ initial: 'one' }),
      reloaded: makeBooField({ initial: true }),
      traits: new fields.SetField(
        makeRequiredStrField()
      ),

      // Attack data for baseline Steps
      attack: new fields.SchemaField({
        damage: makeStrField(),
        damageAlt: makeStrField(),
        range: makeIntField({ initial: 0 }),

        // Attack Riders
        riders: new fields.ArrayField(
          new fields.SchemaField({
            name: makeStrField(),
            value: makeHtmlField()
          })
        ),

        // Attack roll
        roll: new fields.SchemaField({
          attribute: makeRequiredStrField({
            initial: 'str',
            choices: CONFIG.WW.ROLL_ATTRIBUTES
          }),
          against: makeStrField({
            initial: 'def',
            choices: CONFIG.WW.ROLL_AGAINST
          }),
          boons: new fields.NumberField({
            required: true,
            initial: 0,
            placeholder: 0,
            integer: true
          }),
          boonsAlt: makeStrField({
            placeholder: _loc("WW.Item.Alt")
          })
        })
      })
    })

    return schema;
  }

  /**
   * Migrate source data from some prior format into a new specification.
   * The source parameter is either original data retrieved from disk or provided by an update operation.
   * @inheritDoc
   */
  static migrateData(source) {
    // Make sure Range is a number
    if ('range' in source && isNaN(source.range)) source.range = 0;

    // Migrate weapon properties to traits/advantages/disadvantages
    if ('properties' in source && !Object.values(source.properties).every(item => item === false)) {
      const properties = source.properties;
      
      let traits = source.traits ? source.traits : {};
      let advantages = source.advantages ? source.advantages : {};
      let disadvantages = source.disadvantages ? source.disadvantages : {};

      const traitsList = ['ammunition', 'brutal', 'firearm', 'long', 'nimble', 'precise', 'range', 'sharp', 'shattering', 'thrown', 'versatile'];
      const advantagesList = ['disarming', 'driving'];
      const disadvantagesList = ['light', 'reload', 'slow'];

      for (const p of Object.keys(properties)) {
        
        // Assign traits
        if (p === 'concussing' && properties[p]) traits['shattering'] = true;
        if (p === 'fast' && properties[p]) traits['precise'] = true;
        if (p === 'great' && properties[p]) traits['forceful'] = true;
        if (p === 'painful' && properties[p]) traits['special'] = true;
        if (p === 'unbalancing' && properties[p]) traits['forceful'] = true;
        if (traitsList.includes(p) && properties[p]) traits[p] = true;
        
        // Assign advantages
        if (advantagesList.includes(p) && properties[p]) advantages[p] = true;
        
        // Assign disadvantages
        if (disadvantagesList.includes(p) && properties[p]) disadvantages[p] = true;
      }

      source.traits = traits;
      source.advantages = advantages;
      source.disadvantages = disadvantages;
    }

    // Migrate old traits to new ones
    if (source.traits?.precise) source.traits.piercing = source.traits.precise;
    if (source.traits?.sharp) source.traits.slashing = source.traits.sharp;
    if (source.traits?.shattering) source.traits.bludgeoning = source.traits.shattering;

    // Migrate weapon advantages to traits
    if ('advantages' in source) {
      const adv = source.advantages;
      if (adv.disarming) source.traits.disarming = adv.disarming;
      if (adv.special) source.traits.special = adv.special;
    }

    // Migrate weapon disadvantages to traits
    if ('disadvantages' in source) {
      const disadv = source.advantages;
      if (disadv.light) source.traits.light = disadv.light;
      if (disadv.reload) source.traits.reload = disadv.reload;
      if (disadv.slow) source.traits.slow = disadv.slow;
      if (disadv.special) source.traits.special = disadv.special;
    }

    // Migrate weapon requirements
    if ('requirements' in source) {
      switch (source.requirements) {
        case 'str10': source.requirements = 'str11'; break;
        case 'agi14': source.requirements = 'agi13'; break;
        case 'int10agi12': source.requirements = 'agi12'; break;
      }
    }

    // Convert Health recover to Health regain
    if (source.instant) {
      for (const i of source.instant) {
        if (i.label === 'healthRecover') i.label = 'healthRegain';
      }
    }

    // Migrate attack rider to a single string
    if (typeof source.attackRider?.value === 'object') source.attackRider.value = source.attackRider.value.value;

    // Apply lowercase to grip field
    if (source.grip !== source.grip?.toLowerCase()) source.grip = source.grip.toLowerCase();

    // Convert object traits to set
    if ('traits' in source && !Array.isArray(source.traits)) source.traits = Object.keys(source.traits).filter(key => source.traits[key] === true);

    // Convert Attack block
    if ('damage' in source) {
      const { attribute, against, boons, boonsAlt } = source;
      
      const attackData = { ...source.attack };

      attackData.damage ??= source.damage;
      attackData.damageAlt ??= source.damageAlt;
      attackData.range ??= source.range;
      attackData.roll ??= { attribute, against, boons, boonsAlt };

      source.attack = attackData;
    }

    // Convert attackRider to attack.riders
    if ('attackRider' in source && !source.attack?.riders) {
      source.attack ??= {};
      if (source.attackRider.value || source.attackRider.name) source.attack.riders = [source.attackRider];
    }
    
    return super.migrateData(source);
  }

  /**
   * Determine whether the item is destroyed.
   * @type {boolean}
   */
  get destroyed() {
    const invulnerable = CONFIG.specialStatusEffects.INVULNERABLE;
    if ( this.parent.effects.some(e => e.statuses.has('invulnerable') )) return false;
    return this.health.value <= this.health.min;
  }

}