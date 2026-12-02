import { makeHtmlField, makeStrField } from '../field-presets.mjs';
import AutomationStepModel from './automation-step.mjs';

export default class ActivityModel extends foundry.abstract.DataModel {
  /** @inheritdoc */
  static defineSchema() {
    const fields = foundry.data.fields;
    
    const schema = {
      // Message
      title: makeStrField(),
      message: new fields.SchemaField({
        flavor: makeHtmlField(),
        content: makeHtmlField()
      }),

      // Automation Steps
      steps: new fields.ArrayField(new fields.EmbeddedDataField(AutomationStepModel))
    }
    
    return schema;
  }
}