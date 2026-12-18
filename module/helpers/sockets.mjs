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
  static async #requestRoll({ roll, targets }, { timeout }) {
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

    // Request rolls and register them
    const targetRolls = {};

    for (const target of targets) {
      const token = await fromUuid(target.uuid);
      const activity = await token.actor.useActivity(options);
      
      targetRolls[target.id] = activity.steps[0].rollsArray[0];
    }

    // Get roll results array
    return targetRolls;
  }

  /* -------------------------------------------------- */

  static async request(actor, roll, dialog = {}, message = {}) {
    const user = game.users.getDesignatedUser(user => {
      if (user.isGM || !user.active) return false;
      return actor.testUserPermission(user, "OWNER");
    }) ?? game.users.activeGM;

    const check = await user.query(
      ryuutama.id,
      { type: "check", actorUuid: actor.uuid, configs: { roll, dialog, message } },
      { timeout: 10_000 },
    );
    if (!check || (check instanceof ryuutama.dice.CheckRoll)) return check;
    return ryuutama.dice.CheckRoll.fromData(check);
  }
}