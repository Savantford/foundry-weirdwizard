import { makeBooField, makeIntField, makeRequiredStrField, makeStrField } from '../field-presets.mjs';

export default class AutomationStepModel extends foundry.abstract.DataModel {
  /** @inheritdoc */
  static defineSchema() {
    const fields = foundry.data.fields;
    
    const schema = {
      operation: makeRequiredStrField({
        initial: 'target',
        choices: CONFIG.WW.AUTOMATION_STEP_OPERATIONS
      }),

      label: makeStrField(),

      condition: makeStrField({
        initial: '',
        choices: CONFIG.WW.AUTOMATION_STEP_CONDITIONS
      }),

      restriction: makeRequiredStrField({
        initial: 'any',
        choices: CONFIG.WW.AUTOMATION_STEP_RESTRICTIONS
      }),

      // Targeting
      targeting: new fields.SchemaField({
        range: makeIntField({ initial: 0 }),
        
        method: makeRequiredStrField({
          initial: 'manual',
          choices: CONFIG.WW.TARGETING_METHODS
        }),

        useReach: makeBooField()
      }),

      // Area (Scene Region)
      area: new fields.SchemaField({
        shape: makeRequiredStrField({
          initial: 'circle',
          choices: CONFIG.WW.ITEM_AREA_SHAPES
        }),
        measure: makeIntField({ initial: 5 }),
        width: makeIntField({ initial: 1 }), // Line only
        attached: makeBooField({ initial: true }), // Emanation only
        color: new fields.ColorField(),

        restriction: new fields.SchemaField({
          enabled: makeBooField({ initial: true }),
          type: makeRequiredStrField({
            initial: 'move',
            choices: Object.fromEntries(
              Object.entries(CONST.EDGE_RESTRICTION_TYPES).map(([key, value]) => [value, `REGION.RESTRICTION_TYPES.${value}.label`])
            )
          }),
          priority: makeIntField({ initial: 0 })
        })
      }),

      // Roll
      roll: new fields.SchemaField({
        attribute: makeRequiredStrField({
          initial: 'str',
          choices: CONFIG.WW.ROLL_ATTRIBUTES
        }),
        against: makeStrField({
          initial: '',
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
      }),

      // Movement
      movement: new fields.SchemaField({
        value: makeRequiredStrField({
          placeholder: _loc("WW.Movement.ValuePH"),
          initial: '1d6'
        }),
        instruction: makeStrField({
          placeholder: _loc("WW.Movement.InstructionDefault"),
          initial: _loc("WW.Movement.InstructionDefault")
        })
      }),

      // Instant Effect
      instant: new fields.SchemaField({
        value: makeRequiredStrField({
          placeholder: '1d6',
          initial: '1d6'
        })
      }),

      // Affliction
      affliction: new fields.SchemaField({
        key: makeRequiredStrField({
          initial: 'blinded',
          choices: CONFIG.WW.AFFLICTION_LABELS
        })
      })
    }
    
    return schema;
  }
}