/* DeTrim 0.4 data */
window.DT = window.DT || {};
(() => {
const D = {};
const N = (k, n, min, max, step, d, u) => ({k, n, min, max, step, d, u});
const PX = (k, n, min, max, step, d) => N(k, n, min, max, step, d, 'px');
const TG = (k, n, d) => ({k, n, t:'toggle', d});
const C = (k, n, d) => ({k, n, t:'color', d});
const S = (k, n, o, d) => ({k, n, t:'sel', o, d});
const CX = [N('cx','Center X',0,1,.01,.5), N('cy','Center Y',0,1,.01,.5)];
const BLEND = S('blend','Blend',[[0,'Normal'],[1,'Screen'],[2,'Multiply'],[3,'Overlay'],[4,'Soft light'],[5,'Add']],0);
D.DRIVES = [[0,'Steady'],[1,'On beats'],[2,'Pulse'],[3,'Flicker'],[4,'Ramp up'],[5,'Ramp down'],[6,'Hit at start'],[7,'Follow volume'],[8,'Follow bass'],[9,'Follow mids'],[10,'Follow highs']];
D.EXPRS = [['none','None'],['wiggle','Wiggle'],['music','Follow the music'],['beat','Pulse on beats'],['bounce','Inertial bounce'],['loop','Loop keyframes'],['pingpong','Ping-pong keyframes'],['time','Keep moving']];
D.BANDS = [[0,'Volume'],[1,'Bass'],[2,'Mids'],[3,'Highs']];

/* Plugins are tools, not effect packs. Effects are all built in; a few are Pro. */
D.PLUGINS = [
  {id:'autocut1', cat:'Cutting', n:'AutoCut 1.0', v:'1.0', t:'free', built:1, ic:'scissors', d:'Finds the silent parts of a clip and removes them in one click.'},
  {id:'autocut2', cat:'Cutting', n:'AutoCut 2.0', v:'2.0', t:'paid', pr:'€2.99', built:1, ic:'scissors', d:'Cuts a clip on every beat marker, so the edit follows the music.'},
  {id:'scenedetect', cat:'Cutting', n:'Scene Detect', v:'1.0', t:'free', built:1, ic:'film', d:'Finds every camera cut in long footage and splits it into clips.'},
  {id:'beatsync', cat:'Audio', n:'Beat Sync', v:'1.2', t:'free', built:1, ic:'note', d:'Detects beats in any song and drops markers that cuts and effects follow.'},
  {id:'loudness', cat:'Audio', n:'Loudness Match', v:'1.0', t:'free', built:1, ic:'vol', d:'Evens out the volume of every clip so nothing is too quiet or too loud.'},
  {id:'velocity', cat:'Motion', n:'Velocity Graph', v:'1.3', t:'pro', built:1, ic:'ramp', d:'Speed curves with a graph editor: montage, hero, bullet, flash in and out.'},
  {id:'buddies', cat:'Utility', n:'Desktop Buddies', v:'1.0', t:'free', built:1, ic:'smile', d:'Looping GIFs you can place anywhere on the launcher.'},
  {id:'exportpro', cat:'Utility', n:'Export Pro', v:'2.0', t:'free', built:1, ic:'upload', d:'4K, 60 fps and Max quality export for everyone. On Ultra: 8K, 120 fps, HEVC, AV1 and Master quality.'},
  {id:'ai', cat:'AI', n:'AI Assistant', v:'0.8', t:'soon', ic:'spark', d:'Uses your own AI key, like Gemini, to plan cuts and write captions.'},
  {id:'captions', cat:'AI', n:'Auto Captions', v:'0.5', t:'soon', ic:'type', d:'Turns speech into timed subtitles.'},
  {id:'stems', cat:'Audio', n:'Stem Split', v:'0.5', t:'soon', ic:'wave', d:'Separates vocals, drums and bass from a song.'},
  {id:'tracking', cat:'Motion', n:'Motion Tracking', v:'0.5', t:'soon', ic:'target', d:'Sticks text or stickers to a moving object.'},
  {id:'reframe', cat:'AI', n:'Smart Reframe', v:'0.5', t:'soon', ic:'zoom', d:'Turns a wide video vertical and keeps the subject in frame.'}
];

/* Effects. kind: move (2D motion), move3d (3D), gl (shader), time. main is the value Animate drives. */
const F = (id, n, cat, d, p, o) => Object.assign({id, n, cat, d, p, kind:'gl'}, o || {});
D.FX = [
  // Motion
  F('shake','Camera shake','Motion','Shakes the frame on X, Y, rotation and zoom.',[N('amount','Strength',0,3,.01,1),PX('ampX','Move X',0,300,1,30),PX('ampY','Move Y',0,300,1,30),N('rot','Rotation',0,30,.1,2),N('zoom','Zoom',0,.5,.005,.05),N('freq','Speed',1,40,.5,18),N('blur','Motion blur',0,1,.01,.4)],{kind:'move',main:'amount'}),
  F('handheld','Handheld camera','Motion','Slow natural drift like a camera held by hand.',[PX('amount','Amount',0,80,.5,12),N('speed','Speed',.1,3,.05,.6),N('rot','Rotation',0,5,.05,.6)],{kind:'move',main:'amount'}),
  F('jitter','Jitter','Motion','Random jumps of position and zoom, the chaotic hype look.',[N('amount','Amount',0,1,.01,.5),N('fps','Jumps per second',1,30,1,10),TG('rgb','RGB split',1),TG('blur','Blur on jumps',1)],{kind:'move',main:'amount'}),
  F('zoompulse','Zoom pulse','Motion','A quick zoom punch. Set Animate to On beats for beat hits.',[N('amount','Zoom',0,.6,.005,.15)],{kind:'move',main:'amount',drive:1}),
  F('zoombounce','Zoom bounce','Motion','Springy zoom that wobbles back on every beat.',[N('amount','Zoom',0,.5,.005,.12),N('spring','Spring',4,40,.5,18)],{kind:'move'}),
  F('push','Slow push','Motion','A slow zoom in or out across the clip.',[N('amount','Amount',0,.6,.005,.12),S('dir','Direction',[[0,'In'],[1,'Out']],0)],{kind:'move'}),
  F('pan','Slow pan','Motion','Slides the frame slowly across the clip.',[N('amount','Amount',0,.5,.005,.12),S('dir','Direction',[[0,'Left'],[1,'Right'],[2,'Up'],[3,'Down']],0)],{kind:'move'}),
  F('swing','Swing','Motion','Pendulum rocking.',[N('angle','Angle',0,45,.1,6),N('speed','Speed',.1,4,.05,.6)],{kind:'move',main:'angle'}),
  F('wobble','Float','Motion','Soft floating movement.',[PX('amount','Amount',0,120,.5,18),N('speed','Speed',.05,3,.05,.4)],{kind:'move',main:'amount'}),
  F('orbit','Orbit','Motion','Moves in a small circle.',[PX('radius','Radius',0,200,1,30),N('speed','Speed',.1,5,.05,.5)],{kind:'move',main:'radius'}),
  F('breathe','Breathe','Motion','Gentle zoom in and out on a loop.',[N('amount','Amount',0,.3,.005,.05),N('speed','Speed',.05,3,.05,.3)],{kind:'move',main:'amount'}),
  F('spin','Spin','Motion','Continuous rotation.',[N('speed','Degrees per second',-720,720,1,90)],{kind:'move',main:'speed'}),
  F('squash','Squash and stretch','Motion','Cartoon squash on each hit.',[N('amount','Amount',0,.6,.005,.2)],{kind:'move',main:'amount',drive:1}),
  F('bounce','Bounce','Motion','Hops up on each beat.',[PX('height','Height',0,400,1,80)],{kind:'move',main:'height',drive:1}),
  F('drift','Drift','Motion','Constant slide in one direction.',[PX('vx','Speed X',-400,400,1,40),PX('vy','Speed Y',-400,400,1,0)],{kind:'move'}),
  F('tilt','Dutch angle','Motion','A fixed tilt for tension.',[N('angle','Angle',-45,45,.1,8)],{kind:'move'}),
  F('punchin','Punch in','Motion','Snaps into a closer crop at a set time.',[N('amount','Zoom',0,1,.01,.25),N('at','At second',0,10,.05,0)],{kind:'move'}),
  F('weave','Gate weave','Motion','Tiny film projector jitter.',[PX('amount','Amount',0,10,.1,2)],{kind:'move',main:'amount'}),
  F('transform','Transform','Motion','Extra position, scale, rotation and opacity you can keyframe.',[PX('px','Position X',-2000,2000,1,0),PX('py','Position Y',-2000,2000,1,0),N('scale','Scale',0,5,.01,1),N('rotation','Rotation',-360,360,.5,0),N('opacity','Opacity',0,1,.01,1)],{kind:'move'}),
  // 3D
  F('flip3d','3D flip','3D','Keeps flipping in 3D.',[N('speed','Degrees per second',-720,720,1,180),S('axis','Axis',[[0,'Vertical'],[1,'Horizontal']],0)],{kind:'move3d',main:'speed'}),
  F('rotate3d','3D transform','3D','Rotate in real 3D with perspective. Keyframe it for camera moves.',[N('rx','Tilt X',-180,180,.5,0),N('ry','Turn Y',-180,180,.5,25),PX('z','Depth',-3000,3000,1,0),N('persp','Perspective',.2,3,.01,1)],{kind:'move3d',pro:1}),
  F('orbit3d','3D orbit','3D','Slow 3D orbit around the layer.',[N('amount','Angle',0,60,.5,18),N('speed','Speed',.05,3,.05,.5)],{kind:'move3d',main:'amount',pro:1}),
  F('swing3d','3D swing','3D','Swings like a door in 3D.',[N('angle','Angle',0,80,.5,20),N('speed','Speed',.05,4,.05,.5)],{kind:'move3d',main:'angle'}),
  F('cardtilt','Card tilt','3D','A fixed 3D tilt like a card on a table.',[N('rx','Tilt X',-80,80,.5,18),N('ry','Turn Y',-80,80,.5,-18)],{kind:'move3d'}),
  // Blur
  F('gblur','Gaussian blur','Blur','Smooth even blur.',[PX('radius','Radius',0,200,.5,12),S('dir','Direction',[[0,'Both'],[1,'Horizontal'],[2,'Vertical']],0)],{main:'radius'}),
  F('dirblur','Directional blur','Blur','Motion blur in one direction.',[PX('len','Length',0,300,.5,30),N('angle','Angle',0,360,1,0)],{main:'len'}),
  F('zoomblur','Zoom blur','Blur','Radial blur that rushes toward the center.',[N('amount','Amount',0,1,.005,.25),...CX],{main:'amount'}),
  F('spinblur','Spin blur','Blur','Rotational blur around a point.',[N('angle','Angle',0,90,.1,10),...CX],{main:'angle'}),
  F('lensblur','Lens blur','Blur','Camera bokeh blur with bright highlights.',[PX('radius','Radius',0,80,.5,12),N('bright','Highlight boost',0,3,.01,1.2)],{main:'radius',pro:1}),
  F('tiltshift','Tilt-shift','Blur','Miniature look: sharp band, blurry top and bottom.',[N('focus','Focus line',0,1,.01,.5),N('width','Focus width',0,1,.01,.25),PX('radius','Blur',0,60,.5,14)],{main:'radius'}),
  F('focus','Radial focus','Blur','Sharp center, blurred edges.',[PX('radius','Blur',0,60,.5,16),N('size','Focus size',0,1,.01,.35),...CX],{main:'radius'}),
  F('frosted','Frosted glass','Blur','Grainy glass blur.',[PX('amount','Amount',0,40,.5,8)],{main:'amount'}),
  F('sharpen','Sharpen','Blur','Crisper detail.',[N('amount','Amount',0,3,.01,1)],{main:'amount'}),
  F('unsharp','Unsharp mask','Blur','Sharpening with a radius, like photo editors.',[N('amount','Amount',0,3,.01,1),PX('radius','Radius',1,20,.5,3)],{main:'amount'}),
  F('smooth','Skin smooth','Blur','Smooths skin while keeping edges.',[N('amount','Amount',0,1,.01,.6),PX('radius','Radius',1,12,.5,5)],{main:'amount',pro:1}),
  // Color
  F('brightcon','Brightness and contrast','Color','Basic brightness and contrast.',[N('bright','Brightness',-1,1,.01,0),N('contrast','Contrast',-1,1,.01,0)]),
  F('exposure','Exposure','Color','Exposure in stops, offset and gamma.',[N('stops','Exposure',-4,4,.01,.5),N('offset','Offset',-.5,.5,.005,0),N('gamma','Gamma',.2,3,.01,1)],{main:'stops'}),
  F('levels','Levels','Color','Input and output levels.',[N('ib','Input black',0,1,.005,0),N('iw','Input white',0,1,.005,1),N('gamma','Gamma',.1,4,.01,1),N('ob','Output black',0,1,.005,0),N('ow','Output white',0,1,.005,1)]),
  F('curves','Curves','Color','Lift or drop shadows, midtones and highlights.',[N('sh','Shadows',-1,1,.01,-.1),N('mid','Midtones',-1,1,.01,0),N('hi','Highlights',-1,1,.01,.1)]),
  F('huesat','Hue and saturation','Color','Shift hue, saturation and lightness.',[N('hue','Hue',-180,180,1,0),N('sat','Saturation',-1,1,.01,.2),N('light','Lightness',-1,1,.01,0)]),
  F('vibrance','Vibrance','Color','Boosts muted colors more than strong ones.',[N('vib','Vibrance',-1,1,.01,.4),N('sat','Saturation',-1,1,.01,0)],{main:'vib'}),
  F('wb','White balance','Color','Temperature and tint.',[N('temp','Temperature',-1,1,.01,.2),N('tint','Tint',-1,1,.01,0)]),
  F('lgg','Lift, gamma, gain','Color','Pro color wheels for shadows, midtones and highlights.',[N('lift','Lift',-.5,.5,.005,0),N('gam','Gamma',-.5,.5,.005,0),N('gain','Gain',-.5,.5,.005,0),N('tint','Color amount',0,1,.01,.25),C('liftc','Shadow color','#2a5cff'),C('gamc','Midtone color','#ffffff'),C('gainc','Highlight color','#ffb070')],{pro:1}),
  F('splittone','Split toning','Color','One color in the shadows, another in the highlights.',[N('balance','Balance',-1,1,.01,0),N('amount','Amount',0,1,.01,.5),C('shc','Shadows','#1f5fff'),C('hic','Highlights','#ffb347')],{main:'amount'}),
  F('chmix','Channel mixer','Color','Mix red, green and blue into each other.',[N('rr','Red from red',-2,2,.01,1),N('rg','Red from green',-2,2,.01,0),N('rb','Red from blue',-2,2,.01,0),N('gr','Green from red',-2,2,.01,0),N('gg','Green from green',-2,2,.01,1),N('gb','Green from blue',-2,2,.01,0),N('br','Blue from red',-2,2,.01,0),N('bg','Blue from green',-2,2,.01,0),N('bb','Blue from blue',-2,2,.01,1)]),
  F('bw','Black and white','Color','Monochrome with control over each color.',[N('r','Reds',0,2,.01,.35),N('g','Greens',0,2,.01,.55),N('b','Blues',0,2,.01,.1),N('contrast','Contrast',-1,1,.01,.1)]),
  F('tint','Tint','Color','Maps dark and light to two colors.',[N('amount','Amount',0,1,.01,1),C('dark','Map black to','#000000'),C('light','Map white to','#ffffff')],{main:'amount'}),
  F('tritone','Tritone','Color','Shadows, midtones and highlights in three colors.',[N('amount','Amount',0,1,.01,1),C('sh','Shadows','#14092e'),C('mid','Midtones','#b0306a'),C('hi','Highlights','#ffe0a8')],{main:'amount'}),
  F('duotone','Duotone','Color','Two-color poster look.',[N('amount','Amount',0,1,.01,1),C('dark','Dark','#1a0b3d'),C('light','Light','#ff8fa3')],{main:'amount'}),
  F('photofilter','Photo filter','Color','A warm or cool lens filter.',[N('density','Density',0,1,.01,.3),C('color','Color','#ff9a3c')],{main:'density'}),
  F('leavecolor','Leave color','Color','Keeps one color and turns the rest black and white.',[N('range','Range',0,1,.01,.15),N('amount','Amount',0,1,.01,1),C('color','Color to keep','#ff2020')],{main:'amount'}),
  F('posterize','Posterize','Color','Fewer color steps.',[N('levels','Levels',2,32,1,6)]),
  F('threshold','Threshold','Color','Pure black and white.',[N('level','Level',0,1,.005,.5),N('soft','Softness',0,.5,.005,.02)]),
  F('invert','Invert','Color','Negative image.',[N('amount','Amount',0,1,.01,1)],{main:'amount'}),
  F('solarize','Solarize','Color','Inverts the bright parts.',[N('level','Threshold',0,1,.01,.5)]),
  F('fade','Fade','Color','Washed out matte look.',[N('amount','Amount',0,1,.01,.25)],{main:'amount'}),
  F('huecycle','Hue cycle','Color','Colors cycle through the rainbow.',[N('speed','Turns per second',-2,2,.01,.25)]),
  F('clarity','Clarity','Color','Local contrast that makes detail pop.',[N('amount','Amount',0,2,.01,.6),PX('radius','Radius',2,60,.5,18)],{main:'amount'}),
  F('hdr','HDR boost','Color','Strong local contrast and color, like HDR photos.',[N('amount','Amount',0,2,.01,.8),PX('radius','Radius',4,80,.5,30)],{main:'amount',pro:1}),
  // Stylize
  F('glow','Glow','Stylize','Soft glow around bright parts.',[N('amount','Intensity',0,3,.01,.8),PX('radius','Radius',1,150,.5,24),N('thr','Threshold',0,1,.01,.55),C('color','Glow color','#ffffff')],{main:'amount'}),
  F('deepglow','Deep glow','Stylize','Multi-layer glow with a long, rich falloff.',[N('amount','Intensity',0,3,.01,1),PX('radius','Radius',1,300,.5,60),N('thr','Threshold',0,1,.01,.5),C('color','Glow color','#ffffff')],{main:'amount',pro:1}),
  F('neon','Neon edges','Stylize','Glowing neon outlines.',[N('amount','Intensity',0,3,.01,1.2),PX('glow','Glow',0,60,.5,14),C('color','Color','#ff2fb2')],{main:'amount'}),
  F('edges','Find edges','Stylize','Turns the image into line art.',[N('amount','Amount',0,1,.01,1),TG('inv','Dark lines on white',0)],{main:'amount'}),
  F('emboss','Emboss','Stylize','Raised metal look.',[N('amount','Amount',0,3,.01,1),N('angle','Light angle',0,360,1,135)],{main:'amount'}),
  F('toon','Cartoon','Stylize','Flat colors and ink lines.',[N('levels','Color steps',2,12,1,5),N('edge','Ink',0,2,.01,1)]),
  F('halftone','Halftone','Stylize','Printed dot pattern.',[PX('size','Dot size',2,40,.5,8),N('angle','Angle',0,90,1,30),TG('color','Color dots',0)]),
  F('pixelate','Pixelate','Stylize','Big square pixels.',[PX('size','Pixel size',1,120,.5,16)],{main:'size'}),
  F('hexpix','Hex pixels','Stylize','Honeycomb mosaic.',[PX('size','Cell size',2,120,.5,18)],{main:'size'}),
  F('oil','Oil paint','Stylize','Painterly brush strokes.',[PX('radius','Brush',1,12,.5,5)],{pro:1}),
  F('sketch','Pencil sketch','Stylize','Pencil drawing on paper.',[N('amount','Amount',0,1,.01,1),N('lines','Line strength',0,3,.01,1.2)],{main:'amount'}),
  F('hatch','Crosshatch','Stylize','Ink crosshatching.',[PX('density','Line spacing',2,20,.5,6),N('amount','Amount',0,1,.01,1)],{main:'amount'}),
  F('ascii','ASCII','Stylize','Turns the frame into text characters.',[PX('size','Character size',4,32,.5,10),TG('color','Keep colors',1)],{pro:1}),
  F('dither','Dither','Stylize','Retro 1-bit dither.',[N('levels','Levels',2,8,1,2),PX('scale','Dot scale',1,8,1,2)]),
  F('scanlines','Scan lines','Stylize','Moving TV lines.',[N('amount','Amount',0,1,.01,.35),PX('size','Line size',1,20,.5,3),N('speed','Speed',0,200,1,30)],{main:'amount'}),
  F('crt','CRT screen','Stylize','Curved old monitor with RGB mask.',[N('curve','Curve',0,1,.01,.35),N('lines','Lines',0,1,.01,.5),N('mask','RGB mask',0,1,.01,.4)]),
  F('vhs','VHS','Stylize','Old tape: color bleed, noise and tracking.',[N('amount','Amount',0,1,.01,.6),N('noise','Noise',0,1,.01,.4),N('track','Tracking',0,1,.01,.3)],{main:'amount'}),
  F('lcd','LCD grid','Stylize','Screen pixel grid.',[PX('size','Cell size',2,20,.5,5),N('amount','Amount',0,1,.01,.7)],{main:'amount'}),
  F('outline','Outline','Stylize','Stroke around text, stickers and keyed footage.',[PX('width','Width',1,60,.5,8),N('amount','Opacity',0,1,.01,1),C('color','Color','#ffffff')],{main:'amount'}),
  F('shadow','Drop shadow','Stylize','Soft shadow behind the layer.',[PX('dist','Distance',0,200,.5,20),N('angle','Angle',0,360,1,135),PX('soft','Softness',0,80,.5,16),N('amount','Opacity',0,1,.01,.6),C('color','Color','#000000')],{main:'amount'}),
  F('longshadow','Long shadow','Stylize','Flat long shadow, a classic motion design look.',[PX('len','Length',0,600,1,200),N('angle','Angle',0,360,1,45),N('amount','Opacity',0,1,.01,.5),C('color','Color','#000000')],{main:'amount',pro:1}),
  F('vignette','Vignette','Stylize','Darkens the edges.',[N('amount','Amount',0,1,.01,.45),N('size','Size',0,1,.01,.5),N('soft','Softness',.05,1,.01,.5),C('color','Color','#000000')],{main:'amount'}),
  F('letterbox','Cinema bars','Stylize','Black bars top and bottom.',[N('amount','Bar size',0,.4,.005,.12),C('color','Color','#000000')],{main:'amount'}),
  // Light
  F('flash','Flash','Light','A bright flash. Set to On beats for beat flashes.',[N('amount','Amount',0,1,.01,.6),C('color','Color','#ffffff')],{main:'amount',drive:1}),
  F('strobe','Strobe','Light','Fast on and off flashing.',[N('freq','Flashes per second',1,30,.5,8),N('amount','Amount',0,1,.01,.8),C('color','Color','#ffffff')],{main:'amount'}),
  F('flicker','Flicker','Light','Unsteady light, like a broken bulb.',[N('amount','Amount',0,1,.01,.3),N('speed','Speed',1,30,.5,12)],{main:'amount'}),
  F('expulse','Exposure pulse','Light','Brightness punch on each hit.',[N('amount','Stops',0,3,.01,1)],{main:'amount',drive:1}),
  F('lightleak','Light leak','Light','Warm light spilling into the frame.',[N('amount','Amount',0,1,.01,.6),N('speed','Speed',0,2,.01,.4),C('color','Color one','#ff7a3c'),C('color2','Color two','#ffd166')],{main:'amount'}),
  F('flare','Lens flare','Light','Lens flare with streaks and ghosts.',[N('amount','Brightness',0,2,.01,1),...CX.map(q => Object.assign({}, q, {d:q.k === 'cx' ? .3 : .3})),C('color','Color','#ffd9a8')],{main:'amount',pro:1}),
  F('rays','Light rays','Light','God rays streaming from a point.',[N('amount','Intensity',0,3,.01,1.2),N('len','Length',0,1,.01,.5),N('thr','Threshold',0,1,.01,.6),N('cx','Center X',0,1,.01,.5),N('cy','Center Y',0,1,.01,.2)],{main:'amount',pro:1}),
  F('sweep','Light sweep','Light','A shine that sweeps across.',[N('amount','Intensity',0,2,.01,1),N('angle','Angle',0,180,1,30),N('width','Width',0,.5,.005,.12),N('speed','Speed',0,3,.01,.8)],{main:'amount'}),
  F('glare','Anamorphic streak','Light','Horizontal lens streaks on highlights.',[N('amount','Intensity',0,3,.01,1),N('thr','Threshold',0,1,.01,.7),PX('len','Length',50,1500,1,400),C('color','Color','#7ab8ff')],{main:'amount',pro:1}),
  F('prism','Prism','Light','Rainbow ghost copies.',[PX('amount','Spread',0,60,.5,12),N('angle','Angle',0,360,1,0)],{main:'amount'}),
  F('spotlight','Spotlight','Light','Darkens everything outside a soft circle.',[N('amount','Darkness',0,1,.01,.7),N('size','Size',0,1,.01,.3),N('soft','Softness',0,1,.01,.4),...CX],{main:'amount'}),
  // Distort
  F('wave','Wave warp','Distort','Wavy distortion.',[PX('amp','Height',0,200,.5,20),N('freq','Waves',.1,20,.1,3),N('speed','Speed',0,10,.05,2),S('dir','Direction',[[0,'Horizontal'],[1,'Vertical']],0)],{main:'amp'}),
  F('ripple','Ripple','Distort','Water ripples from a point.',[PX('amp','Height',0,60,.5,10),N('freq','Rings',1,60,.5,18),N('speed','Speed',0,20,.1,4),...CX],{main:'amp'}),
  F('twirl','Twirl','Distort','Swirls the image around a point.',[N('angle','Angle',-1080,1080,1,180),N('radius','Radius',0,1,.01,.5),...CX],{main:'angle'}),
  F('bulge','Bulge','Distort','Bulges out or pinches in.',[N('amount','Amount',-1,1,.01,.5),N('radius','Radius',0,1,.01,.4),...CX],{main:'amount'}),
  F('fisheye','Fisheye','Distort','Wide lens barrel distortion.',[N('amount','Amount',-1,1,.01,.5)],{main:'amount'}),
  F('spherize','Sphere','Distort','Wraps the frame around a ball.',[N('amount','Amount',0,1,.01,.6),N('radius','Radius',0,1,.01,.45)],{main:'amount'}),
  F('polar','Polar coordinates','Distort','Rolls the image into a circle.',[N('amount','Amount',0,1,.01,1)],{main:'amount'}),
  F('kaleido','Kaleidoscope','Distort','Mirrored kaleidoscope slices.',[N('segments','Slices',2,24,1,6),N('angle','Angle',0,360,1,0),N('speed','Spin',-90,90,1,0)]),
  F('mirror','Mirror','Distort','Mirrors one half onto the other.',[S('mode','Mode',[[0,'Left to right'],[1,'Right to left'],[2,'Top to bottom'],[3,'Bottom to top'],[4,'Four ways']],0)]),
  F('tile','Motion tile','Distort','Repeats the frame in a grid.',[N('tiles','Tiles',1,8,1,2),TG('mirror','Mirror edges',1)]),
  F('offset','Offset','Distort','Shifts and wraps the frame, can scroll.',[N('ox','Shift X',-1,1,.005,0),N('oy','Shift Y',-1,1,.005,0),N('sx','Scroll X',-2,2,.01,.2),N('sy','Scroll Y',-2,2,.01,0)]),
  F('split','Split screen','Distort','The clip repeated in a grid.',[N('count','Grid',1,6,1,3)]),
  F('turbulent','Turbulent displace','Distort','Organic liquid distortion.',[PX('amount','Amount',0,200,.5,30),N('size','Size',.5,20,.1,3),N('speed','Speed',0,5,.01,.6)],{main:'amount',pro:1}),
  F('heat','Heat haze','Distort','Shimmering hot air.',[PX('amount','Amount',0,30,.1,5),N('speed','Speed',0,5,.01,1.5)],{main:'amount'}),
  F('glass','Glass blocks','Distort','Looks through ribbed glass blocks.',[PX('size','Block size',8,200,1,60),PX('amount','Refraction',0,60,.5,14)],{main:'amount',pro:1}),
  F('flag','Flag wave','Distort','Waves like a flag in wind.',[PX('amount','Amount',0,80,.5,20),N('freq','Waves',.5,8,.1,2),N('speed','Speed',0,6,.05,2)],{main:'amount'}),
  // Glitch
  F('rgb','RGB split','Glitch','Splits red, green and blue apart.',[PX('amount','Amount',0,100,.5,12),N('angle','Angle',0,360,1,0)],{main:'amount'}),
  F('chromatic','Chromatic aberration','Glitch','Lens color fringing at the edges.',[N('amount','Amount',0,1,.01,.3)],{main:'amount'}),
  F('glitch','Digital glitch','Glitch','Blocks and slices jumping around.',[N('amount','Amount',0,1,.01,.6),PX('block','Block size',4,200,1,40),N('speed','Speed',1,30,.5,10)],{main:'amount'}),
  F('pixelsort','Pixel sort','Glitch','Bright pixels melt in one direction.',[N('thr','Threshold',0,1,.01,.55),PX('len','Length',0,400,1,120),S('dir','Direction',[[0,'Down'],[1,'Up'],[2,'Left'],[3,'Right']],0)],{main:'len',pro:1}),
  F('badtv','Bad TV','Glitch','Rolling, jittering broken TV signal.',[N('amount','Amount',0,1,.01,.4),N('speed','Speed',0,30,.5,10)],{main:'amount'}),
  F('shiftch','Shift channels','Glitch','Offsets the red and blue channels.',[PX('rx','Red X',-100,100,.5,8),PX('ry','Red Y',-100,100,.5,0),PX('bx','Blue X',-100,100,.5,-8),PX('by','Blue Y',-100,100,.5,0)]),
  F('static','TV static','Glitch','Noisy static over the image.',[N('amount','Amount',0,1,.01,.3),PX('size','Grain size',1,8,.5,2)],{main:'amount'}),
  F('interlace','Interlace','Glitch','Alternate lines shifted apart.',[N('amount','Amount',0,1,.01,.5),PX('size','Line size',1,10,.5,2)],{main:'amount'}),
  F('datamosh','Data smear','Glitch','Compressed-video smearing blocks.',[PX('amount','Smear',0,200,1,60),PX('block','Block size',8,120,1,32),N('speed','Speed',1,20,.5,6)],{main:'amount',pro:1}),
  // Film
  F('grain','Film grain','Film','Organic film grain.',[N('amount','Amount',0,1,.01,.25),PX('size','Size',.5,6,.1,1.5),TG('color','Color grain',0)],{main:'amount'}),
  F('oldfilm','Old film','Film','Dust, scratches, flicker and sepia.',[N('amount','Amount',0,1,.01,.6)],{main:'amount'}),
  F('filmburn','Film burn','Film','Hot orange film burn washing over the frame.',[N('amount','Amount',0,1,.01,.7),N('speed','Speed',0,3,.01,.6)],{main:'amount'}),
  F('halation','Halation','Film','Red glow around highlights, like real film.',[N('amount','Amount',0,2,.01,.8),PX('radius','Radius',2,80,.5,20)],{main:'amount',pro:1}),
  // Time
  F('choppy','Posterize time','Time','Plays at a lower frame rate for a choppy look.',[N('fps','Frames per second',1,30,1,8)],{kind:'time'}),
  F('echo','Echo','Time','Trails of earlier frames.',[N('decay','Trail length',.3,.98,.01,.8),S('mode','Mode',[[0,'Blend'],[1,'Brightest']],0)],{kind:'time'}),
  // Keying
  F('chroma','Chroma key','Keying','Removes a green or blue screen.',[N('tol','Tolerance',0,1,.01,.3),N('soft','Edge softness',0,1,.01,.1),N('spill','Spill removal',0,1,.01,.5),C('color','Key color','#00ff00')]),
  F('lumakey','Luma key','Keying','Removes dark or bright parts.',[N('thr','Threshold',0,1,.01,.2),N('soft','Softness',0,1,.01,.1),TG('inv','Remove bright parts',0)]),
  // Generate
  F('gradient','Gradient overlay','Generate','A color gradient over the frame.',[N('amount','Opacity',0,1,.01,.5),N('angle','Angle',0,360,1,90),BLEND,C('color','Color one','#ff2fb2'),C('color2','Color two','#2b6cff')],{main:'amount'}),
  F('noisefill','Fractal noise','Generate','Smoke-like animated noise.',[N('amount','Opacity',0,1,.01,.6),N('scale','Scale',1,40,.1,6),N('contrast','Contrast',0,3,.01,1),N('speed','Speed',0,3,.01,.4),BLEND],{main:'amount',pro:1}),
  F('grid','Grid','Generate','Line grid overlay.',[N('amount','Opacity',0,1,.01,.3),PX('size','Cell size',8,300,1,80),PX('width','Line width',.5,10,.1,1.5),C('color','Color','#ffffff')],{main:'amount'}),
  F('snow','Snow','Generate','Falling snow.',[N('amount','Amount',0,1,.01,.6),PX('size','Flake size',1,10,.1,3),N('speed','Speed',.1,3,.01,1),N('wind','Wind',-2,2,.01,.3)],{main:'amount'}),
  F('rain','Rain','Generate','Falling rain streaks.',[N('amount','Amount',0,1,.01,.6),N('speed','Speed',1,10,.1,4),N('angle','Angle',-45,45,.5,12)],{main:'amount'}),
  F('sparkle','Sparkles','Generate','Twinkling star sparkles.',[N('amount','Amount',0,1,.01,.6),PX('size','Size',2,40,.5,12),N('speed','Speed',0,5,.01,1.5),C('color','Color','#ffffff')],{main:'amount'}),
  F('bokeh','Bokeh lights','Generate','Drifting out-of-focus light circles.',[N('amount','Amount',0,1,.01,.6),PX('size','Size',10,200,1,60),N('speed','Speed',0,2,.01,.3),C('color','Color one','#ffb3d1'),C('color2','Color two','#7ab8ff')],{main:'amount',pro:1}),
  F('fill','Color fill','Generate','Fills the frame with a color.',[N('amount','Opacity',0,1,.01,.3),BLEND,C('color','Color','#ff2fb2')],{main:'amount'}),

  // 0.5: After Effects staples
  F('twitch','Twitch','Motion','Random punches of slide, zoom, spin, blur and RGB. The classic edit hit.',[N('amount','Strength',0,2,.01,1),PX('slide','Slide',0,400,1,80),N('scale','Zoom kick',0,.6,.01,.15),N('rot','Rotation',0,30,.1,4),N('hits','Hits per second',1,30,.5,8),TG('rgb','RGB split',1),TG('blur','Motion blur',1)],{kind:'move',main:'amount'}),
  F('tumble','Tumble','3D','Keeps turning in 3D like a spinning card.',[N('amount','Degrees per second',0,720,1,180),N('tilt','Wobble',0,1,.01,.4)],{kind:'move3d',main:'amount'}),
  F('float3d','Float 3D','3D','Gentle drifting tilt in 3D, like it is floating.',[N('amount','Amount',0,45,.5,10),N('speed','Speed',0,3,.01,.4)],{kind:'move3d',main:'amount'}),
  F('colorama','Colorama','Color','Maps brightness to a cycling color palette.',[N('amount','Mix',0,1,.01,1),N('phase','Phase',0,1,.01,0),N('cycles','Cycles',.25,6,.05,1),S('pal','Palette',[[0,'Rainbow'],[1,'Gold'],[2,'Fire'],[3,'Ice'],[4,'Neon']],0),N('speed','Cycle speed',0,3,.01,0)],{main:'amount'}),
  F('changecolor','Change to color','Color','Swaps one color in the shot for another.',[C('from','From color','#ff3b3b'),C('to','To color','#2f7bff'),N('tol','Tolerance',0,1,.01,.15),N('soft','Softness',0,1,.01,.1),N('amount','Amount',0,1,.01,1)],{main:'amount'}),
  F('tealorange','Teal and orange','Color','Blockbuster grade: teal shadows, warm skin and highlights.',[N('amount','Amount',0,1,.01,.7),N('sat','Warmth',0,1,.01,.5)],{main:'amount'}),
  F('roughen','Roughen edges','Stylize','Ragged, inky edges on text and cutouts.',[N('amount','Amount',0,1,.01,.5),N('scale','Scale',1,60,.5,14),N('speed','Evolve',0,5,.01,1)],{main:'amount'}),
  F('anamorphic','Anamorphic streaks','Light','Long horizontal lens streaks from bright lights.',[N('amount','Intensity',0,3,.01,1),N('thr','Threshold',0,1,.01,.7),PX('len','Length',10,1200,1,420),C('color','Color','#5aa8ff')],{main:'amount'}),
  F('starglow','Starglow','Light','Star shaped streaks out of every highlight.',[N('amount','Intensity',0,3,.01,1.2),N('thr','Threshold',0,1,.01,.65),PX('len','Streak length',5,600,1,160),S('rays','Rays',[[0,'4'],[1,'6'],[2,'8']],0),N('angle','Angle',0,90,1,0),C('color','Color','#ffe7b0')],{main:'amount',pro:1}),
  F('displace','Displacement','Distort','Pushes pixels by their own brightness for a liquid, embossed warp.',[PX('amount','Amount',-300,300,1,40),N('angle','Angle',0,360,1,45),PX('soft','Softness',1,20,.5,3)],{main:'amount'}),
  F('pixelstretch','Pixel stretch','Distort','Smears one row of pixels across the frame.',[N('pos','Position',0,1,.01,.5),S('dir','Direction',[[0,'Down'],[1,'Up'],[2,'Right'],[3,'Left']],0),N('amount','Amount',0,1,.01,1),N('noise','Streak noise',0,1,.01,.3)],{main:'pos'}),
  F('compress','Compression','Glitch','Broken video compression: blocky color and smeared squares.',[N('amount','Amount',0,1,.01,.6),PX('block','Block size',4,64,1,16),N('speed','Change speed',0,30,.5,8)],{main:'amount'}),
  F('wavyrgb','Wavy RGB','Glitch','Red, green and blue ripple apart in waves.',[PX('amount','Amount',0,80,.5,14),N('freq','Waves',1,40,.5,8),N('speed','Speed',0,10,.1,2)],{main:'amount'}),
  F('bleach','Bleach bypass','Film','Silver, gritty, low saturation film look.',[N('amount','Amount',0,1,.01,.7)],{main:'amount'}),
  F('dust','Dust and scratches','Film','Specks and scratches on old film.',[N('amount','Amount',0,1,.01,.5),N('scratch','Scratches',0,1,.01,.4),N('fps','Frame rate',6,30,1,18)],{main:'amount'}),
  F('super8','Super 8','Film','Warm faded home movie with weave, grain and vignette.',[N('amount','Amount',0,1,.01,.8),N('grain','Grain',0,1,.01,.5),N('weave','Gate weave',0,1,.01,.5)],{main:'amount',pro:1}),
  F('spill','Spill suppressor','Keying','Removes green or blue light reflected onto the subject after keying.',[S('key','Screen',[[0,'Green'],[1,'Blue']],0),N('amount','Amount',0,1,.01,.8)],{main:'amount'}),
  F('meshgrad','Mesh gradient','Generate','Soft flowing three color gradient.',[N('amount','Opacity',0,1,.01,.6),BLEND,N('speed','Flow speed',0,3,.01,.5),C('c1','Color one','#ff2fb2'),C('c2','Color two','#ffd166'),C('c3','Color three','#2b6cff')],{main:'amount'}),
  F('stars','Starfield','Generate','Twinkling stars flying toward you.',[N('amount','Amount',0,1,.01,.7),N('speed','Warp speed',0,3,.01,.3),PX('size','Size',.5,8,.1,2),C('color','Color','#ffffff')],{main:'amount'}),
  F('radiowaves','Radio waves','Generate','Rings pulsing out from a point.',[N('amount','Opacity',0,1,.01,.8),N('speed','Speed',0,4,.01,1),N('count','Rings',1,8,1,3),PX('width','Line width',1,30,.5,4),...CX,C('color','Color','#ffffff')],{main:'amount'}),
  F('beam','Beam','Generate','A glowing laser line between two points.',[N('amount','Brightness',0,2,.01,1),N('x1','Start X',0,1,.01,.1),N('y1','Start Y',0,1,.01,.5),N('x2','End X',0,1,.01,.9),N('y2','End Y',0,1,.01,.5),PX('width','Width',1,40,.5,4),N('grow','Length',0,1,.01,1),C('color','Color','#ff2fb2')],{main:'grow'}),
  F('lightning','Lightning','Generate','Crackling lightning bolt between two points.',[N('amount','Brightness',0,2,.01,1),N('x1','Start X',0,1,.01,.35),N('y1','Start Y',0,1,.01,0),N('x2','End X',0,1,.01,.6),N('y2','End Y',0,1,.01,1),N('chaos','Chaos',0,1,.01,.5),N('speed','Flicker',0,30,.5,12),C('color','Color','#9fc7ff')],{main:'amount',pro:1}),
  // 0.7: CapCut, After Effects and Resolve favourites
  F('splitscreen','Split screen','Stylize','The shot repeated in 2, 3, 4, 6 or 9 panels.',[S('n','Panels',[[2,'2'],[3,'3'],[4,'4 grid'],[6,'6 grid'],[9,'9 grid']],4),PX('gap','Gap',0,60,1,0),TG('mirror','Mirror every other',0),N('zoom','Zoom',.5,2,.01,1)]),
  F('popart','Pop art','Stylize','Warhol style colour panels.',[N('amount','Amount',0,1,.01,1),S('n','Panels',[[1,'1'],[4,'4']],4),N('levels','Ink levels',2,6,1,3)],{main:'amount'}),
  F('watercolor','Watercolor','Stylize','Soft painted look with bleeding edges and paper.',[N('amount','Amount',0,1,.01,1),PX('bleed','Bleed',1,20,.5,5)],{main:'amount'}),
  F('griddler','Griddler','Stylize','Cuts the frame into tiles that shift and turn.',[N('size','Tiles',2,40,1,8),N('amount','Scatter',0,1,.01,.3),N('speed','Animate',0,5,.01,0)],{main:'amount'}),
  F('linearwipe','Linear wipe','Stylize','Wipes the layer away along a line. Keyframe Completion for reveals.',[N('done','Completion',0,1,.01,.5),N('angle','Angle',0,360,1,0),N('feather','Feather',0,.5,.005,.02)],{main:'done'}),
  F('radialwipe','Radial wipe','Stylize','Clock style wipe around a point.',[N('done','Completion',0,1,.01,.25),N('angle','Start angle',0,360,1,0),N('feather','Feather',0,.3,.005,.01),...CX],{main:'done'}),
  F('venetian','Venetian blinds','Stylize','Reveals the layer in stripes.',[N('done','Completion',0,1,.01,.3),N('count','Stripes',2,60,1,12),N('angle','Angle',0,180,1,90),N('feather','Feather',0,.3,.005,.02)],{main:'done'}),
  F('thermal','Thermal','Color','Heat camera colours.',[N('amount','Amount',0,1,.01,1),N('contrast','Contrast',0,2,.01,1)],{main:'amount'}),
  F('nightvision','Night vision','Color','Green night scope with grain and scan lines.',[N('amount','Amount',0,1,.01,1),N('grain','Grain',0,1,.01,.5)],{main:'amount'}),
  F('xray','X-ray','Color','Inverted cold glow with bright edges.',[N('amount','Amount',0,1,.01,1)],{main:'amount'}),
  F('infrared','Infrared','Color','False colour film: foliage turns pink.',[N('amount','Amount',0,1,.01,1)],{main:'amount'}),
  F('dehaze','Dehaze','Color','Cuts haze and fog, adds depth and colour.',[N('amount','Amount',0,1,.01,.5)],{main:'amount'}),
  F('rainbow','Rainbow light','Light','A moving rainbow wash.',[N('amount','Amount',0,1,.01,.5),N('angle','Angle',0,360,1,45),N('width','Bands',.2,6,.05,1),N('speed','Speed',0,3,.01,.5)],{main:'amount'}),
  F('disco','Disco lights','Light','Coloured spotlights sweeping the frame.',[N('amount','Amount',0,1,.01,.7),N('speed','Speed',0,4,.01,1),N('count','Lights',1,10,1,5)],{main:'amount'}),
  F('negflash','Negative flash','Light','Quick inverted flashes.',[N('amount','Amount',0,1,.01,1),N('freq','Flashes per second',.5,12,.5,2)],{main:'amount'}),
  F('colorstrobe','Color strobe','Light','Flashes of changing colour.',[N('amount','Amount',0,1,.01,.8),N('freq','Flashes per second',.5,12,.5,4)],{main:'amount'}),
  F('lensdirt','Lens dirt','Light','Dust and smudges on the lens that light up near bright light.',[N('amount','Amount',0,1,.01,.6),N('thr','Threshold',0,1,.01,.55)],{main:'amount'}),
  F('blink','Eye blink','Film','Eyelids close and open, like waking up.',[N('amount','Amount',0,1,.01,1),N('speed','Blinks per second',.1,3,.05,.5)],{main:'amount'}),
  F('hologram','Hologram','Glitch','Blue hologram with scan bands and flicker.',[N('amount','Amount',0,1,.01,1),N('speed','Speed',0,3,.01,1)],{main:'amount'}),
  F('matrix','Digital rain','Generate','Falling green code.',[N('amount','Amount',0,1,.01,.7),N('speed','Speed',0,4,.01,1),PX('size','Glyph size',6,60,1,18),C('color','Color','#35ff6a')],{main:'amount'}),
  F('fog','Fog','Generate','Drifting fog, thicker near the ground.',[N('amount','Amount',0,1,.01,.5),N('speed','Speed',0,4,.01,1),N('scale','Scale',.5,8,.05,2.5),C('color','Color','#d9e2ea')],{main:'amount'}),
  F('fire','Fire','Generate','Flames rising from the bottom.',[N('amount','Amount',0,1,.01,.8),N('height','Height',.05,1,.01,.35),N('speed','Speed',0,4,.01,1)],{main:'amount'}),
  F('smoke','Smoke','Generate','Swirling smoke.',[N('amount','Amount',0,1,.01,.5),N('speed','Speed',0,4,.01,1),C('color','Color','#cfcfd4')],{main:'amount'}),
  F('hearts','Hearts','Generate','Floating hearts.',[N('amount','Amount',0,1,.01,.5),PX('size','Size',6,120,1,30),N('speed','Speed',0,3,.01,.6),C('color','Color','#ff3b6b')],{main:'amount'}),
  F('confetti','Confetti','Generate','Falling, spinning confetti.',[N('amount','Amount',0,1,.01,.6),N('speed','Speed',0,3,.01,.8),PX('size','Size',2,30,.5,8)],{main:'amount'}),
  F('prismblur','Prism blur','Blur','Blur that splits light into colours.',[PX('amount','Amount',0,120,.5,30)],{main:'amount'}),
  F('dollyzoom','Dolly zoom','Distort','The vertigo effect: edges stretch while the center stays. Animate Amount.',[N('amount','Amount',-1,1,.01,.3)],{main:'amount'}),
  // 1.1: premium looks, light, generators and glitches
  F('diamond','Diamond sparkle','Luxury','Four-point sparkles twinkle on the brightest highlights, like jewellery ads.',[N('amount','Amount',0,1.5,.01,.8),N('density','Density',0,1,.01,.35),N('thr','Highlights from',0,1,.01,.6),N('speed','Twinkle speed',0,4,.05,1),C('color','Color','#ffffff')],{main:'amount',pro:1}),
  F('silk','Satin sheen','Luxury','A soft silky shine glides across the picture.',[N('amount','Amount',0,1,.01,.45),N('freq','Bands',1,12,.1,3),N('angle','Angle',-180,180,1,30,'°'),N('speed','Speed',-3,3,.05,.6),C('color','Color','#fff4e0')],{main:'amount',pro:1}),
  F('pearl','Pearl','Luxury','Iridescent pearly color on highlights.',[N('amount','Amount',0,1,.01,.5),N('scale','Spread',0,3,.01,1.2),N('speed','Shift',0,1,.01,.08)],{main:'amount',pro:1}),
  F('radialfocus','Radial focus','Blur','Sharp center, blurred edges rushing outward.',[N('amount','Amount',0,1,.01,.6),N('radius','Sharp radius',0,1,.01,.25),N('soft','Softness',.01,1,.01,.35),...CX],{main:'amount',pro:1}),
  F('streaks','Light streaks','Blur','Bright lights smear into horizontal streaks.',[N('amount','Amount',0,2,.01,.9),N('len','Length',1,12,.1,5),N('thr','From brightness',0,1,.01,.7),C('color','Tint','#cfe3ff')],{main:'amount',pro:1}),
  F('bokehblur','Bokeh blur','Blur','Lens blur where lights become round bokeh balls.',[N('amount','Amount',0,1,.01,1),N('radius','Size',1,40,.5,14,'px'),N('bright','Ball glow',0,1,.01,.6)],{main:'amount',pro:1}),
  F('filmemu','Film emulation','Color','Soft film curve, warm highlights and cool shadows.',[N('amount','Amount',0,1,.01,.85)],{main:'amount',pro:1}),
  F('sunset','Golden hour','Color','Warm sunset light over the whole shot.',[N('amount','Amount',0,1,.01,.8)],{main:'amount',pro:1}),
  F('moonlight','Moonlight','Color','Cool blue night look, good for sad and calm edits.',[N('amount','Amount',0,1,.01,.85)],{main:'amount',pro:1}),
  F('vintage70','Seventies','Color','Faded warm 70s photo colors with lifted blacks.',[N('amount','Amount',0,1,.01,.8)],{main:'amount',pro:1}),
  F('selcolor','Selective color','Color','Shift one color only, like turning green leaves orange.',[N('amount','Amount',0,1,.01,1),N('hue','Pick hue',0,360,1,120,'°'),N('range','Range',5,180,1,40,'°'),N('shift','Shift by',-180,180,1,-90,'°'),N('sat','Saturation',0,2,.01,1.1)],{main:'amount',pro:1}),
  F('comic','Comic book','Stylize','Bold ink outlines, flat colors and halftone dots.',[N('amount','Amount',0,1,.01,1),N('ink','Ink',0,1,.01,.9),N('dots','Dot size',3,16,.5,7)],{main:'amount',pro:1}),
  F('neonedges','Neon edges','Stylize','Edges glow in moving rainbow neon over a dark picture.',[N('amount','Amount',0,1,.01,1),N('dark','Picture left',0,1,.01,.25),N('speed','Color speed',0,4,.05,1)],{main:'amount',pro:1}),
  F('mosaic','Stained glass','Stylize','Turns the shot into colored glass cells with lead lines.',[N('amount','Amount',0,1,.01,1),N('cells','Cells',4,60,1,18),N('lead','Lead lines',0,.3,.005,.06)],{main:'amount',pro:1}),
  F('pointil','Pointillism','Stylize','Painted with small dots of color.',[N('amount','Amount',0,1,.01,1),N('size','Dot size',3,24,.5,8),C('color','Paper','#f4efe6')],{main:'amount',pro:1}),
  F('lowpoly','Low poly','Stylize','Flat triangles like a low-poly game.',[N('amount','Amount',0,1,.01,1),N('cells','Detail',4,60,1,22)],{main:'amount',pro:1}),
  F('gameboy','Retro handheld','Stylize','Four shades of green pixels, like an old handheld console.',[N('amount','Amount',0,1,.01,1),N('size','Pixel size',1,12,.5,3)],{main:'amount',pro:1}),
  F('blueprint','Blueprint','Stylize','White outlines on blueprint paper with a grid.',[N('amount','Amount',0,1,.01,1),N('grid','Grid',0,1,.01,.5)],{main:'amount',pro:1}),
  F('sunburst','Sunburst','Light','Rotating rays burst out from a point.',[N('amount','Amount',0,1.5,.01,.6),N('rays','Rays',4,40,1,14),N('falloff','Reach',.5,8,.1,2.5),N('speed','Spin',-3,3,.05,.4),C('color','Color','#ffd48a'),...CX],{main:'amount',pro:1}),
  F('caustics','Water light','Light','Moving pool caustics, like light under water.',[N('amount','Amount',0,1.5,.01,.45),N('scale','Size',1,12,.1,4),N('speed','Speed',0,3,.05,.8),C('color','Color','#bdf3ff')],{main:'amount',pro:1}),
  F('aurora','Aurora','Generate','Northern lights flow across the sky.',[N('amount','Amount',0,1.5,.01,.8),N('height','Height',0,1,.01,.65),N('speed','Speed',0,3,.05,.6),C('color','Color A','#3dffb0'),C('color2','Color B','#8a5bff')],{main:'amount',pro:1}),
  F('liquify','Liquify','Distort','The picture flows like liquid.',[N('amount','Amount',0,1,.01,.4),N('scale','Size',.5,8,.1,2.5),N('speed','Speed',0,3,.05,.6)],{main:'amount',pro:1}),
  F('vortex','Vortex','Distort','A spinning whirlpool that twists the center.',[N('amount','Amount',0,1,.01,.5),N('radius','Radius',.05,1,.01,.5),N('speed','Spin',-4,4,.05,1),...CX],{main:'amount',pro:1}),
  F('stretchy','Strip stretch','Distort','Random strips stretch sideways, glitch style.',[N('amount','Amount',0,1,.01,.3),N('rows','Strips',4,80,1,24),N('speed','Speed',0,20,.1,6)],{main:'amount',pro:1}),
  F('scantear','Scan tear','Glitch','A band tears sideways as it rolls down the frame.',[N('amount','Amount',0,1,.01,.6),N('speed','Speed',0,3,.05,.8),N('width','Band size',.02,.5,.005,.12)],{main:'amount',pro:1}),
  F('pixelmelt','Pixel melt','Glitch','Columns of pixels drip down the frame.',[N('amount','Amount',0,1,.01,.4),N('size','Column size',1,20,.5,6),N('speed','Speed',0,4,.05,1)],{main:'amount',pro:1}),
  F('signal','Signal lost','Glitch','Static, a rolling bar and a shaky picture, like a lost TV signal.',[N('amount','Amount',0,1,.01,.5),N('speed','Bar speed',0,3,.05,.8)],{main:'amount',pro:1}),
  F('filmgate','Film gate','Film','Projector look: gate weave, flicker and scratches.',[N('amount','Amount',0,1,.01,.8),N('weave','Weave',0,2,.01,1),N('flicker','Flicker',0,2,.01,1),N('scratch','Scratches',0,1,.01,.5)],{main:'amount',pro:1}),
  F('polaroid','Instant photo','Film','Faded instant-photo colors inside a white frame.',[N('amount','Amount',0,1,.01,1),N('border','Frame',0,.12,.002,.04),C('color','Frame color','#f5f3ee')],{main:'amount',pro:1}),
  F('petals','Petals','Generate','Cherry blossom petals drift down. Perfect for anime edits.',[N('amount','Amount',0,1,.01,1),N('density','Density',0,1,.01,.35),N('speed','Fall speed',0,3,.05,.7),C('color','Color','#ffb7d0')],{main:'amount',pro:1}),
  F('bubbles','Bubbles','Generate','Soap bubbles float up.',[N('amount','Amount',0,1,.01,.9),N('density','Density',0,1,.01,.3),N('speed','Speed',0,3,.05,.6)],{main:'amount',pro:1}),
  F('embers','Embers','Generate','Glowing embers rise and flicker.',[N('amount','Amount',0,1.5,.01,1),N('density','Density',0,1,.01,.4),N('speed','Speed',0,3,.05,.8),C('color','Color','#ff8a3c')],{main:'amount',pro:1}),
  F('hyperspace','Hyperspace','Generate','Stars stretch into streaks rushing past the camera.',[N('amount','Amount',0,1.5,.01,1),N('speed','Speed',0,4,.05,1.2),N('density','Density',0,1,.01,.5),C('color','Color','#dfe9ff'),...CX],{main:'amount',pro:1}),
  F('clouds','Drifting clouds','Generate','Soft clouds drift over the shot.',[N('amount','Amount',0,1,.01,.6),N('scale','Size',.5,8,.1,2),N('speed','Speed',0,3,.05,.5),C('color','Color','#ffffff')],{main:'amount',pro:1}),
  F('lasers','Laser show','Generate','Laser beams sweep from the bottom of the frame.',[N('amount','Amount',0,1.5,.01,.8),N('beams','Beams',1,12,1,6),N('speed','Speed',0,4,.05,1),C('color','Color A','#ff2bd6'),C('color2','Color B','#2bf3ff')],{main:'amount',pro:1}),
  F('hud','Sci-fi HUD','Generate','Rotating rings and ticks of a sci-fi heads-up display.',[N('amount','Amount',0,1,.01,.8),N('size','Size',.1,1,.01,.35),N('speed','Speed',-3,3,.05,.6),C('color','Color','#6cf6ff'),...CX],{main:'amount',pro:1}),
  F('recui','Camera REC','Generate','Viewfinder corners and a blinking red REC dot.',[N('amount','Amount',0,1,.01,1),N('margin','Margin',.02,.2,.005,.06)],{main:'amount'}),
  F('glitter','Glitter','Generate','Fine glitter sparkles all over the frame.',[N('amount','Amount',0,1.5,.01,.7),N('density','Density',0,1,.01,.4),N('speed','Twinkle',0,4,.05,1.5),C('color','Color','#fff3c4')],{main:'amount',pro:1}),
  // 0.9: more CapCut, After Effects and anime edit staples
  F('blurzoom','Blur zoom','Blur','CapCut blur zoom: zooms in with a radial blur. Keyframe it on a cut.',[N('amount','Amount',0,1,.01,.5),N('zoom','Zoom',0,1,.01,.3),...CX],{main:'amount'}),
  F('motiontile','Motion tile','Distort','After Effects motion tile: mirrors the edges so shakes and zooms never show black borders.',[N('scale','Scale',.3,1,.01,.85),S('mode','Edges',[[0,'Mirror'],[1,'Repeat']],0)],{main:'scale'}),
  F('speedlines','Speed lines','Generate','Anime speed lines rushing to the center. Great on impact frames.',[N('amount','Amount',0,1,.01,.7),N('count','Lines',20,200,1,90),N('inner','Clear center',0,.9,.01,.35),N('speed','Speed',0,8,.1,4),C('color','Color','#ffffff'),...CX],{main:'amount'}),
  F('manga','Manga ink','Stylize','Black ink lines and screentone dots, like a manga page.',[N('amount','Amount',0,1,.01,1),N('ink','Ink',0,2,.01,1),N('dots','Dot size',2,14,.5,6)],{main:'amount'}),
  F('shockwave','Shockwave','Distort','A ring of distortion that blasts out from a point. Keyframe Progress on a drop.',[N('progress','Progress',0,1,.01,.35),N('strength','Strength',0,.2,.001,.05),N('width','Width',.01,.4,.005,.1),...CX],{main:'progress'}),
  F('droste','Infinite zoom','Distort','Endless tunnel of the frame inside itself.',[N('amount','Amount',0,1,.01,1),N('scale','Inner size',.2,.9,.01,.5),N('speed','Speed',-2,2,.01,.3)],{main:'amount'}),
  F('blockglitch','Block glitch','Glitch','Blocks of the frame jump sideways and split colours.',[N('amount','Amount',0,1,.01,.5),N('size','Block size',4,80,1,22),N('freq','Changes per second',1,30,1,12)],{main:'amount'}),
  F('noir','Noir','Color','Hard black and white with crushed blacks and grain.',[N('amount','Amount',0,1,.01,1),N('contrast','Contrast',0,2,.01,1.3),N('grain','Grain',0,1,.01,.25)],{main:'amount'}),
  F('crossprocess','Cross process','Color','Film cross-processing: yellow highlights, cyan shadows, punchy contrast.',[N('amount','Amount',0,1,.01,.7)],{main:'amount'}),
  F('cyberpunk','Cyberpunk','Color','Neon magenta and cyan grade for night city shots.',[N('amount','Amount',0,1,.01,.75),N('glow','Highlight glow',0,1,.01,.3)],{main:'amount'}),
  F('daytonight','Day to night','Color','Turns daylight into blue moonlight.',[N('amount','Amount',0,1,.01,.8),N('dark','Darkness',0,1,.01,.55)],{main:'amount'}),
  F('circlemask','Shape mask','Stylize','Shows the clip inside a circle or rounded box, like the CapCut mask.',[S('shape','Shape',[[0,'Circle'],[1,'Rounded box'],[2,'Heart']],0),N('size','Size',.05,1.5,.01,.6),N('soft','Feather',0,.5,.005,.02),N('round','Corner',0,.5,.01,.15),...CX],{main:'size'}),
  F('edgefade','Edge fade','Stylize','Feathers the edges to transparent, for soft overlays.',[N('amount','Amount',0,.5,.005,.15)],{main:'amount'}),
  F('rgbshake','RGB shake','Glitch','Red, green and blue jitter apart on their own, like a shaky VHS.',[N('amount','Amount',0,1,.01,.5),PX('dist','Distance',0,80,.5,14),N('freq','Speed',1,40,1,18)],{main:'amount'}),
  F('pinch','Pinch','Distort','Pulls the image in toward a point.',[N('amount','Amount',0,1,.01,.5),N('radius','Radius',.05,1,.01,.5),...CX],{main:'amount'}),
  F('scanpulse','Scan pulse','Light','A bright scan line sweeps across the frame.',[N('amount','Amount',0,1,.01,.7),N('speed','Sweeps per second',.1,4,.05,.8),N('width','Width',.005,.3,.005,.06),C('color','Color','#7fe7ff'),S('dir','Direction',[[0,'Down'],[1,'Across']],0)],{main:'amount'}),
  // 0.6: from Resolve
  F('colormatch','Shot match','Color','Per channel gain and offset. Use Shot match in the Color tab to match one clip to another.',[N('amount','Amount',0,1,.01,1),N('rg','Red gain',0,3,.01,1),N('gg','Green gain',0,3,.01,1),N('bg','Blue gain',0,3,.01,1),N('ro','Red offset',-1,1,.005,0),N('go','Green offset',-1,1,.005,0),N('bo','Blue offset',-1,1,.005,0)],{main:'amount'}),
  F('relight','Relight','Light','Adds a light into the shot after filming, shaped by the surfaces in the picture.',[N('amount','Light',0,3,.01,1.2),N('ambient','Darken the rest',0,1,.01,.35),N('radius','Size',.05,1.5,.01,.45),N('shape','Surface detail',0,1,.01,.5),...CX,C('color','Light color','#ffd3a1')],{main:'amount'}),
  F('filmlook','Film look creator','Film','One effect for a full film print: halation, bloom, film contrast, grain, gate weave and vignette.',[N('amount','Amount',0,1,.01,.8),N('halation','Halation',0,1,.01,.5),N('bloom','Bloom',0,1,.01,.3),N('grain','Grain',0,1,.01,.35),N('vignette','Vignette',0,1,.01,.35),N('weave','Gate weave',0,1,.01,.2),N('warm','Warmth',-1,1,.01,.2),N('curve','Film contrast',0,1,.01,.5)],{main:'amount',pro:1}),
  // 0.5: Luxury
  F('gold','Gold foil','Luxury','Turns the shot or text into polished gold with a moving shine.',[N('amount','Amount',0,1,.01,.9),N('shine','Shine',0,1,.01,.6),N('speed','Shine speed',0,3,.01,.6),N('warm','Warmth',0,1,.01,.5),N('contrast','Contrast',0,1,.01,.5)],{main:'amount'}),
  F('chrome','Liquid chrome','Luxury','Mirror like silver with flowing reflections.',[N('amount','Amount',0,1,.01,.9),N('bands','Reflections',1,8,.1,3),N('speed','Flow',0,3,.01,.3),C('tint','Tint','#cfe3ff')],{main:'amount',pro:1}),
  F('glint','Diamond glints','Luxury','Sparkling star glints on the brightest spots.',[N('amount','Amount',0,1,.01,.7),PX('size','Size',4,80,.5,26),N('thr','Threshold',0,1,.01,.6),N('speed','Twinkle',0,5,.01,1.5),C('color','Color','#fff6dc')],{main:'amount',pro:1}),
  F('goldust','Gold dust','Luxury','Floating golden particles that catch the light.',[N('amount','Amount',0,1,.01,.6),PX('size','Size',1,20,.1,4),N('speed','Speed',0,2,.01,.4),C('color','Color','#ffcf6b')],{main:'amount'}),
  F('promist','Pro-Mist','Luxury','Black Pro-Mist filter: soft blooming highlights and gentle blacks.',[N('amount','Strength',0,1,.01,.5),PX('radius','Diffusion',4,120,.5,30),N('lift','Black lift',0,.3,.005,.06),C('color','Tint','#fff1e0')],{main:'amount'}),
  F('velvet','Velvet grade','Luxury','Rich, deep, expensive look with matte blacks.',[N('amount','Amount',0,1,.01,.8),N('matte','Matte blacks',0,1,.01,.5),N('warm','Warm highlights',0,1,.01,.5)],{main:'amount'}),
  F('champagne','Champagne bokeh','Luxury','Golden out of focus lights rising slowly.',[N('amount','Amount',0,1,.01,.6),PX('size','Size',6,120,1,40),N('speed','Rise speed',0,2,.01,.35),C('color','Color','#ffd59a')],{main:'amount'}),
  F('shinesweep','Shine sweep','Luxury','A glossy shine passing across bright parts and text.',[N('amount','Intensity',0,2,.01,1.2),N('angle','Angle',0,180,1,60),N('width','Width',.01,.4,.005,.08),N('speed','Speed',0,3,.01,.7),C('color','Color','#fff4d6')],{main:'amount'}),
  F('reflect','Floor reflection','Luxury','Mirrors the subject onto a glossy floor.',[N('pos','Floor',0,1,.01,.62),N('amount','Opacity',0,1,.01,.45),N('fade','Fade',0,1,.01,.35),N('blur','Blur',0,1,.01,.3)],{main:'amount',pro:1}),
  F('bevel','Bevel','Luxury','Raised, lit edges for logos and text.',[N('amount','Depth',0,2,.01,1),PX('size','Size',1,30,.5,6),N('angle','Light angle',0,360,1,135),N('shine','Shine',0,1,.01,.5)],{main:'amount'}),
  F('stainedglass','Stained glass','Stylize','Turns the picture into glowing glass panes with dark lead lines.',[N('amount','Amount',0,1,.01,1),N('size','Panes',4,60,1,18),N('line','Lines',0,1,.01,.4)],{main:'amount'}),
  F('crystal','Crystal','Distort','Looks through a cut crystal: the picture breaks into shards.',[N('amount','Amount',0,2,.01,.8),N('size','Shards',3,40,1,10)],{main:'amount'}),
  F('cmyk','CMYK print','Stylize','Magazine print: four rotated ink dot screens.',[N('amount','Amount',0,1,.01,1),N('size','Dot size',2,30,.5,7)],{main:'amount'}),
  F('risograph','Risograph','Stylize','Two-ink zine print with grain and misregistration.',[N('amount','Amount',0,1,.01,1),N('shift','Misregister',0,3,.01,.8),C('ink1','First ink','#ff48b0'),C('ink2','Second ink','#0078bf')],{main:'amount'}),
  F('paper','Paper texture','Film','Prints the picture onto warm paper with fibers.',[N('amount','Amount',0,1,.01,.7)],{main:'amount'}),
  F('inkwash','Ink wash','Stylize','Brush and ink painting on paper.',[N('amount','Amount',0,1,.01,1),N('edges','Line strength',0,3,.01,1),C('tint','Ink tint','#2b3a55')],{main:'amount'}),
  F('contour','Topographic lines','Stylize','Map-like contour lines that follow brightness and can flow.',[N('amount','Amount',0,1,.01,1),N('lines','Lines',2,40,1,12),N('speed','Flow',0,3,.01,.2),N('dark','Darken',0,1,.01,.3),C('color','Line color','#7cf7ff')],{main:'amount'}),
  F('raindrops','Raindrops on lens','Distort','Water drops on the lens that bend the picture and slide.',[N('amount','Amount',0,2,.01,1),N('size','Drop size',2,20,.1,6),N('speed','Slide speed',0,3,.01,.4)],{main:'amount'}),
  F('underwater','Underwater','Distort','Wavy water, blue light and caustic shimmer.',[N('amount','Amount',0,1,.01,1)],{main:'amount'}),
  F('dreamglow','Dream glow','Light','Soft, hazy bloom with a pastel tint.',[N('amount','Amount',0,1,.01,.8),N('radius','Softness',.1,4,.01,1.2),C('tint','Tint','#ffd9ec')],{main:'amount'}),
  F('pixelrain','Pixel rain','Glitch','Columns of pixels drip down the frame.',[N('amount','Amount',0,1,.01,.6),N('size','Column width',1,40,1,6),N('speed','Speed',0,4,.01,1)],{main:'amount'}),
  F('jpeg','JPEG crush','Glitch','Blocky, over-compressed digital look.',[N('amount','Amount',0,1,.01,.7),N('size','Block size',4,64,1,16),N('levels','Colors',2,16,1,6),N('speed','Change speed',0,30,.1,8)],{main:'amount'}),
  F('aura','Aura glow','Light','A glowing outline around cut-out people, text and stickers.',[N('amount','Amount',0,2,.01,1),N('size','Size',2,80,1,24),N('speed','Pulse',0,4,.01,.6),C('color','Color','#9a7bff')],{main:'amount'}),
  F('sticker','Sticker border','Stylize','A thick white border and shadow, so a cut-out person looks like a sticker.',[N('amount','Amount',0,1,.01,1),N('size','Border',1,40,.5,10),N('shadow','Shadow',0,40,.5,10),C('color','Border color','#ffffff')],{main:'amount'}),
  F('plasma','Plasma','Generate','Flowing psychedelic color that can fill the frame or blend over it.',[N('amount','Amount',0,1,.01,.6),N('scale','Scale',.5,12,.1,4),N('speed','Speed',0,4,.01,.6),N('hue','Hue',0,360,1,0),Object.assign({}, BLEND, {d:4})],{main:'amount'}),
];
['outline','shadow','longshadow','aura','sticker','glowedge'].forEach(id => { const f = D.FX.find(x => x.id === id); if (f) f.alpha = 1; });
D.FX.forEach(f => { if (f.main) f.p.push(S('drive','Animate',D.DRIVES,f.drive || 0), N('rate','Animate speed',.1,20,.1,f.drive ? 10 : 2)); });
/* 1.1: a richer Pro set. Core keeps the everyday basics (shake, zoom, blur, glow, color fixes, wipes, film grain, keying). */
const PRO_EXTRA = ['gold','goldust','champagne','shinesweep','bevel',
  'handheld','jitter','zoombounce','swing','wobble','orbit','breathe','squash','bounce','tilt','weave','twitch',
  'swing3d','tumble','float3d',
  'spinblur','focus','frosted','unsharp','prismblur','blurzoom',
  'splittone','chmix','tritone','duotone','photofilter','leavecolor','solarize','huecycle','clarity','colorama','changecolor','thermal','nightvision','xray','infrared','dehaze','noir','crossprocess','cyberpunk','daytonight','colormatch',
  'deepglow','neon','emboss','toon','hexpix','sketch','hatch','dither','lcd','roughen','splitscreen','popart','watercolor','griddler','venetian','manga',
  'expulse','prism','spotlight','anamorphic','rainbow','disco','negflash','colorstrobe','lensdirt','scanpulse','relight',
  'bulge','fisheye','spherize','polar','kaleido','offset','heat','flag','displace','pixelstretch','dollyzoom','motiontile','shockwave','droste','pinch',
  'chromatic','badtv','shiftch','interlace','compress','wavyrgb','hologram','blockglitch','rgbshake',
  'filmburn','bleach','dust','blink','echo',
  'sparkle','meshgrad','stars','radiowaves','beam','matrix','fog','fire','smoke','hearts','confetti','speedlines'];
D.FX.forEach(f => { if (PRO_EXTRA.includes(f.id)) f.pro = 1; });
D.FX_CATS = ['Luxury','Motion','3D','Blur','Color','Stylize','Light','Distort','Glitch','Film','Time','Keying','Generate'];

/* One-click presets: several effects at once */
D.PRESETS = [
  {n:'Handheld', g:'Shake', d:'Gentle, natural camera feel.', fx:[['handheld',{amount:10,speed:.6,rot:.6}]]},
  {n:'Hard hit', g:'Shake', d:'Big shake on each beat.', fx:[['shake',{amount:1,ampX:45,ampY:40,rot:3,zoom:.06,freq:22,blur:.4,drive:1,rate:8}]]},
  {n:'Impact', g:'Shake', d:'One hard hit when the clip starts.', fx:[['shake',{amount:1.2,ampX:60,ampY:50,rot:4,zoom:.1,freq:24,blur:.5,drive:6,rate:5}]]},
  {n:'Earthquake', g:'Shake', d:'Constant heavy rumble.', fx:[['shake',{amount:1,ampX:32,ampY:28,rot:2,zoom:.03,freq:26,blur:.3}]]},
  {n:'Side shake', g:'Shake', d:'Side to side on beats.', fx:[['shake',{amount:1,ampX:40,ampY:0,rot:0,zoom:0,freq:18,blur:.5,drive:1,rate:8}]]},
  {n:'Vertical shake', g:'Shake', d:'Up and down on beats.', fx:[['shake',{amount:1,ampX:0,ampY:40,rot:0,zoom:0,freq:18,blur:.5,drive:1,rate:8}]]},
  {n:'Rotation shake', g:'Shake', d:'Twisting shake on beats.', fx:[['shake',{amount:1,ampX:6,ampY:6,rot:8,zoom:.04,freq:16,blur:.3,drive:1,rate:8}]]},
  {n:'Bass drop', g:'Shake', d:'Shake, zoom punch and blur on beats.', fx:[['shake',{amount:1.3,ampX:60,ampY:55,rot:4,zoom:.08,freq:24,blur:.6,drive:1,rate:7}],['zoompulse',{amount:.18,drive:1,rate:9}]]},
  {n:'Jitter chaos', g:'Shake', d:'Random jumps with RGB and blur.', fx:[['jitter',{amount:.6,fps:10,rgb:1,blur:1}]]},
  {n:'Beat punch', g:'Hits', d:'Zoom bounce and flash together.', fx:[['zoombounce',{amount:.15,spring:18}],['flash',{amount:.45,drive:1,rate:12}]]},
  {n:'Glitch hit', g:'Hits', d:'RGB split and glitch on beats.', fx:[['rgb',{amount:18,drive:1,rate:8}],['glitch',{amount:.7,drive:1,rate:8}]]},
  {n:'Strobe drop', g:'Hits', d:'Strobe, invert and shake on beats.', fx:[['invert',{amount:1,drive:1,rate:14}],['shake',{amount:.8,ampX:30,ampY:30,rot:2,zoom:.04,freq:20,blur:.3,drive:1,rate:8}]]},
  {n:'Anime glow', g:'Looks', d:'Glow, vibrance and soft streaks.', fx:[['glow',{amount:1,radius:28,thr:.5}],['vibrance',{vib:.5}],['glare',{amount:.5,thr:.75,len:300}]]},
  {n:'Phonk night', g:'Looks', d:'Crushed contrast, purple tint, grain.', fx:[['curves',{sh:-.25,mid:0,hi:.15}],['duotone',{amount:.45,dark:'#0b0014',light:'#c33bff'}],['grain',{amount:.3}]]},
  {n:'Dreamcore', g:'Looks', d:'Soft glow, haze and bokeh.', fx:[['deepglow',{amount:.7,radius:80,thr:.4}],['fade',{amount:.2}],['bokeh',{amount:.35}]]},
  {n:'VHS memory', g:'Looks', d:'Tape, scan lines and grain.', fx:[['vhs',{amount:.7}],['scanlines',{amount:.25}],['grain',{amount:.3}]]},
  {n:'Cinematic', g:'Looks', d:'Bars, teal and orange split tone, grain.', fx:[['letterbox',{amount:.12}],['splittone',{amount:.5,shc:'#0f6f7a',hic:'#ffa64d'}],['grain',{amount:.18}],['vignette',{amount:.35}]]},
  {n:'Cyber glitch', g:'Looks', d:'Chromatic, glitch blocks and neon.', fx:[['chromatic',{amount:.4}],['glitch',{amount:.35}],['neon',{amount:.6,color:'#00e5ff'}]]},
  {n:'Old movie', g:'Looks', d:'Old film, gate weave and vignette.', fx:[['oldfilm',{amount:.8}],['weave',{amount:2}],['vignette',{amount:.55}]]},
  {n:'Comic book', g:'Looks', d:'Cartoon colors and halftone dots.', fx:[['toon',{levels:5,edge:1}],['halftone',{size:6,color:1}]]},
  {n:'Twitch drop', g:'Hits', d:'Twitch punches with zoom blur on every beat.', fx:[['twitch',{amount:1.2,slide:90,scale:.18,rot:5,hits:8,rgb:1,blur:1,drive:1,rate:9}],['zoomblur',{amount:.25,drive:1,rate:10}]]},
  {n:'Velocity hit', g:'Hits', d:'Speed punch: zoom, shake and RGB on beats.', fx:[['zoombounce',{amount:.22,spring:16}],['shake',{amount:.8,ampX:30,ampY:24,rot:2,zoom:.05,freq:22,blur:.5,drive:1,rate:9}],['rgb',{amount:14,drive:1,rate:9}]]},
  {n:'Starlight', g:'Hits', d:'Starglow bursts with a flash on beats.', fx:[['starglow',{amount:1.6,thr:.6,len:220,drive:1,rate:8}],['flash',{amount:.25,drive:1,rate:12}]]},
  {n:'Gold luxe', g:'Luxury', d:'Velvet grade, gold dust and diamond glints.', fx:[['velvet',{amount:.8,matte:.4,warm:.6}],['goldust',{amount:.45}],['glint',{amount:.6,thr:.7}]]},
  {n:'Black tie', g:'Luxury', d:'Silver black and white with soft bloom and shine.', fx:[['bw',{contrast:.25}],['promist',{amount:.45,radius:34}],['shinesweep',{amount:.9}]]},
  {n:'Champagne night', g:'Luxury', d:'Warm Pro-Mist, golden bokeh and starglow.', fx:[['promist',{amount:.5,radius:40}],['champagne',{amount:.55}],['starglow',{amount:.8,thr:.75,len:120}]]},
  {n:'Runway', g:'Luxury', d:'Teal and orange, anamorphic streaks, bars.', fx:[['tealorange',{amount:.65}],['anamorphic',{amount:.9,thr:.75}],['letterbox',{amount:.12}]]},
  {n:'Gold title', g:'Luxury', d:'Gold foil with bevel and shine for text and logos.', fx:[['gold',{amount:.95,shine:.8}],['bevel',{amount:1,size:5}],['glow',{amount:.5,radius:18,thr:.7,color:'#ffd27a'}]]}
];
D.PRESET_GROUPS = ['Luxury','Shake','Hits','Looks'];

/* Transitions. pro ones need a Pro plan. */
/* Transitions between two clips: the end of one clip and the start of the next play together and blend.
   m = shader mode, dir = direction for moves and wipes. */
D.XTRANS = [
  {id:'cross', n:'Crossfade', m:0, c:'Basic'}, {id:'dipblack', n:'Dip to black', m:1, c:'Basic'}, {id:'dipwhite', n:'Dip to white', m:2, c:'Basic'},
  {id:'flash', n:'Flash cut', m:3, c:'Basic'}, {id:'blurx', n:'Blur dissolve', m:17, c:'Basic'}, {id:'dissolve', n:'Noise dissolve', m:13, c:'Basic'},
  {id:'pushL', n:'Push left', m:4, dir:[-1,0], c:'Moves'}, {id:'pushR', n:'Push right', m:4, dir:[1,0], c:'Moves'}, {id:'pushU', n:'Push up', m:4, dir:[0,1], c:'Moves'}, {id:'pushD', n:'Push down', m:4, dir:[0,-1], c:'Moves'},
  {id:'coverL', n:'Slide over', m:5, dir:[-1,0], c:'Moves'}, {id:'coverU', n:'Slide up over', m:5, dir:[0,1], c:'Moves'},
  {id:'whipxL', n:'Whip pan left', m:6, dir:[-1,0], c:'Moves', pro:1}, {id:'whipxR', n:'Whip pan right', m:6, dir:[1,0], c:'Moves', pro:1}, {id:'whipxU', n:'Whip pan up', m:6, dir:[0,1], c:'Moves', pro:1},
  {id:'zoomx', n:'Zoom through', m:7, c:'Moves', pro:1}, {id:'zoomoutx', n:'Zoom out through', m:8, c:'Moves', pro:1}, {id:'spinx', n:'Spin through', m:9, c:'Moves', pro:1},
  {id:'stretchx', n:'Stretch', m:23, dir:[1,0], c:'Moves', pro:1}, {id:'flipx3', n:'Card flip', m:22, c:'Moves', pro:1}, {id:'cube', n:'Cube turn', m:24, c:'Moves', pro:1},
  {id:'door', n:'Doorway', m:26, c:'Moves', pro:1}, {id:'shutter', n:'Shutter', m:30, c:'Moves'},
  {id:'wipexL', n:'Wipe left', m:10, dir:[-1,0], c:'Wipes'}, {id:'wipexR', n:'Wipe right', m:10, dir:[1,0], c:'Wipes'}, {id:'wipexU', n:'Wipe up', m:10, dir:[0,1], c:'Wipes'}, {id:'wipediag', n:'Diagonal wipe', m:10, dir:[.707,.707], c:'Wipes'},
  {id:'irisx', n:'Circle reveal', m:11, c:'Wipes'}, {id:'clockx', n:'Clock wipe', m:12, c:'Wipes'}, {id:'lumax', n:'Luma fade', m:14, c:'Wipes', pro:1},
  {id:'blindsx', n:'Blinds', m:28, c:'Wipes'}, {id:'grid', n:'Squares', m:20, c:'Wipes', pro:1}, {id:'ink', n:'Ink spread', m:29, c:'Wipes', pro:1},
  {id:'glitchx', n:'Glitch cut', m:15, c:'Glitch', pro:1}, {id:'pixelx', n:'Pixelate', m:16, c:'Glitch'}, {id:'rgbx', n:'RGB split', m:31, c:'Glitch', pro:1},
  {id:'ripplex', n:'Water ripple', m:18, c:'Glitch', pro:1}, {id:'swirl', n:'Swirl', m:27, c:'Glitch', pro:1}, {id:'warp', n:'Liquid warp', m:21, c:'Glitch', pro:1},
  {id:'burnx', n:'Film burn', m:19, c:'Light', pro:1}, {id:'leak', n:'Light leak', m:25, c:'Light', pro:1}, {id:'flare', n:'Lens flare', m:32, c:'Light', pro:1},
  {id:'chromaz', n:'Chroma zoom', m:33, c:'Glitch', pro:1}, {id:'shake', n:'Impact shake', m:34, c:'Moves', pro:1}
];
(() => {
  const have = new Set(D.XTRANS.map(t => t.id)), DI = [['L','left',[-1,0]],['R','right',[1,0]],['U','up',[0,1]],['D','down',[0,-1]],['UL','up left',[-.707,.707]],['UR','up right',[.707,.707]],['DL','down left',[-.707,-.707]],['DR','down right',[.707,-.707]]];
  [['push','Push',4,'Moves',0],['cover','Slide over',5,'Moves',0],['whipx','Whip pan',6,'Moves',1],['wipex','Wipe',10,'Wipes',0],['stretchx','Stretch',23,'Moves',1]].forEach(([k, n, m, c, pro]) => DI.forEach(([d, dn, dir]) => {
    const id = k + d; if (have.has(id) || (k === 'wipex' && d === 'UR')) return; D.XTRANS.push({id, n:n + ' ' + dn, m, dir, c, pro});
  }));
})();
D.TRANS = [
  {id:'none', n:'None'},
  {id:'fade', n:'Fade'}, {id:'dark', n:'Dip to black'}, {id:'white', n:'Dip to white'}, {id:'flash', n:'Flash'},
  {id:'zoomin', n:'Zoom in'}, {id:'zoomout', n:'Zoom out'}, {id:'bounce', n:'Pop'}, {id:'drop', n:'Drop'},
  {id:'slideL', n:'Slide left'}, {id:'slideR', n:'Slide right'}, {id:'slideU', n:'Slide up'}, {id:'slideD', n:'Slide down'},
  {id:'whipL', n:'Whip left'}, {id:'whipR', n:'Whip right'}, {id:'whipU', n:'Whip up'}, {id:'whipD', n:'Whip down'},
  {id:'blur', n:'Blur'}, {id:'zoomblur', n:'Zoom blur'}, {id:'spin', n:'Spin'}, {id:'spinzoom', n:'Spin zoom'},
  {id:'flip', n:'3D flip'}, {id:'flipx', n:'3D flip up', pro:1}, {id:'squeeze', n:'Squeeze'}, {id:'tvoff', n:'TV off'},
  {id:'wipeL', n:'Wipe left'}, {id:'wipeR', n:'Wipe right'}, {id:'wipeU', n:'Wipe up'}, {id:'wipeD', n:'Wipe down'},
  {id:'iris', n:'Circle reveal'}, {id:'barn', n:'Barn door'}, {id:'clock', n:'Clock wipe', pro:1}, {id:'blinds', n:'Blinds', pro:1}, {id:'luma', n:'Luma fade', pro:1},
  {id:'glitch', n:'Glitch'}, {id:'rgb', n:'RGB split'}, {id:'pixel', n:'Pixelate'}, {id:'shake', n:'Shake hit'}, {id:'burn', n:'Film burn'},
  {id:'twirl', n:'Twirl', pro:1}, {id:'ripple', n:'Ripple', pro:1}
];

/* More intro and outro transitions, built from recipes: m move [x,y] of the frame size, z zoom, rot degrees, rx/ry 3D turn,
   sx/sy squeeze, a fade, blur, zb zoom blur, db [length, angle] direction blur, rgb, gl glitch, px pixels, ov [r,g,b,amount] color,
   tm [mask type, param], tw twirl, rip ripple, shk shake, burn, fl flash, e easing (out, quad, back, bounce, lin) */
(() => {
  const TR = D.TRX = {}, add = (id, n, c, r, pro) => { TR[id] = r; D.TRANS.push({id, n, c, pro:pro ? 1 : 0, rx:1}); };
  const old = {fade:'Basic', dark:'Basic', white:'Basic', flash:'Light', zoomin:'Moves', zoomout:'Moves', bounce:'Moves', drop:'Moves', slideL:'Moves', slideR:'Moves', slideU:'Moves', slideD:'Moves', whipL:'Moves', whipR:'Moves', whipU:'Moves', whipD:'Moves', blur:'Basic', zoomblur:'Moves', spin:'Moves', spinzoom:'Moves', flip:'3D', flipx:'3D', squeeze:'Moves', tvoff:'Light', wipeL:'Wipes', wipeR:'Wipes', wipeU:'Wipes', wipeD:'Wipes', iris:'Wipes', barn:'Wipes', clock:'Wipes', blinds:'Wipes', luma:'Wipes', glitch:'Glitch', rgb:'Glitch', pixel:'Glitch', shake:'Glitch', burn:'Light', twirl:'Distort', ripple:'Distort'};
  D.TRANS.forEach(t => { t.c ||= old[t.id] || 'Basic'; });
  const DIRS = [['L','left',[-1,0]],['R','right',[1,0]],['U','up',[0,-1]],['D','down',[0,1]],['UL','up left',[-.7,-.7]],['UR','up right',[.7,-.7]],['DL','down left',[-.7,.7]],['DR','down right',[.7,.7]]];
  const ang = d => Math.round(Math.atan2(d[1], d[0]) * 180 / Math.PI);
  // moves in eight directions
  DIRS.forEach(([k, nm, d]) => {
    if (k.length > 1) add('sl' + k, 'Slide ' + nm, 'Moves', {m:[-d[0], -d[1]]});
    add('pb' + k, 'Push blur ' + nm, 'Moves', {m:[-d[0], -d[1]], db:[180, ang(d)], e:'quad'});
    add('ss' + k, 'Soft slide ' + nm, 'Moves', {m:[-d[0] * .25, -d[1] * .25], a:1});
    add('el' + k, 'Elastic ' + nm, 'Moves', {m:[-d[0], -d[1]], e:'back'});
    add('bn' + k, 'Bounce in ' + nm, 'Moves', {m:[-d[0], -d[1]], e:'bounce'});
    if (k.length > 1) add('wh' + k, 'Whip ' + nm, 'Moves', {m:[-d[0], -d[1]], db:[260, ang(d)], e:'quad'});
    add('zt' + k, 'Zoom through ' + nm, 'Moves', {m:[-d[0] * .3, -d[1] * .3], z:.8, zb:.4, a:.8});
    add('ro' + k, 'Roll ' + nm, 'Moves', {m:[-d[0], -d[1]], rot:d[0] ? 90 * d[0] : 90 * d[1], e:'out'});
    add('wd' + k, 'Wipe ' + nm, 'Wipes', {tm:[1, ang(d) * Math.PI / 180 + Math.PI]});
    add('sw' + k, 'Soft wipe ' + nm, 'Wipes', {tm:[1, ang(d) * Math.PI / 180 + Math.PI], blur:20, a:.3});
    add('gw' + k, 'Glitch slide ' + nm, 'Glitch', {m:[-d[0] * .5, -d[1] * .5], gl:1, rgb:30, e:'quad'}, 1);
  });
  // zooms
  [['zi','Zoom in',.8],['zx','Big zoom',2],['zo','Zoom out',-.7],['zs','Small zoom',.25]].forEach(([k, n, z]) => {
    add(k + 'b', n + ' blur', 'Moves', {z, zb:.5, a:.6});
    add(k + 'r', n + ' RGB', 'Glitch', {z, rgb:45, a:.5});
    add(k + 's', n + ' spin', 'Moves', {z, rot:180, a:.5});
    add(k + 'f', n + ' flash', 'Light', {z, ov:[1, 1, 1, 1], fl:1});
    add(k + 'g', n + ' glitch', 'Glitch', {z, gl:1, rgb:25}, 1);
    add(k + 'k', n + ' to black', 'Basic', {z, ov:[0, 0, 0, 1]});
    add(k + 'w', n + ' to white', 'Basic', {z, ov:[1, 1, 1, 1]});
  });
  // spins
  [[90,'Quarter turn'],[180,'Half spin'],[360,'Full spin'],[720,'Double spin'],[-180,'Spin back'],[-360,'Full spin back']].forEach(([d, n], i) => {
    add('sp' + i, n, 'Moves', {rot:d, z:-.4, a:.6});
    add('spz' + i, n + ' zoom', 'Moves', {rot:d, z:1.2, zb:.4, a:.3});
    add('spb' + i, n + ' blur', 'Moves', {rot:d, blur:30, a:.5});
  });
  // 3D
  [['fy','Flip',0,1],['fyb','Flip back',0,-1],['fx','Tilt flip',1,0],['fxb','Tilt flip back',-1,0]].forEach(([k, n, x, y]) => {
    add(k + '1', n, '3D', {rx:x * 90, ry:y * 90});
    add(k + '2', n + ' zoom', '3D', {rx:x * 90, ry:y * 90, z:-.4, a:.4});
    add(k + '3', n + ' spin', '3D', {rx:x * 80, ry:y * 80, rot:45, a:.5});
    add(k + '4', n + ' slide', '3D', {rx:x * 60, ry:y * 60, m:[y * -.6, x * .6]}, 1);
  });
  [['dr','Door swing',{ry:80, m:[-.35, 0]}],['dl','Door swing back',{ry:-80, m:[.35, 0]}],['cb','Cube left',{ry:-90, m:[.5, 0]}],['cr','Cube right',{ry:90, m:[-.5, 0]}],['cu','Cube up',{rx:90, m:[0, .5]}],['cd','Cube down',{rx:-90, m:[0, -.5]}],
   ['tb','Tumble',{rx:60, ry:60, rot:40, a:.6}],['pg','Page turn',{ry:100, m:[-.25, 0], sx:.2}],['fl','Fall back',{rx:75, z:-.3, a:.5}],['lf','Lift up',{rx:-75, m:[0, .3], a:.5}],['sw3','Swing in',{ry:60, rot:-15, a:.6}],['pr','Perspective push',{ry:40, z:.5, zb:.3, a:.4}]]
    .forEach(([k, n, r], i) => add('t3' + k, n, '3D', r, i > 5));
  // masks and wipes
  [4, 6, 10, 12, 16, 24].forEach(nb => add('bl' + nb, 'Blinds ' + nb, 'Wipes', {tm:[5, nb]}));
  add('irb', 'Circle reveal blur', 'Wipes', {tm:[2, 0], blur:25}); add('irf', 'Circle reveal flash', 'Wipes', {tm:[2, 0], ov:[1, 1, 1, .8]});
  add('irz', 'Circle zoom', 'Wipes', {tm:[2, 0], z:.4}); add('barz', 'Barn door zoom', 'Wipes', {tm:[3, 0], z:.3}); add('barb', 'Barn door blur', 'Wipes', {tm:[3, 0], blur:20});
  add('clz', 'Clock zoom', 'Wipes', {tm:[4, 0], z:.3}); add('clf', 'Clock flash', 'Wipes', {tm:[4, 0], ov:[1, 1, 1, .7]}, 1);
  add('lmz', 'Luma zoom', 'Wipes', {tm:[6, 0], z:.3}, 1); add('lmb', 'Luma blur', 'Wipes', {tm:[6, 0], blur:25}, 1);
  // glitch
  [['Light',.4],['Medium',.7],['Heavy',1]].forEach(([n, v], i) => {
    add('gt' + i, n + ' glitch', 'Glitch', {gl:v, rgb:v * 40});
    add('gp' + i, n + ' pixel glitch', 'Glitch', {gl:v, px:v * 60});
    add('gs' + i, n + ' glitch shake', 'Glitch', {gl:v, shk:v * 60, rgb:v * 30}, i > 0);
    add('rs' + i, n + ' RGB shake', 'Glitch', {rgb:v * 70, shk:v * 40});
  });
  [8, 20, 40, 90].forEach(s => add('px' + s, 'Mosaic ' + s, 'Glitch', {px:s, a:.3}));
  add('pxz', 'Mosaic zoom', 'Glitch', {px:50, z:.6}); add('dg', 'Data glitch', 'Glitch', {gl:1, px:30, rgb:60, e:'lin'}, 1);
  // light
  [['White','#ffffff'],['Gold','#ffc24a'],['Red','#ff2a3a'],['Blue','#2a7bff'],['Purple','#9a4bff'],['Green','#2aff8a'],['Pink','#ff5fc8'],['Orange','#ff8a2a'],['Cyan','#2ae4ff'],['Black','#000000']].forEach(([n, h]) => {
    const c = [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
    add('dip' + n.toLowerCase(), 'Dip to ' + n.toLowerCase(), 'Basic', {ov:c.concat(1)});
    if (n !== 'Black') add('fl' + n.toLowerCase(), n + ' flash', 'Light', {ov:c.concat(1), fl:1, e:'quad'});
    if (n !== 'Black' && n !== 'White') add('lk' + n.toLowerCase(), n + ' light leak', 'Light', {ov:c.concat(.75), blur:30, a:.5}, 1);
  });
  add('burn2', 'Soft film burn', 'Light', {burn:.6, a:.5}, 1); add('burn3', 'Hard film burn', 'Light', {burn:1, ov:[1, .6, .2, .5]}, 1);
  add('tvon', 'TV on', 'Light', {sy:.995, ov:[1, 1, 1, .6], e:'quad'}); add('strobe', 'Strobe', 'Light', {ov:[1, 1, 1, 1], fl:1, e:'lin', st:1});
  add('expo', 'Overexpose', 'Light', {ov:[1, 1, 1, .9], blur:15, z:.15});
  // blur
  [0, 45, 90, 135].forEach(a => add('dblur' + a, 'Motion blur ' + a + '°', 'Basic', {db:[220, a], a:.6}));
  add('blz', 'Blur zoom', 'Basic', {blur:40, z:.3, a:.5}); add('blo', 'Blur shrink', 'Basic', {blur:40, z:-.3, a:.5}); add('bls', 'Dreamy blur', 'Basic', {blur:60, ov:[1, 1, 1, .3], a:.6});
  add('fdz', 'Fade zoom', 'Basic', {a:1, z:.15}); add('fds', 'Fade shrink', 'Basic', {a:1, z:-.15}); add('fdu', 'Fade up', 'Basic', {a:1, m:[0, .12]}); add('fdd', 'Fade down', 'Basic', {a:1, m:[0, -.12]});
  // distort
  [[360,'Twirl'],[-360,'Twirl back'],[720,'Vortex']].forEach(([d, n], i) => { add('tw' + i, n, 'Distort', {tw:d, a:.5}); add('twz' + i, n + ' zoom', 'Distort', {tw:d, z:.6, a:.4}, 1); });
  [[20,'Soft ripple'],[60,'Big ripple']].forEach(([v, n], i) => { add('rp' + i, n, 'Distort', {rip:v, a:.4}); add('rpz' + i, n + ' zoom', 'Distort', {rip:v, z:.4, a:.4}, 1); });
  add('wob', 'Wobble', 'Distort', {sx:.3, sy:-.3, a:.5, e:'back'}); add('jelly', 'Jelly', 'Distort', {sx:-.4, sy:.3, e:'bounce'});
  // squeeze and stretch
  add('sqh', 'Squeeze sideways', 'Moves', {sx:1}); add('sqv', 'Squeeze down', 'Moves', {sy:1}); add('sqb', 'Squeeze both', 'Moves', {sx:1, sy:1});
  add('sth', 'Stretch wide', 'Moves', {sx:-1.5, sy:.5, a:.6, db:[120, 0]}); add('stv', 'Stretch tall', 'Moves', {sy:-1.5, sx:.5, a:.6, db:[120, 90]});
  // impact
  [['Light',30],['Strong',70],['Earthquake',130]].forEach(([n, v], i) => { add('im' + i, n + ' impact', 'Moves', {shk:v, z:.1 + i * .08, db:[v, 30]}); add('imf' + i, n + ' impact flash', 'Light', {shk:v, ov:[1, 1, 1, .9], fl:1}); });
  add('punch', 'Punch zoom', 'Moves', {z:.5, e:'quad', shk:20}); add('slam', 'Slam down', 'Moves', {m:[0, -1], e:'bounce', shk:30});
  // ultra
  [['Hyperspace',{z:3, zb:.9, ov:[1, 1, 1, .8], e:'quad'}],['Warp drive',{z:2, zb:.8, rgb:60, tw:180}],['Vortex storm',{tw:720, z:1.2, rgb:40, a:.3}],['Shatter',{px:80, gl:1, shk:80, rgb:50}],
   ['Prism spin',{rot:360, rgb:80, z:.6, zb:.4}],['Black hole',{tw:900, z:-.9, ov:[0, 0, 0, .8]}],['Supernova',{z:2.5, ov:[1, .9, .6, 1], fl:1, zb:.6}],['Time rift',{gl:1, rip:60, rgb:60, z:.4}],
   ['Dimension flip',{rx:180, ry:180, z:-.5, rgb:30}],['Laser cut',{tm:[1, .5], ov:[1, .1, .3, .9], fl:1, rgb:40}],['Thunder',{ov:[.8, .9, 1, 1], fl:1, shk:90, e:'lin', st:1}],['Teleport',{sx:1, sy:-2, ov:[.4, .9, 1, .8], fl:1}],
   ['Neon crash',{z:1.5, gl:1, ov:[1, .2, .8, .7], shk:60}],['Matrix drop',{m:[0, -1], gl:.8, px:20, ov:[0, 1, .4, .4], e:'bounce'}],['Liquid portal',{rip:80, tw:360, z:.8}],['Speed of light',{db:[600, 0], z:1.5, ov:[1, 1, 1, .9], e:'quad'}],
   ['Galaxy spin',{rot:720, z:-.8, ov:[.4, .2, 1, .6], zb:.5}],['Glass break',{px:40, rgb:30, shk:100, blur:20}],['Earth shake',{shk:200, db:[160, 90], z:.2}],['Blackout',{ov:[0, 0, 0, 1], gl:1, px:20, e:'lin'}]]
    .forEach(([n, r], i) => add('ux' + i, 'Ultra ' + n.toLowerCase(), 'Ultra', r, 1));
})();

/* Effect styles: ready-made settings of the effects above, so there is a look for every edit */
(() => {
  const V = D.FXV = [], seen = new Set(), push = v => { if (!seen.has(v.n)) { seen.add(v.n); V.push(v); } }, cols = [['pink','#ff4fd8'],['cyan','#26e0ff'],['gold','#ffc94a'],['red','#ff3045'],['green','#34ff8a'],['violet','#8f5bff'],['orange','#ff8a2a'],['ice','#bfe8ff']];
  const lo = s => s.charAt(0).toLowerCase() + s.slice(1);
  const SKIP = ['lgg', 'colormatch', 'changecolor', 'chroma', 'levels', 'chmix', 'brightcon', 'transform', 'lumakey', 'colorkey'];
  D.FX.forEach((f, i) => {
    if (SKIP.includes(f.id)) return;
    const P = f.p || [], m = f.main && P.find(q => q.k === f.main), col = P.find(q => q.t === 'color'), drv = P.find(q => q.k === 'drive');
    const amt = (x) => m ? {[f.main]:Math.min(m.max, +(m.d * x).toFixed(3))} : {};
    if (drv) push({base:f.id, n:f.n + ' on beats', cat:f.cat, d:'Hits on every beat of your song. ' + f.d, p:Object.assign({drive:1}, amt(1.5)), pro:f.pro});
    if (col) [cols[i % cols.length], cols[(i + 3) % cols.length]].forEach(([cn, hx]) => { if (hx.toLowerCase() !== String(col.d).toLowerCase()) push({base:f.id, n:f.n + ' ' + cn, cat:f.cat, d:f.d, p:{[col.k]:hx}, pro:f.pro}); });
    if (drv && m && ['Light', 'Glitch', 'Luxury', 'Stylize', 'Distort'].includes(f.cat)) push({base:f.id, n:'Pulsing ' + lo(f.n), cat:f.cat, d:'Breathes in and out. ' + f.d, p:Object.assign({drive:2, rate:2}, amt(1.3)), pro:f.pro});
    if (drv && m && ['Motion', 'Glitch', 'Light'].includes(f.cat)) push({base:f.id, n:'Bass ' + lo(f.n), cat:f.cat, d:'Follows the bass of your song. ' + f.d, p:Object.assign({drive:8}, amt(1.6)), pro:f.pro});
  });
})();

/* Looks (filters): brightness, contrast, saturation, sepia, gray, hue, tint color, tint mode (0 soft light, 1 screen, 2 multiply), tint amount */
D.LOOKS = [
  {id:'none', n:'Original', g:[1,1,1,0,0,0], tint:null},
  {id:'velvet', n:'Velvet night', g:[.96,1.12,1.1,0,0,0], tint:['#7a1f45',0,.45]},
  {id:'tealorange', n:'Teal and orange', g:[1,1.15,1.25,0,0,0], tint:['#0f6f7a',0,.5]},
  {id:'warmfilm', n:'Warm film', g:[1,1.08,1.15,.22,0,0], tint:['#ff9a3c',0,.3]},
  {id:'cold', n:'Cold blue', g:[1,1.1,.85,0,0,0], tint:['#2a6cff',0,.45]},
  {id:'noir', n:'Noir', g:[.92,1.35,1,0,1,0], tint:null},
  {id:'faded', n:'Faded matte', g:[1.08,.82,.8,0,0,0], tint:['#e8d6c8',1,.12]},
  {id:'vivid', n:'Vivid pop', g:[1,1.15,1.6,0,0,0], tint:null},
  {id:'cyber', n:'Cyber', g:[1,1.2,1.4,0,0,-15], tint:['#b400ff',0,.4]},
  {id:'sunset', n:'Sunset', g:[1,1.05,1.25,0,0,0], tint:['#ff4f6e',0,.4]},
  {id:'moody', n:'Moody green', g:[.92,1.18,.8,0,0,0], tint:['#1e5a3a',0,.45]},
  {id:'vintage', n:'Vintage', g:[1,.95,.9,.55,0,0], tint:['#d9a066',2,.15]},
  {id:'bw', n:'Clean black and white', g:[1,1.1,1,0,1,0], tint:null},
  {id:'anime', n:'Anime bright', g:[1.06,1.08,1.45,0,0,0], tint:['#7fd4ff',0,.25]},
  {id:'golden', n:'Golden hour', g:[1,1.04,1.2,.12,0,0], tint:['#ffb347',0,.45]},
  {id:'matrix', n:'Code green', g:[1,1.25,.7,0,0,40], tint:['#00ff6a',0,.35]},
  {id:'icy', n:'Icy', g:[1.04,1.12,.7,0,0,0], tint:['#bfe6ff',0,.5]},
  {id:'blood', n:'Red room', g:[.9,1.25,1.2,0,0,0], tint:['#c4001a',0,.5]},
  {id:'dreamy', n:'Dreamy pastel', g:[1.1,.85,.9,0,0,0], tint:['#ffc6e8',1,.18]},
  {id:'phonk', n:'Phonk dark', g:[.85,1.4,1.1,0,0,0], tint:['#4b006e',0,.5]},
  {id:'kodak', n:'Portra film', g:[1.02,.96,.92,.1,0,-4], tint:['#ffcf9e',0,.28]},
  {id:'bleach', n:'Bleach bypass', g:[1,1.3,.55,0,0,0], tint:['#cfd8dc',0,.2]},
  {id:'neontokyo', n:'Neon Tokyo', g:[.95,1.2,1.35,0,0,-8], tint:['#ff2fb2',0,.35]},
  {id:'desert', n:'Desert', g:[1.03,1.08,1.05,.3,0,-6], tint:['#e0a060',0,.35]},
  {"id":"lk_blockbuster","n":"Blockbuster","cat":"Cinematic","g":[1,1.2,1.15,0,0,0],"tint":["#0a6a78",0,0.42],"t":0.05},
  {"id":"lk_arcticthriller","n":"Arctic thriller","cat":"Cinematic","g":[0.96,1.15,0.75,0,0,0],"tint":["#4a7fa8",0,0.4],"t":-0.25},
  {"id":"lk_desertwar","n":"Desert war","cat":"Cinematic","g":[1,1.12,0.85,0.25,0,-4],"tint":["#c98a3d",0,0.35],"t":0.25,"f":0.04},
  {"id":"lk_heistnight","n":"Heist night","cat":"Cinematic","g":[0.9,1.25,1.05,0,0,0],"tint":["#0b3b5c",0,0.5],"t":-0.1},
  {"id":"lk_crimedrama","n":"Crime drama","cat":"Cinematic","g":[0.94,1.18,0.8,0,0,0],"tint":["#3e5a2c",0,0.35],"f":0.05},
  {"id":"lk_spaceopera","n":"Space opera","cat":"Cinematic","g":[0.95,1.2,1.1,0,0,-10],"tint":["#2b1a6e",0,0.45],"t":-0.1},
  {"id":"lk_indiewarm","n":"Indie warm","cat":"Cinematic","g":[1.03,0.95,1.05,0.1,0,0],"tint":["#f2b880",0,0.28],"t":0.2,"f":0.08},
  {"id":"lk_dune","n":"Dune","cat":"Cinematic","g":[1,1.1,0.9,0.35,0,-6],"tint":["#d18a3a",0,0.42],"t":0.3,"f":0.03},
  {"id":"lk_matrixrain","n":"Matrix rain","cat":"Cinematic","g":[0.92,1.3,0.6,0,0,35],"tint":["#2aff7a",0,0.38]},
  {"id":"lk_bladecity","n":"Blade city","cat":"Cinematic","g":[0.9,1.25,1.2,0,0,-12],"tint":["#ff6a00",0,0.32],"t":0.15},
  {"id":"lk_western","n":"Western","cat":"Cinematic","g":[1.02,1.15,0.85,0.45,0,0],"tint":["#b5763a",0,0.3],"t":0.25,"f":0.05},
  {"id":"lk_tealshadows","n":"Teal shadows","cat":"Cinematic","g":[1,1.12,1.1,0,0,0],"tint":["#006d77",2,0.25],"t":-0.05},
  {"id":"lk_super8","n":"Super 8","cat":"Film","g":[1.04,0.9,0.85,0.3,0,0],"tint":["#ffbb77",1,0.18],"t":0.2,"f":0.15},
  {"id":"lk_fuji400","n":"Fuji 400","cat":"Film","g":[1.02,1,1.05,0,0,6],"tint":["#7fd1a8",0,0.2],"t":-0.05,"f":0.06},
  {"id":"lk_ektar","n":"Ektar","cat":"Film","g":[1,1.1,1.35,0.05,0,-3],"tint":["#ff7f50",0,0.18],"t":0.08},
  {"id":"lk_cine800t","n":"Cine 800T","cat":"Film","g":[0.97,1.08,1,0,0,-6],"tint":["#3fa7ff",0,0.3],"t":-0.25,"f":0.04},
  {"id":"lk_expiredfilm","n":"Expired film","cat":"Film","g":[1.06,0.85,0.75,0.2,0,10],"tint":["#ff9ccc",1,0.18],"t":0.1,"f":0.18},
  {"id":"lk_slidefilm","n":"Slide film","cat":"Film","g":[1,1.25,1.4,0,0,0],"tint":["#2050ff",0,0.12],"t":-0.05},
  {"id":"lk_polaroid","n":"Polaroid","cat":"Film","g":[1.08,0.88,0.85,0.15,0,0],"tint":["#ffe0b0",1,0.2],"t":0.1,"f":0.2},
  {"id":"lk_crossprocess","n":"Cross process","cat":"Film","g":[1,1.2,1.3,0,0,25],"tint":["#f7ff6a",0,0.3],"f":0.05},
  {"id":"lk_lomo","n":"Lomo","cat":"Film","g":[0.96,1.35,1.4,0,0,0],"tint":["#1a2a7a",2,0.18]},
  {"id":"lk_instantwarm","n":"Instant warm","cat":"Film","g":[1.05,0.92,0.95,0.2,0,-2],"tint":["#ffcf99",0,0.32],"t":0.25,"f":0.12},
  {"id":"lk_sepia","n":"Sepia","cat":"Vintage","g":[1,1,1,1,0,0],"tint":null,"f":0.05},
  {"id":"lk_70s","n":"70s","cat":"Vintage","g":[1.03,0.9,0.95,0.4,0,-5],"tint":["#e39b4a",0,0.38],"t":0.3,"f":0.14},
  {"id":"lk_80svhs","n":"80s VHS","cat":"Vintage","g":[1.02,1.05,1.2,0,0,8],"tint":["#ff3ec8",0,0.22],"f":0.1},
  {"id":"lk_90scamcorder","n":"90s camcorder","cat":"Vintage","g":[1.04,0.95,0.9,0.1,0,0],"tint":["#a0ff9a",1,0.12],"t":-0.05,"f":0.1},
  {"id":"lk_oldphoto","n":"Old photo","cat":"Vintage","g":[1.05,0.85,0.5,0.7,0,0],"tint":["#d8b48a",2,0.2],"t":0.15,"f":0.2},
  {"id":"lk_daguerreotype","n":"Daguerreotype","cat":"Vintage","g":[1,1.2,1,0.3,1,0],"tint":["#c9b38a",2,0.3],"f":0.1},
  {"id":"lk_fadedpostcard","n":"Faded postcard","cat":"Vintage","g":[1.1,0.8,0.75,0.25,0,0],"tint":["#ffd6a6",1,0.2],"t":0.1,"f":0.25},
  {"id":"lk_highcontrast","n":"High contrast","cat":"Black and white","g":[0.98,1.5,1,0,1,0],"tint":null},
  {"id":"lk_softgray","n":"Soft gray","cat":"Black and white","g":[1.06,0.85,1,0,1,0],"tint":null,"f":0.12},
  {"id":"lk_silver","n":"Silver","cat":"Black and white","g":[1.04,1.2,1,0,1,0],"tint":["#cfdcff",0,0.25]},
  {"id":"lk_selenium","n":"Selenium","cat":"Black and white","g":[0.97,1.25,1,0,1,0],"tint":["#6b4a7a",0,0.25]},
  {"id":"lk_cyanotype","n":"Cyanotype","cat":"Black and white","g":[1,1.1,1,0,1,0],"tint":["#1f5fa8",0,0.6],"f":0.05},
  {"id":"lk_infrared","n":"Infrared","cat":"Black and white","g":[1.1,1.3,1,0,1,180],"tint":["#ffffff",1,0.1]},
  {"id":"lk_rainyday","n":"Rainy day","cat":"Moody","g":[0.95,1.05,0.7,0,0,0],"tint":["#5f7a8a",0,0.4],"t":-0.2,"f":0.08},
  {"id":"lk_midnight","n":"Midnight","cat":"Moody","g":[0.82,1.2,0.9,0,0,0],"tint":["#0b1a4a",0,0.55],"t":-0.25},
  {"id":"lk_forestfog","n":"Forest fog","cat":"Moody","g":[0.98,0.9,0.75,0,0,0],"tint":["#5a7a5a",1,0.22],"t":-0.05,"f":0.15},
  {"id":"lk_darkacademia","n":"Dark academia","cat":"Moody","g":[0.9,1.15,0.8,0.25,0,0],"tint":["#5a3a1a",0,0.35],"t":0.15,"f":0.05},
  {"id":"lk_storm","n":"Storm","cat":"Moody","g":[0.88,1.3,0.65,0,0,0],"tint":["#3a4a5a",0,0.45],"t":-0.15},
  {"id":"lk_lonely","n":"Lonely","cat":"Moody","g":[0.95,1,0.55,0,0,0],"tint":["#4a5a7a",0,0.4],"t":-0.2,"f":0.12},
  {"id":"lk_gothic","n":"Gothic","cat":"Moody","g":[0.85,1.3,0.85,0,0,0],"tint":["#5a0020",0,0.42]},
  {"id":"lk_cleanbright","n":"Clean bright","cat":"Bright","g":[1.08,1.05,1.1,0,0,0],"tint":null},
  {"id":"lk_summer","n":"Summer","cat":"Bright","g":[1.06,1.08,1.3,0,0,0],"tint":["#ffd36b",0,0.25],"t":0.2},
  {"id":"lk_beach","n":"Beach","cat":"Bright","g":[1.08,1.05,1.25,0,0,-4],"tint":["#38d6ff",0,0.22],"t":0.05},
  {"id":"lk_spring","n":"Spring","cat":"Bright","g":[1.06,1,1.2,0,0,8],"tint":["#a5ff9e",1,0.15],"f":0.05},
  {"id":"lk_candy","n":"Candy","cat":"Bright","g":[1.05,1.05,1.5,0,0,-6],"tint":["#ff8fd6",1,0.2]},
  {"id":"lk_airy","n":"Airy","cat":"Bright","g":[1.12,0.85,0.9,0,0,0],"tint":["#f0f6ff",1,0.2],"t":-0.05,"f":0.12},
  {"id":"lk_softglow","n":"Soft glow","cat":"Bright","g":[1.1,0.9,1.05,0,0,0],"tint":["#ffe9f2",1,0.22],"t":0.05,"f":0.1},
  {"id":"lk_synthwave","n":"Synthwave","cat":"Neon","g":[0.95,1.2,1.4,0,0,-15],"tint":["#ff2f9e",0,0.45]},
  {"id":"lk_vaporwave","n":"Vaporwave","cat":"Neon","g":[1.03,1,1.2,0,0,-25],"tint":["#8f7bff",1,0.25],"f":0.08},
  {"id":"lk_cyanmagenta","n":"Cyan magenta","cat":"Neon","g":[1,1.2,1.4,0,0,0],"tint":["#00e5ff",0,0.35]},
  {"id":"lk_acid","n":"Acid","cat":"Neon","g":[1,1.25,1.7,0,0,60],"tint":["#c6ff00",0,0.3]},
  {"id":"lk_club","n":"Club","cat":"Neon","g":[0.9,1.3,1.5,0,0,-20],"tint":["#6a00ff",0,0.45]},
  {"id":"lk_hologram","n":"Hologram","cat":"Neon","g":[1.05,1.05,1.1,0,0,0],"tint":["#9af7ff",1,0.3],"t":-0.1,"f":0.05},
  {"id":"lk_lushgreen","n":"Lush green","cat":"Nature","g":[1.02,1.08,1.3,0,0,6],"tint":["#2fbf5a",0,0.18]},
  {"id":"lk_autumn","n":"Autumn","cat":"Nature","g":[1,1.08,1.25,0.15,0,-8],"tint":["#ff8a2a",0,0.3],"t":0.25},
  {"id":"lk_winter","n":"Winter","cat":"Nature","g":[1.06,1.08,0.7,0,0,0],"tint":["#cfe7ff",1,0.25],"t":-0.3,"f":0.05},
  {"id":"lk_tropical","n":"Tropical","cat":"Nature","g":[1.03,1.1,1.45,0,0,-6],"tint":["#00c9a7",0,0.2],"t":0.05},
  {"id":"lk_mountainair","n":"Mountain air","cat":"Nature","g":[1.04,1.12,1.05,0,0,0],"tint":["#6fb7ff",0,0.2],"t":-0.1},
  {"id":"lk_sunrise","n":"Sunrise","cat":"Nature","g":[1.05,1.02,1.2,0.05,0,-3],"tint":["#ff9a8a",0,0.3],"t":0.2,"f":0.04},
  {"id":"lk_oceandeep","n":"Ocean deep","cat":"Nature","g":[0.95,1.15,1.1,0,0,0],"tint":["#0050a0",0,0.4],"t":-0.2},
  {"id":"lk_tasty","n":"Tasty","cat":"Food","g":[1.05,1.08,1.3,0,0,-3],"tint":["#ffb070",0,0.2],"t":0.15},
  {"id":"lk_cafe","n":"Cafe","cat":"Food","g":[1,1.05,1,0.25,0,0],"tint":["#a0683a",0,0.25],"t":0.2,"f":0.05},
  {"id":"lk_fresh","n":"Fresh","cat":"Food","g":[1.06,1.05,1.2,0,0,4],"tint":["#e6ffd6",1,0.15]},
  {"id":"lk_studiowhite","n":"Studio white","cat":"Food","g":[1.1,1.1,1,0,0,0],"tint":null,"t":-0.05},
  {"id":"lk_skinglow","n":"Skin glow","cat":"Portrait","g":[1.06,0.96,1.05,0,0,0],"tint":["#ffd0b8",1,0.18],"t":0.1,"f":0.04},
  {"id":"lk_rose","n":"Rose","cat":"Portrait","g":[1.04,0.98,1.05,0,0,-4],"tint":["#ff9ab0",1,0.2],"t":0.05,"f":0.05},
  {"id":"lk_bronze","n":"Bronze","cat":"Portrait","g":[1,1.12,1.05,0.2,0,0],"tint":["#c8823c",0,0.3],"t":0.2},
  {"id":"lk_porcelain","n":"Porcelain","cat":"Portrait","g":[1.1,0.92,0.8,0,0,0],"tint":["#f4f0ff",1,0.2],"t":-0.05,"f":0.08},
  {"id":"lk_phonkred","n":"Phonk red","cat":"Edit","g":[0.85,1.4,1.15,0,0,0],"tint":["#ff1030",0,0.45]},
  {"id":"lk_drift","n":"Drift","cat":"Edit","g":[0.9,1.3,1.2,0,0,-10],"tint":["#7a00ff",0,0.4],"t":-0.1},
  {"id":"lk_animesky","n":"Anime sky","cat":"Edit","g":[1.06,1.05,1.45,0,0,-4],"tint":["#5fb8ff",0,0.28],"t":-0.05},
  {"id":"lk_velocity","n":"Velocity","cat":"Edit","g":[1,1.25,1.25,0,0,0],"tint":["#ff7a00",0,0.25],"t":0.05},
  {"id":"lk_sigma","n":"Sigma","cat":"Edit","g":[0.9,1.45,0.4,0,0,0],"tint":["#202020",2,0.15]},
  {"id":"lk_dreamcore","n":"Dreamcore","cat":"Edit","g":[1.1,0.85,1.1,0,0,15],"tint":["#ffb3ff",1,0.25],"f":0.15},
  {"id":"lk_nightdrive","n":"Night drive","cat":"Edit","g":[0.85,1.2,1.2,0,0,-6],"tint":["#1a2bff",0,0.45],"t":-0.2}
];
D.LOOKS.forEach(l => { l.cat ||= 'Popular'; });
D.LOOK_CATS = ['Popular','Cinematic','Film','Vintage','Black and white','Moody','Bright','Neon','Nature','Food','Portrait','Edit'];

/* Speed curves */
D.CURVES = [
  {id:'const', n:'Normal', v:[1,1,1,1,1,1]},
  {id:'montage', n:'Montage', v:[2.6,2,.35,.35,2,2.6]},
  {id:'hero', n:'Hero', v:[1.7,1,.22,.22,1,1.7]},
  {id:'bullet', n:'Bullet', v:[2.2,2.2,.12,.5,2.2,2.2]},
  {id:'velocity', n:'Velocity', v:[.35,2.8,.3,.3,2.8,.35]},
  {id:'flashin', n:'Flash in', v:[3,2.2,1,.6,.45,.45]},
  {id:'flashout', n:'Flash out', v:[.45,.45,.6,1,2.2,3]},
  {id:'jump', n:'Jump cut', v:[1,3,.3,3,.3,1]}
];
D.EASES = [
  {id:'linear', n:'Linear', e:[0,0,1,1]}, {id:'ease', n:'Smooth', e:[.25,.1,.25,1]}, {id:'in', n:'Ease in', e:[.42,0,1,1]}, {id:'out', n:'Ease out', e:[0,0,.58,1]},
  {id:'inout', n:'Ease in out', e:[.42,0,.58,1]}, {id:'snap', n:'Snap', e:[.8,0,.15,1]}, {id:'expo', n:'Expo', e:[.95,.05,.05,.95]}, {id:'back', n:'Overshoot', e:[.34,1.56,.64,1]},
  {id:'velo', n:'Velocity ramp', e:[.9,0,.1,1]}, {id:'punch', n:'Punch out', e:[0,.85,.12,1]}, {id:'slam', n:'Slam in', e:[.88,0,1,.12]}, {id:'anticip', n:'Anticipate', e:[.6,-.4,.7,1]}
];
D.FONTS = ["Abril Fatface", "Alfa Slab One", "Allura", "Amatic SC", "Anton", "Archivo Black", "Arvo", "Audiowide", "Baloo 2", "Bangers", "Barlow Condensed", "Bebas Neue", "Bitter", "Black Ops One", "Bodoni Moda", "Bowlby One SC", "Bungee", "Bungee Shade", "Butcherman", "Caveat", "Chakra Petch", "Chewy", "Cinzel", "Cinzel Decorative", "Cormorant Garamond", "Creepster", "Dancing Script", "Dela Gothic One", "DM Sans", "DM Serif Display", "Eater", "EB Garamond", "Exo 2", "Fira Code", "Fjalla One", "Fredoka", "Gloria Hallelujah", "Great Vibes", "IBM Plex Mono", "Indie Flower", "Inter", "JetBrains Mono", "Kanit", "Kaushan Script", "Lato", "League Spartan", "Lexend", "Libre Baskerville", "Lobster", "Lora", "Luckiest Guy", "Major Mono Display", "Manrope", "Merriweather", "Metal Mania", "Michroma", "Monoton", "Montserrat", "New Rocker", "Nosifer", "Nunito", "Onest", "Open Sans", "Orbitron", "Oswald", "Outfit", "Pacifico", "Parisienne", "Passion One", "Paytone One", "Permanent Marker", "Pirata One", "Playfair Display", "Playfair Display SC", "Plus Jakarta Sans", "Poppins", "Prata", "Press Start 2P", "Rajdhani", "Raleway", "Righteous", "Roboto", "Rock Salt", "Rubik Beastly", "Rubik Glitch", "Rubik Mono One", "Rubik Wet Paint", "Russo One", "Rye", "Sacramento", "Saira Condensed", "Sancreek", "Satisfy", "Shadows Into Light", "Sora", "Space Grotesk", "Space Mono", "Special Elite", "Staatliches", "Syncopate", "Syne", "Teko", "Titan One", "Ultra", "Unbounded", "Uncial Antiqua", "Urbanist", "VT323", "Work Sans", "Yellowtail", "Zilla Slab"];
D.FONT_CAT = {"Abril Fatface": "Display", "Alfa Slab One": "Display", "Allura": "Script", "Amatic SC": "Script", "Anton": "Sans", "Archivo Black": "Sans", "Arvo": "Serif", "Audiowide": "Display", "Baloo 2": "Display", "Bangers": "Display", "Barlow Condensed": "Sans", "Bebas Neue": "Sans", "Bitter": "Serif", "Black Ops One": "Display", "Bodoni Moda": "Serif", "Bowlby One SC": "Display", "Bungee": "Display", "Bungee Shade": "Display", "Butcherman": "Display", "Caveat": "Script", "Chakra Petch": "Sans", "Chewy": "Display", "Cinzel": "Serif", "Cinzel Decorative": "Display", "Cormorant Garamond": "Serif", "Creepster": "Display", "Dancing Script": "Script", "Dela Gothic One": "Display", "DM Sans": "Sans", "DM Serif Display": "Serif", "Eater": "Display", "EB Garamond": "Serif", "Exo 2": "Sans", "Fira Code": "Mono", "Fjalla One": "Sans", "Fredoka": "Sans", "Gloria Hallelujah": "Script", "Great Vibes": "Script", "IBM Plex Mono": "Mono", "Indie Flower": "Script", "Inter": "Sans", "JetBrains Mono": "Mono", "Kanit": "Sans", "Kaushan Script": "Script", "Lato": "Sans", "League Spartan": "Sans", "Lexend": "Sans", "Libre Baskerville": "Serif", "Lobster": "Display", "Lora": "Serif", "Luckiest Guy": "Display", "Major Mono Display": "Mono", "Manrope": "Sans", "Merriweather": "Serif", "Metal Mania": "Display", "Michroma": "Sans", "Monoton": "Display", "Montserrat": "Sans", "New Rocker": "Display", "Nosifer": "Display", "Nunito": "Sans", "Onest": "Sans", "Open Sans": "Sans", "Orbitron": "Sans", "Oswald": "Sans", "Outfit": "Sans", "Pacifico": "Script", "Parisienne": "Script", "Passion One": "Display", "Paytone One": "Sans", "Permanent Marker": "Script", "Pirata One": "Display", "Playfair Display": "Serif", "Playfair Display SC": "Serif", "Plus Jakarta Sans": "Sans", "Poppins": "Sans", "Prata": "Serif", "Press Start 2P": "Display", "Rajdhani": "Sans", "Raleway": "Sans", "Righteous": "Display", "Roboto": "Sans", "Rock Salt": "Script", "Rubik Beastly": "Display", "Rubik Glitch": "Display", "Rubik Mono One": "Sans", "Rubik Wet Paint": "Display", "Russo One": "Sans", "Rye": "Display", "Sacramento": "Script", "Saira Condensed": "Sans", "Sancreek": "Display", "Satisfy": "Script", "Shadows Into Light": "Script", "Sora": "Sans", "Space Grotesk": "Sans", "Space Mono": "Mono", "Special Elite": "Display", "Staatliches": "Display", "Syncopate": "Sans", "Syne": "Sans", "Teko": "Sans", "Titan One": "Display", "Ultra": "Serif", "Unbounded": "Sans", "Uncial Antiqua": "Display", "Urbanist": "Sans", "VT323": "Mono", "Work Sans": "Sans", "Yellowtail": "Script", "Zilla Slab": "Serif"};
D.FONT_GROUPS = ["Display","Sans","Serif","Script","Mono"];
D.TEXTS = [
  {n:'Clean title', pl:'textbasic', t:{s:'Your title', font:'Montserrat', size:110, weight:800, color:'#ffffff', anim:'pop', animOut:'fade'}},
  {n:'Subtitle', pl:'textbasic', t:{s:'Subtitle line here', font:'Manrope', size:56, weight:700, color:'#ffffff', stroke:'#000000', sw:6, anim:'fade', animOut:'fade'}},
  {n:'Impact', pl:'textbasic', t:{s:'NO WAY', font:'Anton', size:170, weight:400, color:'#ffffff', stroke:'#000000', sw:10, upper:1, anim:'pop', animOut:'pop'}},
  {n:'Luxe serif', pl:'textbasic', t:{s:'Night drive', font:'Bodoni Moda', size:130, weight:600, color:'#f7ede9', ls:-2, anim:'blurin', animOut:'fade'}},
  {n:'Typewriter', pl:'textbasic', t:{s:'it was 3am...', font:'Manrope', size:64, weight:600, color:'#ffffff', anim:'type', animOut:'fade'}},
  {n:'Box caption', pl:'textbasic', t:{s:'Box caption', font:'Montserrat', size:60, weight:800, color:'#111111', bg:'#ffffff', bga:1, anim:'slideup', animOut:'fade'}},
  {n:'Rise letters', pl:'textbasic', t:{s:'RISE UP', font:'Oswald', size:150, weight:700, color:'#ffffff', ls:6, anim:'rise', animOut:'fade'}},
  {n:'Bounce letters', pl:'textbasic', t:{s:'let\'s go', font:'Righteous', size:140, weight:400, color:'#ffe14d', stroke:'#1b0f14', sw:8, anim:'bounce', animOut:'pop'}},
  {n:'Wave', pl:'textbasic', t:{s:'good vibes', font:'Pacifico', size:120, weight:400, color:'#ffffff', anim:'wave', animOut:'fade'}},
  {n:'Hollow outline', pl:'textbasic', t:{s:'OUTLINE', font:'Anton', size:180, weight:400, color:'#ffffff', hollow:1, stroke:'#ffffff', sw:4, anim:'scaleup', animOut:'fade'}},
  {n:'Marker', pl:'textbasic', t:{s:'so real', font:'Permanent Marker', size:110, weight:400, color:'#ffe14d', anim:'pop', animOut:'fade'}},
  {n:'Cinema', pl:'textbasic', t:{s:'CHAPTER ONE', font:'Bebas Neue', size:120, weight:400, color:'#ffffff', ls:18, anim:'fade', animOut:'fade'}},
  {n:'Spin in', pl:'textbasic', t:{s:'NEW', font:'Montserrat', size:160, weight:900, color:'#ff8fa3', anim:'spinin', animOut:'pop'}},
  {n:'Handwritten', pl:'textbasic', t:{s:'little moments', font:'Caveat', size:120, weight:700, color:'#ffffff', anim:'type', animOut:'fade'}},
  {n:'Neon', pl:'glowtext', t:{s:'neon nights', font:'Pacifico', size:110, weight:400, color:'#ffd6f5', glow:40, glowColor:'#ff2fb2', anim:'flicker', animOut:'fade'}},
  {n:'Cyber glow', pl:'glowtext', t:{s:'SYSTEM ONLINE', font:'Orbitron', size:90, weight:800, color:'#d8fbff', glow:30, glowColor:'#00e5ff', anim:'glitch', animOut:'glitch'}},
  {n:'Hot glow', pl:'glowtext', t:{s:'HYPE', font:'Righteous', size:180, weight:400, color:'#fff2e0', glow:36, glowColor:'#ff6a00', anim:'zoom', animOut:'fade'}},
  {n:'Ice glow', pl:'glowtext', t:{s:'frozen', font:'Bodoni Moda', size:140, weight:700, color:'#f0fbff', glow:34, glowColor:'#6fd0ff', anim:'blurin', animOut:'fade'}}
];

D.TEXT_DEFAULT = {s:'Text', font:'Montserrat', size:90, weight:700, color:'#ffffff', stroke:'#000000', sw:0, sw2:0, stroke2:'#ffffff', glow:0, glowColor:'#ffffff', glow2:'', shadow:0, shColor:'#000000', shAngle:90, shDist:8, shOpacity:.6, extrude:0, exAngle:45, exColor:'#3a1020', exColor2:'#120408', bg:'', bga:.8, bgr:.2, ls:0, lh:1.1, align:'center', upper:0, italic:0, hollow:0, grad:{on:0, type:'linear', c2:'#ff8fa3', c3:'', angle:90, spread:1, shift:0, mid:.5}, strokeGrad:{on:0, c2:'#ffffff', angle:90}, light:{on:0, angle:270, amt:.5, color:'#ffffff'}, anim:'fade', animOut:'fade', loop:'none', loopSpeed:1, stagger:.035};
D.TEXT_ANIMS = [['none','None'],['fade','Fade'],['pop','Pop'],['type','Typewriter'],['cursor','Typewriter with cursor'],['slideup','Slide up'],['blurin','Blur in'],['zoom','Zoom out'],['scaleup','Scale up'],['spinin','Spin in'],['glitch','Glitch'],['flicker','Flicker'],['shine','Shine in'],['flip3d','3D flip up'],['swing3d','3D swing'],['rise3d','3D rise'],['dropin','Drop and bounce'],['whip','Whip in'],['stretch','Stretch in'],['rollin','Roll in'],['unfold','Unfold'],['rise','Letters rise'],['bounce','Letters bounce'],['drop','Letters drop'],['charpop','Letters pop'],['flipchar','Letters flip'],['slidechar','Letters slide'],['scatter','Letters fly together'],['scramble','Decode (scramble)'],['elastic','Letters elastic'],['wordpop','Words pop'],['zoomchar','Letters zoom in'],['cascade','Letters cascade'],['blurchar','Letters fade soft']];
D.TEXT_ANIMS = D.TEXT_ANIMS.filter((a, i, A) => A.findIndex(b => b[0] === a[0]) === i);
D.TEXT_OUTS = [['none','None'],['fade','Fade'],['pop','Pop out'],['slidedown','Slide down'],['blurout','Blur out'],['glitch','Glitch'],['zoomout','Shrink'],['zoomin','Zoom through'],['spinout','Spin out'],['flip3d','3D flip away'],['whipout','Whip out'],['sink','Sink'],['flickerout','Flicker out'],['fadechars','Letters fade'],['dropout','Letters fall'],['scatterout','Letters fly apart'],['typeback','Backspace'],['riseout','Letters rise away']];
D.TEXT_LOOPS = [['none','None'],['wave','Wave'],['float','Float'],['floatchars','Letters float'],['pulse','Pulse'],['heartbeat','Heartbeat'],['swing','Swing'],['sway3d','3D sway'],['spin3d','3D spin'],['shake','Shake'],['jitter','Letters jitter'],['breathe','Breathe'],['rainbow','Rainbow letters'],['glitch','Glitch'],['flicker','Flicker'],['neonchars','Neon flicker letters'],['scramblel','Random letters']];
// text style library: a plain default, hand-made styles and palette x treatment looks
(() => {
  const hand = D.TEXTS; hand.forEach(t => { t.g = t.pl === 'glowtext' ? 'Glow' : 'Basic'; t.pl = 'textbasic'; });
  const P = [
    ['Sunset', '#ffb36b', '#ff3d77', '#7a1fa2'], ['Ocean', '#7ef9ff', '#2f6bff', '#0b1f6b'], ['Lime', '#f4ff7a', '#38e27a', '#0b5e3a'], ['Gold', '#fff3b0', '#e2a700', '#7a4a00'],
    ['Ice', '#ffffff', '#9fe7ff', '#3c7dff'], ['Candy', '#ffd1f0', '#ff6ad5', '#8f5bff'], ['Fire', '#fff07a', '#ff7a00', '#c0101c'], ['Mint', '#e9fff5', '#5af0c3', '#108a6b'],
    ['Purple haze', '#f0d2ff', '#a24bff', '#3a0a7a'], ['Peach', '#fff0e6', '#ffb199', '#ff6f61'], ['Cyber', '#00f0ff', '#ff00e1', '#2a005f'], ['Blood', '#ff9a9a', '#e0102f', '#4a0010'],
    ['Pastel', '#fef6ff', '#c7d2fe', '#fbcfe8'], ['Snow', '#ffffff', '#e8e8e8', '#9a9a9a'], ['Ink', '#2b2b2b', '#111111', '#000000']
  ];
  const W = ['Your title', 'HYPE', 'vibes', 'EPIC', 'night out', 'NO WAY', 'Chapter 1', 'LET\'S GO', 'so real', 'ICONIC', 'drop', 'WOW', 'soft hours', 'GAME ON', 'dreamy'];
  const dark = h => h === '#2b2b2b' || h === '#111111' || h === '#000000';
  const TR = [
    ['clean', 'Basic', (p, i) => ({font:['Montserrat', 'Poppins', 'Outfit', 'Sora'][i % 4], weight:800, size:120, color:p[1]})],
    ['outline', 'Outline', (p, i) => ({font:['Anton', 'Bebas Neue', 'Oswald'][i % 3], weight:400, size:160, upper:1, color:p[0], stroke:dark(p[1]) ? '#ffffff' : '#0b0b0d', sw:9})],
    ['gradient', 'Gradient', (p, i) => ({font:['Poppins', 'Montserrat', 'Unbounded', 'Kanit'][i % 4], weight:900, size:140, color:p[0], grad:{on:1, type:'linear', c2:p[1], c3:p[2], angle:[90, 0, 45, 135][i % 4], spread:1, shift:0, mid:.5}})],
    ['neon', 'Glow', (p, i) => ({font:['Pacifico', 'Monoton', 'Audiowide', 'Righteous'][i % 4], weight:400, size:120, color:'#ffffff', glow:38, glowColor:p[1], glow2:p[2], loop:'neonchars'})],
    ['3D', '3D', (p, i) => ({font:['Bungee', 'Titan One', 'Alfa Slab One', 'Luckiest Guy'][i % 4], weight:400, size:150, color:p[0], stroke:p[2], sw:4, extrude:22, exAngle:[45, 60, 120, 30][i % 4], exColor:p[1], exColor2:p[2]})],
    ['metal', 'Metallic', (p, i) => ({font:['Cinzel', 'Bodoni Moda', 'Playfair Display'][i % 3], weight:700, size:130, upper:1, ls:4, color:'#ffffff', grad:{on:1, type:'linear', c2:p[1], c3:p[2], angle:90, spread:.9, shift:0, mid:.45}, light:{on:1, angle:300, amt:.6, color:'#ffffff'}, stroke:p[2], sw:2})],
    ['box', 'Captions', (p, i) => ({font:['Montserrat', 'DM Sans', 'Inter'][i % 3], weight:800, size:62, color:dark(p[1]) ? '#ffffff' : '#111111', bg:p[1], bga:1, bgr:.25})],
    ['long shadow', '3D', (p, i) => ({font:['Archivo Black', 'Bowlby One SC', 'Passion One'][i % 3], weight:400, size:150, color:p[0], extrude:48, exAngle:45, exColor:p[2], exColor2:p[2]})],
    ['hollow', 'Outline', (p, i) => ({font:['Anton', 'Staatliches', 'Teko'][i % 3], weight:400, size:180, upper:1, color:p[1], hollow:1, sw:4, glow:12, glowColor:p[1]})],
    ['double outline', 'Outline', (p, i) => ({font:['Luckiest Guy', 'Bangers', 'Chewy'][i % 3], weight:400, size:150, color:p[0], stroke:p[2], sw:7, sw2:6, stroke2:'#ffffff'})],
    ['chrome', 'Metallic', (p, i) => ({font:['Orbitron', 'Michroma', 'Russo One'][i % 3], weight:800, size:120, upper:1, color:'#ffffff', grad:{on:1, type:'linear', c2:p[2], c3:'#ffffff', angle:90, spread:1, shift:0, mid:.5}, light:{on:1, angle:270, amt:.7, color:'#ffffff'}, stroke:'#111111', sw:3, shadow:18, shColor:p[2], shDist:10, shAngle:90})],
    ['retro', 'Gradient', (p, i) => ({font:['Monoton', 'Bungee Shade', 'Audiowide', 'Press Start 2P'][i % 4], weight:400, size:120, color:p[0], grad:{on:1, type:'linear', c2:p[1], c3:'', angle:90, spread:1, shift:0, mid:.5}, extrude:10, exAngle:90, exColor:p[2], exColor2:'#000000', stroke:'#ffffff', sw:2})],
    ['soft', 'Basic', (p, i) => ({font:['Playfair Display', 'Cormorant Garamond', 'Lora', 'DM Serif Display'][i % 4], weight:700, size:130, color:p[0], shadow:30, shColor:p[2], shDist:14, shAngle:90, shOpacity:.7})],
    ['script', 'Script', (p, i) => ({font:['Great Vibes', 'Dancing Script', 'Satisfy', 'Kaushan Script', 'Lobster', 'Sacramento'][i % 6], weight:400, size:140, color:p[0], grad:{on:1, type:'linear', c2:p[1], c3:'', angle:0, spread:1, shift:0, mid:.5}, shadow:16, shColor:'#000000', shDist:6, shAngle:90, shOpacity:.5})]
  ];
  const IN = ['pop', 'charpop', 'scatter', 'flip3d', 'rise', 'drop', 'whip', 'scramble', 'elastic', 'wordpop', 'blurin', 'swing3d', 'cascade', 'zoomchar', 'shine', 'bounce', 'stretch', 'type'];
  const OUT = ['fade', 'scatterout', 'zoomout', 'dropout', 'fadechars', 'whipout', 'flip3d', 'blurout', 'riseout', 'sink'];
  const LOOP = ['none', 'none', 'float', 'none', 'pulse', 'none', 'sway3d', 'none', 'wave'];
  const gen = []; let n = 0;
  TR.forEach(([tn, g, fn], ti) => P.forEach((p, pi) => {
    const look = fn(p.slice(1), pi + ti), t = Object.assign({s:W[(ti + pi) % W.length], anim:IN[n % IN.length], animOut:OUT[n % OUT.length], loop:LOOP[n % LOOP.length]}, look);
    gen.push({n:p[0] + ' ' + tn, pl:'textbasic', g, t}); n++;
  }));
  const def = {n:'Default text', pl:'textbasic', g:'Basic', t:{s:'Text', font:'Inter', size:90, weight:600, color:'#ffffff', anim:'fade', animOut:'fade'}};
  D.TEXTS = [def].concat(hand, gen);
  D.TEXT_GROUPS = ['Basic', 'Captions', 'Gradient', 'Outline', 'Glow', '3D', 'Metallic', 'Script'];
})();
D.SHAPES = [
  {n:'Box', s:{kind:'rect', w:620, h:320, color:'#ff8fa3', radius:28}},
  {n:'Circle', s:{kind:'circle', w:360, h:360, color:'#9ad7ff'}},
  {n:'Ring', s:{kind:'circle', w:360, h:360, color:'rgba(0,0,0,0)', sw:18, stroke:'#ffffff'}},
  {n:'Bar', s:{kind:'rect', w:900, h:24, color:'#ffffff', radius:12}},
  {n:'Arrow', s:{kind:'arrow', w:420, h:160, color:'#ffe14d'}},
  {n:'Star', s:{kind:'star', w:300, h:300, color:'#ffd166'}},
  {n:'Heart', s:{kind:'heart', w:300, h:280, color:'#ff4f6e'}},
  {n:'Speech bubble', s:{kind:'bubble', w:560, h:300, color:'#ffffff', text:'wait what', tcolor:'#111111'}},
  {n:'Subscribe button', s:{kind:'button', w:520, h:130, color:'#ff2d2d', text:'SUBSCRIBE', tcolor:'#ffffff', radius:24}},
  {n:'Progress bar', s:{kind:'progress', w:900, h:28, color:'#ff8fa3', color2:'rgba(255,255,255,.25)', radius:14}},
  {n:'Frame border', s:{kind:'frame', w:0, h:0, color:'#ffffff', sw:24}},
  {n:'Color background', s:{kind:'fill', w:0, h:0, color:'#141418'}},
  {n:'Gradient background', s:{kind:'gradient', w:0, h:0, color:'#ff8fa3', color2:'#3b1d6e'}}
];
D.SHAPE_DEFAULT = {kind:'rect', w:400, h:300, color:'#ffffff', color2:'#000000', radius:0, sw:0, stroke:'#000000', text:'', tcolor:'#ffffff'};
/* Shape outlines drawn in a 100 by 100 box and stretched to the shape's size. [name, path, even-odd] */
(() => {
  const f = n => +n.toFixed(2);
  const poly = (n, rot = -90) => 'M' + Array.from({length:n}, (_, i) => { const a = (rot + i * 360 / n) * Math.PI / 180; return f(50 + 48 * Math.cos(a)) + ' ' + f(50 + 48 * Math.sin(a)); }).join(' L') + 'Z';
  const star = (n, inner) => 'M' + Array.from({length:n * 2}, (_, i) => { const a = (-90 + i * 180 / n) * Math.PI / 180, r = i % 2 ? 48 * inner : 48; return f(50 + r * Math.cos(a)) + ' ' + f(50 + r * Math.sin(a)); }).join(' L') + 'Z';
  const circ = (x, y, r) => `M${f(x + r)} ${f(y)} A${r} ${r} 0 1 0 ${f(x - r)} ${f(y)} A${r} ${r} 0 1 0 ${f(x + r)} ${f(y)}Z`;
  const flower = Array.from({length:6}, (_, i) => { const a = i * Math.PI / 3; return circ(50 + 27 * Math.cos(a), 50 + 27 * Math.sin(a), 21); }).join(' ') + ' ' + circ(50, 50, 22);
  D.SHAPE_PATHS = {
    triangle:['Triangle', 'M50 4 L96 94 L4 94Z'], rtriangle:['Right triangle', 'M4 4 L96 96 L4 96Z'], diamond:['Diamond', 'M50 2 L98 50 L50 98 L2 50Z'],
    pentagon:['Pentagon', poly(5)], hexagon:['Hexagon', poly(6, 0)], octagon:['Octagon', poly(8, 22.5)],
    star4:['4-point star', star(4, .38)], star6:['6-point star', star(6, .55)], star8:['8-point star', star(8, .6)], burst:['Burst', star(16, .76)], badge:['Badge', star(24, .88)],
    sparkle:['Sparkle', 'M50 0 C54 38 62 46 100 50 C62 54 54 62 50 100 C46 62 38 54 0 50 C38 46 46 38 50 0Z'],
    plus:['Plus', 'M36 2 H64 V36 H98 V64 H64 V98 H36 V64 H2 V36 H36Z'], xmark:['X', 'M20 6 L50 36 L80 6 L94 20 L64 50 L94 80 L80 94 L50 64 L20 94 L6 80 L36 50 L6 20Z'],
    check:['Check', 'M4 54 L18 40 L38 60 L82 14 L96 28 L38 88Z'], moon:['Moon', 'M60 4 A47 47 0 1 0 96 64 A37 37 0 1 1 60 4Z'],
    cloud:['Cloud', 'M24 84 A20 20 0 0 1 20 44 A28 28 0 0 1 72 32 A24 24 0 0 1 80 84Z'], bolt:['Lightning', 'M58 2 L12 58 L44 58 L34 98 L88 38 L54 38Z'],
    drop:['Drop', 'M50 2 C50 2 86 44 86 64 A36 36 0 0 1 14 64 C14 44 50 2 50 2Z'], pin:['Location pin', 'M50 98 C50 98 14 60 14 36 A36 36 0 0 1 86 36 C86 60 50 98 50 98Z ' + circ(50, 36, 13), 1],
    shield:['Shield', 'M50 2 L92 16 V46 C92 74 72 90 50 98 C28 90 8 74 8 46 V16Z'], chevron:['Chevron', 'M4 4 H58 L96 50 L58 96 H4 L42 50Z'],
    darrow:['Double arrow', 'M0 50 L24 18 V36 H76 V18 L100 50 L76 82 V64 H24 V82Z'], uparrow:['Arrow up', 'M50 2 L94 44 H66 V98 H34 V44 H6Z'],
    curvearrow:['Curved arrow', 'M10 90 C10 46 36 26 66 26 V8 L98 38 L66 68 V50 C44 50 28 62 10 90Z'],
    tag:['Price tag', 'M30 8 H96 V92 H30 L2 50Z ' + circ(28, 50, 6), 1], ribbon:['Ribbon', 'M0 22 H100 L86 50 L100 78 H0 L14 50Z'],
    parallelogram:['Slanted box', 'M24 6 H98 L76 94 H2Z'], trapezoid:['Trapezoid', 'M22 6 H78 L98 94 H2Z'],
    halfcircle:['Half circle', 'M2 96 A48 48 0 0 1 98 96Z'], donut:['Donut', circ(50, 50, 48) + ' ' + circ(50, 50, 24), 1],
    ovalbubble:['Round bubble', 'M50 4 C78 4 98 20 98 40 C98 60 78 76 50 76 C44 76 38 75 33 74 L12 96 L18 70 C8 63 2 52 2 40 C2 20 22 4 50 4Z'],
    thought:['Thought bubble', 'M30 70 A20 20 0 0 1 24 32 A26 26 0 0 1 72 24 A22 22 0 0 1 80 70Z ' + circ(20, 84, 7) + ' ' + circ(8, 95, 4)],
    callout:['Callout box', 'M4 4 H96 V70 H42 L22 96 V70 H4Z'], play:['Play', 'M16 4 L94 50 L16 96Z'], pause:['Pause', 'M14 6 H40 V94 H14Z M60 6 H86 V94 H60Z'],
    bars:['Sound bars', 'M2 40 H14 V60 H2Z M22 24 H34 V76 H22Z M42 6 H54 V94 H42Z M62 18 H74 V82 H62Z M82 36 H94 V64 H82Z'],
    crown:['Crown', 'M4 86 L10 22 L32 50 L50 12 L68 50 L90 22 L96 86Z'], flower:['Flower', flower],
    cross:['Cross', 'M38 2 H62 V30 H90 V54 H62 V98 H38 V54 H10 V30 H38Z'], hourglass:['Hourglass', 'M8 2 H92 L56 50 L92 98 H8 L44 50Z'],
    arch:['Arch', 'M4 98 V50 A46 46 0 0 1 96 50 V98Z'], wave:['Wave', 'M0 40 C16 20 34 20 50 40 C66 60 84 60 100 40 V100 H0Z'],
    eye:['Eye', 'M2 50 C24 14 76 14 98 50 C76 86 24 86 2 50Z ' + circ(50, 50, 17), 1], lock:['Lock', 'M22 44 H78 V96 H22Z M32 44 V30 A18 18 0 0 1 68 30 V44 H58 V30 A8 8 0 0 0 42 30 V44Z'],
    bell:['Bell', 'M50 6 C30 6 20 22 20 42 V64 L8 80 H92 L80 64 V42 C80 22 70 6 50 6Z ' + circ(50, 89, 8)], gem:['Gem', 'M24 6 H76 L98 34 L50 96 L2 34Z']
  };
  const add = (n, s) => D.SHAPES.push({n, s:Object.assign({w:360, h:360}, s)});
  const C = ['#ffd166','#ff4f6e','#9ad7ff','#8f7bff','#34e3a0','#ff8a2a','#ffffff','#ff5fc8','#26e0ff','#c6ff00'];
  Object.entries(D.SHAPE_PATHS).forEach(([k, [n]], i) => add(n, {kind:k, color:C[i % C.length], w:['ribbon','darrow','callout','ovalbubble','thought','wave','parallelogram','chevron','bars','tag','eye'].includes(k) ? 520 : 360, h:['ribbon','darrow','bars','wave','eye'].includes(k) ? 220 : ['callout','ovalbubble','thought','tag'].includes(k) ? 300 : 360}));
  add('Outline circle', {kind:'circle', color:'rgba(0,0,0,0)', sw:14, stroke:'#ffd166'}); add('Outline star', {kind:'star', color:'rgba(0,0,0,0)', sw:12, stroke:'#ffffff'});
  add('Outline heart', {kind:'heart', color:'rgba(0,0,0,0)', sw:14, stroke:'#ff4f6e', h:330}); add('Outline box', {kind:'rect', color:'rgba(0,0,0,0)', sw:12, stroke:'#ffffff', w:620, h:340, radius:24});
  add('Pill', {kind:'rect', color:'#ffffff', w:560, h:140, radius:70}); add('Line', {kind:'rect', color:'#ffffff', w:900, h:8, radius:4});
  add('Gradient circle', {kind:'circle', color:'#ff4fd8', color2:'#26e0ff', grad:1, ga:45}); add('Gradient blob box', {kind:'rect', color:'#8f5bff', color2:'#ff8a2a', grad:1, ga:120, w:620, h:360, radius:60});
  add('Lower third bar', {kind:'rect', color:'#111111', color2:'#8f5bff', grad:1, ga:0, w:900, h:120, radius:16, text:'YOUR NAME', tcolor:'#ffffff'});
  add('Follow button', {kind:'button', color:'#ff2d8a', text:'FOLLOW', tcolor:'#ffffff', w:460, h:130, radius:65});
  add('Like badge', {kind:'burst', color:'#ff3045', text:'LIKE', tcolor:'#ffffff', w:300, h:300}); add('New badge', {kind:'badge', color:'#ffd166', text:'NEW', tcolor:'#111111', w:280, h:280});
  add('Sale tag', {kind:'tag', color:'#34e3a0', text:'-50%', tcolor:'#111111', w:420, h:200}); add('Radial background', {kind:'radial', w:0, h:0, color:'#8f5bff', color2:'#0b0820'});
  add('Spotlight background', {kind:'radial', w:0, h:0, color:'#fff4d6', color2:'#000000'}); add('Stripes background', {kind:'stripes', w:0, h:0, color:'#ffd166', color2:'#111111'});
})();

/* Templates: a project shell plus a style that each imported clip gets */
D.TEMPLATES = [
  {id:'velocity', n:'Velocity edit', d:'9:16, beat grid, hard shakes and flashes.', asp:'1080x1920', bpm:140, art:['#ff2fb2','#2b0a3d'], ic:'ramp', texts:[], auto:{fx:[['shake',{amount:1,ampX:45,ampY:40,rot:3,zoom:.06,freq:22,blur:.4,drive:1,rate:8}],['flash',{amount:.35,drive:1,rate:12}]], look:'velvet', tin:'zoomin', tout:'none'}},
  {id:'amv', n:'Anime edit', d:'16:9, glow, RGB split, glitch cuts.', asp:'1920x1080', bpm:128, art:['#00e5ff','#1b0f3a'], ic:'spark', texts:[], auto:{fx:[['glow',{amount:.9,radius:22,thr:.5}],['rgb',{amount:10,drive:1,rate:8}]], look:'anime', tin:'glitch', tout:'none'}},
  {id:'hook', n:'TikTok hook', d:'9:16, big hook text and zoom bounce.', asp:'1080x1920', bpm:0, art:['#ffe14d','#ff4f6e'], ic:'type', texts:[{at:0, d:2.2, y:-560, t:{s:'WAIT FOR IT', font:'Anton', size:150, weight:400, color:'#ffffff', stroke:'#000000', sw:10, anim:'bounce', animOut:'pop'}}], auto:{fx:[['zoombounce',{amount:.12,spring:18}]], look:'vivid', tin:'zoomin', tout:'none'}},
  {id:'vlog', n:'Travel vlog', d:'16:9, warm film look and slow pushes.', asp:'1920x1080', bpm:0, art:['#ffb347','#5a8fb5'], ic:'film', texts:[{at:.3, d:3, y:0, t:{s:'Summer in Italy', font:'Playfair Display', size:120, weight:700, color:'#ffffff', anim:'rise', animOut:'fade'}}], auto:{fx:[['push',{amount:.12}],['grain',{amount:.15}]], look:'kodak', tin:'fade', tout:'fade'}},
  {id:'cinema', n:'Cinematic', d:'16:9, bars, teal and orange, grain.', asp:'1920x1080', bpm:0, art:['#0f6f7a','#d9734e'], ic:'film', texts:[{at:.5, d:3.5, y:0, t:{s:'CHAPTER ONE', font:'Bebas Neue', size:110, weight:400, color:'#ffffff', ls:18, anim:'fade', animOut:'fade'}}], auto:{fx:[['letterbox',{amount:.12}],['grain',{amount:.2}],['vignette',{amount:.45}],['halation',{amount:.5}]], look:'tealorange', tin:'dark', tout:'dark'}},
  {id:'gaming', n:'Gaming montage', d:'16:9, bass shakes, flashes, whips.', asp:'1920x1080', bpm:150, art:['#7c3aed','#0b0b1a'], ic:'shake', texts:[], auto:{fx:[['shake',{amount:1.3,ampX:60,ampY:55,rot:4,zoom:.08,freq:24,blur:.6,drive:1,rate:7}],['zoompulse',{amount:.15,drive:1,rate:9}],['chromatic',{amount:.3}]], look:'cyber', tin:'whipL', tout:'none'}},
  {id:'phonk', n:'Phonk edit', d:'9:16, dark purple, strobe and grain.', asp:'1080x1920', bpm:130, art:['#4b006e','#050008'], ic:'flash', texts:[], auto:{fx:[['shake',{amount:1,ampX:40,ampY:40,rot:3,zoom:.05,freq:22,blur:.5,drive:1,rate:8}],['expulse',{amount:1,drive:1,rate:10}],['grain',{amount:.3}]], look:'phonk', tin:'flash', tout:'none'}},
  {id:'slideshow', n:'Photo slideshow', d:'1:1, gentle pans and fades.', asp:'1080x1080', bpm:0, art:['#ffc6e8','#7a1f45'], ic:'image', texts:[], auto:{fx:[['pan',{amount:.15,dir:0}]], look:'dreamy', tin:'fade', tout:'fade'}},
  {id:'lyric', n:'Lyric video', d:'16:9, lyric lines on the beat.', asp:'1920x1080', bpm:0, art:['#141418','#ff8fa3'], ic:'note', texts:[{at:.5, d:2.5, y:0, t:{s:'first line of the song', font:'Montserrat', size:90, weight:800, color:'#ffffff', anim:'rise', animOut:'blurout'}},{at:3.2, d:2.5, y:0, t:{s:'second line here', font:'Montserrat', size:90, weight:800, color:'#ffffff', anim:'rise', animOut:'blurout'}},{at:5.9, d:2.5, y:0, t:{s:'and the hook', font:'Montserrat', size:110, weight:900, color:'#ff8fa3', anim:'bounce', animOut:'fade'}}], auto:{fx:[['gblur',{radius:10}]], look:'moody', tin:'fade', tout:'fade'}}
];

D.TIPS = [
  'Press Ctrl K in the Video studio to find any tool, effect or text style by name.',
  'Drop an effect on an empty part of the timeline and it affects every layer underneath it.',
  'Drag an effect straight onto a clip to put it on that clip only.',
  'Every effect setting has a keyframe diamond, just like After Effects.',
  'Set an effect to Animate: On beats after you detect beats, and it hits with the drums.',
  'Posterize time at 8 fps plus a hard shake is the classic choppy hype look.',
  'In the Music studio, import a whole folder of samples and drag them into the Channel rack.',
  'Press F5, F6, F7 and F9 in the Music studio for Playlist, Channel rack, Piano roll and Mixer.',
  'Turn on safe zones before placing text for TikTok, so buttons never cover it.'
];
D.VERSION = '1.1.1';
D.NEWS = [
  ['Effects that hit on the beat work right away', 'Beat and music effects now pulse at 120 BPM until you detect the beats of your song, so every style moves the moment you add it.'],
  ['Real 3D, free for everyone', 'Add 3D text, shapes and your own models (GLB, FBX, OBJ and more, even .zip files from model sites) with lights, reflections and shadows on your video. Animated models play with the timeline.'],
  ['Person cutout and 13 masks', 'Cut a person out of a video or photo on your computer, with nothing uploaded. Plus star, heart, hexagon and more mask shapes, all with feather.'],
  ['740 effects, 380 transitions, 100 filters', 'New looks like stained glass, risograph, raindrops on the lens and sticker borders, ready-made effect styles that hit on the beat, Ultra transitions and filters for every mood.'],
  ['Compound clips, parenting and motion tracking', 'Group clips into one to stack effects on all of them, make a clip follow another like in After Effects, and pin a title to a moving point in your video.'],
  ['Texts, fonts and shapes', 'Over 200 text styles, 110 free fonts plus your own, gradients with angles, lighting and 3D extrude. 76 shapes with gradient fills, shadows and labels.'],
  ['50 sound effects and a stronger music studio', 'Whooshes, risers, impacts, clicks and more, made in DeTrim. Beat detection with two modes, sidechain pump, phaser, trance gate and 20 new synths.'],
  ['Your language, your layout', 'DeTrim follows your system language (English and Italian for now), and you can drag to resize the timeline and side panels.'],
  ['Real transitions between clips', '44 transitions now play across the cut: the clip before keeps going while the next one comes in. Whip pans, zooms, cube turns, ink, glitch and more. A badge on the cut opens its settings.'],
  ['Sharp preview, up to 4K', 'The preview now renders at the full sharpness of your screen, fullscreen too, and photos stay crisp when you zoom in. Pick Full for project size.'],
  ['38 new effects and Pro compositing', 'Diamond sparkle, bokeh blur, golden hour, comic book, petals, aurora, hyperspace and more, plus track mattes for video inside text and real motion blur.'],
  ['Accademia: 50 lessons', 'Ten courses from editing basics to keyframes, color and sound. Every lesson points at the button to press and checks that it worked.'],
  ['Plans, Shop and updates', 'Sign in with Google or email, get Pro or Ultra, plugins and gift cards through Stripe, watch YouTube in the mini browser while you edit, and update with one click.'],
['Automatic updates', 'New versions download in the background. Restart when it suits you, and this list shows what changed.'],
  ['DeTrim assistant', 'The AI is now a chat that answers how to do anything: styles, effects, keyframes, export settings. It can add an effect or open a lesson for you.'],
  ['Free AI models', 'In the desktop app, use Gemini, Groq, OpenRouter, Mistral, Cerebras or GitHub Models with a free key.'],
  ['Guided lessons', 'Accademia lessons now run inside the editor: each step points at what to click or search and waits for you. Practice clips included.'],
  ['16 new effects', 'Speed lines, Manga ink, Shockwave, Blur zoom, Motion tile, Infinite zoom, Block glitch, RGB shake, Noir, Cyberpunk, Shape mask and more.'],
  ['Browser tab', 'Watch edits on YouTube while you edit, and download free clips from Pexels, Pixabay, Mixkit and more straight into Media (desktop app).'],
  ['Real installers', 'A setup wizard for Windows, a DMG for Mac and AppImage and .deb for Linux, with automatic updates. Terms, Privacy and Licences are in Settings.']
];

/* Lessons */
D.LEVELS = [
  {id:'beg', n:'Beginner', free:12, lessons:[
    {n:'Your first timeline', min:4, s:['Open the Video studio from the launcher.','Click Import in the Media tab and pick a few clips, or drag them onto the window.','Click + on a clip to add it to the Main track. Clips line up one after another.','Press Space to play. Drag the playhead in the ruler to scrub.','Your project saves by itself. Find it again under Projects.']},
    {n:'Cutting and trimming', min:5, s:['Select a clip on the timeline.','Drag its left or right edge to trim the start or end.','Move the playhead where you want a cut and press S to split.','Select the piece you do not want and press Delete. Shift plus Delete closes the gap too (ripple delete).','Turn on the magnet in the timeline bar so clips snap to each other.']},
    {n:'Adding text', min:4, s:['Open the Text tab and click a style, for example Clean title.','The text lands on the Text track at the playhead.','Select it and open the Text section in the right panel to change words, font, size and colors.','Pick an In and Out animation, like Pop or Typewriter.','Drag the text clip edges to set how long it stays on screen.']},
    {n:'Music and beat markers', min:5, s:['Import a song and add it to Audio 1.','Select the song clip and open Audio tools, then click Detect beats.','Yellow beat markers appear on the ruler.','With the magnet on, clip edges snap to beats, so your cuts land on the music.','No song yet? Make a beat in the Music studio and send it to your video.']},
    {n:'Your first shake', min:3, s:['Select a clip and open the Shakes tab.','Click Hard hit. It adds a shake that hits on every beat marker.','Open Effects in the right panel to change strength, speed and rotation.','Stack Beat zoom on top for a heavier punch.']},
    {n:'Transitions that feel smooth', min:4, s:['Select the clip that comes in.','Open Transitions and click Zoom in, then choose In.','Set the transition length in the Basic section; 0.2 to 0.4 seconds feels snappy.','Use Flash or Whip on beat drops, Fade for calm moments.']},
    {n:'Color looks', min:3, s:['Select a clip and open Looks.','Click a look such as Teal and orange.','Use the look strength slider in the Color section to dial it in.','Fine tune brightness, contrast and saturation under it.']},
    {n:'Speed basics', min:3, s:['Select a clip and open Speed in the right panel.','Drag Speed to 0.5 for slow motion or 2 for fast.','The clip gets longer or shorter on the timeline to match.','Higher frame rate footage (60 fps) looks smoother when slowed down.']},
    {n:'Export for TikTok and Reels', min:3, s:['Set the project to 9:16 in the top bar.','Click Export, choose 1080p and 30 fps.','Pick MP4 if your browser offers it, otherwise WebM.','Export runs in real time, so a 20 second edit takes about 20 seconds.']},
    {n:'Pictures and slideshows', min:3, s:['Import photos like any clip.','Each photo starts at 3 seconds; drag the edge to change it.','Add Slow push from Effects so still photos feel alive.','Cut photo changes on beat markers for a rhythm.']},
    {n:'Volume and fades', min:3, s:['Select an audio or video clip.','Open Audio in the right panel.','Lower Volume under the music when someone talks.','Add a 1 second Fade in and Fade out so the music never starts abruptly.']},
    {n:'Find anything fast', min:2, s:['In the Video studio press Ctrl K, or click the search bar at the top.','Type what you want: shake, glow, split, subtitle, freeze.','Press Enter to apply it to the selected clip.','Star effects in the library to keep them in Favorites.']},
    {n:'Move and scale on the preview', min:3, s:['Select a clip on the timeline. A box with handles appears on the preview.','Drag inside the box to move it; it snaps to the center lines.','Drag a corner to scale, or the round handle on top to rotate. Hold Shift to snap to 15 degrees.','Turn on keyframes first if you want the move to animate.']},
    {n:'Keyboard shortcuts', min:2, s:['Space plays and pauses.','S splits at the playhead, Delete removes, Ctrl plus D duplicates.','Left and right arrows step one frame, add Shift for one second.','Ctrl plus Z undoes, Ctrl plus Y redoes, M adds a marker.']}
  ]},
  {id:'mid', n:'Intermediate', free:7, lessons:[
    {n:'Velocity edits from scratch', min:6, s:['Pick a clip with fast motion.','Open Speed and choose the Velocity curve.','Open the curve graph and drag the middle points down for a deeper slow down.','Add Motion blur and a Hard hit shake on the fast parts.','Line the slow part up with a beat marker.']},
    {n:'Keyframes and the graph', min:6, s:['Move the playhead to the start of a clip and click the diamond next to Scale.','Move the playhead later and change Scale; a second keyframe appears.','Open Animate to see the keyframe list.','Pick an easing such as Snap, or drag the bezier handles in the graph.','Overshoot gives a bouncy pop.']},
    {n:'Beat sync like a pro', min:5, s:['Detect beats on your song.','Select your main clip and run AutoCut 2.0 to cut on every beat.','Delete the weaker pieces and keep the best moments.','Add Beat zoom or Beat flash so the picture hits with the drums.']},
    {n:'Adjustment layers', min:4, s:['Open the Adjust tab in the library and click Add adjustment layer.','It lands on the Adjust track above your clips.','Add effects and color to it: everything below changes at once.','Stretch or cut it to choose which part of the edit it covers.']},
    {n:'Posterize time and echo', min:4, s:['Add Posterize time at 8 to 12 fps for the choppy anime look.','Combine it with a Hard hit shake on beats.','Echo trails leave ghosts behind fast moves; keep trail length under 0.7.','Use both only on short moments so they stay special.']},
    {n:'Motion blur done right', min:4, s:['Motion blur helps fast moves read as smooth.','Add it to clips with shakes or speed ramps.','Match the blur angle to the main direction of movement.','Too much blur looks muddy: stay under 0.6.']},
    {n:'Green screen basics', min:4, s:['Put your background on Main and the green screen clip on Overlay.','Add Green screen from Effects to the overlay clip.','Raise Similarity until the green disappears.','Use Smoothness to soften the edges.']},
    {n:'Night footage color', min:4, s:['Night clips often look grey.','Raise contrast a little and lower brightness slightly.','Try the Velvet night or Cyber look at 60 to 80 percent.','Add a soft Vignette to focus the eye.']},
    {n:'Your first beat in Music studio', min:6, s:['Open the Music studio from the launcher.','Pick the Trap preset, then change a few kick and hat steps.','Set the 808 key and add melody notes in the lower grid.','Click Send to video; the beat appears as audio in your newest project.']}
  ]},
  {id:'pro', n:'Pro', free:3, lessons:[
    {n:'Building an edit around one drop', min:7, s:['Find the drop in the song and mark it with M.','Keep everything before it slow and clean: Slow push, Fade, soft looks.','At the drop switch to Hard hit, RGB split and fast cuts on every beat.','Contrast is what makes the drop feel big.']},
    {n:'Designing your own presets', min:6, s:['Build a shake or look you like on one clip.','Note its settings in the Effects panel.','Reuse the same stack on every edit so your style is recognisable.','Soon you will save stacks and sell them in the Shop.']},
    {n:'Selling in the Shop', min:5, s:['Only sell what you made: presets, shakes and sounds.','Never sell clips from films, anime or songs you do not own.','Price small packs at 2 to 5 dollars.','A platform fee is taken from each sale and the rest is paid out to you.']},
    {n:'Pricing client work', min:6, s:['Charge per finished minute or per video, not per hour.','Agree on two rounds of changes up front.','Show a watermarked preview before the final file.','Keep a portfolio project in DeTrim with your best five edits.']}
  ]}
];


window.DT.data = D;
})();
