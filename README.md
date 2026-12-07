# Penned — Handwriting Studio

Turns typed text (or AI-arranged JSON) into realistic handwritten pages on ruled register paper, with live preview and A4 PDF export.

Everything runs in the browser. There is no backend, no API keys and no build step.

## Run locally
Double-click `start.bat` (or `npm start`), then open http://localhost:5180.

## Deploy to Vercel
The site is the static `public/` folder. `vercel.json` already tells Vercel to serve it with no install and no build step.

- **CLI:** `npm i -g vercel`, then run `vercel` (preview) or `vercel --prod` in this folder.
- **Git:** push this folder to a GitHub repo, then use Vercel → Add New Project → import it. The defaults are correct.

`source-samples/` and `node_modules/` are excluded from deploys.

## Three ways to write
1. **Write tab:** plain text with light markup. Open the *Formatting guide* in the app for the syntax: `#` title, `##` section, `@ Name: … | Class: …`, `$` equation, `| table |`, lists, `x^2`, `H_{2}O`, `__underline__`, `~~scratched out~~`, `---` for a new page.
2. **JSON tab:** download `template.json`, copy the AI prompt, and paste your content after the prompt in any AI. Paste or load the JSON it returns, preview it, then export.
3. **Match my hand:** upload a photo of real handwriting. Penned measures its ink colour, slant and lighting, and shows every font beside it so you can pick the closest. For your exact hand, make a font from your own writing (for example with Calligraphr) and load the .ttf/.otf. It is saved in your browser.

## Realism controls (Style tab)
- **Letters:** no two copies of a letter are the same. Each one is rebuilt from the font's real outline with a small, smooth reshaping, plus its own size, rotation, width and pressure. Pen tip sets how fine or bold the ballpoint line is.
- **Words and mood:** each word has its own size, slant and lift, and the writing drifts slowly between neat and hurried as the page goes on.
- **Lines:** baseline wander, line slope, irregular word spacing, and margin drift.
- **Corrections:** pen scribbles, whitener (correction fluid with the old word faintly visible and the fix written on top), or both.
- **Ink:** ballpoint density varies within strokes, some passages run lighter, one side of a letter can carry more ink, and there are occasional blobs.
- **Paper:** mottled paper with fibres and specks. Printed rules vary in strength along their length. Writing from the back of the sheet shows through faintly. Ruled, margin, grid or plain, with an optional register header.
- **Light & camera:** Clean, Scanned or Phone photo. Phone photo adds a page curve, camera angle (keystone) and tilt, uneven off-centre light, a warm/cool colour cast, a cast shadow, grain and soft focus.
- **Rewrite by hand:** picks a new random seed. The preview and the PDF always use the same seed, so the PDF matches what you approved.

## Files
- `public/index.html`: the app UI.
- `public/js/engine.js`: layout, imperfections, ink and lighting renderer.
- `public/js/parse.js`: the markup and JSON parsers, plus the template and AI prompt.
- `public/js/analyze.js`: the handwriting-sample analyser.
- `public/js/app.js`: wires the UI together.
- `public/fonts/`: Literal for the UI, plus 14 open-licence (OFL) handwriting fonts.
- `public/vendor/jspdf.umd.min.js`: the PDF library.
