// Letture per il trainer: muscoli allenati da ogni esercizio, soglie di volume, andamento dei fondamentali.
(() => {
// Metodo Invictus, sezione 8: conta solo il gruppo allenato in modo diretto. I glutei contano in ogni accosciata, estensione o spinta d'anca e abduzione.
const GRUPPI = ['Petto', 'Dorso', 'Spalle', 'Bicipiti', 'Tricipiti', 'Quadricipiti', 'Femorali', 'Glutei', 'Polpacci', 'Adduttori', 'Trapezio', 'Core'];
const PRINCIPALI = new Set(GRUPPI.slice(0, 9)); // sugli altri il manuale non ragiona per soglie: solo il numero di serie
const INDIRETTI = { Spalle: ['Petto'], Bicipiti: ['Dorso'], Tricipiti: ['Petto', 'Spalle'] };
const SPINTA = /panca|press|spinte|\bdip\b|piegamenti|push[ -]?up|lento|distensioni/, NOSPINTA = /croci|alzate|pullover|leg press|remator|pallof/, TIRATA = /\blat\b|remator|\brow\b|trazion|pulley|pull-?up|pulldown|muscle up/, NOTIRATA = /braccia tese|con corda/; // il lavoro indiretto arriva solo da spinte e tirate
const FUORI = /^(stretching|posizione|rotazion|circonduz|gatto|tocco punte|torsion|torso twist|heel slide|inclinazione pelvica|hip hinge|wall slide|retrazione|protrazione|oscillazione|pike to|lancio|passaggio|ginocchia al petto|alzate gambe|dip scapolari|trazioni scapolari|jefferson curl)|\bjump|salt[oi]\b|burpee|skip|hops|jack\b|wall ball|snatch|clean|thruster|turkish|mobility/;
function gambe(n) {
  if (/calf|polpacc/.test(n)) return ['Polpacci'];
  if (/adduz|adductor/.test(n) && !/squat/.test(n)) return ['Adduttori'];
  if (/leg curl|nordic|glute ham|^curl singolo/.test(n)) return ['Femorali'];
  if (/hip thrust|glute|ponte glutei|frog pump|kickback|donkey kick|slanc.*(posterior|lateral)|estensioni anca|pull through|clamshell|fire hydrant|abduzion|camminata laterale|leg raise laterale/.test(n) && !/side plank/.test(n)) return ['Glutei'];
  if (/abductor/.test(n) && !/squat/.test(n)) return ['Glutei'];
  if (/leg extension|sissy/.test(n)) return ['Quadricipiti'];
  if (/squat|affond|step (up|down)|leg press|pistol|duck walk/.test(n)) return ['Quadricipiti', 'Glutei'];
  if (/stacc|good morning|rack pull|hyperext|iperest/.test(n)) return ['Femorali', 'Glutei'];
  return null;
}
function muscoli(nome) {
  const m = SchedaImport.clean(nome).replace(SchedaImport.EMOJI, '').match(/^(FULL BODY|SQUAT|AFFONDI|CHEST|PUSH UP|GAMBE|SHRUGS|SPALLE|ABS|BICIPITI|DORSO|STACCHI|TRICIPITI|PLANK|Stretching)\s+(.*)$/);
  const g = m ? m[1] : '', n = (m ? m[2] : SchedaImport.clean(nome)).toLowerCase();
  if (g === 'Stretching' || FUORI.test(n)) return [];
  if (g === 'BICIPITI') return ['Bicipiti']; if (g === 'TRICIPITI') return ['Tricipiti']; if (g === 'SHRUGS') return ['Trapezio']; if (g === 'ABS' || g === 'PLANK') return ['Core'];
  if (/pallof|plank/.test(n)) return ['Core'];
  if (g === 'SPALLE') return ['Spalle']; if (g === 'PUSH UP') return [/pike/.test(n) ? 'Spalle' : 'Petto'];
  if (g === 'CHEST') return [/alzate laterali/.test(n) ? 'Spalle' : /push ?down|skull|dip su panca/.test(n) ? 'Tricipiti' : 'Petto'];
  const l = gambe(n); if (l) return l;
  if (/face pull|rear delt|alzate|croci inverse|tirate al mento|military|shoulder|landmine press|lento|arnold|push press/.test(n)) return ['Spalle'];
  if (/lombari|superman|bird dog|crunch|sit ?up|addom|flessione laterale|hollow|flutter/.test(n)) return ['Core'];
  if (/\blat\b|pull ?-?down|pull-?up|remator|\brow\b|trazion|pulley|muscle up|pullover|tirate incrociate/.test(n)) return ['Dorso'];
  if (/panca|chest|croci|spinte|\bdip\b|piegamenti|push up|pec deck/.test(n)) return ['Petto'];
  if (/push ?down|french|tricip|skull/.test(n)) return ['Tricipiti']; if (/curl/.test(n)) return ['Bicipiti']; if (/scroll/.test(n)) return ['Trapezio'];
  return [];
}
const zona = (g, n) => !PRINCIPALI.has(g) ? null : n < 8 ? { k: 'sotto', t: 'sotto il mantenimento' } : n < 10 ? { k: 'mv', t: 'mantenimento (MV)' } : n < 15 ? { k: 'mev', t: 'minimo efficace (MEV)' } : n <= 25 ? { k: 'mav', t: 'massimi adattamenti (MAV)' } : { k: 'mrv', t: 'oltre il recuperabile (MRV)' };
// voci: [{ nome, serie, fatte }] di una settimana
function volume(voci) {
  const o = {}, fuori = [];
  for (const v of voci) { const M = muscoli(v.nome); if (!M.length) fuori.push(v); for (const g of M) { const x = o[g] ||= { g, serie: 0, fatte: 0, ex: [] }; x.serie += v.serie; x.fatte += v.fatte; x.ex.push(v); } }
  const righe = GRUPPI.filter(g => o[g]).map(g => ({ ...o[g], zona: zona(g, o[g].serie), indirette: (INDIRETTI[g] || []).map(k => [k, (o[k]?.ex || []).filter(v => { const n = v.nome.toLowerCase(); return g === 'Bicipiti' ? TIRATA.test(n) && !(NOTIRATA.test(n) && /pull/.test(n) && !/pulley/.test(n)) : SPINTA.test(n) && !NOSPINTA.test(n); }).reduce((t, v) => t + v.serie, 0)]).filter(x => x[1]) }));
  return { righe, assenti: [...PRINCIPALI].filter(g => !o[g]), fuori };
}
// Andamento di un esercizio nel blocco. sed: [{ week, sets: [{ kg, reps }], goal: [kg] }] in ordine.
// Meglio = piu' carico; a parita' di carico, piu' ripetizioni. Se il programma non chiedeva di salire e il previsto e' stato fatto, la seduta non conta come stallo.
const media = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
function misura(s) {
  const top = Math.max(0, ...s.goal); let S = s.sets; const v = top ? S.filter(x => x.kg === null || Math.abs(x.kg - top) <= top * .15 || (x.kg < top && x.kg >= Math.min(...s.goal) * .85)) : S; if (v.length) S = v; // una serie molto lontana dal previsto non fa testo
  const k = S.map(x => x.kg ?? 0); return [Math.max(0, ...k), media(k), media(S.map(x => x.reps ?? 0))];
}
const cmp = (a, b) => { for (let i = 0; i < 3; i++) if (Math.abs(a[i] - b[i]) > .05) return a[i] - b[i]; return 0; };
function andamento(sed) {
  if (!sed.length) return { k: 'niente', n: 0 };
  let best = null, fermo = 0, ult = 0, conta = 0, piano = false;
  for (const s of sed) {
    const m = misura(s); piano = false;
    if (!best) { best = m; conta++; continue; }
    const c = cmp(m, best);
    if (c > 0) { best = m; fermo = 0; ult = 1; conta++; }
    else if (s.goal.length && m[0] >= Math.max(...s.goal) - .05 && m[1] >= media(s.goal) - .05) piano = true;
    else { fermo++; ult = c < 0 ? -1 : 0; conta++; }
  }
  return { k: conta < 2 ? 'inizio' : ult > 0 ? 'sale' : ult < 0 ? 'scende' : 'fermo', fermo, piano, stallo: fermo >= 3, n: sed.length };
}
globalThis.SchedaAnalisi = { muscoli, volume, zona, andamento, PRINCIPALI };
})();
