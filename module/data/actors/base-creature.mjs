import { capitalize } from "../../helpers/utils.mjs";
import {
  makeAttributeField, makeAttributeIntFieldsObject, makeAttributeBooFieldsObject,
  makeHtmlField, makeIntField, makeFloField, makeStrField,
  makeBooField
} from "../field-presets.mjs";

export default class BaseActorModel extends foundry.abstract.TypeDataModel {
  /** @inheritdoc */
  static defineSchema() {
    const fields = foundry.data.fields;
    
    const schema = {
      // Description
      description: makeHtmlField(),
      
      // Attributes
      attributes: new fields.SchemaField({
        str: makeAttributeField({ label: 'WW.Attributes.Strength' }),
        agi: makeAttributeField({ label: 'WW.Attributes.Agility' }),
        int: makeAttributeField({ label: 'WW.Attributes.Intellect' }),
        wil: makeAttributeField({ label: 'WW.Attributes.Will' })
      }),

      // Stats
      stats: new fields.SchemaField({
        defense: new fields.SchemaField({
          total: makeIntField(),
          natural: makeIntField({ initial: 10 }),
          details: makeStrField(),
          armored: makeIntField({ persisted: false }),
          bonus: makeIntField({ persisted: false }),
        }),

        health: new fields.SchemaField({
          current: makeIntField(),
          normal: makeIntField(),
          lost: makeIntField()
        }),

        damage: new fields.SchemaField({
          raw: makeIntField(),
          value: makeIntField(),
          max: makeIntField()
        }),

        size: makeFloField({ initial: 1 }),

        speed: new fields.SchemaField({
          normal: makeIntField({ initial: 5 }),
          current: makeIntField(),
          halved: makeBooField({ persisted: false })
        }),

        reach: makeIntField({ initial: 1, persisted: false }),
      }),

      // Boons and banes (Non-persisted)
      boons: new fields.SchemaField({
        selfRoll: new fields.SchemaField({
          ...makeAttributeIntFieldsObject(),
          luck: makeIntField({ persisted: false }),
          attacks: makeIntField({ persisted: false }),
          meleeAttacks: makeIntField({ persisted: false }),
          rangedAttacks: makeIntField({ persisted: false }),
          spells: makeIntField({ persisted: false }),
          resistMagical: makeIntField({ persisted: false })
        }),

        against: new fields.SchemaField({
          ...makeAttributeIntFieldsObject(),
          def: makeIntField({ persisted: false }),
          fromAttacks: makeIntField({ persisted: false }),
          fromMeleeAttacks: makeIntField({ persisted: false }),
          fromRangedAttacks: makeIntField({ persisted: false }),
          fromSpells: makeIntField({ persisted: false }),
          fromMagical: makeIntField({ persisted: false })
        })
      }),

      // Automatic failure (Non-persisted)
      autoFail: new fields.SchemaField( makeAttributeBooFieldsObject() ),

      // Automatic success (Non-persisted)
      autoSuccess: new fields.SchemaField({
        against: new fields.SchemaField( makeAttributeBooFieldsObject() )
      }),

      // Extra Damage (Non-persisted)
      extraDamage: new fields.SchemaField({
        attacks: new fields.SchemaField({
          dice: makeIntField({ persisted: false }),
          mod: makeIntField({ persisted: false })
        })
      }),

      // List Entries
      listEntries: new fields.SchemaField({
        descriptors: new fields.SetField( makeStrField() ),
        immunities: new fields.SetField( makeStrField() ),
        languages: new fields.SetField( makeStrField() ),
        movementTraits: new fields.SetField( makeStrField() ),
        senses: new fields.SetField( makeStrField() )
      })
    };

    return schema;
  }
  
  /* -------------------------------------------- */

  /** @inheritdoc */
  prepareDerivedData() {
    super.prepareDerivedData();
    
    // Prepare derived stats
    const size = this.stats.size;
    this.stats.sizeFraction = game.weirdwizard.utils.nearestFraction(size);
    this.stats.reach = this.stats.size >= 1 ? this.stats.size : 1;

    // Prepare Size token resizing
    const scale = parseFloat((0.4 / size ** -0.5 + 0.4).toFixed(2));

    // Make Token Sizes match Actor Size value through an artificial AE Change applied to token
    this.parent.tokenActiveEffectChanges.initial.push(
      ...["width", "height", "depth"].map(key => ({
        key,
        phase: "initial",
        priority: 5,
        type: "override",
        value: size >= 1 ? size : 1 // Limit token dimension to 1 yard
      }))
    )

    // Make Token Scale change proportional to Actor Size
    const finalScale = size < 1 ? scale : 1; // Only scale for Size < 1
    
    this.parent.tokenActiveEffectChanges.initial.push(
      ...["texture.scaleX", "texture.scaleY"].map(key => ({
        key,
        phase: "initial",
        priority: 5,
        type: "multiply",
        value: finalScale
      }))
    )
  }

  /**
   * Migrate source data from some prior format into a new specification.
   * The data parameter is either original data retrieved from disk or provided by an update operation.
   * @inheritDoc
   */
  static migrateData(data) {
    // Migrate Level
    if (isNaN(data.stats?.level)) {

      switch (data.stats?.level) {
        case '⅛': data.stats.level = 0.125; break;
        case '¼': data.stats.level = 0.25; break;
        case '½': data.stats.level = 0.5; break;
      }
    }

    // Migrate Size
    if (isNaN(data.stats?.size)) {

      switch (data.stats?.size) {
        case '⅛': data.stats.size = 0.125; break;
        case '¼': data.stats.size = 0.25; break;
        case '½': data.stats.size = 0.5; break;
      }
    }

    // Migrate damage.raw to damage.value
    if ('stats' in data && !data.stats?.damage?.raw && data.stats?.damage?.value) data.stats.damage.raw = data.stats?.damage?.value;

    // Migrate immune to immunities
    if ('details' in data && data.details?.immune) data.details.immunities = data.details.immune;

    // Migrate legacy Traditions
    if (typeof data.details?.traditions === 'string') {
      const arr = data.details.traditions.split(",");
      data.details.traditions = arr.filter(s => s).map((s) => ({ name: s.trim() }));
    }

    // Migrate details to list entries
    const listKeys = ['senses', 'descriptors', 'languages', 'immunities', 'movementTraits'];
    
    if ('details' in data) {
      if (!data.listEntries) data.listEntries = [];

      for (const propKey in data.details) {
        const prop = data.details[propKey];
        
        // Check for the listKeys and if it's an array
        if (Object.hasOwn(data.details, propKey) && listKeys.includes(propKey)) {
          if (Array.isArray(prop) && prop.length) data.listEntries.push(prop);
        }
      }
    }
    
    // Migrate list entries: Object of objects to set of keys
    if ('listEntries' in data) {
      for (const [listKey, list] of Object.entries(data.listEntries)) {
        if (listKeys.includes(listKey) && foundry.utils.getType(list) === "Object") {
          // Get respective settings
          const settings = listKey === 'traditions' ? null : game.settings.get('weirdwizard', 'available' + capitalize(listKey, 1));
          const set = new Set();
          
          // Convert entry object to appropriate key/name strings
          for (const [entryKey, entry] of Object.entries(list)) {
            const setting = settings?.[entryKey];
            
            if (setting || !entry?.name) set.add(entryKey); else set.add(entry.name);
          }
          
          data.listEntries[listKey] = set;
        }
      }
    }

    return data;
  }
}
