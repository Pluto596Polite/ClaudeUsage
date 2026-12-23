// Makes the homepage cake pictures from the 3D cakes. Run after `npm run build`.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const pub = path.join(__dirname, '../public/'), app = fs.readFileSync(pub + 'app.js', 'utf8');
const looks = app.slice(app.indexOf('const READY = ['), app.indexOf('];', app.indexOf('const READY = [')) + 2); // same looks as the site
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage();
  await p.setContent('<link href="https://fonts.googleapis.com/css2?family=Nunito:wght@800&family=Playfair+Display:wght@600&family=Satisfy&display=swap" rel="stylesheet">');
  for (const f of ['cake.js', 'cake3d.js']) await p.addScriptTag({ path: pub + f });
  const out = await p.evaluate(async src => {
    const READY = new Function('C', 'T', src + ';return READY')(Cake.COLOURS, (color, finish = 'smooth') => ({ color, finish })), o = {};
    o.hero = await Cake3D.picture(Cake.clean(READY[0][1]), 1100, 1100);
    for (const [i, [, d]] of READY.entries()) o['look' + i] = await Cake3D.picture(Cake.clean(d), 400, 440);
    for (const [k, t, c] of [['strawberry', [.5, .4, -.5]], ['raspberry', [.4, 0, .5]], ['blueberry', [.7, 0, -.3]], ['macaron', [.6, 0, .4], '#f3bcbd']]) o['float-' + k] = await Cake3D.propPicture(k, 260, t, c);
    return o;
  }, looks);
  for (const [k, u] of Object.entries(out)) fs.writeFileSync(pub + 'images/' + k + '.webp', Buffer.from(u.split(',')[1], 'base64'));
  await b.close();
})();
