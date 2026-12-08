# app

The DeTrim editor itself: plain HTML, CSS and JavaScript, loaded by the Electron shell (`../main.js`).
The same files run as the web version.

- `index.html`, `app.css`: the page and its styles.
- `core.js`: launcher, settings, plugins, plans. `editor.js`: the Video studio. `daw.js`: the Music studio.
- `gl.js`, `render.js`, `export.js`: GPU effects, the preview renderer and MP4/WebM export.
- `tutor.js`: Accademia guided lessons. `browse.js`: the mini browser. `account.js`: sign in, plans, the Shop. `update.js`: the update bar.
- `three3d.js`: 3D scenes and imported models. `seg.js`: the person cutout. `sfx.js`: sound effects. `i18n.js`: translations.
- `fonts/`: bundled UI and text fonts. `fonts3d/`: fonts for 3D text.
- `img/`: practice photos. `vendor/`: third-party libraries.
