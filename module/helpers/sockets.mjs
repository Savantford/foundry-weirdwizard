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

    // Peform activity and send back the rollsArray
    const token = await fromUuid(target.uuid);
    const activity = await token.actor.useActivity(options);
    console.log(activity)
    console.log(activity.steps[0].rollsArray[0])
    return activity.steps[0].rollsArray[0];
  }
}