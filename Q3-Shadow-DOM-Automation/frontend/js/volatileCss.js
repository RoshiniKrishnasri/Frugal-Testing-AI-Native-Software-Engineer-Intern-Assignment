/**
 * Generates randomized, epoch-scoped dynamic CSS class names so standard CSS class
 * selectors break whenever components re-render or CSS epochs advance.
 */

let cssEpoch = 1;
const activeClassRegistry = new Map();

function randomToken(length = 6) {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

export function getCssEpoch() {
  return cssEpoch;
}

export function bumpCssEpoch() {
  cssEpoch += 1;
  return cssEpoch;
}

export function makeVolatileClassMap(componentName, roleKeys) {
  const map = {};
  for (const key of roleKeys) {
    map[key] = `dyn-${key}-e${cssEpoch}-${randomToken(6)}`;
  }
  activeClassRegistry.set(componentName, { epoch: cssEpoch, classes: { ...map } });
  return map;
}

export function getVolatileClassSnapshot() {
  const out = {};
  for (const [component, info] of activeClassRegistry.entries()) {
    out[component] = info;
  }
  return out;
}
