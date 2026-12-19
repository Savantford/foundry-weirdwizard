import WWRoll from "../dice/roll.mjs";

export default class WWSocketHandler {
  constructor() {
    this.#registerQueries();
  }

  /* -------------------------------------------------- */

  /**
   * Register queries.
   */
  #registerQueries() {
    CONFIG.queries.weirdwizard = async ({ type, ...config }, queryOptions) => {
      switch (type) {
        case "requestRoll": return WWSocketHandler.#requestRoll(config, queryOptions);
      }
    };
  }

  /* -------------------------------------------------- */

  /**
   * Query a user for an attribute or luck roll.
  */
  static async #requestRoll({ roll, target }, { timeout }) {
    const title = _loc(CONFIG.WW.ATTRIBUTE_ROLLS[roll.attribute]);
    
    const options = {
      title,
      message: {
        icon: CONFIG.WW.ATTRIBUTE_ICONS[roll.attribute],
        flavor: title,
        content: ''
      },

      steps: [{
        operation: 'roll',
        roll
      }]
    }

    // Peform activity
    const token = await fromUuid(target.uuid);
    const activity = await token.actor.useActivity(options);

    // Rebuild Roll instance from JSON and send back
    return WWRoll.fromJSON(activity.steps[0].rollsArray[0]);
  }
}