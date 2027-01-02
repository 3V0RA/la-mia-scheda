{
const $ = (q, el = document) => el.querySelector(q), app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const { uid, short } = SchedaImport, { logKey, sesKey } = Store;
const db = Store.create(window.CONFIG || {}), NAME = window.CONFIG?.nome || 'AS Performance';
const S = { role: null, view: 'scheda', athletes: [], aid: null, programs: [], logs: new Map(), sessions: new Map(), pid: null, week: 1, day: 0, hist: '', lib: [], draft: null, dirty: false, imp: null, plan: new Map(), ed: null, det: null, last: null, pick: false };
const COL = { 'SQUAT': '#2f7fd6', 'GAMBE': '#1b4fd0', 'AFFONDI': '#5cb8e6', 'CHEST': '#d92b2b', 'PUSH UP': '#d92b2b', 'DORSO': '#8a5a34', 'STACCHI': '#3a6ea8', 'SPALLE': '#f2c200', 'BICIPITI': '#8d3fc0', 'TRICIPITI': '#b06fe0', 'ABS': '#2e9e4f', 'PLANK': '#8fb3b8', 'SHRUGS': '#ef7d1a', 'FULL BODY': '#c9cede' };
const group = n => { const m = SchedaImport.clean(n).replace(SchedaImport.EMOJI, ''), k = Object.keys(COL).find(k => m.startsWith(k + ' ')); return k && short(n) !== m ? k : ''; };
const cap = s => s.charAt(0) + s.slice(1).toLowerCase();
const fmt = n => n === null || n === undefined || n === '' ? '' : String(n).replace('.', ',');
const toNum = s => { const v = String(s).trim().replace(',', '.'); return /^\d{1,4}(\.\d{1,3})?$/.test(v) ? +v : null; };
const date = d => new Date(d).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
const P = () => S.programs.find(p => p.id === S.pid);

/* ---------- messaggi ---------- */
let tt; const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3800); };
const say = e => { console.error(e); const m = e?.message || String(e); toast(m); };
const ask = (msg, ok = 'Conferma', bad = false, no = 'Annulla') => new Promise(res => {
  const d = $('#dlg'); d.innerHTML = `<form method="dialog" class="stackv"><p>${esc(msg)}</p><div class="row"><button class="pri" value="1">${esc(ok)}</button><button value="">${esc(no)}</button></div></form>`;
  if (bad) d.querySelector('.pri').style.cssText = 'background:var(--bad);border-color:var(--bad);color:var(--bg)';
  d.onclose = () => res(d.returnValue === '1'); d.returnValue = ''; d.showModal();
});
// scelta fra due strade; chiudere la finestra non sceglie nessuna delle due
const choose = (html, a, b) => new Promise(res => { const d = $('#dlg'); d.innerHTML = `<form method="dialog" class="stackv">${html}<div class="row"><button class="pri" value="1">${esc(a)}</button><button value="2">${esc(b)}</button></div></form>`; d.onclose = () => res(d.returnValue); d.returnValue = ''; d.showModal(); });
async function copy(t) { try { await navigator.clipboard.writeText(t); toast('Copiato'); } catch { toast('Copia non riuscita: seleziona il testo a mano.'); } }

