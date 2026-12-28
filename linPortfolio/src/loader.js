// The loading screen's words and bar (index.html, .loader). The bar and the line under it
// say what is really being done (`at`, called from main.js and, through onProgress, from
// world.js as it builds); the line over it is only for fun.

// DRAFT (Henry to check)
const JOKES = [
  'Summoning minions',
  'Ctrl C and Ctrl V-ing',
  'Arguing with Stack Overflow',
  'Explaining the bug to a rubber duck',
  'Trying to exit Vim',
  'Blaming the cache',
  'Fixing one bug, adding two',
  'Telling everyone it works on my machine',
  'Renaming final_v2 to final_final',
  'Googling how to centre a div',
  'Handing out tiny hard hats',
  'Bribing the office cat',
  'Turning it off and on again',
  'Adding a semicolon, removing a semicolon',
  'Promising to write the tests later',
]
const JOKE_MS = 1600

export function createLoader(el) {
  if (!el) return { at() {}, stop() {} }
  const joke = el.querySelector('.loader-joke')
  const bar = el.querySelector('.loader-bar i')
  const n = el.querySelector('.loader-n')
  const what = el.querySelector('.loader-what')
  // the first is in the page already; the rest in a new order each visit
  const rest = JOKES.slice(1)
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[rest[i], rest[j]] = [rest[j], rest[i]]
  }
  const order = [...rest, JOKES[0]]
  let told = 0
  const jokes = setInterval(() => (joke.textContent = order[told++ % order.length]), JOKE_MS)

  let shown = 0
  let creep = 0
  const draw = (k) => {
    if (k < shown) return // it never goes back
    shown = k
    bar.style.transform = `scaleX(${k.toFixed(3)})`
    n.textContent = `${Math.floor(k * 100)}%`
  }
  return {
    // k: how much is done, 0..1. With `next`, a step of unknown length: the bar eases
    // towards that mark, never reaching it, until the next call
    at(k, words, next) {
      clearInterval(creep)
      what.textContent = words
      draw(k)
      if (next) creep = setInterval(() => draw(shown + (next - shown) * 0.04), 100)
    },
    stop() {
      clearInterval(creep)
      clearInterval(jokes)
    },
  }
}
