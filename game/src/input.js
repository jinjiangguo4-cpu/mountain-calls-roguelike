// input.js — keyboard only, one turn per press. Arrows/WASD move, 1-6 choose
// in an encounter, . rests, E eats, N deals a new seed, R retries this one.

const MOVES = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

/**
 * Wire keydown to game actions. `actions` supplies move/choose/rest/eat/
 * newSeed/retry; every handled key is preventDefault-ed so arrows never scroll.
 */
export function createInput(actions) {
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const move = MOVES[event.code];
    if (move) { actions.move(move[0], move[1]); event.preventDefault(); return; }
    if (/^Digit[1-6]$/.test(event.code)) {
      actions.choose(Number(event.code.slice(5)) - 1);
      event.preventDefault();
      return;
    }
    if (event.code === 'Period' || event.code === 'Space') { actions.rest(); event.preventDefault(); return; }
    if (event.code === 'KeyE') { actions.eat(); return; }
    if (event.code === 'KeyN') { actions.newSeed(); return; }
    if (event.code === 'KeyR') { actions.retry(); }
  });
}

/** The option ids in panel order, so Digit1..6 map to what the player reads. */
export function optionIdAt(world, index) {
  const options = world.encounterOptions();
  return options[index] ? options[index].id : null;
}
