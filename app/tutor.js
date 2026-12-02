/* DeTrim guided tutorials: courses of hands-on lessons that point at what to click, what to search and wait for you to do it */
(() => {
const DT = window.DT, st = DT.st, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const ed = () => DT.ed, P = () => ed() && ed().proj(), inEd = () => !!P() && !$('#ed').hidden;
const clips = () => P() ? P().tracks.flatMap(t => t.clips) : [], main = () => { const p = P(); if (!p) return []; const t = p.tracks.find(x => x.id === p.main); return t ? t.clips : []; };
const sel = () => ed() && ed().sel(), vsel = () => { const c = sel(); return c && (c.type === 'video' || c.type === 'image') ? c : null; }, media = () => P() ? P().media.map(m => ed().media().get(m.id)).filter(Boolean) : [];
const beats = () => P() ? P().markers.filter(m => m.k === 'beat').length : 0, vis = s => { const e = $(s); return !!(e && e.offsetParent !== null && !e.hidden); };
st.tut = st.tut || {};

/* practice media: four photos and a drum loop, so every lesson works without your own files */
async function practice() {
  if (!inEd()) return; const have = media().map(m => m.name);
  for (const n of ['city', 'canal', 'forest', 'night']) { if (have.includes('Practice ' + n + '.jpg')) continue; try { const b = await (await fetch('img/' + n + '.jpg')).blob(); await ed().addMedia(b, 'Practice ' + n + '.jpg', 'image'); } catch (e) {} }
  if (!have.includes('Practice beat.wav')) {
    const sr = 44100, len = 16, ctx = new OfflineAudioContext(2, sr * len, sr), per = .5;
    for (let t = 0; t < len; t += per) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + .18); g.gain.setValueAtTime(.9, t); g.gain.exponentialRampToValueAtTime(.001, t + .3); o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + .32);
      const h = ctx.createBufferSource(), nb = ctx.createBuffer(1, sr * .05, sr), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length); h.buffer = nb; const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000; const hg = ctx.createGain(); hg.gain.value = t >= 4 ? .35 : 0; h.connect(hp); hp.connect(hg); hg.connect(ctx.destination); h.start(t + per / 2); }
    const buf = await ctx.startRendering(); await ed().addMedia(DT.exp.wav(buf), 'Practice beat.wav', 'audio');
  }
  ed().setLib('media');
}
const ensureClips = async n => { if (main().length >= n) return; await practice(); const ids = media().filter(m => m.kind !== 'audio').map(m => m.id); for (let i = main().length; i < n && ids.length; i++) { const b = $(`.mcard[data-dragm="${ids[i % ids.length]}"] [data-addm]`); if (b) b.click(); await new Promise(r => setTimeout(r, 60)); } };
const ensureSong = async () => { if (clips().some(c => c.type === 'audio')) return; await practice(); const m = media().find(x => x.name === 'Practice beat.wav'); const b = m && $(`.mcard[data-dragm="${m.id}"] [data-addm]`); if (b) b.click(); };
const pick = n => async () => { await ensureClips(n); ed().deselect(); };
const fxOn = id => clips().some(c => c.fx.some(f => f.id === id));
const PRACTICE = {label:'Use practice clips', run:practice};
const len = c => Math.max(.01, (c.out - c.in) / (c.speed || 1));
const fire = i => { i.dispatchEvent(new Event('input', {bubbles:true})); i.dispatchEvent(new Event('change', {bubbles:true})); };
const setK = (q, v) => { const i = $(q); if (!i) return; i.value = v; fire(i); };
const setSel = (q, v) => { const i = $(q); if (!i) return; i.value = typeof v === 'number' ? i.options[Math.min(v, i.options.length - 1)].value : v; fire(i); };
const clickEl = q => { const e = $$(q).find(x => x.offsetParent !== null); if (e) e.click(); };
const ensureText = async () => { await ensureClips(1); if (!clips().some(c => c.type === 'text')) { ed().setLib('text'); await new Promise(r => setTimeout(r, 200)); const b = $('.vcard[data-vk=text]'); if (b) b.click(); await new Promise(r => setTimeout(r, 150)); } ed().deselect(); };

