# app

The DeTrim editor itself: plain HTML, CSS and JavaScript, loaded by the Electron shell (`../main.js`).
The same files run as the web version.

- `index.html`, `app.css`: the page and its styles.
- `core.js`: launcher, settings, plugins, plans. `editor.js`: the Video studio. `daw.js`: the Music studio.
- `gl.js`, `render.js`, `export.js`: GPU effects, the preview renderer and MP4/WebM export.
- `tutor.js`: Accademia guided lessons. `browse.js`: the mini browser. `account.js`: sign in, plans, Bottega. `update.js`: the update bar.
- `img/`: practice photos. `vendor/`: third-party libraries.
