// Ajoute la ligne « Content-Signal » au robots.txt construit par Next (Next ne sait pas écrire cette directive) :
// ce que les robots peuvent faire du contenu du site (recherche, réponses d'IA, entraînement de modèles). Voir contentsignals.org.
// Pour changer la règle, modifier SIGNAUX ci-dessous.
import fs from 'node:fs';

const SIGNAUX = 'search=yes, ai-input=yes, ai-train=no';
const fichier = 'out/robots.txt';
if (!fs.existsSync(fichier)) { console.log('Signaux de contenu : robots.txt introuvable, ignoré'); process.exit(0); }
const lignes = fs.readFileSync(fichier, 'utf8').split('\n');
let dernier = -1, groupe = false;
lignes.forEach((l, i) => {
  if (/^user-agent:\s*\*/i.test(l)) groupe = true;
  else if (/^user-agent:/i.test(l)) groupe = false;
  if (groupe && /^(allow|disallow):/i.test(l)) dernier = i;
});
if (dernier < 0) { console.error('Signaux de contenu : groupe « User-Agent: * » introuvable'); process.exit(1); }
if (!lignes.some((l) => /^content-signal:/i.test(l))) lignes.splice(dernier + 1, 0, 'Content-Signal: ' + SIGNAUX);
fs.writeFileSync(fichier, lignes.join('\n'));
console.log('Signaux de contenu : ' + SIGNAUX);
