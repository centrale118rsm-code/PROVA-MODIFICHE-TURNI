// 21/12/2026 (Mat): sfondi del telefono che si aggiornano da soli.
// Chi accende "Aggiornamento automatico" (Sfondo e widget del telefono) salva le sue scelte nel documento
// prefs, che il motore legge già: nessuna lettura Firebase in più. Qui l'app aperta dal motore disegna le
// immagini (sfwServerImages) e si rifanno solo quelle cambiate (impronta in push/sfondi.json).
// Le immagini vanno nel ramo "sfondi", rifatto ogni volta da zero (un commit solo, forzato): così il
// repository non si riempie di vecchie immagini e il ramo main (app, Pages, copia Firebase) non si muove.
// Il telefono scarica https://raw.githubusercontent.com/<repo>/sfondi/<nome>.jpg
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const log = (...a) => console.log('[sfondi]', ...a);
const git = (cwd, ...args) => execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }).toString();

export async function writeSfondi(page, X, root) {
  const STATE = path.join(root, 'push', 'sfondi.json');
  let imgs = [];
  try { imgs = await page.evaluate(p => typeof sfwServerImages === 'function' ? sfwServerImages(p) : [], X.prefs || {}); }
  catch (e) { log('immagini non disegnate:', e.message); return; }
  const old = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : {};
  imgs.forEach(i => { i.sig = createHash('sha1').update(i.sig).digest('hex'); });
  const want = Object.fromEntries(imgs.map(i => [i.slug, i]));
  const changed = imgs.filter(i => old[i.slug] !== i.sig);
  const removed = Object.keys(old).filter(s => !want[s]);
  if (!changed.length && !removed.length) { log(`${imgs.length} sfondi automatici, nessuno cambiato`); return; }
  // copia di lavoro del ramo sfondi (se non c'è ancora, si parte vuoti)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sfondi-'));
  try {
    const remote = git(root, 'remote', 'get-url', 'origin').trim();
    git(dir, 'init', '-q');
    git(dir, 'remote', 'add', 'origin', remote);
    // le credenziali di actions/checkout stanno nella config del repository principale
    let auth = ''; try { auth = git(root, 'config', '--get', 'http.https://github.com/.extraheader').trim(); } catch (e) {}
    if (auth) git(dir, 'config', 'http.https://github.com/.extraheader', auth);
    git(dir, 'config', 'user.name', 'motore-turni');
    git(dir, 'config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com');
    try { git(dir, 'fetch', '-q', '--depth', '1', 'origin', 'sfondi'); git(dir, 'checkout', '-q', 'FETCH_HEAD', '--', '.'); } catch (e) { log('ramo sfondi nuovo'); }
    for (const i of changed) fs.writeFileSync(path.join(dir, i.slug + '.jpg'), Buffer.from(i.jpg, 'base64'));
    for (const s of removed) fs.rmSync(path.join(dir, s + '.jpg'), { force: true });
    fs.writeFileSync(path.join(dir, 'LEGGIMI.md'), 'Sfondi del telefono creati dal motore (Sfondo e widget del telefono › Aggiornamento automatico).\nRamo rifatto ogni volta: non modificare a mano.\n');
    git(dir, 'checkout', '-q', '--orphan', 'nuovo');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Sfondi del telefono aggiornati');
    git(dir, 'push', '-q', '-f', 'origin', 'HEAD:refs/heads/sfondi');
    const next = {}; imgs.forEach(i => { next[i.slug] = i.sig; });
    fs.mkdirSync(path.dirname(STATE), { recursive: true });
    fs.writeFileSync(STATE, JSON.stringify(next));
    log(`${imgs.length} sfondi automatici: rifatti ${changed.length}, tolti ${removed.length}`);
  } catch (e) {
    log('sfondi non pubblicati:', (e.stderr && e.stderr.toString()) || e.message);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