/* lessons. Each step: say (what to do), el (what to point at), done (checked twice a second) or next (a Next button), prep (runs first) */
const L = {
  first:{n:'Your first edit', min:3, steps:[
    {say:'Welcome to the Video studio. First you need clips. Click <b>Import media</b> and pick videos or photos from your PC, or use the practice clips.', el:'[data-act=import]', act:PRACTICE, done:() => media().filter(m => m.kind !== 'audio').length >= 2},
    {say:'Your files wait in the <b>Media</b> tab. Hover a clip and click <b>+</b> to put it on the timeline.', el:'.mcard', prep:() => ed().setLib('media'), done:() => main().length >= 1},
    {say:'Add two more clips the same way. They line up one after another on the <b>Main</b> track.', el:'.mcard [data-addm]', done:() => main().length >= 3},
    {say:'Press <kbd>Space</kbd> or click <b>Play</b> to watch it.', el:'#tPlay', done:() => ed().isPlaying()},
    {say:'When you are happy, <b>Export</b> saves a real MP4. Click it to see the options.', el:'#exportBtn', done:() => vis('#expbox')},
    {say:'Pick the resolution (4K is free), frame rate and quality here, then <b>Export</b>. You can close this for now: you just made your first edit.', el:'#expbox', next:true}]},
  cut:{n:'Cut, trim and undo', min:3, steps:[
    {say:'Click the first clip on the timeline to select it.', el:'#tracks .trk.main .clip', prep:pick(2), done:() => !!vsel()},
    {say:'Click the ruler above the clip, somewhere in its middle, to move the playhead there.', el:'.truler', done:() => ed().time() > .2},
    {say:'Press <kbd>S</kbd> or click <b>Split</b>. The clip is cut in two at the playhead.', el:'#bSplit', mark:() => main().length, done:m => main().length > m},
    {say:'Click the piece you do not want and press <kbd>Delete</kbd>. <kbd>Shift</kbd> + <kbd>Delete</kbd> also closes the gap.', el:'#tracks .trk.main', mark:() => main().length, done:m => main().length < m, auto:() => { const c = main()[main().length - 1]; if (c) { $(`#tracks [data-clip="${c.id}"]`).dispatchEvent(new PointerEvent('pointerdown', {bubbles:true, button:0})); document.dispatchEvent(new PointerEvent('pointerup', {bubbles:true})); clickEl('#bDel'); } }},
    {say:'Drag the left or right edge of any clip to trim it. Press <kbd>Q</kbd> or <kbd>W</kbd> to trim the start or end to the playhead and close the gap.', el:'#tracks .trk.main .clip', next:true},
    {say:'Made a mistake? <kbd>Ctrl</kbd> + <kbd>Z</kbd> undoes, <kbd>Ctrl</kbd> + <kbd>Y</kbd> redoes. Try undo now.', el:'#bUndo', mark:() => JSON.stringify(main().map(c => c.id + c.out)), done:m => JSON.stringify(main().map(c => c.id + c.out)) !== m}]},
  title:{n:'Add an animated title', min:3, steps:[
    {say:'Open the <b>Text</b> tab on the left.', el:'[data-ltab=text]', prep:() => ensureClips(1), done:() => ed().libTab() === 'text'},
    {say:'Click a style. <b>Impact</b> is the classic edit title. It lands at the playhead.', el:'.vcard[data-vk=text]', done:() => clips().some(c => c.type === 'text')},
    {say:'In the right panel, replace the words with your own.', el:'#insp [data-k="text.s"]', mark:() => (clips().find(c => c.type === 'text') || {text:{}}).text.s, done:m => { const c = clips().find(c => c.type === 'text'); return c && c.text.s !== m; }, auto:() => setK('#insp [data-k="text.s"]', 'My first title')},
    {say:'Under the text box pick an <b>In</b> animation like Pop or Typewriter, and an <b>Out</b> animation. Long titles wrap by themselves to stay inside the frame.', el:'#insp', next:true},
    {say:'Drag the title in the preview to move it. Keep it away from faces and out of the bottom fifth: TikTok puts its buttons there.', el:'#cv', next:true}]},
  beats:{n:'Cut on the beat', min:4, steps:[
    {say:'Add a song: import one, or this lesson adds a practice beat for you.', el:'[data-act=import]', prep:() => ensureSong(), done:() => clips().some(c => c.type === 'audio')},
    {say:'With nothing selected, the right panel shows <b>Detect beats</b>. Click it.', el:'[data-act=beats]', prep:() => { ed().deselect(); }, done:() => beats() > 0},
    {say:'Yellow beat markers sit on the ruler now. With <b>Snap</b> on, clip edges and the playhead stick to them.', el:'.truler', next:true},
    {say:'Add clips and drag their edges onto the markers, so every cut lands on a beat.', el:'#tracks .trk.main', prep:() => ensureClips(3), next:true},
    {say:'Shortcut: select a video clip, open <b>Speed</b> in the right panel and press <b>Ramp to the beat</b> for a velocity edit.', el:'#insp', next:true}]},
  auto:{n:'Auto edit in one click', min:2, steps:[
    {say:'You need clips and a song. Use your own, or the practice clips.', el:'[data-act=import]', act:PRACTICE, prep:() => practice(), done:() => media().length >= 3},
    {say:'Open the <b>AI</b> tab. The Auto edit card is at the top.', el:'[data-ltab=ai]', done:() => ed().libTab() === 'ai'},
    {say:'Pick a style, for example <b>Casual</b> or <b>Velocity</b>, and set the intensity slider.', el:'.autobox .chips', next:true},
    {say:'Type a short hook title if you want one, then click <b>Make it</b>.', el:'[data-act=autoedit]', done:() => main().some(c => c.auto)},
    {say:'Done. Press <kbd>Space</kbd> to watch. <b>Another version</b> picks other shots, <b>Check and fix</b> looks for problems. Everything stays editable.', el:'.autobox', next:true}]},
  search:{n:'Find any tool with Ctrl K', min:2, steps:[
    {say:'Click a clip on the timeline to select it.', el:'#tracks .trk.main .clip', prep:pick(1), done:() => !!vsel()},
    {say:'Press <kbd>Ctrl</kbd> + <kbd>K</kbd> or click the search bar at the top.', el:'#cmdBtn', done:() => vis('#pal')},
    {say:'Type <b>shake</b>.', el:'#palq', done:() => /shake/i.test(($('#palq') || {}).value || ''), auto:() => setK('#palq', 'shake')},
    {say:'Click <b>Camera shake</b> in the list (use the arrow keys and <kbd>Enter</kbd> if you like the keyboard). It is added to your clip.', el:'#pallist', done:() => fxOn('shake')},
    {say:'Its settings are in the right panel under <b>Effects</b>: strength, speed, and <b>Drive</b> to make it hit on beats or follow the bass.', el:'#insp', next:true}]},
  shake:{n:'Shakes that hit the beat', min:3, steps:[
    {say:'Click a video or photo clip on the <b>Main</b> track to select it.', el:'#tracks .trk.main .clip', prep:async () => { await ensureClips(2); await ensureSong(); ed().deselect(); }, done:() => !!vsel()},
    {say:'Open the <b>Effects</b> tab on the left.', el:'[data-ltab=effects]', done:() => ed().libTab() === 'effects'},
    {say:'In the search box type <b>shake</b>.', el:'#libq', done:() => /shake/i.test(($('#libq') || {}).value || ''), auto:() => setK('#libq', 'shake')},
    {say:'Click <b>Camera shake</b>.', el:'.vcard[data-vk=fx][data-vv=shake]', done:() => fxOn('shake')},
    {say:'In the right panel set <b>Drive</b> to <b>On beats</b>. Detect beats first if the ruler has no yellow markers.', el:'#insp', next:true},
    {say:'Pro move: drop effects on empty space above your clips to make an <b>effect layer</b>. It shakes everything under it, like an adjustment layer in After Effects.', el:'#tracks', next:true}]},
  trans:{n:'Smooth transitions', min:2, steps:[
    {say:'Select the second clip on the timeline.', el:'#tracks .trk.main .clip:nth-child(2)', prep:pick(2), done:() => { const c = vsel(); return c && main().indexOf(c) > 0; }},
    {say:'Open the <b>Transitions</b> tab.', el:'[data-ltab=trans]', done:() => ed().libTab() === 'trans'},
    {say:'Click <b>Crossfade</b>. The first clip keeps playing while this one comes in, so both blend across the cut.', el:'.vcard[data-vk=xt]', done:() => { const c = sel(); return c && c.tx && c.tx.type; }},
    {say:'See the small badge on the cut in the timeline? Click it any time to change the transition.', el:'#tracks .txb', next:true},
    {say:'Set its length in the right panel: 0.3 to 0.6 seconds for calm edits, 0.2 for punchy ones. Whip pans and zooms are great on drops.', el:'#insp', next:true}]},
  keys:{n:'Keyframes: a smooth zoom', min:4, steps:[
    {say:'Click a clip on the <b>Main</b> track to select it.', el:'#tracks .trk.main .clip', prep:pick(1), done:() => !!vsel()},
    {say:'Press <kbd>Home</kbd> to put the playhead at the start, then open the <b>Transform</b> or <b>Video</b> tab in the right panel.', el:'#insp .itabs', next:true},
    {say:'Click the diamond next to <b>Scale</b>. That is your first keyframe.', el:'[data-kf="scale"]', done:() => { const c = vsel(); return c && c.kf && c.kf.scale && c.kf.scale.length >= 1; }},
    {say:'Move the playhead later in the clip, then change Scale to 1.3. A second keyframe appears by itself.', el:'#insp', done:() => { const c = vsel(); return c && c.kf && c.kf.scale && c.kf.scale.length >= 2; }, auto:() => { const c = vsel(); ed().seek(c.start + Math.min(1.5, len(c) * .8)); setTimeout(() => setK('#insp [data-k=scale]', 1.3), 150); }},
    {say:'Open the <b>Graph Editor</b> to shape the motion.', el:'#bGraph', done:() => vis('#ge')},
    {say:'Select the keys and press <kbd>F9</kbd> for Easy Ease, or drag the handles. Steeper curve, faster move. Close it with the same button.', el:'#ge', next:true}]},
  color:{n:'Color like a pro', min:3, steps:[
    {say:'Click a clip on the <b>Main</b> track to select it.', el:'#tracks .trk.main .clip', prep:pick(2), done:() => !!vsel()},
    {say:'Open the <b>Filters</b> tab on the left.', el:'[data-ltab=looks]', done:() => ed().libTab() === 'looks'},
    {say:'Click any look you like, for example <b>Teal and orange</b> further down. It grades the selected clip.', el:'.vcard[data-vk=look]', done:() => { const c = vsel(); return c && c.look && c.look !== 'none'; }},
    {say:'In the right panel open <b>Color</b>. Lower the look strength to about 40 percent, then nudge contrast and saturation. Subtle looks more expensive.', el:'#insp', next:true},
    {say:'Different clips look different? Select one and press <b>Shot match</b> in Color: it matches it to the clip before.', el:'#insp', next:true}]},
  /* ----- 1.1 lessons ----- */
  trim:{n:'Trim a clip', min:2, steps:[
    {say:'Click the first clip on the <b>Main</b> track.', el:'#tracks .trk.main .clip', prep:pick(2), done:() => !!vsel()},
    {say:'Drag the <b>right edge</b> of the clip to the left to make it shorter.', el:'#tracks .clip.sel', mark:() => { const c = vsel(); return c ? len(c) : 0; }, done:m => { const c = vsel(); return c && len(c) < m - .05; }, auto:() => { const c = vsel(); c.out = c.in + (c.out - c.in) * .7; ed().commit(); }},
    {say:'Trimming never deletes your footage: drag the edge back out any time to get it again.', el:'#tracks .clip.sel', next:true}]},
  move:{n:'Move clips and snap', min:2, steps:[
    {say:'Click a clip on the <b>Main</b> track.', el:'#tracks .trk.main .clip', prep:pick(2), done:() => !!vsel()},
    {say:'Turn on <b>Snap</b> so clips click into place next to each other and to markers.', el:'#bSnap', done:() => $('#bSnap').getAttribute('aria-pressed') === 'true', auto:() => { if ($('#bSnap').getAttribute('aria-pressed') !== 'true') $('#bSnap').click(); }},
    {say:'Drag the clip along the timeline or up onto another track.', el:'#tracks .clip.sel', mark:() => { const c = vsel(); return c ? c.start + ':' + c.id : ''; }, done:m => { const c = sel(); return c && (c.start + ':' + c.id) !== m; }, auto:() => { const c = vsel(); c.start = Math.round((c.start + .5) * 100) / 100; ed().commit(); }},
    {say:'Hold <kbd>Shift</kbd> and click to select several clips and move them together.', el:'#tracks', next:true}]},
  dupdel:{n:'Duplicate and delete', min:1, steps:[
    {say:'Select a clip on the <b>Main</b> track.', el:'#tracks .trk.main .clip', prep:pick(1), done:() => !!vsel()},
    {say:'Click <b>Duplicate</b> or press <kbd>Ctrl</kbd> + <kbd>D</kbd>.', el:'#bDup', mark:() => clips().length, done:m => clips().length > m},
    {say:'Now click <b>Delete</b> or press <kbd>Delete</kbd> to remove the copy.', el:'#bDel', mark:() => clips().length, done:m => clips().length < m},
    {say:'<kbd>Shift</kbd> + <kbd>Delete</kbd> is a ripple delete: it closes the gap too.', el:'#bRipple', next:true}]},
  undo:{n:'Undo anything', min:1, steps:[
    {say:'Select a clip.', el:'#tracks .trk.main .clip', prep:pick(1), done:() => !!vsel()},
    {say:'Click <b>Delete</b> to remove it. Do not worry.', el:'#bDel', mark:() => clips().length, done:m => clips().length < m},
    {say:'Click <b>Undo</b> or press <kbd>Ctrl</kbd> + <kbd>Z</kbd>. It is back.', el:'#bUndo', mark:() => clips().length, done:m => clips().length > m},
    {say:'Redo is <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd>. DeTrim also saves your project by itself.', el:'#bRedo', next:true}]},
  speed:{n:'Speed up and slow down', min:2, steps:[
    {say:'Click the song on the timeline (the audio clip).', el:'#tracks .clip.audio', prep:async () => { await ensureSong(); ed().deselect(); }, done:() => { const c = sel(); return c && c.type === 'audio'; }},
    {say:'Open the <b>Speed</b> tab in the right panel.', el:'#insp [data-itab=speed]', done:() => ed().itab() === 'speed'},
    {say:'Set <b>Speed</b> to 2. The beat plays twice as fast and the clip gets shorter.', el:'#insp [data-k=speed]', done:() => { const c = sel(); return c && c.speed >= 1.5; }, auto:() => setK('#insp [data-k=speed]', 2)},
    {say:'Video clips work the same way: under 1 is slow motion. Speed curves make velocity edits.', el:'#insp', next:true}]},
  crop:{n:'Crop and round corners', min:2, steps:[
    {say:'Select a photo or video clip.', el:'#tracks .trk.main .clip', prep:pick(1), done:() => !!vsel()},
    {say:'Open the <b>Photo</b> or <b>Video</b> tab in the right panel.', el:'#insp [data-itab=main]', done:() => ed().itab() === 'main'},
    {say:'Under <b>Crop</b>, raise <b>Left</b> to cut off the left side.', el:'#insp [data-k="crop.l"]', done:() => { const c = vsel(); return c && c.crop && c.crop.l > .01; }, auto:() => setK('#insp [data-k="crop.l"]', .12)},
    {say:'Set <b>Corner radius</b> for rounded corners, great for picture-in-picture.', el:'#insp [data-k=radius]', done:() => { const c = vsel(); return c && c.radius > 0; }, auto:() => setK('#insp [data-k=radius]', 60)}]},
  markers:{n:'Markers', min:1, steps:[
    {say:'Click <b>Marker</b> or press <kbd>M</kbd> to drop a marker at the playhead.', el:'#bMark', prep:async () => { await ensureClips(1); ed().seek(.77); }, mark:() => JSON.stringify(P().markers), done:m => JSON.stringify(P().markers) !== m},
    {say:'Markers show in the ruler. With Snap on, clips and the playhead stick to them. Mark the drop of your song while it plays.', el:'#truler', next:true}]},
  tracks:{n:'Tracks: add, hide and lock', min:2, steps:[
    {say:'Click <b>Track</b> to add a new track.', el:'#bAddTrack', prep:() => ensureClips(1), mark:() => P().tracks.length, done:m => P().tracks.length > m},
    {say:'Click the <b>eye</b> on a track to hide it while you work.', el:'#tlheads [data-thide]', click:'[data-thide]', done:() => P().tracks.some(t => t.hide), auto:() => clickEl('#tlheads [data-thide]')},
    {say:'Click it again to show the track, and use the <b>lock</b> so you cannot move its clips by mistake.', el:'#tlheads [data-tlock]', done:() => !P().tracks.some(t => t.hide), auto:() => { const t = P().tracks.find(x => x.hide); if (t) clickEl(`#tlheads [data-thide="${t.id}"]`); }}]},
  textstyle:{n:'Add a text style', min:1, steps:[
    {say:'Open the <b>Text</b> tab on the left.', el:'[data-ltab=text]', prep:() => ensureClips(1), done:() => ed().libTab() === 'text'},
    {say:'Click a style you like. It lands on a new track above your clips.', el:'.vcard[data-vk=text]', mark:() => clips().filter(c => c.type === 'text').length, done:m => clips().filter(c => c.type === 'text').length > m},
    {say:'Drag the box on the preview to move it, and the corners to resize it.', el:'#cv', next:true}]},
  textedit:{n:'Your words, font and color', min:2, steps:[
    {say:'Click your text clip on the timeline.', el:'#tracks .clip.text', prep:ensureText, done:() => { const c = sel(); return c && c.type === 'text'; }},
    {say:'Open the <b>Text</b> tab in the right panel.', el:'#insp [data-itab=text]', done:() => ed().itab() === 'text'},
    {say:'Type your own words in the box.', el:'#insp [data-k="text.s"]', mark:() => { const c = sel(); return c && c.text ? c.text.s : ''; }, done:m => { const c = sel(); return c && c.text && c.text.s !== m; }, auto:() => setK('#insp [data-k="text.s"]', 'Made with DeTrim')},
    {say:'Pick a <b>font</b> and a <b>color</b> below. Outline and glow make text readable on busy shots.', el:'#insp [data-k="text.font"]', next:true}]},
  textanim:{n:'Animate a title', min:2, steps:[
    {say:'Click your text clip on the timeline.', el:'#tracks .clip.text', prep:ensureText, done:() => { const c = sel(); return c && c.type === 'text'; }},
    {say:'Open the <b>Text</b> tab in the right panel.', el:'#insp [data-itab=text]', done:() => ed().itab() === 'text'},
    {say:'Pick an <b>In</b> animation, like Typewriter or Pop.', el:'#insp [data-k="text.anim"]', done:() => { const c = sel(); return c && c.text && c.text.anim && c.text.anim !== 'none'; }, auto:() => setSel('#insp [data-k="text.anim"]', 1)},
    {say:'Press <kbd>Space</kbd> to watch. Add an <b>Out</b> animation so it leaves with style too.', el:'#insp [data-k="text.animOut"]', next:true}]},
  lowthird:{n:'A lower third', min:2, steps:[
    {say:'Open the <b>Shapes</b> tab on the left.', el:'[data-ltab=shapes]', prep:() => ensureClips(1), done:() => ed().libTab() === 'shapes'},
    {say:'Click a box or a bar shape.', el:'.vcard[data-vk=shape]', mark:() => clips().filter(c => c.type === 'shape').length, done:m => clips().filter(c => c.type === 'shape').length > m},
    {say:'Drag it to the bottom left of the frame, then add a text style on the track above it. That is a lower third for names and places.', el:'#cv', next:true}]},
  textmatte:{n:'Video inside your title', min:3, steps:[
    {say:'You need a photo or video under a title. The lesson adds both if they are missing. Click the photo clip.', el:'#tracks .trk.main .clip', prep:async () => { await ensureClips(1); await ensureText(); ed().deselect(); }, done:() => !!vsel()},
    {say:'Open the <b>Photo</b> or <b>Video</b> tab.', el:'#insp [data-itab=main]', done:() => ed().itab() === 'main'},
    {say:'Under <b>Pro compositing</b>, set <b>Track matte</b> to <b>Shape of the layer above</b>.', el:'#insp [data-k=matte]', done:() => { const c = vsel(); return c && c.matte === 'alpha'; }, auto:() => setSel('#insp [data-k=matte]', 'alpha')},
    {say:'Your clip now plays only inside the letters. Use a bold, big font for the best look.', el:'#cv', next:true}]},
  drive:{n:'Effects that hit on the beat', min:3, steps:[
    {say:'Select a clip. The lesson adds the practice beat and its beat markers.', el:'#tracks .trk.main .clip', prep:async () => { await ensureClips(1); await ensureSong(); if (!beats() && $('[data-act=beats]')) $('[data-act=beats]').click(); ed().deselect(); }, done:() => !!vsel()},
    {say:'In the <b>Effects</b> tab, click <b>Zoom pulse</b>.', el:'.vcard[data-vk=fx][data-vv=zoompulse]', prep:() => { ed().setLib('effects'); }, done:() => fxOn('zoompulse')},
    {say:'In the right panel, set <b>Animate</b> to <b>On beats</b>. Now it punches on every beat.', el:'#insp [data-fk=drive]', done:() => { const c = vsel(); const f = c && c.fx.find(x => x.id === 'zoompulse'); return f && +f.p.drive === 1; }, auto:() => setSel('#insp [data-fk=drive]', '1')},
    {say:'Press <kbd>Space</kbd>. Any effect with Animate can follow the beat: flashes, shakes, RGB.', el:'#insp', next:true}]},
  stack:{n:'Stack effects', min:2, steps:[
    {say:'Select a clip.', el:'#tracks .trk.main .clip', prep:pick(1), done:() => !!vsel()},
    {say:'In the <b>Effects</b> tab click <b>Glow</b>.', el:'.vcard[data-vk=fx][data-vv=glow]', prep:() => ed().setLib('effects'), mark:() => { const c = vsel(); return c ? c.fx.length : 0; }, done:m => { const c = vsel(); return c && c.fx.length > m; }},
    {say:'Now click <b>Vignette</b> to add a second one.', el:'.vcard[data-vk=fx][data-vv=vignette]', mark:() => { const c = vsel(); return c ? c.fx.length : 0; }, done:m => { const c = vsel(); return c && c.fx.length > m; }},
    {say:'Effects run from top to bottom in the right panel. Untick one to compare before and after.', el:'#insp', next:true}]},
  fxlayer:{n:'Effect layers', min:2, steps:[
    {say:'Open the <b>Effects</b> tab.', el:'[data-ltab=effects]', prep:() => ensureClips(2), done:() => ed().libTab() === 'effects'},
    {say:'Click <b>Effect layer</b>. It is a clip that changes everything below it.', el:'[data-act=fxlayer]', mark:() => clips().filter(c => c.type === 'effect').length, done:m => clips().filter(c => c.type === 'effect').length > m},
    {say:'Drop effects onto the layer and stretch it over many clips: one grade or shake for the whole edit.', el:'#tracks', next:true}]},
  masks:{n:'Masks', min:2, steps:[
    {say:'Select a clip.', el:'#tracks .trk.main .clip', prep:pick(1), done:() => !!vsel()},
    {say:'Open the <b>Photo</b> or <b>Video</b> tab.', el:'#insp [data-itab=main]', done:() => ed().itab() === 'main'},
    {say:'Under <b>Mask</b>, pick <b>Ellipse</b>.', el:'#insp [data-k="mask.type"]', done:() => { const c = vsel(); return c && c.mask && +c.mask.type === 2; }, auto:() => setSel('#insp [data-k="mask.type"]', '2')},
    {say:'Move it with Center X and Y, soften it with Feather. On an effect layer a mask limits the effect to that area.', el:'#insp', next:true}]},
  presets:{n:'Presets', min:1, steps:[
    {say:'Select a clip.', el:'#tracks .trk.main .clip', prep:pick(1), done:() => !!vsel()},
    {say:'In the <b>Effects</b> tab, click the <b>Presets</b> chip.', el:'[data-chip=Presets]', prep:() => ed().setLib('effects'), done:() => !!$('.vcard[data-vk=preset]')},
    {say:'Click a preset. It adds a whole stack of tuned effects at once.', el:'.vcard[data-vk=preset]', mark:() => { const c = vsel(); return c ? c.fx.length : 0; }, done:m => { const c = vsel(); return c && c.fx.length > m; }}]},
  xtwhip:{n:'Whip pan between clips', min:2, steps:[
    {say:'Select the <b>second</b> clip on the Main track.', el:'#tracks .trk.main .clip:nth-child(2)', prep:pick(2), done:() => { const c = vsel(); return c && main().indexOf(c) > 0; }},
    {say:'Open the <b>Transitions</b> tab.', el:'[data-ltab=trans]', done:() => ed().libTab() === 'trans'},
    {say:'Click <b>Whip pan left</b>. The first clip flies out while this one flies in.', el:'.vcard[data-vk=xt][data-vv=whipxL]', done:() => { const c = sel(); return c && c.tx && c.tx.type === 'whipxL'; }},
    {say:'Whips look best short: 0.2 to 0.3 seconds, right on a beat.', el:'#insp', next:true}]},
  xtbadge:{n:'Change a transition', min:2, steps:[
    {say:'See the badge sitting on the cut? Click it.', el:'#tracks .txb', prep:async () => { await ensureClips(2); const b = main().find((c, i) => i > 0); if (b && !b.tx) { ed().useCard('xt', 'cross', 'in', b); } ed().deselect(); }, done:() => { const c = sel(); return c && c.tx && ed().itab() === 'anim'; }, auto:() => { const b = $('#tracks .txb'); if (b) b.dispatchEvent(new PointerEvent('pointerdown', {bubbles:true})); }},
    {say:'Set <b>Type</b> to <b>Dip to black</b>.', el:'#insp [data-k="tx.type"]', done:() => { const c = sel(); return c && c.tx && c.tx.type === 'dipblack'; }, auto:() => setSel('#insp [data-k="tx.type"]', 'dipblack')},
    {say:'Set <b>Length</b> to 1 second for a slow, calm change.', el:'#insp [data-k="tx.d"]', done:() => { const c = sel(); return c && c.tx && c.tx.d >= .9; }, auto:() => setK('#insp [data-k="tx.d"]', 1)}]},
  introanim:{n:'Intro and outro animations', min:2, steps:[
    {say:'Select a clip.', el:'#tracks .trk.main .clip', prep:pick(1), done:() => !!vsel()},
    {say:'Open the <b>Transitions</b> tab and scroll to <b>Intro and outro animations</b>.', el:'[data-ltab=trans]', done:() => ed().libTab() === 'trans'},
    {say:'Click one, like <b>Pop</b> or <b>Zoom in</b>. It animates only this clip as it starts.', el:'.vcard[data-vk=tr]', done:() => { const c = vsel(); return c && c.tin && c.tin.type !== 'none'; }},
    {say:'Right-click a card to use it at the end of the clip instead.', el:'.vcard[data-vk=tr]', next:true}]},
  xtdrop:{n:'Drop transitions on cuts', min:1, steps:[
    {say:'Open the <b>Transitions</b> tab.', el:'[data-ltab=trans]', prep:() => ensureClips(3), done:() => ed().libTab() === 'trans'},
    {say:'Drag a card like <b>Push left</b> and drop it on the cut between two clips.', el:'.vcard[data-vk=xt][data-vv=pushL]', mark:() => main().filter(c => c.tx).length, done:m => main().filter(c => c.tx).length > m, auto:() => { const b = main().filter((c, i) => i > 0 && !c.tx)[0]; if (b) ed().useCard('xt', 'pushL', 'in', b); }},
    {say:'Select several clips with <kbd>Shift</kbd> and click a card to give every cut the same transition.', el:'#tracks', next:true}]},
  kfpos:{n:'Move across the frame', min:3, steps:[
    {say:'Select a clip and press <kbd>Home</kbd> to go to the start.', el:'#tracks .trk.main .clip', prep:async () => { await pick(1)(); ed().seek(0); }, done:() => !!vsel()},
    {say:'In the <b>Photo</b> tab, click the diamond next to <b>Position X</b>.', el:'#insp [data-kf="x"]', prep:() => { if (vsel() && ed().itab() !== 'main') clickEl('#insp [data-itab=main]'); }, done:() => { const c = vsel(); return c && c.kf.x && c.kf.x.length >= 1; }},
    {say:'Click the ruler at about 2 seconds to move the playhead.', el:'#truler', mark:() => ed().time(), done:m => ed().time() > m + .5, auto:() => ed().seek(2)},
    {say:'Set <b>Position X</b> to 400. A second keyframe appears and the clip slides.', el:'#insp [data-k=x]', done:() => { const c = vsel(); return c && c.kf.x && c.kf.x.length >= 2; }, auto:() => setK('#insp [data-k=x]', 400)}]},
  easing:{n:'Easy ease and the Graph Editor', min:3, steps:[
    {say:'Select the clip with keyframes (the lesson adds a slide if needed).', el:'#tracks .trk.main .clip', prep:async () => { await ensureClips(1); const c = main()[0]; if (c && (!c.kf.x || c.kf.x.length < 2)) { c.kf.x = [{t:0, v:-300}, {t:Math.min(2, len(c)), v:300}]; ed().commit(); } ed().deselect(); }, done:() => !!vsel()},
    {say:'Click <b>Graph Editor</b>.', el:'#bGraph', done:() => vis('#ge')},
    {say:'Pick an ease like <b>Ease in out</b>, or press <kbd>F9</kbd> for Easy ease. The curve shows how speed changes.', el:'#gePreset', next:true},
    {say:'Click <b>Graph Editor</b> again to close it.', el:'#bGraph', done:() => !vis('#ge')}]},
  ramp:{n:'Speed curves', min:2, steps:[
    {say:'Click the song (audio clip). Speed curves work on video too.', el:'#tracks .clip.audio', prep:async () => { await ensureSong(); ed().deselect(); }, done:() => { const c = sel(); return c && c.type === 'audio'; }},
    {say:'Open the <b>Speed</b> tab.', el:'#insp [data-itab=speed]', done:() => ed().itab() === 'speed'},
    {say:'Click a speed curve like <b>Montage</b>.', el:'#insp [data-curve=montage]', done:() => { const c = sel(); return c && c.curve; }},
    {say:'Drag the points on the graph: up is faster, down is slower. The clip keeps its length.', el:'#insp', next:true}]},
  wiggle:{n:'Wiggle without keyframes', min:2, steps:[
    {say:'Select a clip.', el:'#tracks .trk.main .clip', prep:pick(1), done:() => !!vsel()},
    {say:'Open the <b>Animation</b> tab.', el:'#insp [data-itab=anim]', done:() => ed().itab() === 'anim'},
    {say:'Under <b>Expressions</b>, set <b>Position X</b> to <b>Wiggle</b>.', el:'#insp [data-ex="x"]', done:() => { const c = vsel(); return c && c.ex && c.ex.x && c.ex.x.t === 'wiggle'; }, auto:() => setSel('#insp [data-ex="x"]', 'wiggle')},
    {say:'Press <kbd>Space</kbd>: a natural handheld drift with no keyframes. Raise Amount for more.', el:'#insp', next:true}]},
  mblur:{n:'Motion blur', min:2, steps:[
    {say:'Select the clip with a slide (the lesson adds one).', el:'#tracks .trk.main .clip', prep:async () => { await ensureClips(1); const c = main()[0]; if (c && (!c.kf.x || c.kf.x.length < 2)) { c.kf.x = [{t:0, v:-600}, {t:Math.min(.8, len(c)), v:600}]; ed().commit(); } ed().deselect(); }, done:() => !!vsel()},
    {say:'Open the <b>Photo</b> or <b>Video</b> tab.', el:'#insp [data-itab=main]', done:() => ed().itab() === 'main'},
    {say:'Under <b>Pro compositing</b>, turn <b>Motion blur</b> on.', el:'#insp [data-k="mb.on"]', done:() => { const c = vsel(); return c && c.mb && +c.mb.on; }, auto:() => setSel('#insp [data-k="mb.on"]', '1')},
    {say:'Fast moves now smear like a real camera. A bigger Shutter angle means a longer smear.', el:'#cv', next:true}]},
  basicfix:{n:'Fix light and color', min:2, steps:[
    {say:'Select a clip.', el:'#tracks .trk.main .clip', prep:pick(1), done:() => !!vsel()},
    {say:'Open the <b>Color</b> tab in the right panel.', el:'#insp [data-itab=color]', done:() => ed().itab() === 'color'},
    {say:'Raise <b>Brightness</b> a little.', el:'#insp [data-k="color.brightness"]', mark:() => { const c = vsel(); return c && c.color ? +(c.color.brightness ?? 100) : 100; }, done:m => { const c = vsel(); return c && c.color && +c.color.brightness > m; }, auto:() => { const c = vsel(); setK('#insp [data-k="color.brightness"]', (c.color && +c.color.brightness || 100) + 10); }},
    {say:'Then <b>Contrast</b> for punch and <b>Saturation</b> for richer colors. Small steps look the most natural.', el:'#insp [data-k="color.contrast"]', next:true}]},
  filterstr:{n:'Filter strength', min:1, steps:[
    {say:'Select a clip.', el:'#tracks .trk.main .clip', prep:pick(1), done:() => !!vsel()},
    {say:'In the <b>Filters</b> tab click any filter.', el:'.vcard[data-vk=look]', prep:() => ed().setLib('looks'), done:() => { const c = vsel(); return c && c.look && c.look !== 'none'; }},
    {say:'In the <b>Color</b> tab, lower <b>Filter strength</b> so it is subtle.', el:'#insp [data-k=lookAmt]', prep:() => { if (ed().itab() !== 'color') clickEl('#insp [data-itab=color]'); }, done:() => { const c = vsel(); return c && c.lookAmt < .95; }, auto:() => setK('#insp [data-k=lookAmt]', .6)}]},
  selcolor:{n:'Change one color', min:2, steps:[
    {say:'Select a clip.', el:'#tracks .trk.main .clip', prep:pick(1), done:() => !!vsel()},
    {say:'In <b>Effects</b>, search <b>selective</b> and click <b>Selective color</b>.', el:'.vcard[data-vk=fx][data-vv=selcolor]', prep:() => { ed().setLib('effects'); }, done:() => fxOn('selcolor')},
    {say:'Set <b>Pick hue</b> to the color to change (120 is green, 210 blue), then <b>Shift by</b> to turn it into another color.', el:'#insp', next:true}]},
  lightfx:{n:'Light leaks and flashes', min:2, steps:[
    {say:'Select a clip.', el:'#tracks .trk.main .clip', prep:pick(1), done:() => !!vsel()},
    {say:'In <b>Effects</b>, click <b>Light leak</b> for warm film light.', el:'.vcard[data-vk=fx][data-vv=lightleak]', prep:() => ed().setLib('effects'), done:() => fxOn('lightleak')},
    {say:'Add <b>Flash</b> and set Animate to On beats for flashes on the drop.', el:'.vcard[data-vk=fx][data-vv=flash]', done:() => fxOn('flash')}]},
  volfade:{n:'Volume and fades', min:2, steps:[
    {say:'Click the song on the timeline.', el:'#tracks .clip.audio', prep:async () => { await ensureSong(); ed().deselect(); }, done:() => { const c = sel(); return c && c.type === 'audio'; }},
    {say:'In the <b>Audio</b> tab, set <b>Fade in</b> to 1 second.', el:'#insp [data-k=afi]', prep:() => { if (ed().itab() !== 'audio') clickEl('#insp [data-itab=audio]'); }, done:() => { const c = sel(); return c && c.afi > .5; }, auto:() => setK('#insp [data-k=afi]', 1)},
    {say:'Set <b>Fade out</b> too, and lower <b>Volume</b> when a voice needs to be heard.', el:'#insp [data-k=afo]', done:() => { const c = sel(); return c && c.afo > .5; }, auto:() => setK('#insp [data-k=afo]', 1.5)}]},
  mute:{n:'Mute and lock tracks', min:1, steps:[
    {say:'Each track has a speaker button. Click it on the song track to mute it.', el:'#tlheads [data-tmute]', prep:() => ensureSong(), done:() => P().tracks.some(t => t.mute), auto:() => clickEl('#tlheads [data-tmute]')},
    {say:'Click it again to hear it. Muting keeps the clip; it just goes silent in the preview and the export.', el:'#tlheads [data-tmute]', done:() => !P().tracks.some(t => t.mute), auto:() => { const t = P().tracks.find(x => x.mute); if (t) clickEl(`#tlheads [data-tmute="${t.id}"]`); }}]},
  loud:{n:'Loud and clear', min:1, steps:[
    {say:'Open the <b>Audio</b> tab on the left.', el:'[data-ltab=audio]', prep:() => ensureSong(), done:() => ed().libTab() === 'audio'},
    {say:'Click <b>Detect beats</b> on your song: markers appear on every beat.', el:'[data-act=beats]', mark:() => beats(), done:m => beats() > m || beats() > 0},
    {say:'At export, keep <b>Loudness</b> on −14 LUFS. DeTrim levels the whole mix so it is never too quiet or distorted.', el:'#exportBtn', next:true}]},
  autostyle:{n:'Another version', min:2, steps:[
    {say:'Open the <b>AI</b> tab.', el:'[data-ltab=ai]', prep:() => practice(), done:() => ed().libTab() === 'ai'},
    {say:'Click <b>Make it</b> for a first edit.', el:'[data-act=autoedit]', done:() => main().some(c => c.auto)},
    {say:'Click <b>Another version</b>: same style, different shots and cuts.', el:'[data-act=autoagain]', click:'[data-act=autoagain]'},
    {say:'Try other styles and intensities. Undo brings back the last version.', el:'.autobox', next:true}]},
  check:{n:'Check and fix', min:1, steps:[
    {say:'Open the <b>AI</b> tab.', el:'[data-ltab=ai]', prep:() => ensureClips(2), done:() => ed().libTab() === 'ai'},
    {say:'Click <b>Check and fix</b>. It looks for blown highlights, dark shots, repeated shots and off-beat cuts.', el:'[data-act=autopolish]', click:'[data-act=autopolish]'},
    {say:'Read the list in the AI tab. Fixes are normal edits, so you can undo any of them.', el:'.autobox', next:true}]},
  safezone:{n:'Safe zones for TikTok', min:1, steps:[
    {say:'Click the <b>safe zone</b> button under the preview.', el:'#tSafe', prep:() => ensureClips(1), done:() => vis('#safezone')},
    {say:'Keep titles out of the shaded parts: the app buttons and captions cover them.', el:'#canbox', next:true},
    {say:'Click it again to hide the guides.', el:'#tSafe', done:() => !vis('#safezone')}]},
  still:{n:'Save a still frame', min:1, steps:[
    {say:'Put the playhead on your best frame, then click <b>Export</b>.', el:'#exportBtn', prep:() => ensureClips(1), done:() => vis('#expbox')},
    {say:'Click <b>Save frame</b> for a PNG at the size you picked, great for thumbnails.', el:'#exPng', click:'#exPng'}]},
  projfile:{n:'Back up your project', min:1, steps:[
    {say:'Click <b>Project file</b> at the top.', el:'#saveJson', prep:() => ensureClips(1), click:'#saveJson'},
    {say:'Keep the file with your media. Open it on another computer from the launcher with <b>Open project file</b>.', el:'#saveJson', next:true}]},
  export:{n:'Export for TikTok, Reels and YouTube', min:2, steps:[
    {say:'Pick the canvas: 9:16 for TikTok and Reels, 16:9 for YouTube.', el:'#aspect', prep:() => ensureClips(1), next:true},
    {say:'Click <b>Export</b>.', el:'#exportBtn', done:() => vis('#expbox')},
    {say:'TikTok and Reels: MP4 H.264, 1080p, 30 or 60 fps, High quality. YouTube: 4K at 60 fps looks best. Keep Loudness on −14 LUFS so your sound never clips.', el:'#expbox', next:true}]}
};
const COURSES = [
  {id:'start', n:'Start here', d:'Everything you need for your first edit.', free:5, lessons:['first', 'cut', 'title', 'beats', 'auto']},
  {id:'basics', n:'Editing basics', d:'Trim, move, speed and tracks: the moves you use in every edit.', free:4, lessons:['trim', 'move', 'dupdel', 'undo', 'speed', 'crop', 'markers', 'tracks']},
  {id:'text', n:'Text and titles', d:'Styles, your own words, animated titles and video inside text.', free:2, lessons:['textstyle', 'textedit', 'textanim', 'lowthird', 'textmatte']},
  {id:'fx', n:'Effects', d:'Find, stack and time effects so they hit with the music.', free:3, lessons:['search', 'shake', 'drive', 'stack', 'fxlayer', 'masks', 'presets']},
  {id:'trans', n:'Transitions', d:'Real transitions across the cut, and intro animations.', free:2, lessons:['trans', 'xtwhip', 'xtbadge', 'introanim', 'xtdrop']},
  {id:'motion', n:'Motion and keyframes', d:'Keyframes, easing, speed curves, wiggle and motion blur.', free:1, lessons:['keys', 'kfpos', 'easing', 'ramp', 'wiggle', 'mblur']},
  {id:'color', n:'Color and light', d:'Fix light, grade with filters and add light effects.', free:1, lessons:['color', 'basicfix', 'filterstr', 'selcolor', 'lightfx']},
  {id:'sound', n:'Sound', d:'Volume, fades, muting and beats.', free:2, lessons:['volfade', 'mute', 'loud']},
  {id:'ai', n:'Auto edit and help', d:'Let DeTrim cut a first version, then make it yours.', free:1, lessons:['autostyle', 'check']},
  {id:'ship', n:'Finish and share', d:'Export settings that look right on every app.', free:2, lessons:['export', 'safezone', 'still', 'projfile']}
];

