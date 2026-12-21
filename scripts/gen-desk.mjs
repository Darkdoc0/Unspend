// Generates the hero's night-desk photo plates through kie.ai (Flux-2 Pro).
// Run: node --env-file=.env.local scripts/gen-desk.mjs   (needs KIE_AI_API_KEY; never prefix it VITE_)
// The statement sheet, the text and the foreground are separate HTML/CSS planes, so the plate is an empty desk.
import { mkdir, writeFile } from 'node:fs/promises';

const KEY = process.env.KIE_AI_API_KEY;
if (!KEY) throw new Error('KIE_AI_API_KEY is not set. Put it in .env.local.');
const API = 'https://api.kie.ai/api/v1';
const headers = { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };

// One style preamble, reused verbatim, so every plate looks like the same shoot.
const STYLE =
  'Editorial still-life photograph, shot on a medium-format camera, 80mm lens, f/4, overhead three-quarter view looking down at a desk. ' +
  'Late at night, a single warm brass desk lamp is the only light, pooling from the upper left; the rest of the room falls into deep shadow. ' +
  'Dark oiled walnut desktop with visible grain. Muted, quiet, expensive. Kodak Portra colour, fine grain, no text, no logos, no people, no screens.';

const PLATES = [
  {
    file: 'public/img/desk-wide.jpg',
    aspect_ratio: '16:9',
    scene:
      'The right half of the desk is a clear, empty, evenly lit expanse of wood where a document will later be placed. ' +
      'Upper left: the brass lamp base and its warm light cone. Lower left edge: the corner of a closed leather notebook and a fountain pen, softly out of focus. Nothing on the right half.',
  },
  {
    file: 'public/img/desk-tall.jpg',
    aspect_ratio: '9:16',
    scene:
      'The lower two thirds of the desk is a clear, empty, evenly lit expanse of wood where a document will later be placed. ' +
      'Top edge: the brass lamp base and its warm light cone. Top right corner: a fountain pen, softly out of focus. Nothing in the lower two thirds.',
  },
];

async function call(path, init) {
  const res = await fetch(API + path, { headers, ...init });
  const body = await res.json();
  if (body.code !== 200) throw new Error(`${path}: ${body.code} ${body.msg}`);
  return body.data;
}

await mkdir('public/img', { recursive: true });
console.log('credits before:', await call('/chat/credit'));
for (const p of PLATES) {
  const { taskId } = await call('/jobs/createTask', {
    method: 'POST',
    body: JSON.stringify({
      model: 'flux-2/pro-text-to-image',
      input: { prompt: `${STYLE}\n\n${p.scene}`, aspect_ratio: p.aspect_ratio, resolution: '2K' },
    }),
  });
  let data;
  for (let wait = 3000; ; wait = Math.min(wait * 1.5, 15000)) {
    await new Promise((r) => setTimeout(r, wait));
    data = await call(`/jobs/recordInfo?taskId=${taskId}`);
    if (data.state === 'success') break;
    if (data.state === 'fail') throw new Error(`${p.file}: ${data.failCode} ${data.failMsg}`);
  }
  const [url] = JSON.parse(data.resultJson).resultUrls;
  await writeFile(p.file, Buffer.from(await (await fetch(url)).arrayBuffer()));
  console.log('saved', p.file, 'credits used:', data.creditsConsumed);
}
console.log('credits after:', await call('/chat/credit'));
