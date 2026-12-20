# One Listen

A song you can hear exactly once.

## The experiment

The first four Garage experiments revealed something that already existed. This one creates a condition that did not exist before: it installs scarcity.

The moment is not the music. It is the hesitation before pressing Play, when the visitor knows replay will not be available.

## How the one-shot works

- Web Audio generates a 35-second piece in the browser from a per-visitor seed, including a seven-second closing answer. Nothing is recorded or streamed.
- Only the lead feeds the extra four-second room and four alternating, progressively darker echoes.
- Two opening motifs lead into three independently selected, hand-scored phrases. Soft synthesized plucked strings answer the lead. Unlike the separate Lounge arrangement, the web piece has no drum track.
- `localStorage` records that the listen was spent, so reloading shows the spent state.
- The listen is not spent if the browser cannot start audio.
- `prefers-reduced-motion` is respected: the thread advances without the wave.

## Language

- The page is bilingual: 繁體中文 by default, English with `?lang=en`; `?lang=zh` forces Chinese. The Garage in the portfolio passes the visitor's language in.
- A small 繁中 / EN toggle sits at the top right and is remembered in `localStorage` (`oneListen.lang.v1`). A `?lang=` in the address still wins over the remembered choice.
- The page title, description, `<html lang>` and the footnote follow the language too.

## Passing it on

The spent state and the "that was the only time" card say you can give someone a listen of their own; a **把連結傳給別人 / Give someone a listen** button now does it:

- On a phone it hands the link to the OS share sheet (`navigator.share`).
- On a desktop it copies the page link to the clipboard and says so.
- If the clipboard is blocked it falls back to `execCommand("copy")`, and if that also fails it shows the link on screen to copy by hand.
- It only shares the address of the page — no listen, seed or state ever leaves the browser.

## Accessibility

- State changes (playing, that was the only time, the browser cannot play it) are announced through a polite live region; focus moves to the new content instead of being lost with the removed Play button.
- The footnote, kicker and dim lines were below 4.5:1 against the dark room (the footnote was 2.0:1); the three quiet tokens are now 4.6–6.8:1.
- `prefers-reduced-motion` also removes the canvas and text fades, not just the wave.

## Back to the portfolio

A small link at the top left returns to the Garage on paulstradecraft.com, in the language you are reading (`?lang=zh#garage` / `?lang=en#garage`). The favicon is an inline SVG (the warm thread) so the browser never asks for a missing `favicon.ico`.

## Limitation

The one-listen constraint is browser-local. Clearing site data resets it. It is not DRM, not secure scarcity, and not cross-device enforcement. Sharing the link gives someone a fresh listen on *their* browser; it does not reset yours.

## Boundary

Demo experiment. No real composition, artist, or recording is involved. No claim is made about attention, memory, willingness to pay, or demand. It tests a possibility, not a behaviour.

## Tests

```bash
npm install
npx playwright test
```

The tests start their own static server. One of them fast-forwards `performance.now` so the 28-second piece finishes in about a second; the others cover the language default and `?lang=`, the remembered toggle, the spent/locked state, the audio guard (a listen is not spent when Web Audio is unavailable) and handing the link on, including the manual fallback.
