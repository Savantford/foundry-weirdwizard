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
  static async #requestRoll({ actorUuid, itemUuid, roll, rollBreakdown, targets }, { timeout }) {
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
        roll//, rollBreakdown
      }]
    }

    console.log(options)

    for (const target of targets) {
      const token = await fromUuid(target.uuid);
      const activity = await token.actor.useActivity(options);
      console.log(activity)
    }

    // Get roll results array
    const rollsArray = [];

    return rollsArray;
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