/* ---------- the guide overlay ---------- */
let run = null;
function ui() {
  let o = $('#tut'); if (o) return o;
  o = document.createElement('div'); o.id = 'tut'; o.innerHTML = '<div class="tring"></div><div class="tcard" role="dialog" aria-live="polite"></div>'; document.body.appendChild(o); return o;
}
async function start(id) {
  const les = L[id]; if (!les) return; const c = COURSES.find(x => x.lessons.includes(id)), idx = c.lessons.indexOf(id);
  if (st.plan === 'core' && idx >= c.free) { DT.toast('This lesson comes with Pro and Ultra.'); DT.openPlans && DT.openPlans(); return; }
  if (DT.closeDlg) DT.closeDlg();
  stop();
  if (!inEd()) { ed().newProject('1080x1920'); await new Promise(r => setTimeout(r, 500)); }
  try { if (ed().isPlaying()) $('#tPlay') && $('#tPlay').click(); if (vis('#ge')) $('#bGraph').click(); if (vis('#pal')) $('#pal').hidden = true; ed().deselect(); } catch (e) {}
  run = {id, les, i:-1, timer:0, tok:0}; ui().classList.add('on'); go(0);
}
async function go(i) {
  if (!run) return; const s = run.les.steps[i]; if (!s) { finish(); return; }
  const tok = ++run.tok; clearInterval(run.timer); run.i = i; run.busy = true; run.seen = null; run.clk = []; paint();
  try { if (s.prep) await s.prep(); } catch (e) {} await new Promise(r => setTimeout(r, 120));
  if (!run || run.tok !== tok) return;
  try { run.mark = s.mark ? s.mark() : null; } catch (e) { run.mark = null; }
  run.busy = false; paint(); run.timer = setInterval(tick, 400);
}
function tick() {
  if (!run) return; const s = run.les.steps[run.i]; place();
  if (!run.busy && (s.done || s.click) && !s.next) { let ok = false; try { ok = s.done ? s.done(run.mark) : run.clk.some(t => t.closest && t.closest(s.click)); } catch (e) {}
    if (ok) { clearInterval(run.timer); const tok = run.tok, at = run.i, o = $('#tut .tcard'); if (o) o.classList.add('ok'); setTimeout(() => { if (run && run.tok === tok) go(at + 1); }, 650); } }
}
function paint() {
  if (!run) return; const s = run.les.steps[run.i], n = run.les.steps.length, card = $('#tut .tcard'); card.classList.remove('ok');
  card.innerHTML = `<div class="th"><span>${esc(run.les.n)}</span><span class="k">Step ${run.i + 1} of ${n}</span><button class="ib" data-tx aria-label="Close the lesson" title="Close the lesson"><svg class="i"><use href="#x"/></svg></button></div>
    <div class="tb"><i style="width:${Math.round((run.i + (run.busy ? 0 : .15)) / n * 100)}%"></i></div><p>${s.say}</p>
    <div class="tr">${run.i ? '<button class="btn xs" data-tb>Back</button>' : ''}<span class="sp"></span>${s.act ? `<button class="btn xs" data-ta>${s.act.label}</button>` : ''}${s.next ? `<button class="btn pri xs" data-tn>${run.i === n - 1 ? 'Finish' : 'Next'}</button>` : `<span class="k wait">${run.busy ? 'Setting up…' : 'Waiting for you'}</span><button class="lnk" data-tn>Skip</button>`}</div>`;
  const ti = run.i; card.querySelector('[data-tx]').onclick = stop; const b = card.querySelector('[data-tb]'); if (b) b.onclick = () => run && go(ti - 1);
  card.querySelector('[data-tn]').onclick = () => run && run.i === ti && go(ti + 1); const a = card.querySelector('[data-ta]'); if (a) a.onclick = async () => { a.disabled = true; try { await s.act.run(); } catch (e) {} a.disabled = false; };
  place();
}
function place() {
  if (!run) return; const s = run.les.steps[run.i], ring = $('#tut .tring'), card = $('#tut .tcard'); if (!s || !ring || !card) return;
  const e = s.el ? $$(s.el).find(x => x.offsetParent !== null && !x.closest('[hidden]')) : null;
  const W = innerWidth, H = innerHeight, cw = card.offsetWidth, ch = card.offsetHeight;
  if (!e) { ring.style.display = 'none'; card.style.left = Math.round((W - cw) / 2) + 'px'; card.style.top = Math.round(Math.max(16, H - ch - 90)) + 'px'; return; }
  if (run.seen !== e) { run.seen = e; try { e.scrollIntoView({block:'nearest', inline:'nearest'}); } catch (x) {} }
  const r0 = e.getBoundingClientRect(), pad = 6;
  const r = {left:Math.max(4, r0.left), top:Math.max(4, r0.top), right:Math.min(W - 4, r0.right), bottom:Math.min(H - 4, r0.bottom)}; r.width = Math.max(0, r.right - r.left); r.height = Math.max(0, r.bottom - r.top);
  ring.style.display = 'block'; Object.assign(ring.style, {left:r.left - pad + 'px', top:r.top - pad + 'px', width:r.width + pad * 2 + 'px', height:r.height + pad * 2 + 'px'});
  const cy = y => Math.max(12, Math.min(H - ch - 12, y)), hits = (x, y) => x < r.right + 8 && x + cw > r.left - 8 && y < r.bottom + 8 && y + ch > r.top - 8;
  const opts = [[r.right + 16, r.top], [r.left - cw - 16, r.top], [r.left, r.bottom + 14], [r.left, r.top - ch - 14], [r.right - cw, r.bottom + 14], [r.right - cw, r.top - ch - 14]].map(([x, y]) => [x, cy(y)]);
  let [x, y] = opts.find(([x, y]) => x >= 12 && x + cw <= W - 12 && !hits(x, y)) || opts.find(([x]) => x >= 12 && x + cw <= W - 12) || [W - cw - 16, H - ch - 16];
  card.style.left = Math.round(Math.max(12, Math.min(W - cw - 12, x))) + 'px'; card.style.top = Math.round(Math.max(12, Math.min(H - ch - 12, y))) + 'px';
}
document.addEventListener('click', e => { if (run && !run.busy && run.clk) run.clk.push(e.target); }, true);
/* for tests: do the current step the way a person would */
async function auto() {
  if (!run || run.busy) return false; const s = run.les.steps[run.i];
  if (s.next) { go(run.i + 1); return true; }
  if (s.auto) { await s.auto(); return true; }
  if (s.act) { await s.act.run(); return true; }
  const q = s.click || s.el; const e = q && $$(q).find(x => x.offsetParent !== null); if (e) { try { e.scrollIntoView({block:'nearest'}); } catch (x) {} e.click(); return true; }
  return false;
}
/* for tests: where a person would click now (the harness uses a real mouse there) */
function target() {
  if (!run || run.busy) return null; const s = run.les.steps[run.i];
  if (s.next || s.auto || s.act) return {kind:'auto'};
  const q = s.click || s.el; const e = q && $$(q).find(x => x.offsetParent !== null); if (!e) return {kind:'none', q};
  try { e.scrollIntoView({block:'nearest'}); } catch (x) {} const r = e.getBoundingClientRect(); return {kind:'click', x:r.left + Math.min(r.width / 2, 30), y:r.top + r.height / 2};
}
function finish() {
  if (!run) return; const id = run.id; st.tut[id] = 1; DT.saveSettings && DT.saveSettings(); stop();
  const c = COURSES.find(x => x.lessons.includes(id)), nx = c && c.lessons[c.lessons.indexOf(id) + 1];
  DT.toast('Lesson done: ' + L[id].n + (nx ? '. Next up: ' + L[nx].n + ', in Accademia.' : '.'), 5000); DT.buddySay && DT.buddySay('Nice work! Lesson done.', null, 4000); renderAcademy();
}
function stop() { if (run) clearInterval(run.timer); run = null; renderAcademy(); const o = $('#tut'); if (o) o.classList.remove('on'); }
addEventListener('resize', () => run && place()); addEventListener('keydown', e => { if (run && e.key === 'Escape' && e.shiftKey) stop(); });

