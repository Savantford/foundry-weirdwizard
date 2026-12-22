/* -------------------------------------------------------- */
/*  Utility Functions (available as game.weirdwizard.utils) */
/* -------------------------------------------------------- */

/* -------------------------------------------------------- */
/*  Formating Functions                                     */
/* -------------------------------------------------------- */
export function capitalize(string, noLowerCase) {
  return noLowerCase ? string?.charAt(0).toUpperCase() + string?.slice(1) : string?.charAt(0).toUpperCase() + string?.toLowerCase().slice(1);
}

export function camelCase(str) {
  // converting all characters to lowercase
  let ans = str.toLowerCase();

  // Returning string to camelcase
  return ans.split(" ").reduce((s, c) => s + (c.charAt(0).toUpperCase() + c.slice(1)));

}

export function escape(str) {
  let escapeMap = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
    '/': '&#x2F;',
    '`': '&#x60;',
    '=': '&#x3D;'
  };  
  
  return str.replace(/[&<>"'`=\/]/g, (s) => escapeMap[s]);
}

export function formatTime(seconds, isDate) {
  const hour = 3600,
    day = 86400, // 3600*24
    week = 604800, // 3600*24*7
    month = 2419200, // 3600*24*7*4
    label = (k) => { return _loc('WW.Effect.Duration.' + k) }, // Get localized label
    obj = {
      months: Math.floor(seconds / month),
      weeks: Math.floor(seconds % month / week),
      days: Math.floor(seconds % week / day),
      hours: Math.floor(seconds % day / hour),
      mins: Math.floor(seconds % hour / 60),
      secs: Math.floor(seconds % 60)
    }
  ;

  if (isDate) {
    let str = '';

    if (obj.months) str += (str ? ', ' : '') +  capitalize(label('Month')) + ' ' + obj.months;
    if (obj.weeks) str += (str ? ', ' : '') + capitalize(label('Week')) + ' ' + obj.weeks;
    if (obj.days) str += (str ? ', ' : '') + capitalize(label('Day')) + ' ' + obj.days;
    str += (str ? ', ' : '') + ('00' + obj.hours).slice(-2) + ':' + ('00' + obj.mins).slice(-2);
    
    return str;
    
  } else {
    const arr = [];

    Object.fromEntries(Object.entries(obj).filter(([k, v]) => {
      if (v < 1) return;

      switch (k) {
        case 'months': arr.splice(arr.length, 0, (v + ' ' + (v > 1 ? label('Months') : label('Month')))); break;
        case 'weeks': arr.splice(arr.length, 0, (v + ' ' + (v > 1 ? label('Weeks') : label('Week')))); break;
        case 'days': arr.splice(arr.length, 0, (v + ' ' + (v > 1 ? label('Days') : label('Day')))); break;
        case 'hours': arr.splice(arr.length, 0, (v + ' ' + (v > 1 ? label('Hours') : label('Hour')))); break;
        case 'mins': arr.splice(arr.length, 0, (v + ' ' + (v > 1 ? label('Minutes') : label('Minute')))); break;
        case 'secs': arr.splice(arr.length, 0, (v + ' ' + (v > 1 ? label('Seconds') : label('Second')))); break;
      }
      
    }))
    
    let str = '';

    arr.forEach((v,id) => {
      if (id < arr.length-2) str += v + ', ';
      else if (id < arr.length-1) str += v + ' ' + _loc('WW.Effect.Duration.And') + ' ';
      else str += v;
    })

    return str;
  }
}

export function plusify(x) {
  return x >= 0 ? '+' + x : x
}

export function sysPath(string) {
  return 'systems/weirdwizard/' + string;
}

/* -------------------------------------------------------- */
/*  Formating Functions                                     */
/* -------------------------------------------------------- */

export function getAutomationStepSummary(step) {
  const { area, targeting } = step;

  // Summary Label
  const areaDetails = {
    emanation: `${_loc("WW.Item.Area.Radius")} ${area.measure} ${_loc("WW.Item.Area.Shape.Emanation")}`,
    line: `${_loc("WW.Item.Area.Length")} ${area.measure}, ${_loc("WW.Item.Area.Width")} ${area.width} ${_loc("WW.Item.Area.Shape.Line")}`,
    circle: `${_loc("WW.Item.Area.Size")} ${area.measure} ${_loc("WW.Item.Area.Shape.Circle")}`
  }

  const areaInfo = `${areaDetails[area.shape]} within ${targeting.range} yards`;
  const extraIcon = step.condition.includes('rollRequest') ? `<i class="fa-solid fa-bell info" data-tooltip="WW.Roll.Request.Term"></i>`
    : step.condition.includes('roll') ? `<i class="fa-regular fa-dice-d20 info" data-tooltip="WW.Roll.Label"></i>`
    : null;
  const conditionIcon = step.condition
    ? `${extraIcon} <i class="${CONFIG.WW.AUTOMATION_STEP_CONDITION_ICONS[step.condition]} info"
      data-tooltip="${CONFIG.WW.AUTOMATION_STEP_CONDITIONS[step.condition]}"></i>`
    : '';

  switch (step.operation) {
    case 'target': return {
      title: _loc(CONFIG.WW.TARGETING_METHODS[step.targeting.method]),
      subtitle: step.targeting.method === 'area'
        ? areaInfo
        : `${ step.targeting.useReach ? _loc("WW.Stats.Reach") : `${_loc('WW.Targeting.Range')} ${step.targeting.range}` },
          ${_loc(CONFIG.WW.AUTOMATION_STEP_RESTRICTIONS[step.restriction])}`
    };

    case 'roll': {
      return {
        title: makeRollStepExpression(step, { simplified: true }),
        subtitle: null
      };
    };

    case 'requestRoll': {
      return {
        title: makeRollStepExpression(step, { simplified: true, request: true }),
        subtitle: null
      };
    };

    case 'requestMovement': {
      return {
        title: _loc(CONFIG.WW.AUTOMATION_STEP_OPERATIONS[step.operation]),
        subtitle: _loc(step.movement.instruction ?? "WW.Movement.DefaultInstruction", { number: step.movement.value })
      };
    };

    case 'placeArea': return {
      title: _loc(CONFIG.WW.AUTOMATION_STEP_OPERATIONS[step.operation]),
      subtitle: areaInfo
    };

    // Instant Effects
    case 'damage':
    case 'heal':
    case 'healthLose':
    case 'healthRegain': return {
      title: `${_loc(CONFIG.WW.INSTANT_EFFECT_EXPRESSIONS[step.operation], { number: step.instant.value })} ${conditionIcon}`,
      subtitle: null
    };

    // Affliction
    case 'affliction': return {
      title: `${_loc("WW.Affliction.Bestow", { affliction: _loc(CONFIG.WW.AFFLICTION_LABELS[step.affliction.key]) })} ${conditionIcon}`,
      subtitle: null
    };

    // Default
    default: return {
      title: `${_loc(CONFIG.WW.AUTOMATION_STEP_OPERATIONS[step.operation])} ${conditionIcon}`,
      subtitle: null
    };
  }
}

export function makeRollStepExpression(step, options={}) {
  const { roll, rollBreakdown } = step;
  const { simplified, request } = options;
  
  // Prepare Modifiers
  let attribute = _loc(CONFIG.WW.ROLL_ATTRIBUTES[roll.attribute]);

  if (!simplified) {
    const attMod = rollBreakdown.attribute.mod;
    const flatMod = rollBreakdown.flatMod;
    if (attMod) attribute += ` (${attMod})`;
    if (flatMod) attribute += ` ${plusify(flatMod)}`;
  }
  
  // Prepare Boons
  const boonsValue = rollBreakdown?.boons?.final ?? roll.boons;
  const boonsAbs = Math.abs(boonsValue);
  let boons = '';

  if (boonsValue > 1) boons = _loc("WW.Roll.Expression.Boons", { number: boonsAbs });
  else if (boonsValue > 0) boons = _loc("WW.Roll.Expression.Boon", { number: boonsAbs });
  else if (boonsValue < -1) boons = _loc("WW.Roll.Expression.Banes", { number: boonsAbs });
  else if (boonsValue < 0) boons = _loc("WW.Roll.Expression.Bane", { number: boonsAbs });

  // Prepare Against
  const customTn = rollBreakdown?.against?.customTn;
  const against = customTn ?? (!!roll.against ? _loc(CONFIG.WW.ROLL_AGAINST[roll.against]) : null);
  
  // Prepare Expression
  const expLocs = {
    complete: request ? "WW.Roll.Expression.RequestComplete" : "WW.Roll.Expression.Complete",
    noAgainst: request ? "WW.Roll.Expression.RequestNoAgainst" : "WW.Roll.Expression.NoAgainst",
    noBoons: request ? "WW.Roll.Expression.RequestNoBoons" : "WW.Roll.Expression.NoBoons",
    minimal: request ? "WW.Roll.Expression.RequestMinimal" : "WW.Roll.Expression.Minimal",
  }

  if (attribute && boons && against) return _loc(expLocs.complete, { attribute, boons, against });
  if (attribute && boons) return _loc(expLocs.noAgainst, { attribute, boons });
  if (attribute && against) return _loc(expLocs.noBoons, { attribute, against });
  return _loc(expLocs.minimal, { attribute });
}

/**
 * 
 * @param {string} listKey 
 * @param {string} entryKey 
 * @returns {Document|Setting}
 */
export async function inferDataFromKey(listKey, entryKey) {
  const settingKey = 'available' + capitalize(listKey, 1);
  const settings = game.settings.settings.has(`weirdwizard.${settingKey}`) ? game.settings.get('weirdwizard', settingKey) : null;
  const setting = settings?.[entryKey];
  const doc = await fromUuid(entryKey);
  const statusEffect = listKey === 'immunities' ? CONFIG.statusEffects.find(e => e.id === entryKey) : null;
  
  // Document
  if (doc) return {
    ...doc,
    key: entryKey,
    desc: await doc.toCard(),
    matchedAs: doc.documentName === 'JournalEntryPage' ? 'charOption' : 'document'
  };

  // Status Effect
  else if (statusEffect) return {
    ...statusEffect,
    key: entryKey,
    desc: statusEffect.description,
    matchedAs: 'statusEffect'
  };

  // Setting
  else if (setting) return {
    ... setting,
    key: entryKey,
    matchedAs: 'setting'
  };

  // Fallback
  else return {
    key: entryKey,
    name: entryKey,
    matchedAs: null
  };
}

/**
 * Compare two tokens or disposition values to check if they are allies or enemies.
 * @param {TokenDocument|integer} a Token or Disposition A
 * @param {TokenDocument|integer} b Token or Disposition B
 * @returns {string} 'allies'|'enemies'
 */
export function enemiesOrAllies(a, b) {
  const { FRIENDLY, HOSTILE } = CONST.TOKEN_DISPOSITIONS;

  // Ensure a and b are integers
  if (!Number.isInteger(a)) a = a.disposition;
  if (!Number.isInteger(b)) b = b.disposition;
  
  // Do the check and return
  if ((a === FRIENDLY && b === HOSTILE) || (a === HOSTILE && b === FRIENDLY)) return 'enemies';
  else return 'allies';
}

/**
  * Gets the default new key for a list entry
  * @param {object} list            A list object which the entry list should belong
  * @param {string} listKey         The entry list key to be used
  * @returns {string}
 */
export function defaultListEntryKey(list, listKey) {
  // Get a set of taken names
  const takenKeys = new Set();
  for (const entryKey in list) takenKeys.add(entryKey);
  
  // Determine base name listKey and localize it
  const baseKey = CONFIG.WW.DEFAULT_ENTRIES.NEW_LIST[listKey]?.key ?? 'entry';

  // Determine and return name
  let key = baseKey;

  if (listKey.includes('languages') && !Object.keys(list).length) key = 'common';
  else {
    let index = 1;
    while (takenKeys.has(key)) key = baseKey + (++index);
  }

  return key;
}

/**
  * Gets the default new name for a list entry
  * @param {object} list            A list object which the entry list should belong
  * @param {string} listKey         The entry list key to be used
  * @returns {string}
 */
export function defaultListEntryName(list, listKey) {
  // Get a set of taken names
  const takenNames = new Set();
  for (const entryKey in list) {
    if (list[entryKey]?.name) takenNames.add(list[entryKey].name);
  }
  
  // Determine base name listKey and localize it
  const baseNameKey = listKey ? CONFIG.WW.DEFAULT_ENTRIES.NEW_LIST[listKey]?.loc : null;
  
  const baseName = baseNameKey ? _loc(baseNameKey) : 'Entry';
  
  // Determine and return name
  let name = baseName;

  if (listKey.includes('languages') && !Object.keys(list).length) name = _loc('WW.ListEntry.Language.Common');
  else {
    let index = 1;
    while (takenNames.has(name)) name = `${baseName} (${++index})`;
  }

  return name;
}

/* -------------------------------------------- */
/*  Math Functions                              */
/* -------------------------------------------- */

export function sum(array) {
  let sum = array.reduce((partialSum, a) => partialSum + a, 0);
  return sum;
}

/**
 * Convert a fraction string to a number of up to X decimal digits.
 * @param {string} fraction 
 * @param {number} digits 
 * @returns {number|null}
 */
export function fractionToNumber(fraction, digits=4) {
  if (typeof fraction !== 'string') return null;
  if (!fraction.includes("/")) return parseInt(fraction);

  const [numerator, denominator] = fraction.split("/");
  const number = numerator / denominator;
  const factor = 10 ** digits;
  const trimmed = Math.trunc(number * factor) / factor;
  
  return Number.isFinite(trimmed) ? trimmed : null;
}

/**
 * Find the nearest fraction for a given number.
 * Returns 0 if fraction is too small.
 * @param {number} number
 * @param {number} maxDenominator
 * @returns {string|null} Fraction or null
 */
export function nearestFraction(number, maxDenominator=128) {
  let lowerNumerator = 1, lowerDenominator = 0;
  let upperNumerator = 0, upperDenominator = 1;

  // Return earlier
  if (!number) return null;
  if (number >= 1) return `${number}`;

  // Continued fractions
  while (true) {
    const whole = Math.floor(number);
    const nextNum = lowerNumerator * whole + upperNumerator;
    const nextDen = lowerDenominator * whole + upperDenominator;

    // Top if bigger than maximum denominator
    if (nextDen > maxDenominator) break;

    // Assign next numerators and denominators
    upperNumerator = lowerNumerator;
    upperDenominator = lowerDenominator;
    lowerNumerator = nextNum;
    lowerDenominator = nextDen;

    // Check remainder to see if it's still relevant
    const remainder = number - whole;
    if (remainder < 1e-7) break;
    number = 1 / remainder;
  }

  // Return null if too low
  return lowerNumerator === 0 ? null : `${lowerNumerator}/${lowerDenominator}`;
}

/* -------------------------------------------- */
/*  Getters                                     */
/* -------------------------------------------- */

export function getEffectBoons(attribute) {
  return attribute.boons.global ?? 0;
}

// ChatMessage.getSpeaker() but better!
// Mainly by preferring token names to avoid spoiling actor names.
export function getSpeaker({scene, actor, token, alias}={}) {
  const speaker = ChatMessage.getSpeaker({ scene, actor, token, alias });
  
  if (alias) {
    // We got a specific alias; prefer that over everything else.
    return speaker;
  }

  if (token) {
    // We got a token; prefer token.name > prototypeToken.name > getSpeaker().
    if (token.name) {
      speaker.alias = token.name;
    } else {
      if (token.actor?.prototypeToken?.name) {
        speaker.alias = token.actor.prototypeToken.name;
      }
    }
  } else if (actor) {
    // We got an actor; prefer token.name > prototypeToken.name > getSpeaker().
    if (actor.token?.name) {
      speaker.alias = actor.token.name;
    } else {
      if (actor.prototypeToken?.name) {
        speaker.alias = actor.prototypeToken.name;
      }
    }
  }

  return speaker;
}

export function getAlias({scene, actor, token, alias}={}) {
  return game.weirdwizard.utils.getSpeaker({ scene, actor, token, alias })?.alias;
}

/* Return a list of Folders */
export function getFolderList(compendium) {
  const folderList = {};
  
  const folders = compendium ? compendium.folders : game.folders;

  for (const folder of folders) {
    
    folderList[folder.id] = {
      value: folder.id,
      label: folder.name,
      group: _loc('Existing folders')
    }

  }

  return folderList;
}

/* -------------------------------------------- */
/*  Animations                                  */
/* -------------------------------------------- */

/* SLIDE UP */
export const slideUp = (target, duration = 500) => {
  target.style.transitionProperty = 'height, margin, padding';
  target.style.transitionDuration = duration + 'ms';
  target.style.boxSizing = 'border-box';
  target.style.height = target.offsetHeight + 'px';
  target.offsetHeight;
  target.style.overflow = 'hidden';
  target.style.height = 0;
  target.style.paddingTop = 0;
  target.style.paddingBottom = 0;
  target.style.marginTop = 0;
  target.style.marginBottom = 0;

  window.setTimeout(() => {
    target.style.display = 'none';
    target.style.removeProperty('height');
    target.style.removeProperty('padding-top');
    target.style.removeProperty('padding-bottom');
    target.style.removeProperty('margin-top');
    target.style.removeProperty('margin-bottom');
    target.style.removeProperty('overflow');
    target.style.removeProperty('transition-duration');
    target.style.removeProperty('transition-property');
  }, duration);
}

/* SLIDE DOWN */
export const slideDown = (target, duration = 500) => {
  target.style.removeProperty('display');
  let display = window.getComputedStyle(target).display;
  if (display === 'none') display = 'block';
  target.style.display = display;
  
  let height = target.offsetHeight;
  target.style.overflow = 'hidden';
  target.style.height = 0;
  target.style.paddingTop = 0;
  target.style.paddingBottom = 0;
  target.style.marginTop = 0;
  target.style.marginBottom = 0;
  target.offsetHeight;
  target.style.boxSizing = 'border-box';
  target.style.transitionProperty = "height, margin, padding";
  target.style.transitionDuration = duration + 'ms';
  target.style.height = height + 'px';
  target.style.removeProperty('padding-top');
  target.style.removeProperty('padding-bottom');
  target.style.removeProperty('margin-top');
  target.style.removeProperty('margin-bottom');

  window.setTimeout(() => {
    target.style.removeProperty('height');
    target.style.removeProperty('overflow');
    target.style.removeProperty('transition-duration');
    target.style.removeProperty('transition-property');
  }, duration);
}

/* TOGGLE */
export const slideToggle = (target, duration = 500) => {
  if (window.getComputedStyle(target).display === 'none') {
    return slideDown(target, duration);
  } else {
    return slideUp(target, duration);
  }
}

/* -------------------------------------------- */
/*  Misc                                        */
/* -------------------------------------------- */

export function handleWelcomeMessage(force = false) {
  if (!force && game.settings.get('weirdwizard', 'welcomeMessageShown')) {
    return;
  }

  if (!game.user.isGM) {
    return;
  }

  const intro = `<img style="background: none;" src="systems/weirdwizard/assets/decorations/sww-logo.png">`;
  const content = _loc('WW.System.Welcome', { intro: intro }) + _loc('WW.System.WelcomeFooter');
  ChatMessage.create({
    speaker: game.weirdwizard.utils.getSpeaker({ alias: game.system.title }),
    content: content,
    sound: CONFIG.sounds.notification
  })

  game.settings.set('weirdwizard', 'welcomeMessageShown', true);
}

/**
 * From DrawSteel system. Thanks!
 * A helper method for constructing an HTML button based on given parameters.
 * @param {object} config Options forwarded to the button
 * @param {string} config.label
 * @param {Record<string, string>} [config.dataset={}]
 * @param {string[]} [config.classes=[]]
 * @param {string} [config.icon=""]
 * @param {"button" | "submit"} [config.type="button"]
 * @param {boolean} [config.disabled=false]
 * @returns {HTMLButtonElement}
 */
export function constructHTMLButton({ label, dataset = {}, classes = [], icon = "", type = "button", disabled = false }) {
  const button = document.createElement("button");
  button.type = type;

  for (const [key, value] of Object.entries(dataset)) {
    button.dataset[key] = value;
  }
  button.classList.add(...classes);
  if (icon) icon = `<i class="${icon}"></i> `;
  if (disabled) button.disabled = true;
  button.innerHTML = `${icon}${label}`;

  return button;
}