/* ---------- lettura delle prescrizioni ---------- */
function plan(sets) { // "4*8/10", "4x6-8-10-10", "3*30 secondi"
  const m = String(sets).match(/^\s*(\d+)\s*[x*×]\s*(.+)$/i); if (!m) return { n: 1, reps: [] };
  const n = Math.min(+m[1], 12) || 1, r = m[2].replace(/\(.*|@.*/, '').trim(), parts = r.split('-').map(s => s.trim());
  return { n, reps: parts.length === n && n > 1 ? parts : Array(n).fill(r) };
}
// recupero: "90" secondi, "2" o "2'" minuti (nei fogli i fondamentali sono in minuti), "1'30", "90/120" prende il primo
const secs = r => { const s = String(r ?? '').trim().replace(',', '.'); let m; if (/[*x]|kg/i.test(s)) return 0; if ((m = s.match(/^(\d+)[':′](\d{2})["″]?$/))) return +m[1] * 60 + +m[2]; if ((m = s.match(/^(\d+(?:\.\d+)?)\s*(?:['′](?!')|m)/i))) return Math.round(m[1] * 60); m = s.match(/^\d+(?:\.\d+)?/); if (!m) return 0; const n = +m[0]; return Math.round(n <= 10 && !/^[\d.]+\s*(?:''|"|″|s)/i.test(s) ? n * 60 : n); };
const wk = (e, w) => e.w[w - 1] || e.w[e.w.length - 1] || { sets: '', rir: '', rec: '', note: '' };
// carichi programmati della settimana: "90" vale per tutte le serie, "92,5 90 90" serie per serie
const kgs = w => String(w.kg ?? '').split(/[\s;/]+/).map(x => x.replace(',', '.').replace(/kg/i, '')).filter(x => /^\d+(\.\d+)?$/.test(x)).map(Number);
const kgAt = (w, k) => { const t = kgs(w); return t.length ? t[Math.min(k, t.length - 1)] : null; };
const kgTxt = w => { const t = kgs(w); return !t.length ? '' : (t.every(x => x === t[0]) ? fmt(t[0]) : t.map(fmt).join('-')) + ' kg'; };
// fondamentali: le alzate di base e gli esercizi singoli con almeno 2 minuti di recupero
const BASE = /^(panca piana (con )?bilanciere|(back |front )?squat( (con )?bilanciere)?$|stacco (da terra|sumo|classico)|military press)/i;
const main_ = (e, lab) => BASE.test(short(e.name)) || !lab && !e.ss && e.w.some(w => secs(w.rec) >= 120);
// com'e' andata: sta nella nota del registro, leggibile anche nel foglio archivio ("RIR 2, dolore 4/10, testo")
function fbOf(note) { let t = note || '', m; const o = { rir: '', pain: null, text: '' }; if ((m = t.match(/^RIR (\d\+?)(?:, |$)/))) { o.rir = m[1]; t = t.slice(m[0].length); } if ((m = t.match(/^(?:dolore (\d+)\/10|nessun dolore)(?:, |$)/))) { o.pain = +(m[1] || 0); t = t.slice(m[0].length); } o.text = t; return o; }
const fbTxt = o => [o.rir && 'RIR ' + o.rir, o.pain === null ? '' : o.pain ? `dolore ${o.pain}/10` : 'nessun dolore', o.text.trim()].filter(Boolean).join(', ');
// tecniche scritte sulla settimana: "Stripping 2 step", "Cluster 6+6+6 (15s)", "Rest-pause 2 riprese (15s)", con "ultima serie" o "ultime 2 serie" se non valgono per tutte
function tec(w) {
  const t = String(w.note || ''), u = t.match(/ultim[ae]\s*(\d+)?\s*serie/i), last = u ? +(u[1] || 1) : 0; let m;
  if ((m = t.match(/^\s*(?:stripping|drop ?set)\s+([1-5])\s*(?:step|scal)/i))) return { k: 'drop', n: +m[1], last, txt: `Finita la serie, scala il peso ${m[1] === '1' ? 'una volta' : m[1] + ' volte'} senza pausa` };
  if ((m = t.match(/^\s*cluster\s+(\d+(?:\s*\+\s*\d+)+)\s*\(\s*(\d+)/i))) { const parts = m[1].split('+').map(Number); return { k: 'mini', parts, s: +m[2], last, txt: `${parts.length} mini-serie con ${m[2]}″ di pausa: tocca la serie dopo ognuna` }; }
  if ((m = t.match(/^\s*rest[- ]?pause\s*(?:(\d)\s*ripres\w*\s*)?\(\s*(\d+)/i))) { const n = +(m[1] || 1); return { k: 'mini', parts: Array(n + 1).fill(0), s: +m[2], last, txt: `Pausa di ${m[2]}″ e ${n === 1 ? 'riparti una volta' : 'riparti ' + n + ' volte'}: tocca la serie a ogni stop` }; }
  return null;
}
const tecAt = (p, e, k) => { const t = tec(wk(e, S.week)); return t && (!t.last || k >= plan(wk(e, S.week).sets).n - t.last) ? t : null; };
const miniAt = (p, e, k) => S.mini && S.mini.key === [p.id, S.week, e.id, k].join('|') ? S.mini.i : 0;
const getLog = (p, e, w) => S.logs.get([p.id, w, e.id].join('|'));
const order = l => { const p = S.programs.find(p => p.id === l.program_id); return p ? p.sort * 100 + l.week : -1; };
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
function prior(e, p, w) {
  const now = p.sort * 100 + w, n = short(e.name); let best = null;
  for (const l of S.logs.values()) if (same(l.ex_name, n) && order(l) < now && order(l) >= 0 && l.sets.some(s => s.kg !== null) && (!best || order(l) > order(best))) best = l;
  return best;
}
const ses = (p, w, d) => S.sessions.get([p.id, w, d.id].join('|'));

/* ---------- dati ---------- */
async function openAthlete(aid) {
  const [programs, logs, sessions] = await Promise.all([db.programs(aid), db.logs(aid), db.sessions(aid)]);
  S.aid = aid; S.programs = programs.sort((a, b) => a.sort - b.sort); S.logs = new Map(logs.map(l => [logKey(l), l])); S.sessions = new Map(sessions.map(s => [sesKey(s), s]));
  S.pid = (S.programs.find(p => p.active) || S.programs.at(-1))?.id || null; S.hist = ''; S.ed = S.det = null; seek();
}
function seek() { // apre la prossima seduta da fare
  S.week = 1; S.day = 0; const p = P(); if (!p) return; const D = p.data.days; let last = -1, open = -1;
  for (let w = 1; w <= p.weeks; w++) D.forEach((d, i) => { const k = (w - 1) * D.length + i; if (ses(p, w, d)) last = k; else if (d.ex.some(e => getLog(p, e, w))) open = k; });
  const k = Math.min(open > last ? open : last + 1, p.weeks * D.length - 1); S.week = Math.floor(k / D.length) + 1; S.day = k % D.length;
}

/* ---------- video degli esercizi, in loop dentro la scheda ---------- */
const vid = u => /drive\.google\.com\/file\/d\/([\w-]{25,60})/.exec(u || '')?.[1], CL = new Map(); // id del file: indirizzo locale, attesa o errore
const videoBox = e => { const v = vid(e.video), link = /^https:\/\//.test(e.video) ? `<a href="${esc(e.video)}" target="_blank" rel="noopener">Guarda esecuzione</a>` : ''; return v && db.clip ? `<div class="clip" data-v="${v}" data-n="${esc(short(e.name))}" data-u="${esc(e.video)}"><p>Carico il video…</p></div>` : link; };
function clip(v) { // telefono prima, archivio poi: ogni video si scarica una volta sola
  if (!CL.has(v)) CL.set(v, (async () => {
    const box = await globalThis.caches?.open('scheda-video').catch(() => null), hit = await box?.match('clip-' + v);
    let b = hit && await hit.blob();
    if (!b) { const r = await db.clip(v); b = new Blob([Uint8Array.from(atob(r.b), c => c.charCodeAt(0))], { type: r.m }); box?.put('clip-' + v, new Response(b, { headers: { 'content-type': r.m } })).catch(() => {}); }
    return { url: URL.createObjectURL(b), gif: b.type === 'image/gif' };
  })().catch(e => { CL.delete(v); throw e; }));
  return CL.get(v);
}
async function showClip() {
  const el = $('.clip'); if (!el) return;
  try {
    const c = await clip(el.dataset.v); if (!el.isConnected) return;
    const m = document.createElement(c.gif ? 'img' : 'video'); if (c.gif) m.alt = el.dataset.n; else { m.muted = m.loop = m.autoplay = m.playsInline = true; m.setAttribute('muted', ''); m.setAttribute('playsinline', ''); m.setAttribute('aria-label', 'Esecuzione: ' + el.dataset.n); }
    m.src = c.url; el.replaceChildren(m);
    m.play?.().catch(() => { m.controls = true; }); // con il risparmio energetico iPhone non parte da solo
  } catch { if (el.isConnected) el.innerHTML = `<p>Il video non si carica.<br><a href="${esc(el.dataset.u)}" target="_blank" rel="noopener">Aprilo su Drive</a></p>`; }
}
let warm = ''; // prepara i video della seduta aperta, cosi' in palestra partono subito
async function warmClips() {
  const d = S.role === 'athlete' && S.view === 'scheda' && db.clip && P()?.data.days[S.day], k = d && S.pid + '|' + d.id; if (!k || k === warm) return; warm = k;
  await new Promise(r => setTimeout(r, 1500));
  for (const v of new Set(d.ex.map(e => vid(e.video)).filter(Boolean))) { if (warm !== k) return; try { await clip(v); } catch (e) { if (e.code === 'NET') return void (warm = ''); } }
}

/* ---------- viste ---------- */
function render() {
  const inner = { login, scheda, storico, atleti, atleta, editor, importa, foglio, chi, riepilogo, quadro, volume }[S.view] || scheda;
  app.innerHTML = (db.demo ? `<div class="demo"><div class="wrap wide row sp"><span>Demo con dati inventati, salvati solo in questo browser</span><span class="row"><button data-a="role" data-v="athlete" aria-pressed="${S.role === 'athlete'}">Allievo</button><button data-a="role" data-v="trainer" aria-pressed="${S.role === 'trainer'}">Trainer</button></span></div></div>` : '') + inner();
  document.title = NAME; if (S.view === 'atleti') scanCart(); showClip(); warmClips(); bar(); if (S.view === 'storico' || S.view === 'atleta') drawChart();
}
const go = async v => { if (S.dirty && v !== 'editor') { if (!await ask('Ci sono modifiche non salvate alla scheda. Uscire senza salvare?', 'Esci senza salvare', true)) return; S.dirty = false; S.draft = null; } S.view = v; render(); scrollTo(0, 0); };
const nav = () => { const who = S.role === 'athlete' && S.athletes.find(a => a.id === S.aid)?.name, L = S.role === 'trainer' ? [['atleti', 'Allievi'], ['quadro', 'Progressioni'], ['importa', 'Importa Excel']] : [['scheda', 'Scheda'], ['storico', 'Storico']];
  return `<nav class="nav" aria-label="Sezioni">${L.map(([v, t]) => `<button data-a="go" data-v="${v}" ${S.view === v || (v === 'atleti' && /^(atleta|riepilogo|foglio|volume)$/.test(S.view)) ? 'aria-current="page"' : ''}>${t}</button>`).join('')}${db.demo ? '' : (S.role === 'trainer' || db.other() ? `<button data-a="swap" style="margin-left:auto">${S.role === 'trainer' ? 'Mi alleno' : 'Trainer'}</button><button data-a="logout">Esci</button>` : '<button data-a="logout" style="margin-left:auto">Esci</button>')}</nav>${who ? `<p class="who">${esc(who)}</p>` : ''}`; };
const top_ = (title, sub, extra = '') => `<header class="${S.role === 'trainer' ? 'top' : 'lite'}"><div class="wrap ${S.role === 'trainer' ? 'wide' : ''}">${nav()}<h1 style="margin-top:12px">${esc(title)}</h1><p style="padding-bottom:${extra ? 0 : 20}px">${sub}</p>${extra}</div></header>`;

function login() {
  const testa = p => `<header class="top" style="padding:48px 0"><div class="wrap"><img class="logo" src="as.png" alt=""><h1>${esc(NAME)}</h1><p>${p}</p></div></header>`;
  if (S.tl) return testa('Accesso trainer') + `<main class="wrap"><form id="flogin" class="stackv">
  <label>Nome utente<input id="luser" name="username" required autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="60"></label>
  <label>Password<input id="lpass" name="password" type="password" required autocomplete="current-password" maxlength="200"></label>
  <div class="row"><button class="pri">Entra</button><button type="button" data-a="tl">Sono un allievo</button></div>
  <small>Password dimenticata? Impostane una nuova dal foglio archivio: menu La mia scheda, poi Imposta accesso trainer.</small></form></main>`;
  return testa('La tua scheda, i tuoi carichi, i tuoi progressi.') + `<main class="wrap"><form id="fcode" class="stackv"><p>Apri il link personale che ti ha mandato il trainer, oppure incollalo qui.</p>
  <label>Link o codice personale<input id="icode" required autocomplete="off" autocapitalize="off" spellcheck="false"></label>
  <div><button class="pri">Entra</button></div>
  <small>Il link apre la tua scheda a chiunque lo abbia: non condividerlo. Se lo perdi, chiedine uno nuovo: lo storico resta.</small></form>
  ${db.demo ? '' : '<div style="margin-top:32px;border-top:1px solid var(--line);padding-top:16px"><button data-a="tl">Accesso trainer</button></div>'}</main>`;
}

const TEMI = [['nero-as', 'AS', '#0e1420', '#21bdf0'], ['petrolio', 'Petrolio', '#00606f', '#ffb52e'], ['nero', 'Nero magenta', '#0a0a0e', '#ff2bd1'], ['nero-arancio', 'Nero arancio', '#0a0a0e', '#ff7a00'], ['nero-lime', 'Nero lime', '#0a0a0e', '#b8ff1f']];
const tema = () => document.documentElement.dataset.theme;
const themeBtn = () => `<div class="stackv" style="gap:8px"><b>Colori</b><div class="cols">${TEMI.map(([k, n, a, b]) => `<button data-a="theme" data-k="${k}" aria-pressed="${tema() === k}"><i style="--c1:${a};--c2:${b}"></i>${n}</button>`).join('')}</div></div>`;
const setTheme = k => { const t = TEMI.find(x => x[0] === k) || TEMI[0]; document.documentElement.dataset.theme = t[0]; $('meta[name=theme-color]')?.setAttribute('content', t[2]); };
setTheme(Store.ls.get('scheda-tema') === 'dark' ? 'nero' : Store.ls.get('scheda-tema'));
function scheda() {
  const p = P(); if (!p) return top_('Nessuna scheda', 'Il trainer non ha ancora pubblicato la tua scheda.') + '<main></main>';
  const d = p.data.days[S.day], done = ses(p, S.week, d), cur = current(p, d);
  const weeks = Array.from({ length: p.weeks }, (_, i) => i + 1).map(w => `<button data-a="week" data-v="${w}" aria-pressed="${w === S.week}" aria-label="Settimana ${w}">W${w}${p.data.days.every(x => ses(p, w, x)) ? ' ✓' : ''}</button>`).join('');
  const days = p.data.days.map((x, i) => `<button data-a="day" data-v="${i}" aria-pressed="${i === S.day}">${esc(x.name)}${x.sub ? ` <small>${esc(x.sub)}</small>` : ''}${ses(p, S.week, x) ? ' ✓' : ''}</button>`).join('');
  return `<header class="lite"><div class="wrap">${nav()}<div class="row sp" style="flex-wrap:nowrap"><div><h1>${esc(d.sub || d.name)}</h1><p class="dim">${esc([p.title, 'Week ' + S.week, d.sub ? d.name : ''].filter(Boolean).join(' · '))}</p></div><button data-a="pick" aria-expanded="${!!S.pick}">${S.pick ? 'Chiudi' : 'Cambia'}</button></div>
    ${S.pick ? `<div class="pick"><b>Settimana</b><div class="weeks">${weeks}</div><b>Giorno</b><div class="days">${days}</div>${themeBtn()}</div>` : ''}</div></header>
    <main class="wrap">${p.notes ? `<details><summary>Note del trainer</summary><p class="note">${esc(p.notes)}</p></details>` : ''}
    ${done ? `<div class="box row sp" style="margin-bottom:12px"><b>Seduta conclusa${done.done_at ? ' il ' + date(done.done_at) : ''}</b><button data-a="undone">Riapri</button></div>` : ''}
    ${blocks(d).map(b => blockHtml(p, d, b, done ? null : cur)).join('')}
    ${d.note ? `<p class="box note" style="margin-top:20px">${esc(d.note)}</p>` : ''}${!done && cur ? (d.ex.some(e => getLog(p, e, S.week)?.sets.some(x => x.done)) ? `<section class="box manca"><h2>Manca ancora</h2>${missing(p, d).map(x => `<button data-a="goex" data-v="${x.id}"><b>${esc(x.name)}</b><span>${missTxt(x)}</span></button>`).join('')}</section>` : '') + '<div class="row" style="justify-content:center;margin-top:12px"><button class="txt" data-a="done">Concludi la seduta prima della fine</button></div>' : ''}</main>`;
}
/* ---- serie: ordine obbligato, carico e ripetizioni modificabili una per una ---- */
const planKey = (p, e) => [p.id, S.week, e.id].join('|');
const count = (p, e) => Math.max(plan(wk(e, S.week).sets).n, getLog(p, e, S.week)?.sets.length || 0);
const nextSet = (p, e) => { const l = getLog(p, e, S.week), n = count(p, e); for (let k = 0; k < n; k++) if (!l?.sets[k]?.done) return k; return -1; };
// cosa manca alla scheda di oggi
const missing = (p, d) => d.ex.map(e => { const n = count(p, e), l = getLog(p, e, S.week), f = Array.from({ length: n }, (_, k) => l?.sets[k]?.done).filter(Boolean).length; return { id: e.id, name: short(e.name), left: n - f, none: !f }; }).filter(x => x.left > 0);
const missTxt = x => x.none ? 'da fare' : x.left === 1 ? 'manca 1 serie' : `mancano ${x.left} serie`;
const timed = e => /sec|"|″/i.test(plan(wk(e, S.week).sets).reps[0] || '');
// valori di una serie: quelli registrati, oppure la proposta (serie precedente, poi ultima volta)
function vals(p, e, k) {
  const l = getLog(p, e, S.week), s = l?.sets[k]; if (s?.done) return { kg: s.kg, reps: s.reps, done: true };
  const own = S.plan.get(planKey(p, e)) || {}, pr = prior(e, p, S.week), ps = pr?.sets[k] || pr?.sets.at(-1);
  let kg = own[k]?.kg ?? s?.kg;
  const w_ = wk(e, S.week), goal = kgAt(w_, k); // se due serie hanno lo stesso programmato, la seconda segue quello che hai davvero caricato nella prima
  if (kg == null && goal !== null) kg = k && kgAt(w_, k - 1) === goal ? vals(p, e, k - 1).kg : goal;
  for (let j = k - 1; kg == null && j >= 0; j--) kg = l?.sets[j]?.kg ?? own[j]?.kg;
  const tc = tecAt(p, e, k), sum = tc?.k === 'mini' ? tc.parts.reduce((a, b) => a + b, 0) : 0, t = sum ? tc.parts.join('+') : plan(wk(e, S.week).sets).reps[k] || plan(wk(e, S.week).sets).reps.at(-1) || '', m = t.match(/^(\d+)(?:\s*\/\s*(\d+))?/); let reps = own[k]?.reps ?? s?.reps;
  if (reps == null) reps = sum ? sum : !m ? ps?.reps ?? null : m[2] && ps?.reps >= +m[1] && ps.reps <= +m[2] ? ps.reps : +m[1];
  return { kg: kg ?? ps?.kg ?? null, reps, target: t, done: false };
}
function setVal(p, e, k, f, v) {
  if (getLog(p, e, S.week)?.sets[k]?.done) edit(e.id, l => { l.sets[k][f] = v; });
  else { const m = S.plan.get(planKey(p, e)) || {}; m[k] = { ...m[k], [f]: v }; S.plan.set(planKey(p, e), m); }
}
// esercizio su cui si sta lavorando; nelle superserie si alternano
function current(p, d) {
  const todo = i => { let a = i, b = i; while (a > 0 && d.ex[a - 1].ss) a--; while (d.ex[b].ss && d.ex[b + 1]) b++; return d.ex.slice(a, b + 1).filter(e => nextSet(p, e) >= 0); };
  const last = d.ex.findIndex(e => e.id === S.last), i = d.ex.findIndex(e => nextSet(p, e) >= 0); if (i < 0) return null; // si puo' saltare a un altro esercizio
  let g = last >= 0 ? todo(last) : []; if (!g.length) g = todo(i);
  return g.reduce((x, y) => nextSet(p, y) < nextSet(p, x) ? y : x);
}
// gruppi di esercizi: da soli, oppure superserie con lettera e colore propri
const LAB = /^\s*\[([A-Z])(\d)\]\s*/;
function blocks(d) {
  const o = []; let n = 0; for (let i = 0; i < d.ex.length;) { let j = i; while (d.ex[j].ss && d.ex[j + 1]) j++; const ex = d.ex.slice(i, j + 1), b = { ex }; if (ex.length > 1) { b.c = n % 4; b.j = ex.slice(0, -1).every(e => e.jump); b.l = (ex[0].note || '').match(LAB)?.[1] || String.fromCharCode(65 + n); n++; } o.push(b); i = j + 1; }
  return o;
}
const recTxt = r => !r || r === 'SS' ? '' : /^\d+([.,]\d+)?$/.test(r) ? r + (parseFloat(r) <= 10 ? '′' : '″') : r;
function blockHtml(p, d, b, cur) {
  if (!b.l) return card(p, d, b.ex[0], b.ex[0] === cur);
  const N = b.ex.map(e => count(p, e)), rec = recTxt(wk(b.ex.at(-1), S.week).rec), T_ = b.j ? 'Jump set' : 'Superset', R_ = e => recTxt(wk(e, S.week).rec), pari = b.ex.every(e => R_(e) === rec);
  return `<section class="sb b${b.c} ${b.j ? 'jp' : ''}" aria-label="${T_} ${b.l}"><div class="sbh"><b>${T_} ${b.l}</b><span>${[N.every(x => x === N[0]) ? N[0] + (N[0] === 1 ? ' giro' : ' giri') : '', b.j ? (pari && rec ? 'pausa ' + rec + ' dopo ogni esercizio' : 'pausa dopo ogni esercizio') : rec ? 'pausa ' + rec + ' solo a fine giro' : 'senza pausa'].filter(Boolean).join(', ')}</span></div>
    ${b.ex.map((e, i) => card(p, d, e, e === cur, b.l + (i + 1)) + (i < b.ex.length - 1 ? '<p class="then"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v11M3 8.5 8 13.5l5-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' + (e.jump ? (R_(e) ? 'recupera ' + R_(e) + ', poi' : 'recupera, poi') : 'subito dopo') + '</p>' : '')).join('')}${b.j && rec && !pari ? `<p class="then">recupera ${rec}, poi ricomincia il giro</p>` : ''}</section>`;
}
function card(p, d, e, on, lab) {
  const w = wk(e, S.week), l = getLog(p, e, S.week), pr = prior(e, p, S.week), g = group(e.name), n = count(p, e), nx = nextSet(p, e), note = lab ? (e.note || '').replace(LAB, '') : e.note;
  const det = S.det === e.id, ed = S.ed?.e === e.id ? S.ed.k : -1, u = timed(e) ? '″' : '', shown = vals(p, e, nx < 0 ? n - 1 : nx).kg;
  const chips = Array.from({ length: n }, (_, k) => { const v = vals(p, e, k), st = v.done ? 'ok' : k === nx ? 'next' : 'lock';
    return `<button class="chip ${st} ${k === ed ? 'sel' : ''}" data-a="chip" data-k="${k}" aria-pressed="${v.done}" ${st === 'lock' ? 'aria-disabled="true"' : ''} aria-label="Serie ${k + 1}, ${v.done ? 'fatta, tocca per correggere' : st === 'next' ? 'tocca quando l\'hai fatta' : 'prima completa la precedente'}"><b>${v.done ? '✓ ' + (v.reps ?? '') + u : miniAt(p, e, k) ? miniAt(p, e, k) + '/' + tecAt(p, e, k).parts.length : esc((v.target || '').replace(/\s*(secondi|sec|").*/i, '″').slice(0, 7) || '–')}</b>${v.kg == null ? '' : `<span>${fmt(v.kg)} kg</span>`}</button>`; }).join('');
  return `<section class="ex ${on ? 'on' : ''} ${nx < 0 ? 'fin' : ''}" data-e="${e.id}"><div class="exh"><button class="name" data-a="det" aria-expanded="${det}">${g || lab ? `<span class="tag">${lab ? `<b>${lab}</b>` : ''}${g ? `<em style="--g:${COL[g]}">${cap(g)}</em>` : ''}</span>` : ''}<h3>${esc(short(e.name))}</h3><span>${esc([w.sets || 'Libero', w.rir && 'RIR ' + w.rir, !lab && recTxt(w.rec) && 'rec ' + recTxt(w.rec)].filter(Boolean).join(' · '))}</span><u>${det ? 'Chiudi' : 'Note e video'}</u></button>
    <button class="pill" data-a="pill" aria-label="Cambia carico">${shown == null ? 'kg' : fmt(shown) + ' kg'}</button></div>
    ${w.note ? `<p class="wk">${esc(w.note)}</p>${tec(w) ? `<p class="how">${tec(w).txt}</p>` : ''}` : ''}
    ${det ? `<div class="det">${videoBox(e)}${note ? `<p class="note">${esc(note)}</p>` : ''}${kgTxt(w) ? `<p>Programmato: ${esc(kgTxt(w))}</p>` : ''}<p>${pr ? `Ultima volta, ${esc(S.programs.find(x => x.id === pr.program_id).title)} W${pr.week}: ${esc(setsText(pr))}` : 'Prima volta con questo esercizio.'}</p>${l?.note && !main_(e, lab) ? `<p>Nota: ${esc(l.note)}</p>` : ''}<div class="row"><button class="txt" data-a="addset">+ Serie</button></div></div>` : ''}
    <div class="chips">${chips}</div>${n > plan(w.sets).n && !l?.sets[n - 1]?.done ? `<div class="row"><button class="txt del" data-a="delset">Togli serie ${n}</button></div>` : ''}${ed >= 0 && ed < n ? editSet(p, e, ed, nx) : ''}${main_(e, lab) && l?.sets.some(x => x.done) && (nx < 0 || det) ? feel(l) : ''}</section>`;
}
function feel(l) { // solo fondamentali, facoltativo
  const f = fbOf(l.note), B = (k, v, t, on, a) => `<button data-a="fb" data-k="${k}" data-v="${v}" aria-pressed="${on}" aria-label="${a}">${t}</button>`, si = f.pain > 0 || S.pain === l.ex_id;
  return `<div class="feel"><p><b>Com'è andata?</b> Facoltativo</p><div class="fr"><span>RIR</span>${['0', '1', '2', '3', '4+'].map(v => B('rir', v, v, f.rir === v, 'RIR ' + v)).join('')}</div>
    <div class="fr"><span>Dolore</span>${B('no', 0, 'No', f.pain === 0 && !si, 'Nessun dolore')}${B('si', 1, 'Sì', si, 'Sento dolore')}</div>${si ? `<div class="fp" role="group" aria-label="Quanto dolore, da 1 a 10">${Array.from({ length: 10 }, (_, i) => B('pain', i + 1, i + 1, f.pain === i + 1, 'Dolore ' + (i + 1) + ' su 10')).join('')}</div>${f.pain > 3 ? '<p class="warn">Sopra 3 su 10: fermati e avvisa il trainer.</p>' : ''}` : ''}
    <label>Nota per il trainer<input data-fb="1" maxlength="300" value="${esc(f.text)}" placeholder="Per esempio: ultima serie sporca"></label></div>`;
}
function editSet(p, e, k, nx) {
  const v = vals(p, e, k), last = v.done && (nx < 0 ? k === count(p, e) - 1 : k === nx - 1), sec = timed(e);
  const step = (f, val, unit, t, a) => `<div class="step"><button data-a="st" data-f="${f}" data-d="-1" data-k="${k}" aria-label="Meno ${t}">−</button><label><input id="in-${f}" data-f="${f}" data-k="${k}" inputmode="${f === 'kg' ? 'decimal' : 'numeric'}" autocomplete="off" aria-label="${a}" value="${fmt(val)}" placeholder="–"><span>${unit}</span></label><button data-a="st" data-f="${f}" data-d="1" data-k="${k}" aria-label="Più ${t}">+</button></div>`;
  return `<div class="edit"><p><b>Serie ${k + 1}</b> ${v.done ? 'fatta. Correggi se serve:' : 'da fare'}</p>${step('kg', v.kg, 'kg', 'carico', 'Carico serie ' + (k + 1))}${step('reps', v.reps, sec ? 'secondi' : 'rip', sec ? 'secondi' : 'ripetizioni', 'Ripetizioni serie ' + (k + 1))}${v.done && tecAt(p, e, k)?.k === 'drop' ? scalate(p, e, k) : ''}
    <div class="row sp">${v.done ? `${last ? '<button class="txt del" data-a="undo" data-k="' + k + '">Annulla serie</button>' : '<span></span>'}<button data-a="closeed">Va bene</button>` : k === nx ? `<button class="pri grow" data-a="chip" data-k="${k}">${tecAt(p, e, k)?.k === 'mini' && miniAt(p, e, k) < tecAt(p, e, k).parts.length - 1 ? `Mini-serie ${miniAt(p, e, k) + 1} fatta` : `Serie ${k + 1} fatta`}</button><button data-a="closeed">Chiudi</button>` : `${kgAt(wk(e, S.week), k + 1) === kgAt(wk(e, S.week), k) ? '<small>Il carico vale anche per le serie dopo.</small>' : '<span></span>'}<button data-a="closeed">Chiudi</button>`}</div></div>`;
}
// stripping: una riga per ogni scalata, da scrivere dopo aver segnato la serie
function scalate(p, e, k) {
  const D = getLog(p, e, S.week).sets[k].drop || [], n = Math.max(tecAt(p, e, k).n, D.length), F = (j, g, u) => `<label><input data-dr="${j}" data-g="${g}" data-k="${k}" inputmode="${g === 'kg' ? 'decimal' : 'numeric'}" autocomplete="off" aria-label="${g === 'kg' ? 'Carico' : 'Ripetizioni'} scalata ${j + 1}" value="${fmt(D[j]?.[g])}" placeholder="–"><span>${u}</span></label>`;
  return `<div class="scal">${Array.from({ length: n }, (_, j) => `<div><b>Scalata ${j + 1}</b>${F(j, 'kg', 'kg')}${F(j, 'reps', 'rip')}</div>`).join('')}</div>`;
}
const setTxt = s => [s, ...(s.drop || [])].filter(s => s.kg !== null || s.reps !== null).map(s => s.kg !== null ? fmt(s.kg) + (s.reps !== null ? '×' + s.reps : ' kg') : s.reps + ' rip').join(' → ');
const setsText = l => { const v = l.sets.filter(s => s.kg !== null || s.reps !== null).map(setTxt);
  const o = []; v.forEach(x => { const t = o.at(-1); t && t[0] === x ? t[1]++ : o.push([x, 1]); }); return o.map(([x, n]) => n > 1 ? `${n} serie da ${x}` : x).join(', ') || l.note || '–'; };

function edit(eid, fn) { // modifica il registro di un esercizio e salva
  const p = P(), d = p.data.days[S.day], e = d.ex.find(x => x.id === eid), n = plan(wk(e, S.week).sets).n;
  const l = structuredClone(getLog(p, e, S.week) || { program_id: p.id, athlete_id: p.athlete_id, week: S.week, day_id: d.id, ex_id: e.id, ex_name: short(e.name), sets: [], note: '' });
  while (l.sets.length < n) l.sets.push({ kg: null, reps: null, done: false });
  fn(l, e, p); l.updated_at = new Date().toISOString(); S.logs.set(logKey(l), l); Promise.resolve(db.putLog(l)).catch(say); return [p, d, e, l];
}

/* ---------- storico ---------- */
function points() {
  const m = new Map();
  for (const l of S.logs.values()) if (order(l) >= 0 && l.sets.some(s => s.kg !== null || s.reps !== null)) { const k = l.ex_name.trim().toLowerCase(); if (!m.has(k)) m.set(k, { name: l.ex_name, logs: [] }); m.get(k).logs.push(l); }
  m.forEach(v => v.logs.sort((a, b) => order(a) - order(b))); return m;
}
const maxKg = l => Math.max(...l.sets.map(s => s.kg ?? -1));
function histBody() {
  const m = points(); if (!m.size) return '<p>Qui compariranno i progressi dopo il primo allenamento registrato.</p>';
  const keys = [...m.keys()].sort((a, b) => a.localeCompare(b, 'it')); if (!m.has(S.hist)) S.hist = keys.slice().sort((a, b) => m.get(b).logs.length - m.get(a).logs.length)[0];
  const v = m.get(S.hist), kg = v.logs.filter(l => maxKg(l) >= 0), a = kg[0], z = kg.at(-1), best = kg.length ? Math.max(...kg.map(maxKg)) : null, dl = kg.length > 1 ? Math.round((maxKg(z) - maxKg(a)) * 100) / 100 : null;
  const T = l => esc(S.programs.find(p => p.id === l.program_id).title);
  const done = [...S.sessions.values()].filter(s => s.done_at).length;
  return `<label>Esercizio<select id="hsel">${keys.map(k => `<option value="${esc(k)}" ${k === S.hist ? 'selected' : ''}>${esc(m.get(k).name)}</option>`).join('')}</select></label>
  <div class="kpi">${best !== null ? `<div><b>${fmt(best)} kg</b><small>carico massimo</small></div>` : ''}${dl !== null ? `<div><b>${dl > 0 ? '+' : ''}${fmt(dl)} kg</b><small>da ${T(a)} W${a.week} a ${T(z)} W${z.week}</small></div>` : ''}<div><b>${done}</b><small>sedute concluse in totale</small></div></div>
  ${kg.length > 1 ? '<h3>Carico massimo per settimana (kg)</h3><div id="plot"></div>' : ''}
  <table style="margin-top:18px"><thead><tr><th>Blocco</th><th>Settimana</th><th>Serie</th></tr></thead><tbody>${v.logs.slice().reverse().map(l => `<tr><td>${T(l)}</td><td>W${l.week}</td><td>${esc(setsText(l))}${l.note && setsText(l) !== l.note ? ` <small>${esc(l.note)}</small>` : ''}</td></tr>`).join('')}</tbody></table>`;
}
const storico = () => top_('Storico', 'Carichi e ripetizioni, settimana per settimana') + `<main class="wrap">${histBody()}</main>`;
function drawChart() {
  const el = $('#plot'); if (!el) return; const L = points().get(S.hist).logs.filter(l => maxKg(l) >= 0), v = L.map(maxKg), W = el.clientWidth, H = 240, l = 44, r = 46, t = 16, b = 30;
  let lo = Math.min(...v), hi = Math.max(...v); const st = [1, 2, 2.5, 5, 10, 20, 50, 100].find(s => (hi - lo || s) / s <= 4) || 200; lo = Math.floor(lo / st) * st - (lo === hi ? st : 0); hi = Math.ceil(hi / st) * st + (lo === hi ? st : 0); if (lo < 0) lo = 0;
  const x = i => l + i * (W - l - r) / (v.length - 1), y = k => t + (hi - k) * (H - t - b) / (hi - lo); let g = '';
  for (let k = lo; k <= hi + 1e-9; k += st) g += `<line x1="${l}" x2="${W - r}" y1="${y(k)}" y2="${y(k)}" stroke="var(--line)"/><text x="${l - 8}" y="${y(k) + 5}" text-anchor="end">${fmt(Math.round(k * 10) / 10)}</text>`;
  const every = Math.ceil(v.length / Math.max(2, Math.floor((W - l - r) / 46)));
  L.forEach((p, i) => { if (i && p.program_id !== L[i - 1].program_id) g += `<line x1="${(x(i) + x(i - 1)) / 2}" x2="${(x(i) + x(i - 1)) / 2}" y1="${t}" y2="${H - b}" stroke="var(--dim)" stroke-dasharray="3 4"/>`; if (i % every === 0) g += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">W${p.week}</text>`; });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Andamento del carico massimo, valori nella tabella sotto" fill="var(--dim)" font-size="14">${g}<path d="M${v.map((k, i) => x(i) + ' ' + y(k)).join('L')}" fill="none" stroke="var(--act)" stroke-width="2"/>${v.map((k, i) => `<circle cx="${x(i)}" cy="${y(k)}" r="4.5" fill="var(--act)" stroke="var(--bg)" stroke-width="2"/>`).join('')}<text x="${x(v.length - 1) + 9}" y="${y(v.at(-1)) + 5}" fill="var(--ink)" font-weight="600">${fmt(v.at(-1))}</text><line id="cross" y1="${t}" y2="${H - b}" stroke="var(--act)" visibility="hidden"/></svg><div id="tip" hidden></div>`;
  const tip = $('#tip'), cr = $('#cross');
  el.onpointermove = ev => { const i = Math.max(0, Math.min(v.length - 1, Math.round((ev.clientX - el.getBoundingClientRect().left - l) / (W - l - r) * (v.length - 1)))), p = L[i];
    tip.hidden = false; tip.textContent = `${S.programs.find(q => q.id === p.program_id).title} W${p.week}: ${setsText(p)}`; tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, x(i) - tip.offsetWidth / 2)) + 'px'; tip.style.top = (y(v[i]) > 70 ? y(v[i]) - 48 : y(v[i]) + 16) + 'px'; cr.setAttribute('x1', x(i)); cr.setAttribute('x2', x(i)); cr.setAttribute('visibility', 'visible'); };
  el.onpointerleave = () => { tip.hidden = true; cr.setAttribute('visibility', 'hidden'); };
}
let rw; addEventListener('resize', () => { clearTimeout(rw); rw = setTimeout(drawChart, 120); });

/* ---------- trainer ---------- */
const canShare = !!navigator.share && matchMedia('(pointer:coarse)').matches;
function atleti() {
  const last_ = new Map(); (db.alerts?.() || []).forEach(x => { const k = x.athlete_id + '|' + x.ex_name, o = last_.get(k); if (!o || o.at < x.at) last_.set(k, x); });
  const rows = S.athletes.map(a => { const dol = [...last_.values()].filter(x => x.athlete_id === a.id && x.pain > 3);
    const p = S.allP.filter(p => p.athlete_id === a.id).find(p => p.active), ss = S.allS.filter(s => s.athlete_id === a.id), last = ss.map(s => s.done_at || '').sort().at(-1);
    const n = p ? ss.filter(s => s.program_id === p.id).length : 0, tot = p ? p.weeks * p.data.days.length : 0;
    return `<div class="ath"><button data-a="open" data-v="${a.id}"><span><h3>${esc(a.name)}</h3><small>${p ? esc(p.title) : 'Nessuna scheda attiva'}${last ? ' · ultima seduta ' + date(last) : ''}${a.revoked ? ' · accesso revocato' : ''}</small>${dol.map(x => `<small class="dol">Dolore ${x.pain}/10 su ${esc(x.ex_name)}, ${date(x.at)}</small>`).join('')}</span>${p ? `<span style="text-align:right"><small>${n} di ${tot} sedute</small><div class="bar"><i style="width:${Math.min(100, n / tot * 100)}%"></i></div></span>` : ''}</button>${a.code ? `<button data-a="link" data-v="${a.id}" aria-label="Invia il link a ${esc(a.name)}">${canShare ? 'Invia link' : 'Copia link'}</button>` : ''}</div>`;
  }).join('');
  return top_('Allievi', `${S.athletes.length} ${S.athletes.length === 1 ? 'allievo' : 'allievi'}`) + `<main class="wrap wide"><form id="fnew" class="row"><input id="inew" class="grow" placeholder="Nome del nuovo allievo" aria-label="Nome del nuovo allievo" required maxlength="80"><button class="pri">Aggiungi</button></form>${nuovi()}<div class="list" style="margin-top:14px">${rows || '<p>Aggiungi il primo allievo o importa un Excel.</p>'}</div><div style="margin-top:24px">${themeBtn()}</div>${db.demo ? '' : '<div style="margin-top:24px"><button class="txt del" data-a="logoutall">Esci da tutti i dispositivi</button></div>'}${db.demo ? '<p style="margin-top:12px"><button class="txt" data-a="restart">Ripristina i dati della demo</button></p>' : ''}</main>`;
}
// fogli nella cartella di Drive che non sono ancora di nessun allievo: si aggiungono solo con un tocco
function nuovi() {
  const L = S.cart || [], si = L.filter(f => !f.ignorato), no = L.filter(f => f.ignorato); if (!L.length) return '';
  const riga = f => `<div><span class="grow"><b>${esc(f.name)}</b><br><small>modificato il ${date(f.at)}</small></span><span class="row">${f.ignorato ? '' : `<button class="pri" data-a="adotta" data-v="${esc(f.id)}" aria-label="Aggiungi ${esc(f.name)}">Aggiungi</button>`}<button class="txt" data-a="ignora" data-v="${esc(f.id)}" data-on="${f.ignorato ? '' : 1}" aria-label="${f.ignorato ? 'Ripristina' : 'Ignora'} ${esc(f.name)}">${f.ignorato ? 'Ripristina' : 'Ignora'}</button></span></div>`;
  return `<section class="box nuovi" style="margin-top:14px">${si.length ? `<h2>${si.length === 1 ? 'Nuovo foglio trovato' : 'Nuovi fogli trovati'}</h2><p><small>Sono nella cartella degli allievi ma non nell'app.</small></p><div class="list">${si.map(riga).join('')}</div>` : ''}${no.length ? `<details ${S.cartNo ? 'open' : ''}><summary>Fogli ignorati (${no.length})</summary><div class="list">${no.map(riga).join('')}</div></details>` : ''}</section>`;
}
async function scanCart() { // in sottofondo: se Drive non risponde l'elenco resta com'e'
  if (S.role !== 'trainer' || !db.cartella || Date.now() - (S.cartT || 0) < 20000) return; S.cartT = Date.now();
  try { const l = await db.cartella(), cambia = JSON.stringify(l) !== JSON.stringify(S.cart); S.cart = l; if (cambia && S.view === 'atleti' && !$('#inew')?.value) { const y = scrollY; render(); scrollTo(0, y); } } catch (e) { console.warn('cartella', e); }
}
function atleta() {
  const a = S.athletes.find(a => a.id === S.aid);
  const pr = S.programs.slice().reverse().map(p => `<div><span><h3>${esc(p.title)}</h3><small>${p.active ? 'Attiva · ' : ''}${p.data.days.length} giorni, ${p.weeks} settimane${p.type ? ' · ' + esc(p.type) : ''}</small></span><span class="row"><button data-a="edit" data-v="${p.id}">Modifica</button><button class="txt" data-a="dup" data-v="${p.id}">Duplica</button>${p.active ? '' : `<button class="txt" data-a="activate" data-v="${p.id}">Attiva</button>`}</span></div>`).join('');
  return top_(a.name, a.revoked ? 'Accesso revocato' : 'Accesso attivo') + `<main class="wrap wide"><div class="stackv" style="gap:36px">
  <section><div class="row sp"><h2>Schede</h2><span class="row"><button data-a="new">Nuova nell'app</button><button data-a="go" data-v="importa">Importa Excel</button></span></div>
  ${a.sheet && !S.relink ? `<div class="box row sp" style="margin:12px 0"><span class="grow"><b>Google Sheet collegato</b><br><a href="https://docs.google.com/spreadsheets/d/${esc(a.sheet)}/edit" target="_blank" rel="noopener">Apri e scrivi la scheda</a> <button class="txt" data-a="relink">Cambia</button></span><span class="row">${S.programs.some(p => p.active && p.data.src) ? '<button data-a="back">Riporta il fatto nel foglio</button>' : ''}<button class="pri" data-a="sync">Aggiorna da Google Sheets</button></span></div>`
    : db.demo ? '' : `<form id="fsheet" class="box stackv" style="margin:12px 0"><label>Google Sheet di questo allievo<input id="isheet" required placeholder="Incolla il link del foglio" autocomplete="off"></label><div class="row"><button class="pri">Collega</button>${a.sheet ? '<button type="button" class="txt" data-a="relink">Annulla</button>' : ''}<small class="grow">Scrivi le schede lì, poi le porti nell'app con un tocco.</small></div></form>`}<div class="list">${pr || '<p>Nessuna scheda.</p>'}</div></section>
  <section><div class="row sp" style="margin-bottom:12px"><h2>Progressi</h2>${S.programs.length ? '<span class="row"><button data-a="sum">Riepilogo settimana</button><button data-a="vol">Volume settimanale</button></span>' : ''}</div>${histBody()}</section>
  <section class="box stackv"><h2>Accesso</h2>${a.code ? `<p>Questo link apre direttamente la sua scheda, senza codici né password. Mandalo solo a ${esc(a.name)}.</p><p class="plink">${esc(invUrl(a.code))}</p><div class="row">${canShare ? '<button class="pri" data-a="link">Invia link</button><button data-a="link" data-how="copy">Copia</button>' : '<button class="pri" data-a="link">Copia link</button>'}<button class="txt" data-a="invite">Sostituisci link</button><button class="txt del" data-a="revoke">Revoca accesso</button></div>` : '<p>L\'accesso è chiuso. Schede e storico sono conservati.</p><div><button class="pri" data-a="invite">Crea un nuovo link</button></div>'}</section>
  <div><button class="txt del" data-a="delath">Elimina allievo e tutti i suoi dati</button></div></div></main>`;
}
function foglio() {
  const a = S.athletes.find(a => a.id === S.aid), F = S.fg, s = F.s; let body;
  if (!s) body = `<p>Quale foglio vuoi portare nell'app?</p><div class="list">${F.tabs.slice().reverse().map(t => { const p = progOf(a, t); return `<button data-a="tab" data-v="${t.gid}"><span><h3>${esc(t.title)}</h3><small>${p ? (p.active ? 'Scheda attiva, si aggiorna' : 'Già nell\'app, si aggiorna') : 'Nuovo'}</small></span></button>`; }).join('')}</div>`;
  else {
    const D = F.diff, L = (t, l) => l.length ? `<p><b>${t}:</b> ${esc(l.join(', '))}</p>` : '', nov = s.days.flatMap(d => d.ex).filter(e => !e.video).map(e => short(e.name));
    body = `<div class="stackv"><div class="box stackv" style="gap:6px"><h2>${esc(s.title)}</h2>${F.old ? (D.added.length + D.removed.length + D.changed.length ? L('Aggiunti', D.added) + L('Tolti', D.removed) + L('Modificati', D.changed) : '<p>Nessuna differenza negli esercizi.</p>') + '<p><small>I carichi già registrati restano.</small></p>' : `<p>Nuovo blocco: ${s.days.length} giorni, ${s.days.reduce((n, d) => n + d.ex.length, 0)} esercizi.</p>`}</div>
    ${s.warnings.length || nov.length ? `<div><h3>Da verificare</h3>${s.warnings.map(w => `<p>${esc(w)}</p>`).join('')}${nov.length ? `<p>Senza video: ${esc(nov.join(', '))}</p>` : ''}</div>` : ''}
    ${s.notes ? `<details><summary>Note visibili all'allievo</summary><p class="note">${esc(s.notes)}</p></details>` : ''}
    ${s.days.map(d => `<div><h3>${esc(d.name)}${d.sub ? ' · ' + esc(d.sub) : ''}</h3>${d.ex.map(e => `<p>${esc(short(e.name))} <small>${esc([...new Set(e.w.map(w => w.sets))].join(' → ') || 'senza serie')}${e.ss ? e.jump ? ' + jump set' : ' + superset' : ''}${e.w.some(w => w.kg) ? ' · carichi ' + (e.w.every(w => w.kg) ? 'per ogni settimana' : e.w.map((w, i) => w.kg ? 'W' + (i + 1) : '').filter(Boolean).join(', ')) : ''}</small></p>`).join('')}</div>`).join('')}
    <label class="row"><input type="checkbox" id="fact" ${F.act ? 'checked' : ''}> Scheda attiva: è quella che l'allievo vede</label>
    <div class="row"><button class="pri" data-a="fgok">${F.old ? 'Aggiorna la scheda' : 'Pubblica la scheda'}</button><button data-a="sync">Altro foglio</button><button class="txt" data-a="go" data-v="atleta">Annulla</button></div></div>`;
  }
  return top_('Da Google Sheets', esc(a.name)) + `<main class="wrap wide">${body}</main>`;
}
// programmato e fatto, una settimana alla volta
function weekSum(p, w) {
  return p.data.days.map(d => {
    const ex = d.ex.map(e => {
      const x = wk(e, w), l = getLog(p, e, w), pl = plan(x.sets), ok = l ? l.sets.map((s, k) => ({ ...s, k })).filter(s => s.done) : [], fl = [];
      if (ok.length) {
        if (ok.length < pl.n) fl.push([1, `${ok.length} serie su ${pl.n}`]); else if (ok.length > pl.n && x.sets) fl.push([0, `${ok.length - pl.n} serie in più`]);
        const R = ok.map(s => { const m = String(pl.reps[Math.min(s.k, pl.reps.length - 1)] || '').match(/^(\d+)(?:\s*\/\s*(\d+))?/); return m && s.reps !== null ? [s.reps, +m[1], +m[2] || 0] : null; }).filter(Boolean), giu = R.filter(r => r[0] < r[1]).length;
        if (giu) fl.push([1, `${giu} serie sotto ${/\//.test(pl.reps[0]) ? 'il range' : 'le ripetizioni previste'}`]); else if (R.length >= pl.n && R.every(r => r[2] && r[0] >= r[2])) fl.push([0, 'tetto del range raggiunto']);
        const K = ok.map(s => [s.kg, kgAt(x, s.k)]).filter(k => k[0] !== null && k[1] !== null), su = K.some(k => k[0] > k[1]), sotto = K.some(k => k[0] < k[1]);
        if (su || sotto) fl.push([sotto ? 1 : 0, 'carico ' + (su && sotto ? 'diverso dal' : su ? 'sopra il' : 'sotto il') + ' programmato']);
      }
      const f = fbOf(l?.note); if (f.pain > 3) fl.push([1, `dolore ${f.pain}/10`]);
      return { name: short(e.name), plan: [x.sets, kgTxt(x) && 'a ' + kgTxt(x)].filter(Boolean).join(' ') || 'libero', done: ok.length ? setsText({ ...l, sets: ok }) : '', fl, note: l?.note || '' };
    });
    const s = ses(p, w, d); return { name: [d.name, d.sub].filter(Boolean).join(' '), at: s?.done_at, any: ex.some(e => e.done), ex };
  });
}
const sumP = () => S.programs.find(p => p.id === S.sum.pid);
function riepilogo() {
  const p = sumP(), a = S.athletes.find(a => a.id === S.aid), D = weekSum(p, S.sum.w), n = D.filter(d => d.at).length;
  return top_('Riepilogo', esc(`${a.name}, ${p.title}`)) + `<main class="wrap wide"><div class="weeks" style="margin-bottom:14px">${Array.from({ length: p.weeks }, (_, i) => `<button data-a="sumw" data-v="${i + 1}" aria-pressed="${S.sum.w === i + 1}">W${i + 1}</button>`).join('')}</div>
    <div class="row sp"><p>${n} ${n === 1 ? 'seduta conclusa' : 'sedute concluse'} su ${D.length}</p><span class="row"><button data-a="go" data-v="atleta">Indietro</button><button class="pri" data-a="sumcopy" ${D.some(d => d.any) ? '' : 'disabled'}>Copia riepilogo</button></span></div>
    ${D.map(d => `<section style="margin-top:24px"><h2>${esc(d.name)}${d.at ? ` <small>${date(d.at)}</small>` : ''}</h2>${!d.any ? '<p>Non ancora fatta.</p>' : `<div class="sum">${d.ex.map(e => `<div><h3>${esc(e.name)}</h3><p><small>Programmato</small> ${esc(e.plan)}</p><p><small>Fatto</small> ${esc(e.done || 'niente')}</p>${e.fl.length ? `<p class="fl">${e.fl.map(f => `<span class="${f[0] ? 'bad' : ''}">${esc(f[1])}</span>`).join('')}</p>` : ''}${e.note ? `<p>${esc(e.note)}</p>` : ''}</div>`).join('')}</div>`}</section>`).join('')}</main>`;
}
function sumText() {
  const p = sumP(), a = S.athletes.find(a => a.id === S.aid), D = weekSum(p, S.sum.w);
  return [`${a.name}, ${p.title}, settimana ${S.sum.w} di ${p.weeks}. Sedute concluse: ${D.filter(d => d.at).length} su ${D.length}.`, ...D.map(d => `\n${d.name}${d.at ? ` (${date(d.at)})` : ''}\n` + (d.any ? d.ex.map(e => `- ${e.name}: previsto ${e.plan}; fatto ${e.done || 'niente'}${e.fl.length ? ` [${e.fl.map(f => f[1]).join(', ')}]` : ''}${e.note ? `. Nota: ${e.note}` : ''}`).join('\n') : 'Non ancora fatta.'))].join('\n');
}
/* ---------- progressioni di tutti gli allievi ---------- */
async function loadQ() { // solo chi ha una scheda attiva; un archivio lento su uno non blocca gli altri
  const V = S.athletes.filter(a => S.allP.some(p => p.athlete_id === a.id && p.active));
  const L = await Promise.all(V.map(a => db.logs(a.id).catch(e => { console.error(e); return null; })));
  S.Q = V.map((a, i) => quadroDi(a, L[i])).sort((x, y) => y.peso - x.peso || x.a.name.localeCompare(y.a.name, 'it'));
}
function quadroDi(a, logs) {
  const p = S.allP.find(p => p.athlete_id === a.id && p.active), ss = S.allS.filter(s => s.athlete_id === a.id), last = ss.map(s => s.done_at || '').sort().at(-1) || '', fatte = ss.filter(s => s.program_id === p.id).length;
  if (!logs) return { a, p, err: true, righe: [], peso: 1000, last, fatte };
  const mie = logs.filter(l => l.program_id === p.id && l.sets.some(s => s.done)), chiuse = new Set(ss.map(sesKey)), prima = new Map(S.allP.filter(x => x.athlete_id === a.id && x.sort < p.sort).map(x => [x.id, x]));
  const tutti = p.data.days.map(d => { const lega = d.ex.map((e, i) => !!(e.ss || d.ex[i - 1]?.ss)); return d.ex.map((e, i) => ({ e, d, f: main_(e, lega[i]) })); }); let F = tutti.flatMap(D => D.filter(x => x.f)); const surrogati = !F.length; if (surrogati) F = tutti.map(D => D[0]);
  const righe = F.map(({ e, d }) => {
    const sed = mie.filter(l => l.ex_id === e.id && (chiuse.has([p.id, l.week, d.id].join('|')) || l.sets.every(s => s.done))).sort((x, y) => x.week - y.week).map(l => ({ week: l.week, l, sets: l.sets.filter(s => s.done), goal: kgs(wk(e, l.week)) }));
    const t = SchedaAnalisi.andamento(sed), old = logs.filter(l => prima.has(l.program_id) && same(l.ex_name, short(e.name)) && l.sets.some(s => s.kg !== null)).sort((x, y) => prima.get(x.program_id).sort - prima.get(y.program_id).sort || x.week - y.week).at(-1);
    const T = s => `W${s.week} ${setsText({ ...s.l, sets: s.sets })}`;
    return { nome: short(e.name), t, testo: sed.length > 1 ? T(sed[0]) + ' → ' + T(sed.at(-1)) : sed.length ? T(sed[0]) : '', old: old ? `${prima.get(old.program_id).title} W${old.week}: ${setsText(old)}` : '' };
  });
  const dol = new Map(); (db.alerts?.() || []).filter(x => x.athlete_id === a.id).forEach(x => { const o = dol.get(x.ex_name); if (!o || o.at < x.at) dol.set(x.ex_name, x); }); const D = [...dol.values()].filter(x => x.pain > 3);
  const P = { scende: 20, fermo: 8, inizio: 1, sale: 1, niente: 0 }, peso = D.length * 100 + righe.reduce((n, r) => n + (r.t.stallo ? 25 : P[r.t.k]), 0);
  return { a, p, righe, D, peso, last, fatte, surrogati, vuoto: !mie.length };
}
const STATO = { sale: ['▲', 'Sale'], fermo: ['■', 'Fermo'], scende: ['▼', 'Scende'], inizio: ['●', 'Prima seduta'], niente: ['–', 'Nessun dato'] };
const faGiorni = t => { const g = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return g <= 0 ? 'oggi' : g === 1 ? 'ieri' : g + ' giorni fa'; };
function quadro() {
  const Q = S.Q, su = Q?.filter(q => !q.vuoto) || [], giu = Q?.filter(q => q.vuoto) || [];
  const riga = r => { const [i, t] = STATO[r.t.k]; return `<div class="qr"><div><h3>${esc(r.nome)}</h3><small>${esc(r.testo || 'Non ancora fatto in questo blocco')}</small>${r.old ? `<small>Prima, ${esc(r.old)}</small>` : ''}</div><span class="st ${r.t.stallo ? 'scende' : r.t.k}"><i aria-hidden="true">${i}</i>${r.t.stallo ? `In stallo da ${r.t.fermo} sedute` : t}</span></div>`; };
  return top_('Progressioni', 'Fondamentali della scheda attiva, chi ha bisogno di te è in cima') + `<main class="wrap wide">${!Q ? '<p role="status">Leggo i registri degli allievi…</p>' : `${su.map(q => `<section class="q"><button class="qh" data-a="open" data-v="${q.a.id}"><h2>${esc(q.a.name)}</h2><small>${esc(q.p.title)}, ${q.fatte} di ${q.p.weeks * q.p.data.days.length} sedute${q.last ? ', ultima ' + faGiorni(q.last) : ''}</small></button>
    ${q.err ? '<p class="err">Registro non letto: riprova tra poco.</p>' : ''}${(q.D || []).map(x => `<p class="dol">Dolore ${x.pain}/10 su ${esc(x.ex_name)}, ${date(x.at)}</p>`).join('')}${q.surrogati && !q.err ? '<p><small>Nessun fondamentale in questa scheda: guardo il primo esercizio di ogni giorno.</small></p>' : ''}${q.righe.map(riga).join('')}</section>`).join('') || '<p>Nessun allievo ha ancora registrato serie sulla scheda attiva.</p>'}
    ${giu.length ? `<section class="q"><h2>Ancora nessuna serie registrata</h2><p>${giu.map(q => `${esc(q.a.name)} <small>(${esc(q.p.title)})</small>`).join(', ')}</p></section>` : ''}
    <details style="margin-top:24px"><summary>Come leggo l'andamento</summary><p>Conta il carico; a parità di carico contano le ripetizioni medie. Confronto ogni seduta con la migliore del blocco. Se il programma non chiedeva di salire (scarico, stesso carico) e il previsto è stato fatto, la seduta non pesa. Una serie lontana oltre il 15% dai kg programmati non fa testo. Dopo 3 sedute senza miglioramenti segno lo stallo.</p></details>`}</main>`;
}
/* ---------- volume settimanale per gruppo muscolare ---------- */
function vociVol(p, w) { return p.data.days.flatMap(d => d.ex.map(e => ({ nome: e.name, corto: short(e.name), giorno: d.name, serie: String(wk(e, w).sets).trim() ? plan(wk(e, w).sets).n : 0, fatte: getLog(p, e, w)?.sets.filter(s => s.done).length || 0 }))); }
function volume() {
  const p = S.programs.find(p => p.id === S.vol.pid), a = S.athletes.find(a => a.id === S.aid), W = S.vol.w, V = SchedaAnalisi.volume(vociVol(p, W)), M = Math.max(30, ...V.righe.map(r => Math.max(r.serie, r.fatte))), pc = n => Math.min(100, n / M * 100) + '%', ini = V.righe.some(r => r.fatte), scarico = p.data.days.every(d => d.ex.some(e => /scarico|deload/i.test(wk(e, W).note || '')));
  const tutte = Array.from({ length: p.weeks }, (_, i) => new Map(SchedaAnalisi.volume(vociVol(p, i + 1)).righe.map(r => [r.g, r.serie]))), nomi = [...new Set(tutte.flatMap(m => [...m.keys()]))];
  return top_('Volume settimanale', esc(`${a.name}, ${p.title}`)) + `<main class="wrap wide"><div class="weeks" style="margin-bottom:14px">${Array.from({ length: p.weeks }, (_, i) => `<button data-a="volw" data-v="${i + 1}" aria-pressed="${W === i + 1}">W${i + 1}</button>`).join('')}</div>
    <div class="row sp"><p>${scarico ? '<b>Settimana di scarico.</b> ' : ''}Serie dirette per muscolo${ini ? ', fatte e programmate' : ', programmate'}.</p><button data-a="go" data-v="atleta">Indietro</button></div>
    <p class="leg"><span><i class="lf"></i>Fatte</span><span><i class="lp"></i>Programmate</span><span><i class="lz"></i>15-25 serie, massimi adattamenti</span></p>
    ${V.righe.map(r => `<details class="vr"><summary><span class="vt"><b>${r.g}</b><span>${ini ? `${r.fatte} di ${r.serie}` : r.serie} serie</span></span><span class="vb ${r.zona ? '' : 'nz'}" style="--z1:${pc(15)};--z2:${pc(25)}"><i class="vp" style="width:${pc(r.serie)}"></i><i class="vf" style="width:${pc(r.fatte)}"></i></span>${r.zona ? `<small class="vz ${r.indirette.length && r.zona.k === 'sotto' ? '' : r.zona.k}">Programma: ${r.zona.t}${r.indirette.length ? `, più ${r.indirette.reduce((n, x) => n + x[1], 0)} indirette non contate` : ''}</small>` : ''}</summary>
      <ul>${r.ex.map(v => `<li>${esc(v.corto)}, ${esc(v.giorno)}: ${ini ? `${v.fatte} di ` : ''}${v.serie}</li>`).join('')}</ul>${r.indirette.length ? `<p><small>Lavoro indiretto, non contato: ${r.indirette.map(([g, n]) => `${n} serie di ${r.g === "Bicipiti" ? "tirata" : "spinta"} per ${g.toLowerCase()}`).join(', ')}.</small></p>` : ''}</details>`).join('')}
    ${V.assenti.length ? `<p style="margin-top:16px"><b>Senza lavoro diretto:</b> ${V.assenti.join(', ').toLowerCase()}.</p>` : ''}${V.fuori.length ? `<p><b>Non contati</b> (mobilità, salti o nome che non riconosco): ${esc(V.fuori.map(v => v.corto).join(', '))}.</p>` : ''}
    <h2 style="margin-top:28px">Programmate, settimana per settimana</h2><div class="scroll"><table><thead><tr><th>Muscolo</th>${tutte.map((_, i) => `<th>W${i + 1}</th>`).join('')}</tr></thead><tbody>${nomi.map(g => `<tr><td>${g}</td>${tutte.map(m => `<td>${m.get(g) || 0}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <details style="margin-top:20px"><summary>Soglie e conteggio</summary><p>Dal Metodo Invictus, sezione 8: mantenimento 8-10 serie a settimana, minimo efficace 10-15, massimi adattamenti 15-25, massimo recuperabile circa 25. Sono riferimenti: cambiano con frequenza, intensità, dieta ed esperienza.</p><p>Conta solo il muscolo allenato in modo diretto. I glutei contano anche in accosciate, estensioni e spinte d'anca e abduzioni.</p></details></main>`;
}
function chi() { // il trainer sceglie qual e' la propria scheda: da li' in poi "Mi alleno" la apre direttamente
  return top_('Mi alleno', 'Quale scheda è la tua? Lo chiedo solo la prima volta su questo dispositivo.') + `<main class="wrap wide"><div class="list">${S.athletes.filter(a => a.code).map(a => `<button data-a="swap" data-v="${a.id}"><span><h3>${esc(a.name)}</h3><small>${esc(S.allP.find(p => p.athlete_id === a.id && p.active)?.title || 'Nessuna scheda attiva')}</small></span></button>`).join('')}</div><p><small>Scegli solo la tua: le serie che segni finiscono nello storico di quella persona. Se sbagli, dalla scheda premi Esci: torni qui da trainer e puoi scegliere di nuovo.</small></p></main>`;
}
function progOf(a, t) { // stessa scheda del foglio; per quelle importate da Excel conta il nome (e l'ordine, se due fogli si chiamano uguale)
  const same = S.programs.filter(p => p.data.src?.id === a.sheet && p.data.src.gid === t.gid), by = same.find(p => p.active) || same[0]; if (by) return by;
  const nm = x => x.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), ti = nm(t.title); // l'Excel perde caratteri come la barra: "Ottobre/Novembre" era diventato "OttobreNovembre"
  const k = S.fg.tabs.filter(x => nm(x.title) === ti).findIndex(x => x.gid === t.gid), p = S.programs.filter(p => nm(p.title) === ti)[k];
  return p && !p.data.src ? p : undefined;
}
function editor() {
  const p = S.draft, F = (path, v, ph = '', x = '') => `<input data-p="${path}" value="${esc(v)}" placeholder="${ph}" aria-label="${ph || path}" ${x}>`;
  return top_(p.title || 'Nuova scheda', esc(S.athletes.find(a => a.id === p.athlete_id).name)) + `<main class="wrap wide"><datalist id="lib">${S.lib.map(e => `<option value="${esc(e.name)}">`).join('')}</datalist>
  <div class="stackv"><div class="row" style="align-items:end"><label class="grow">Titolo del blocco${F('title', p.title)}</label><label class="grow">Tipo di allenamento${F('type', p.type)}</label><label style="width:110px">Settimane<input id="nweeks" type="number" min="1" max="16" value="${p.weeks}"></label></div><label>Note<textarea data-p="notes" rows="3">${esc(p.notes)}</textarea></label></div>
  ${p.data.days.map((d, i) => `<section class="eday" style="margin-top:28px"><div class="row" style="align-items:end"><label class="grow">Giorno${F(`data.days.${i}.name`, d.name)}</label><label class="grow">Focus${F(`data.days.${i}.sub`, d.sub)}</label><button class="txt del" data-a="delday" data-i="${i}">Elimina giorno</button></div>
    ${d.ex.map((e, j) => { const q = `data.days.${i}.ex.${j}`; return `<details class="eex" data-id="${e.id}" ${S.openEx === e.id ? 'open' : ''}><summary><span class="grow"><b>${esc(short(e.name) || 'Nuovo esercizio')}</b> <small>${esc(e.w[0].sets)}${e.ss ? e.jump ? ' · jump set col successivo' : ' · superset col successivo' : ''}</small></span></summary><div class="in">
      <label>Esercizio${F(q + '.name', e.name, 'Cerca nella libreria', 'list="lib"')}</label>
      <label>Nota tecnica<textarea data-p="${q}.note" rows="2">${esc(e.note)}</textarea></label>
      <label>Link al video${F(q + '.video', e.video, 'https://')}</label>
      <label>Legame con l'esercizio successivo<select data-lk="${q}">${[['', 'Nessuno'], ['ss', 'Superset: senza pausa'], ['jump', 'Jump set: con recupero in mezzo']].map(([v, t]) => `<option value="${v}" ${(e.ss ? e.jump ? 'jump' : 'ss' : '') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <div class="gw"><span></span><small>Serie/Rip.</small><small>RIR</small><small>Rec</small><small>Kg</small><small class="hn">Nota settimana</small>${e.w.map((w, k) => `<b>W${k + 1}</b>${F(`${q}.w.${k}.sets`, w.sets, '4*8/10')}${F(`${q}.w.${k}.rir`, w.rir, 'RIR')}${F(`${q}.w.${k}.rec`, w.rec, '90')}${F(`${q}.w.${k}.kg`, w.kg ?? '', '90')}${F(`${q}.w.${k}.note`, w.note, 'Nota', 'class="n"')}`).join('')}</div>
      <div class="row"><button data-a="fill" data-i="${i}" data-j="${j}">Copia W1 su tutte</button><button data-a="mv" data-i="${i}" data-j="${j}" data-v="-1" ${j ? '' : 'disabled'}>Sposta su</button><button data-a="mv" data-i="${i}" data-j="${j}" data-v="1" ${j < d.ex.length - 1 ? '' : 'disabled'}>Sposta giù</button><button class="txt del" data-a="delex" data-i="${i}" data-j="${j}">Elimina</button></div></div></details>`; }).join('')}
    <div class="row" style="margin:12px 0"><button data-a="addex" data-i="${i}">+ Esercizio</button></div><label>Note del giorno<textarea data-p="data.days.${i}.note" rows="2">${esc(d.note)}</textarea></label></section>`).join('')}
  <button data-a="addday">+ Giorno</button>
  <div class="savebar row sp" style="margin-top:24px"><label class="row"><input type="checkbox" data-p="active" ${p.active ? 'checked' : ''}> Scheda attiva</label><span class="row">${S.programs.some(q => q.id === p.id) ? '<button class="txt del" data-a="delprog">Elimina</button>' : ''}<button data-a="go" data-v="atleta">Annulla</button><button class="pri" data-a="save">Salva</button></span></div></main>`;
}
function importa() {
  const I = S.imp; let body = '';
  if (I) {
    const guess = S.athletes.find(a => a.id === S.impA)?.id || '';
    body = `<div class="stackv" style="margin-top:28px"><h2>${esc(I.fileName)}</h2>
    ${I.lib.length ? `<div class="box row sp"><span class="grow"><b>Libreria: ${I.lib.length} esercizi</b><br><small>${I.lib.filter(e => e.video).length} con link al video. ${I.sheets.length ? 'Si aggiorna anche importando una scheda.' : 'In questo file non ci sono schede compilate.'}</small></span><button data-a="dolib" ${I.sheets.length ? '' : 'class="pri"'}>Carica solo la libreria</button></div>` : ''}
    ${I.sheets.length ? `    <div class="row" style="align-items:end"><label class="grow">Allievo<select id="impA"><option value="">Nuovo allievo</option>${S.athletes.map(a => `<option value="${a.id}" ${a.id === guess ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label><label class="grow" id="impNL" ${guess ? 'hidden' : ''}>Nome<input id="impN" maxlength="80" value="${esc(S.impN)}"></label></div>
    <label class="row"><input type="checkbox" id="impL" ${S.impL ? 'checked' : ''}> Importa anche i carichi già scritti nel foglio</label>
    <div>${I.sheets.map((s, i) => `<div style="border-top:1px solid var(--line);padding:14px 0"><label class="row"><input type="checkbox" data-sheet="${i}" ${s.on ? 'checked' : ''}><span class="grow"><b>${esc(s.title)}</b>${i === I.sheets.length - 1 ? ' (diventa la scheda attiva se selezionata)' : ''}<br><small>${s.days.length} giorni, ${s.days.reduce((n, d) => n + d.ex.length, 0)} esercizi, ${s.logs.length} registrazioni di carico</small></span></label>
      <details><summary>Controlla contenuto</summary>${s.days.map(d => `<p style="margin:8px 0"><b>${esc(d.name)}${d.sub ? ' · ' + esc(d.sub) : ''}</b><br>${d.ex.map(e => esc(short(e.name)) + ' <small>' + esc([...new Set(e.w.map(w => w.sets))].join(' → ') || 'senza serie') + (e.ss ? e.jump ? ' + jump set' : ' + superset' : '') + '</small>').join('<br>')}</p>`).join('')}</details>
      ${s.warnings.length ? `<details><summary>${s.warnings.length} ${s.warnings.length === 1 ? 'punto' : 'punti'} da verificare</summary>${s.warnings.map(w => `<p><small>${esc(w)}</small></p>`).join('')}</details>` : ''}</div>`).join('')}</div>
    <div><button class="pri" data-a="doimp">Importa i fogli selezionati</button></div>` : ''}</div>`;
  }
  return top_('Importa Excel', 'Legge le tue Schede Maschera, comprese progressioni settimanali, superset, jump set e link ai video') + `<main class="wrap wide"><label>File .xlsx<input id="xls" type="file" accept=".xlsx"></label>${S.impErr ? `<p class="err">${esc(S.impErr)}</p>` : ''}${body}</main>`;
}

/* ---------- timer di recupero ---------- */
const T = { end: 0, id: 0, ac: null, nodes: [], on: false, over: false, full: false, wl: null, sound: Store.ls.get('scheda-suono') !== false }, tb = $('#timer');
const mmss = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'), leftS = () => Math.max(0, Math.ceil((T.end - Date.now()) / 1000));
function audio() { try { T.ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (T.ac.state !== 'running') T.ac.resume(); } catch {} }
function mute() { T.nodes.forEach(o => { try { o.stop(); } catch {} }); T.nodes = []; }
// I suoni si programmano in anticipo: partono puntuali anche se il telefono rallenta la pagina.
function tones(s) {
  mute(); if (!T.sound || !T.ac) return; const t0 = T.ac.currentTime;
  const beep = (at, f, len) => { if (at < 0) return; const o = T.ac.createOscillator(), g = T.ac.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(.22, t0 + at); g.gain.setTargetAtTime(0, t0 + at + len - .03, .01); o.connect(g).connect(T.ac.destination); o.start(t0 + at); o.stop(t0 + at + len + .05); T.nodes.push(o); };
  if (s > 5) [3, 2, 1].forEach(k => beep(s - k, 660, .1)); [0, .25, .5].forEach((d, i) => beep(s + d, 990, i < 2 ? .15 : .5));
}
async function awake(on) { try { if (on && !T.wl) { T.wl = await navigator.wakeLock?.request('screen'); T.wl?.addEventListener('release', () => T.wl = null); if (!T.on) awake(false); } else if (!on && T.wl) { await T.wl.release(); T.wl = null; } } catch {} }
function startTimer(s, lab = '') { audio(); T.lab = lab; T.end = Date.now() + s * 1000; T.on = true; T.over = false; clearInterval(T.id); T.id = setInterval(tickT, 250); tones(s); awake(true); bar(); }
function stopTimer() { clearInterval(T.id); mute(); T.on = T.over = T.full = false; awake(false); bar(); }
function tickT() { const s = leftS(), v = $('#tv'); if (v) v.textContent = s ? mmss(s) : 'Vai!'; tb.classList.toggle('ult', s > 0 && s <= 5); if (!s && !T.over) { T.over = true; clearInterval(T.id); try { navigator.vibrate?.([300, 120, 300, 120, 500]); } catch {} bar(); setTimeout(() => { if (T.over) awake(false); }, 30000); } }
addEventListener('visibilitychange', () => { if (!document.hidden && T.on && !T.over) { awake(true); audio(); tickT(); if (T.on && !T.over) tones(leftS()); } });
function bar() {
  const p = P(), d = p?.data.days[S.day], here = S.role === 'athlete' && S.view === 'scheda' && d && !ses(p, S.week, d);
  tb.hidden = !(T.on || here); tb.className = T.on ? (T.over ? 'over' : leftS() <= 5 ? 'rest ult' : 'rest') + (T.full ? ' full' : '') : ''; if (tb.hidden) return;
  const cur = d && current(p, d), k = cur ? nextSet(p, cur) : -1, v = cur && vals(p, cur, k);
  if (!T.on) { const s = (cur && secs(wk(cur, S.week).rec)) || 90; tb.innerHTML = `<div class="wrap row"><button class="yel grow" data-t="go" data-s="${s}">Recupero ${mmss(s)}</button>${cur ? '' : '<button class="pri grow" data-t="done">Concludi seduta</button>'}</div>`; return; }
  const clock = `<b id="tv">${T.over ? 'Vai!' : mmss(leftS())}</b>`, pm = '<button data-t="-15">−15″</button><button data-t="15">+15″</button>', snd = `<button data-t="snd" aria-pressed="${T.sound}">Suono ${T.sound ? 'attivo' : 'spento'}</button>`;
  tb.innerHTML = T.full ? `<div class="wrap fullin"><div class="row sp"><button data-t="full">Riduci</button>${snd}</div><div class="big">${T.lab ? `<span>${T.lab}</span>` : ''}${clock}<div class="row">${pm}</div></div>${cur ? `<div class="now"><span>Adesso, serie ${k + 1} di ${count(p, cur)}</span><h2>${esc(short(cur.name))}</h2><span>${[v.kg == null ? '' : fmt(v.kg) + ' kg', v.reps == null ? '' : v.reps + (timed(cur) ? ' secondi' : ' rip')].filter(Boolean).join(' per ')}</span></div>` : ''}<button class="inv" data-t="x">Sono pronto</button></div>`
    : `<div class="wrap row sp"><button class="clk" data-t="full" aria-label="Apri il recupero a schermo pieno"><span>${T.lab || 'Recupero, ingrandisci'}</span>${clock}</button><span class="row">${T.over ? '' : pm}<button class="inv" data-t="x">Pronto</button></span></div>`;
}
tb.onclick = e => { const b = e.target.closest('[data-t]'), v = b?.dataset.t; if (!v) return; audio();
  if (v === 'x') stopTimer(); else if (v === 'go') startTimer(+b.dataset.s); else if (v === 'done') Promise.resolve(A.done()).catch(say);
  else if (v === 'full') { T.full = !T.full; bar(); } else if (v === 'snd') { T.sound = !T.sound; Store.ls.set('scheda-suono', T.sound); T.over ? 0 : tones(leftS()); bar(); if (T.sound) toast('Suono attivo'); }
  else startTimer(Math.max(5, leftS() + +v), T.lab); };

/* ---------- azioni ---------- */
async function latest() { await db.refresh?.(); await loadTrainer(); await openAthlete(S.aid); }
const loadTrainer = async () => { [S.athletes, S.allP, S.allS] = await Promise.all([db.athletes(), db.programs(), db.sessions()]); S.athletes.sort((a, b) => a.name.localeCompare(b.name, 'it')); };
const dirty = () => { S.dirty = true; };
const blankEx = n => ({ id: uid(), name: '', video: '', note: '', ss: false, w: Array.from({ length: n }, () => ({ sets: '', rir: '', rec: '', note: '' })) });
const nextSort = () => Math.max(-1, ...S.programs.map(p => p.sort)) + 1;
const invUrl = c => location.href.split('#')[0] + '#' + c;
async function openEditor(p) { S.draft = structuredClone(p); S.dirty = false; if (!S.lib.length) S.lib = await db.library(); S.openEx = null; await go('editor'); }
const A = {
  theme(b) { setTheme(b.dataset.k); Store.ls.set('scheda-tema', b.dataset.k); render(); },
  async role(b) { if (S.dirty && !await ask('Uscire senza salvare le modifiche alla scheda?', 'Esci senza salvare', true)) return; S.dirty = false; S.draft = null; S.role = b.dataset.v; await loadTrainer(); if (S.role === 'athlete') { const a = S.athletes.find(a => a.id === S.aid) || S.athletes.find(a => S.allP.some(p => p.athlete_id === a.id)); if (a) await openAthlete(a.id); S.view = 'scheda'; } else S.view = 'atleti'; render(); },
  async go(b) { const v = b.dataset.v; if (v === 'atleti') await loadTrainer(); if (v === 'quadro') { await go(v); S.Q = null; await loadTrainer(); await loadQ(); return render(); } if (v === 'importa' && S.view !== 'importa') { S.impA = S.view === 'atleta' && !b.closest('.nav') ? S.aid : ''; S.imp = null; S.impErr = ''; } await go(v); },
  async swap(b) { const c = b.dataset.v && S.athletes.find(a => a.id === b.dataset.v).code; if (S.dirty && !await ask('Uscire senza salvare le modifiche alla scheda?', 'Esci senza salvare', true)) return;
    if (!c && !db.other()) { S.dirty = false; S.draft = null; return go('chi'); } if (c) await db.enter(c); else await db.swap(); S.dirty = false; S.draft = null; stopTimer(); S.plan.clear(); S.aid = null; await start(); scrollTo(0, 0); },
  async back() { const r = await db.riporta(S.programs.find(p => p.active && p.data.src).id); toast(r.saltati.length ? `Righe scritte: ${r.scritti}. Non trovati nel foglio: ${[...new Set(r.saltati.map(short))].join(', ')}` : r.scritti ? `Foglio aggiornato: ${r.scritti} ${r.scritti === 1 ? 'riga' : 'righe'}` : 'Ancora niente da riportare'); },
  sum() { const p = S.programs.find(p => p.active) || S.programs.at(-1), w = [...S.logs.values()].filter(l => l.program_id === p.id && l.sets.some(s => s.done)).map(l => l.week); S.sum = { pid: p.id, w: w.length ? Math.max(...w) : 1 }; return go('riepilogo'); },
  vol() { const p = S.programs.find(p => p.active) || S.programs.at(-1), w = [...S.logs.values()].filter(l => l.program_id === p.id && l.sets.some(s => s.done)).map(l => l.week); S.vol = { pid: p.id, w: w.length ? Math.max(...w) : 1 }; return go('volume'); },
  volw(b) { S.vol.w = +b.dataset.v; keepY(); },
  sumw(b) { S.sum.w = +b.dataset.v; keepY(); },
  sumcopy() { return copy(sumText()); },
  tl() { S.tl = !S.tl; render(); $(S.tl ? '#luser' : '#icode')?.focus(); },
  async logoutall() { if (!await ask('Uscire da tutti i dispositivi collegati come trainer, compreso questo? Per rientrare servono nome utente e password. I link degli allievi restano validi.', 'Esci da tutti', true)) return; await db.logoutAll(); S.role = null; S.programs = []; S.logs.clear(); S.view = 'login'; S.tl = true; render(); toast('Usciti da tutti i dispositivi'); },
  async logout() { S.tl = S.role === 'trainer'; const back = await db.logout(); stopTimer(); S.plan.clear(); if (back) { S.aid = null; return start(); } S.role = null; S.logs.clear(); S.programs = []; S.view = 'login'; render(); },
  week(b) { S.week = +b.dataset.v; S.ed = null; keepY(); }, day(b) { S.day = +b.dataset.v; S.ed = S.det = null; S.pick = false; render(); scrollTo(0, 0); },
  pick() { S.pick = !S.pick; keepY(); },
  det(b, sec) { S.det = S.det === sec.dataset.e ? null : sec.dataset.e; keepY(); },
  closeed() { S.ed = null; keepY(); },
  pill(b, sec) { const p = P(), e = exOf(sec), nx = nextSet(p, e), k = nx < 0 ? count(p, e) - 1 : nx; S.ed = S.ed?.e === e.id && S.ed.k === k ? null : { e: e.id, k }; keepY(); },
  chip(b, sec) {
    const p = P(), e = exOf(sec), k = +b.dataset.k, nx = nextSet(p, e), v = vals(p, e, k);
    if (v.done) { S.ed = S.ed?.e === e.id && S.ed.k === k ? null : { e: e.id, k }; return keepY(); }
    if (k !== nx) return toast(`Prima completa la serie ${nx + 1}.`);
    const tc = tecAt(p, e, k), mi = miniAt(p, e, k), qui = `[data-e="${e.id}"] .chip[data-k="${k}"]`;
    if (tc?.k === 'mini' && mi < tc.parts.length - 1) { S.mini = { key: [p.id, S.week, e.id, k].join('|'), i: mi + 1 }; S.last = e.id; startTimer(tc.s, `Poi mini-serie ${mi + 2}/${tc.parts.length}`); return keepY(qui); }
    S.mini = null;
    audio(); edit(e.id, l => { while (l.sets.length <= k) l.sets.push({ kg: null, reps: null, done: false }); l.sets[k] = { kg: v.kg, reps: v.reps, done: true };
      if (tc?.k === 'drop') { const pr = prior(e, p, S.week), da = l.sets.slice(0, k).findLast(s => s.drop?.length)?.drop || pr?.sets.findLast(s => s.drop?.length)?.drop; if (da) l.sets[k].drop = da.slice(0, tc.n).map(x => ({ ...x })); } });
    S.ed = { e: e.id, k }; S.last = e.id; $('#toast').classList.remove('on'); const s = secs(wk(e, S.week).rec); const d = p.data.days[S.day], fine = !ses(p, S.week, d) && d.ex.every(x => nextSet(p, x) < 0); // era l'ultima serie della scheda?
    if (!fine && (!e.ss || e.jump) && s) startTimer(s); else if (T.on) stopTimer();
    keepY(`[data-e="${e.id}"] .chip[data-k="${k}"]`);
    if (!fine && !ses(p, S.week, d) && e.id === d.ex.at(-1).id && nextSet(p, e) < 0) return A.done(); // arrivato in fondo con qualcosa in sospeso
    if (fine) return ask('Scheda terminata! Tutte le serie sono segnate: chiudi per salvare la seduta.', 'Chiudi e salva', false, 'Non ancora').then(si => { if (si) return A.done(); });
  },
  undo(b, sec) { const p = P(), e = exOf(sec), k = +b.dataset.k, v = vals(p, e, k); edit(e.id, l => { l.sets[k] = { kg: null, reps: null, done: false }; }); setVal(p, e, k, 'kg', v.kg); setVal(p, e, k, 'reps', v.reps); S.ed = null; stopTimer(); keepY(); },
  st(b, sec) { const p = P(), e = exOf(sec), k = +b.dataset.k, f = b.dataset.f, v = vals(p, e, k)[f] ?? 0, u = f === 'reps' ? (timed(e) ? 5 : 1) : v > 15 || (v === 15 && +b.dataset.d > 0) ? 2.5 : 1;
    setVal(p, e, k, f, Math.min(9999, Math.max(0, Math.round((v + u * b.dataset.d) * 100) / 100))); keepY(`[data-a=st][data-f=${f}][data-d="${b.dataset.d}"]`); },
  addset(b, sec) { edit(sec.dataset.e, l => l.sets.push({ kg: null, reps: null, done: false })); keepY(); },
  // toglie solo l'ultima serie aggiunta oltre il programma e non ancora fatta
  delset(b, sec) { const p = P(), e = exOf(sec), k = count(p, e) - 1; if (k < plan(wk(e, S.week).sets).n || getLog(p, e, S.week)?.sets[k]?.done) return;
    edit(e.id, l => { l.sets.length = k; }); const m = S.plan.get(planKey(p, e)); if (m) delete m[k]; if (S.ed?.e === e.id && S.ed.k >= k) S.ed = null; keepY(); toast(`Serie ${k + 1} tolta`); },
  fb(b, sec) { const v = b.dataset.v, k = b.dataset.k, id = sec.dataset.e; S.pain = k === 'si' ? id : k === 'rir' ? S.pain : null;
    if (k !== 'si') edit(id, l => { const f = fbOf(l.note); if (k === 'rir') f.rir = f.rir === v ? '' : v; else if (k === 'no') f.pain = f.pain === 0 ? null : 0; else f.pain = +v; l.note = fbTxt(f); }); keepY(); },
  goex(b) { const x = document.querySelector(`[data-e="${b.dataset.v}"]`); x?.scrollIntoView({ block: 'center' }); (x?.querySelector('.chip.next') || x)?.focus({ preventScroll: true }); },
  async done() { const p = P(), d = p.data.days[S.day], M = missing(p, d);
    if (M.length) {
      const c = await choose(`<p><b>Non hai finito: ti sei dimenticato qualcosa?</b></p><ul class="mlist">${M.map(x => `<li>${esc(x.name)}, ${missTxt(x)}</li>`).join('')}</ul><p>Completa quello che manca. Se oggi non lo fai, concludi in anticipo: il resto è già salvato.</p>`, 'Completa', 'Concludi in anticipo');
      if (c !== '2') { if (c === '1') this.goex({ dataset: { v: M[0].id } }); return; }
    }
    const s = { program_id: p.id, athlete_id: p.athlete_id, week: S.week, day_id: d.id, done_at: new Date().toISOString() }; S.sessions.set(sesKey(s), s); Promise.resolve(db.putSession(s)).catch(say); S.ed = null; stopTimer(); render(); scrollTo(0, 0); toast('Seduta salvata'); },
  undone() { const p = P(), s = ses(p, S.week, p.data.days[S.day]); S.sessions.delete(sesKey(s)); Promise.resolve(db.delSession(s)).catch(say); const y = scrollY; render(); scrollTo(0, y); },
  async open(b) { await openAthlete(b.dataset.v); S.relink = false; await go('atleta'); },
  async restart() { await db.restart(); S.aid = null; await loadTrainer(); render(); toast('Demo ripristinata'); },
  async edit(b) { await openEditor(S.programs.find(p => p.id === b.dataset.v)); },
  async new() { await openEditor({ id: uid(), athlete_id: S.aid, title: '', type: '', notes: '', weeks: 6, active: true, sort: nextSort(), data: { days: [{ id: uid(), name: 'Day 1', sub: '', note: '', ex: [blankEx(6)] }] } }); S.openEx = S.draft.data.days[0].ex[0].id; render(); },
  async dup(b) { const p = structuredClone(S.programs.find(p => p.id === b.dataset.v)); p.id = uid(); p.title += ' (copia)'; p.sort = nextSort(); p.active = false; delete p.updated_at; delete p.data.src; p.data.days.forEach(d => { d.id = uid(); d.ex.forEach(e => e.id = uid()); }); await openEditor(p); dirty(); },
  async activate(b) { await db.saveProgram({ ...S.programs.find(p => p.id === b.dataset.v), active: true }); await openAthlete(S.aid); render(); toast('Scheda attivata'); },
  async invite() { const a = S.athletes.find(a => a.id === S.aid); if (a.access && !await ask('Il link attuale smetterà di funzionare. Crearne uno nuovo?', 'Crea nuovo link')) return; await db.invite(S.aid); await loadTrainer(); keepY(); toast('Nuovo link pronto'); },
  async revoke() { if (!await ask('L\'allievo non potrà più entrare finché non crei un nuovo link. Revocare?', 'Revoca', true)) return; await db.revoke(S.aid); await loadTrainer(); render(); toast('Accesso revocato'); },
  link(b) { const a = S.athletes.find(a => a.id === (b.dataset.v || S.aid)), url = invUrl(a.code); if (canShare && b.dataset.how !== 'copy') return navigator.share({ title: NAME, text: 'Ecco la tua scheda di allenamento. Il link è personale: non inoltrarlo.', url }).catch(e => { if (e.name !== 'AbortError') copy(url); }); return copy(url); },
  async ignora(b) { S.cartNo = !!b.closest('details'); await db.ignora(b.dataset.v, !!b.dataset.on); S.cart.find(f => f.id === b.dataset.v).ignorato = !!b.dataset.on; render(); },
  async adotta(b) {
    const a = await db.adotta(b.dataset.v); S.cart = S.cart.filter(f => f.id !== b.dataset.v); await loadTrainer(); await openAthlete(a.id); S.relink = false; S.view = 'atleta'; render();
    await A.sync(); if (S.fg.tabs.length === 1) await A.tab({ dataset: { v: String(S.fg.tabs[0].gid) } }); toast(a.name + ' aggiunto. Controlla la scheda e pubblicala.');
  },
  relink() { S.relink = !S.relink; render(); },
  async sync() { const a = S.athletes.find(a => a.id === S.aid); await latest(); S.fg = { ...await db.foglio(a.id), s: null }; if (!S.fg.tabs.length) throw new Error('Nel Google Sheet non ci sono fogli visibili.'); await go('foglio'); },
  async tab(b) {
    const a = S.athletes.find(a => a.id === S.aid), t = S.fg.tabs.find(t => String(t.gid) === b.dataset.v);
    const [g, lib] = await Promise.all([db.foglio(a.id, t.gid), db.library(), script('vendor/xlsx.js', 'XLSX')]), s = SchedaImport.parseGrid(g, lib);
    if (!s) throw new Error('In questo foglio non ci sono esercizi con serie e ripetizioni.');
    const old = progOf(a, t); Object.assign(S.fg, { s, t, old, lib: g.lib, diff: old && SchedaImport.mergeIds(old, s), act: old ? old.active : true }); render(); scrollTo(0, 0);
  },
  async fgok() {
    const F = S.fg; await latest(); // un altro dispositivo puo' averla pubblicata nel frattempo: mai un doppione, che nasconderebbe i carichi
    const o = progOf(S.athletes.find(a => a.id === S.aid), F.t); if (o) SchedaImport.mergeIds(o, F.s);
    const p = { id: o?.id || uid(), athlete_id: S.aid, title: F.s.title, type: F.s.type, notes: F.s.notes, weeks: F.s.weeks, active: $('#fact').checked, sort: o ? o.sort : nextSort(), data: { days: F.s.days, src: { id: S.athletes.find(a => a.id === S.aid).sheet, gid: F.t.gid } } };
    await db.importa([p], [], F.lib); S.lib = []; S.fg = null; await loadTrainer(); await openAthlete(S.aid); await go('atleta'); toast(o ? 'Scheda aggiornata' : 'Scheda pubblicata');
  },
  async delath() { const a = S.athletes.find(a => a.id === S.aid); if (!await ask(`Eliminare ${a.name} con schede, storico e accesso? Non si può annullare.`, 'Elimina', true)) return; await db.deleteAthlete(a.id); S.aid = null; await loadTrainer(); await go('atleti'); },
  addday() { const D = S.draft.data.days; D.push({ id: uid(), name: 'Day ' + (D.length + 1), sub: '', note: '', ex: [blankEx(S.draft.weeks)] }); S.openEx = D.at(-1).ex[0].id; redraw(); },
  async delday(b) { if (S.draft.data.days.length < 2) return toast('La scheda deve avere almeno un giorno.'); if (await ask('Eliminare questo giorno con i suoi esercizi?', 'Elimina', true)) { S.draft.data.days.splice(+b.dataset.i, 1); redraw(); } },
  addex(b) { const e = blankEx(S.draft.weeks); S.draft.data.days[b.dataset.i].ex.push(e); S.openEx = e.id; redraw(); $(`[data-id="${e.id}"] input`).focus(); },
  async delex(b) { const L = S.draft.data.days[b.dataset.i].ex; if (await ask(`Eliminare ${short(L[b.dataset.j].name) || 'l\'esercizio'} dalla scheda?`, 'Elimina', true)) { L.splice(+b.dataset.j, 1); redraw(); } },
  mv(b) { const L = S.draft.data.days[b.dataset.i].ex, j = +b.dataset.j, k = j + +b.dataset.v; [L[j], L[k]] = [L[k], L[j]]; S.openEx = L[k].id; redraw(); },
  fill(b) { const e = S.draft.data.days[b.dataset.i].ex[b.dataset.j]; e.w = e.w.map(() => ({ ...e.w[0] })); S.openEx = e.id; redraw(); },
  async save(b) {
    const p = S.draft; if (!p.title.trim()) return toast('Dai un titolo al blocco.');
    if (p.data.days.some(d => d.ex.some(e => !e.name.trim()))) return toast('C\'è un esercizio senza nome.');
    p.data.days.forEach(d => { const l = d.ex.at(-1); if (l?.ss) { l.ss = false; delete l.jump; } });
    b.disabled = true; try { await db.saveProgram(p); } finally { b.disabled = false; } S.dirty = false; S.draft = null; await openAthlete(p.athlete_id); await go('atleta'); toast('Scheda salvata');
  },
  async delprog() { if (!await ask('Eliminare la scheda e gli allenamenti registrati su di essa? Non si può annullare.', 'Elimina', true)) return; await db.deleteProgram(S.draft.id); S.dirty = false; S.draft = null; await openAthlete(S.aid); await go('atleta'); },
  async dolib() { await db.importa([], [], S.imp.lib); S.lib = []; const n = S.imp.lib.length; S.imp = null; render(); toast(`Libreria caricata: ${n} esercizi`); },
  async doimp(b) {
    const pick = S.imp.sheets.filter(s => s.on); if (!pick.length) return toast('Seleziona almeno un foglio.');
    let aid = $('#impA').value; const name = $('#impN').value.trim(); if (!aid && !name) return toast('Scrivi il nome dell\'allievo.');
    b.disabled = true; b.textContent = 'Importo…';
    try {
      if (!aid) { aid = (await db.addAthlete(name)).id; S.impA = aid; await loadTrainer(); }
      await openAthlete(aid); let sort = nextSort(); const last = S.imp.sheets.at(-1), at = new Date().toISOString(), logs = [];
      const programs = pick.map(s => { const p = { id: uid(), athlete_id: aid, title: s.title, type: s.type, notes: s.notes, weeks: s.weeks, active: s === last, sort: sort++, data: { days: s.days } };
        if (S.impL) s.logs.forEach(l => logs.push({ ...l, program_id: p.id, athlete_id: aid, updated_at: at })); return p; });
      await db.importa(programs, logs, S.imp.lib); S.lib = [];
      S.imp = null; await loadTrainer(); await openAthlete(aid); await go('atleta'); toast('Import completato');
    } catch (e) { say(e); render(); }
  }
};
let nb = 0; async function busy(p) { nb++; const t = setTimeout(() => document.body.classList.add('busy'), 250); try { return await p; } finally { nb--; clearTimeout(t); if (!nb) document.body.classList.remove('busy'); } }
const SLOW = new Set(['open', 'save', 'delprog', 'doimp', 'dolib', 'invite', 'revoke', 'sync', 'tab', 'fgok', 'delath', 'activate', 'edit', 'new', 'dup', 'logout', 'logoutall', 'swap', 'back', 'ignora', 'adotta']); let lockA = false;
// aggiorna caselle e carico senza ridisegnare, cosi' il tocco successivo non va perso
function patchSet(sec, e) { const t = document.createElement('div'), p = P(), d = p.data.days[S.day]; t.innerHTML = card(p, d, e, false); const n = t.querySelectorAll('.chip'); sec.querySelectorAll('.chip').forEach((c, i) => [...c.children].forEach((x, j) => x.firstChild.data = n[i].children[j].textContent)); sec.querySelector('.pill').firstChild.data = t.querySelector('.pill').textContent; if (T.full) bar(); }
// codice trainer (64 caratteri) o codice breve dell'allievo, da solo o dentro il link
const codeIn = t => t.trim().match(/(?:^|#)([a-z2-9]{16})$/)?.[1]; // solo allievi: il trainer entra con utente e password
const exOf = sec => P().data.days[S.day].ex.find(x => x.id === sec.dataset.e);
function keepY(focus) { const y = scrollY; render(); scrollTo(0, y); if (focus) $(focus)?.focus({ preventScroll: true }); }
function redraw() { dirty(); const y = scrollY; render(); scrollTo(0, y); }
app.addEventListener('click', async e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled || lockA) return; const slow = SLOW.has(b.dataset.a); lockA = slow; try { const p = A[b.dataset.a](b, b.closest('[data-e]')); await (slow ? busy(p) : p); } catch (x) { say(x); } finally { if (slow) lockA = false; } });
app.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset?.f) e.target.blur(); });
app.addEventListener('toggle', e => { if (e.target.matches?.('.eex') && e.target.open) S.openEx = e.target.dataset.id; }, true);
app.addEventListener('change', e => { const q = e.target.dataset.lk; if (!q) return; const o = q.split('.').reduce((o, x) => o[x], S.draft), v = e.target.value; o.ss = !!v; if (v === 'jump') o.jump = true; else delete o.jump; dirty(); });
app.addEventListener('change', e => { const { dr, g, k } = e.target.dataset; if (dr === undefined) return; const v = toNum(e.target.value); if (v === null && e.target.value.trim()) toast('Scrivi solo un numero.');
  edit(e.target.closest('[data-e]').dataset.e, l => { const D = l.sets[k].drop ||= []; while (D.length <= dr) D.push({ kg: null, reps: null }); D[dr][g] = v; }); });
app.addEventListener('input', e => { const p = e.target.dataset.p; if (!p) return; const k = p.split('.'), last = k.pop(), o = k.reduce((o, x) => o[x], S.draft); o[last] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; dirty(); });
app.addEventListener('change', async e => {
  const t = e.target; try {
    if (t.dataset.f) { const v = toNum(t.value), p = P(), e = exOf(t.closest('[data-e]')); if (t.value.trim() && v === null) toast('Scrivi solo un numero.'); else setVal(p, e, +t.dataset.k, t.dataset.f, t.dataset.f === 'reps' && v !== null ? Math.round(v) : v); patchSet(t.closest('[data-e]'), e); }
    else if (t.dataset.fb) edit(t.closest('[data-e]').dataset.e, l => { l.note = fbTxt({ ...fbOf(l.note), text: t.value.replace(/\s+/g, ' ').trim() }); });
    else if (t.id === 'hsel') { S.hist = t.value; const y = scrollY; render(); scrollTo(0, y); }
    else if (/\.name$/.test(t.dataset.p || '') && t.list) { const h = S.lib.find(x => x.name === t.value); if (h?.video) { const k = t.dataset.p.split('.').slice(0, -1).reduce((o, x) => o[x], S.draft); k.video = h.video; $('[data-p="' + t.dataset.p.replace(/name$/, 'video') + '"]').value = h.video; } }
    else if (t.id === 'nweeks') { const n = Math.max(1, Math.min(16, +t.value || 6)); if (n < S.draft.weeks && !await ask(`Ridurre a ${n} settimane? Le prescrizioni delle settimane successive vengono tolte.`, 'Riduci')) return render(); S.draft.weeks = n; S.draft.data.days.forEach(d => d.ex.forEach(x => { while (x.w.length < n) x.w.push({ ...x.w.at(-1) }); x.w.length = n; })); redraw(); }
    else if (t.id === 'impA') { S.impA = t.value; $('#impNL').hidden = !!t.value; }
    else if (t.id === 'impN') S.impN = t.value; else if (t.id === 'impL') S.impL = t.checked;
    else if (t.dataset.sheet) S.imp.sheets[t.dataset.sheet].on = t.checked;
    else if (t.id === 'xls' && t.files[0]) {
      const f = t.files[0]; S.imp = null; S.impErr = ''; await script('vendor/xlsx.js', 'XLSX');
      try { S.imp = SchedaImport.parseWorkbook(await f.arrayBuffer(), f.name); if (!S.imp.sheets.length && !S.imp.lib.length) throw new Error(); if (S.imp.sheets.length) S.imp.sheets.at(-1).on = true; S.impL = true; S.impN = f.name.replace(/\.xlsx$/i, '').replace(/[_\s]+$/, ''); }
      catch (x) { console.error(x); S.imp = null; S.impErr = 'Non ho trovato schede in questo file. Servono righe esercizio seguite da Week 1, Week 2 e così via.'; }
      render();
    }
  } catch (x) { say(x); }
});
app.addEventListener('submit', async e => {
  e.preventDefault(); const b = e.submitter; if (b) b.disabled = true; const v = id => $('#' + id).value.trim();
  try {
    if (e.target.id === 'fcode') { const c = codeIn(v('icode')); if (!c) return toast('Il link non è completo. Copialo di nuovo per intero.'); await busy(db.enter(c)); await start(); }
    else if (e.target.id === 'flogin') { await busy(db.login(v('luser'), $('#lpass').value)); S.tl = false; await start(); }
    else if (e.target.id === 'fsheet') { const r = await busy(db.collega(S.aid, v('isheet'))); await loadTrainer(); S.relink = false; render(); toast('Collegato: ' + r.title); }
    else if (e.target.id === 'fnew') { await busy(db.addAthlete(v('inew'))); await loadTrainer(); render(); }
  } catch (x) { say(x); } finally { if (b) b.disabled = false; }
});
const script = (src, g) => globalThis[g] ? Promise.resolve() : new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => ko(new Error('Componente non caricato: controlla la rete.')); document.head.append(s); });
addEventListener('beforeunload', e => { if (S.dirty) e.preventDefault(); });

async function start() {
  const m = await db.me(); if (!m) { S.view = 'login'; return render(); }
  if (db.demo) return A.role({ dataset: { v: 'athlete' } });
  S.role = m.role;
  if (m.role === 'trainer') { await loadTrainer(); S.view = 'atleti'; db.links().then(async () => { await loadTrainer(); if (S.view === 'atleti') keepY(); }).catch(say); }
  else { S.athletes = [m.athlete]; await openAthlete(m.athlete.id); S.view = 'scheda'; }
  render(); if (db.pending()) toast('Allenamenti in attesa di rete: verranno inviati da soli.');
}
// dati piu' recenti arrivati da Google mentre l'app e' gia' aperta: non disturba chi sta scrivendo
async function fresh() {
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || $('#dlg').open) return void setTimeout(fresh, 3000);
  const y = scrollY;
  if (S.role === 'trainer') { if (S.view !== 'atleti') return; await loadTrainer(); }
  else { const o = [S.pid, S.week, S.day, S.hist], op = [S.ed, S.det]; await openAthlete(S.aid); [S.ed, S.det] = op; if (S.pid === o[0] && P()?.data.days[o[2]] && o[1] <= P().weeks) [, S.week, S.day, S.hist] = o; }
  render(); scrollTo(0, y);
}
db.on?.(fresh, toast, m => { S.tl = S.role === 'trainer'; S.view = 'login'; S.role = null; render(); toast(m); });
addEventListener('hashchange', () => { if (!db.demo && codeIn(location.hash)) location.reload(); });
(async () => {
  const c = codeIn(location.hash);
  // iPhone: l'icona in Home ha una memoria separata dal browser, quindi il link deve restare nell'indirizzo
  const ios = navigator.standalone !== undefined; if (ios) $('link[rel=manifest]')?.remove();
  if (c && !db.demo) { if (navigator.standalone !== false) history.replaceState(null, '', location.pathname); if (Store.ls.get('scheda-codice') !== c) await db.enter(c); }
  await start();
})().catch(e => { say(e); if (e.code === 'NOAUTH' || !db.hasCode?.()) { S.view = 'login'; render(); } else app.innerHTML = '<p class="boot">Non riesco a caricare i dati. Controlla la rete e riapri l\'app.</p>'; });
if ('serviceWorker' in navigator && !db.demo) navigator.serviceWorker.register('sw.js').catch(() => {});
}