/* ---------- Accademia ---------- */
function renderAcademy() {
  const el = $('#levels'); if (!el) return; const all = st.plan !== 'core';
  const open = (c, i) => all || i < c.free, ids = COURSES.flatMap(c => c.lessons), total = ids.length, doneAll = ids.filter(id => st.tut[id]).length;
  let nx = null; for (const c of COURSES) c.lessons.forEach((id, i) => { if (!nx && !st.tut[id] && open(c, i)) nx = [c, id]; });
  const pct = (a, b) => Math.round(a / Math.max(1, b) * 100);
  const top = `<div class="panel acad-top">${nx ? `<div class="acad-next"><p class="k">Next up in ${esc(nx[0].n)}</p><h2>${esc(L[nx[1]].n)}</h2><p class="k">${L[nx[1]].min} min, ${L[nx[1]].steps.length} steps. No clips yet? The lesson brings practice clips.</p><button class="btn pri" data-tut="${nx[1]}"><svg class="i"><use href="#play"/></svg>Start lesson</button></div>` : `<div class="acad-next"><p class="k">All caught up</p><h2>You finished every lesson open to you</h2><p class="k">${all ? 'Run any lesson again from the list below.' : 'Pro and Ultra open the rest of the lessons.'}</p>${all ? '' : '<button class="btn pri" data-plans>See plans</button>'}</div>`}
    <div class="acad-sum"><b>${doneAll}<small> of ${total}</small></b><span class="k">lessons done</span><div class="bar"><i style="width:${pct(doneAll, total)}%"></i></div></div></div>`;
  const courses = COURSES.map(c => { const n = c.lessons.length, done = c.lessons.filter(id => st.tut[id]).length;
    return `<section class="panel acad-c"><div class="acad-h"><h3>${esc(c.n)}</h3><span class="k">${done} of ${n} done</span></div><p class="k acad-d">${esc(c.d)}${all ? '' : ` ${Math.min(c.free, n)} of ${n} free.`}</p><div class="bar"><i style="width:${pct(done, n)}%"></i></div>
      <ol class="acad-l">${c.lessons.map((id, i) => { const lk = !open(c, i), x = L[id], dn = !!st.tut[id];
        return `<li class="${dn ? 'done' : ''}${lk ? ' lock' : ''}"><span class="acad-n">${dn ? '<svg class="i"><use href="#check"/></svg>' : lk ? '<svg class="i"><use href="#lock"/></svg>' : i + 1}</span><span class="acad-t"><b>${esc(x.n)}</b><small>${x.min} min, ${x.steps.length} steps</small></span>${lk ? '<button class="btn xs" data-plans>Pro</button>' : `<button class="btn xs${dn ? '' : ' pri'}" data-tut="${id}">${dn ? 'Again' : 'Start'}</button>`}</li>`; }).join('')}</ol></section>`; }).join('');
  el.innerHTML = top + `<div class="acad-grid">${courses}</div>`;
  const card = $('#learnCard'); if (!card) return;
  card.innerHTML = nx ? `<h3>Keep learning <span class="k">${doneAll} of ${total} done</span></h3><p class="k">${esc(nx[0].n)}, guided lesson</p><b class="big">${esc(L[nx[1]].n)}</b><div class="bar"><i style="width:${pct(doneAll, total)}%"></i></div><div class="row"><button class="btn" data-tut="${nx[1]}">Start, ${L[nx[1]].min} min</button><button class="btn" data-go="accademia">All lessons</button></div>` : '<h3>Keep learning</h3><p class="k">You finished every guided lesson open to you.</p><div class="row"><button class="btn" data-go="accademia">All lessons</button></div>';
  if (DT.renderStats) DT.renderStats();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-tut]'); if (b) { e.preventDefault(); start(b.dataset.tut); } });
DT.tutor = {start, stop, auto, target, renderAcademy, lessons:L, courses:COURSES, practice, state:() => run && {id:run.id, i:run.i, busy:run.busy, n:run.les.steps.length}};
setTimeout(renderAcademy, 0);
})();
