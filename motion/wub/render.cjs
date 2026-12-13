const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { chromium } = require('playwright');
const webpack = require('webpack');
const { pcm, rate, hits, wobble } = require('./score.cjs');
const dir = path.join(__dirname, 'out');
fs.mkdirSync(dir, {recursive:true});
const preview = process.argv.includes('--preview');
const frames = pcm.length / 2 / rate * 30;
const waves = Array.from({length:frames}, (_, i) => {
  const at = i * rate / 30;
  return (wobble[at] * 2 + (wobble[at-1600] || 0) + (wobble[at+1600] || 0)) / 4;
});
const sound = Buffer.from(pcm.buffer);
const audio = path.join(dir, 'mix.f32');
const movie = path.join(dir, 'Sacred-Grid-Wub-X.mp4');
async function render() {
  await new Promise((resolve, reject) => webpack({
    entry:path.join(__dirname, 'scene.js'), mode:'development', devtool:false,
    output:{path:dir, filename:'scene.js'},
  }, (err, stats) => err || stats.hasErrors() ? reject(err || new Error(stats.toString())) : resolve()));
  const browser = await chromium.launch({args:['--no-sandbox']});
  let encoder;
  try {
    const page = await browser.newPage({viewport:{width:1080,height:1350}});
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.setContent('<body style="margin:0;width:100vw;height:100vh"></body>');
    await page.addScriptTag({path:path.join(dir,'scene.js')});
    const [width, height, energy] = await page.evaluate(input => window.stage(input),
      {sound:sound.toString('base64'), rate, hits, waves});
    if (!energy || width !== 1080 || height !== 1350) throw Error(`Stage: ${width}×${height}, FFT ${energy}`);
    if (!preview) {
      fs.writeFileSync(audio, sound);
      encoder = spawn('ffmpeg', ['-y','-loglevel','error','-f','mjpeg','-framerate','30','-i','pipe:0',
        '-f','f32le','-ar',String(rate),'-ac','2','-i',audio,'-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
        '-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-c:v','libx264','-profile:v','high',
        '-preset','fast','-crf','16','-maxrate','12M','-bufsize','20M','-g','60','-c:a','aac','-b:a','192k',
        '-movflags','+faststart',movie], {stdio:['pipe','inherit','inherit']});
    }
    const stills = [0,42,113,289,359,540];
    const sequence = preview ? stills.flatMap(f => [f-2,f-1,f]) : Array.from({length:frames+20}, (_,i)=>i-20);
    for (const f of sequence) {
      const capture = preview ? stills.includes(f) : f >= 0;
      const jpg = await page.evaluate(([i,save])=>window.paint(i,save), [f,capture]);
      if (errors.length) throw Error(errors.join('\n'));
      if (!capture) continue;
      const bytes = Buffer.from(jpg,'base64');
      if (preview) fs.writeFileSync(path.join(dir, `${f}.jpg`), bytes);
      else if (!encoder.stdin.write(bytes)) await once(encoder.stdin,'drain');
      if (f % 100 === 0) console.log(`frame ${f}: ${bytes.length} bytes`);
    }
    if (encoder) {
      encoder.stdin.end();
      const [code] = await once(encoder,'close');
      if (code !== 0) throw Error(`ffmpeg exit ${code}`);
      console.log(movie);
    }
  } finally {
    if (encoder && encoder.exitCode === null) encoder.kill();
    await browser.close();
  }
}
render().catch(err => { console.error(err); process.exitCode = 1; });
