#!/usr/bin/env node
// Outil de la correction automatique Logik.
// Les données de chaque élève sont chiffrées avec son e-mail et son code secret :
// le dépôt est public, mais personne ne peut lire un espace sans ces deux informations.
//
//   node tools/logik.mjs hash  EMAIL CODE              -> nom du fichier de l'élève
//   node tools/logik.mjs lire  EMAIL CODE              -> affiche les données (JSON) ou {} si nouvel élève
//   node tools/logik.mjs ecrire EMAIL CODE FICHIER.json -> chiffre et enregistre espaces/HASH.json
//
// La page espace.html fait le même calcul dans le navigateur (WebCrypto).
import { createHash, pbkdf2Sync, randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ITER = 150000;
const cle = (email, code) => String(email).trim().toLowerCase() + ':' + String(code).trim();
const hash = k => createHash('sha256').update(k, 'utf8').digest('hex');
const derive = k => pbkdf2Sync(k, 'logik:' + hash(k), ITER, 32, 'sha256');
const fichier = k => join(ROOT, 'espaces', hash(k) + '.json');

const chiffrer = (k, obj) => {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', derive(k), iv);
  const ct = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final(), c.getAuthTag()]);
  return { v: 1, iv: iv.toString('base64'), ct: ct.toString('base64') };
};
const dechiffrer = (k, box) => {
  const buf = Buffer.from(box.ct, 'base64');
  const d = createDecipheriv('aes-256-gcm', derive(k), Buffer.from(box.iv, 'base64'));
  d.setAuthTag(buf.subarray(buf.length - 16));
  return JSON.parse(Buffer.concat([d.update(buf.subarray(0, buf.length - 16)), d.final()]).toString('utf8'));
};

const [cmd, email, code, src] = process.argv.slice(2);
if (!cmd || !email || !code) { console.error('Usage : node tools/logik.mjs hash|lire|ecrire EMAIL CODE [FICHIER.json]'); process.exit(1); }
const k = cle(email, code);
if (cmd === 'hash') console.log(hash(k));
else if (cmd === 'lire') {
  const f = fichier(k);
  console.log(existsSync(f) ? JSON.stringify(dechiffrer(k, JSON.parse(readFileSync(f, 'utf8'))), null, 1) : '{}');
} else if (cmd === 'ecrire') {
  if (!src) { console.error('Il manque le fichier JSON des données.'); process.exit(1); }
  const data = JSON.parse(readFileSync(src, 'utf8'));
  if (!Array.isArray(data.copies)) { console.error('Données invalides : il faut un tableau "copies".'); process.exit(1); }
  mkdirSync(join(ROOT, 'espaces'), { recursive: true });
  const box = chiffrer(k, data);
  if (JSON.stringify(dechiffrer(k, box)) !== JSON.stringify(data)) { console.error('Vérification du chiffrement échouée.'); process.exit(1); }
  writeFileSync(fichier(k), JSON.stringify(box));
  console.log('OK espaces/' + hash(k) + '.json');
} else { console.error('Commande inconnue : ' + cmd); process.exit(1); }
