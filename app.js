{
const $ = (q, el = document) => el.querySelector(q), app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const { uid, short } = SchedaImport, { logKey, sesKey } = Store;
const db = Store.create(window.CONFIG || {}), NAME = window.CONFIG?.nome || 'La mia scheda';
const S = { role: null, view: 'scheda', athletes: [], aid: null, programs: [], logs: new Map(), sessions: new Map(), pid: null, week: 1, day: 0, hist: '', lib: [], draft: null, dirty: false, imp: null };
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
const ask = (msg, ok = 'Conferma', bad = false) => new Promise(res => {
  const d = $('#dlg'); d.innerHTML = `<form method="dialog" class="stackv"><p>${esc(msg)}</p><div class="row"><button class="pri" value="1">${esc(ok)}</button><button value="">Annulla</button></div></form>`;
  if (bad) d.querySelector('.pri').style.cssText = 'background:var(--bad);border-color:var(--bad);color:var(--bg)';
  d.onclose = () => res(d.returnValue === '1'); d.returnValue = ''; d.showModal();
});
async function copy(t) { try { await navigator.clipboard.writeText(t); toast('Copiato'); } catch { toast('Copia non riuscita: seleziona il testo a mano.'); } }

/* ---------- lettura delle prescrizioni ---------- */
function plan(sets) { // "4*8/10", "4x6-8-10-10", "3*30 secondi"
  const m = String(sets).match(/^\s*(\d+)\s*[x*×]\s*(.+)$/i); if (!m) return { n: 1, reps: [] };
  const n = Math.min(+m[1], 12) || 1, r = m[2].replace(/\(.*|@.*/, '').trim(), parts = r.split('-').map(s => s.trim());
  return { n, reps: parts.length === n && n > 1 ? parts : Array(n).fill(r) };
}
const secs = r => { const s = String(r).trim(); let m; if ((m = s.match(/^(\d+)[':](\d{2})"?$/))) return +m[1] * 60 + +m[2]; if ((m = s.match(/^(\d+)\s*'$/))) return +m[1] * 60; m = s.match(/^\d+/); return m ? +m[0] : 0; };
const wk = (e, w) => e.w[w - 1] || e.w[e.w.length - 1] || { sets: '', rir: '', rec: '', note: '' };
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
  S.pid = (S.programs.find(p => p.active) || S.programs.at(-1))?.id || null; S.hist = ''; seek();
}
function seek() { // apre la prossima seduta da fare
  S.week = 1; S.day = 0; const p = P(); if (!p) return; const D = p.data.days; let last = -1, open = -1;
  for (let w = 1; w <= p.weeks; w++) D.forEach((d, i) => { const k = (w - 1) * D.length + i; if (ses(p, w, d)) last = k; else if (d.ex.some(e => getLog(p, e, w))) open = k; });
  const k = Math.min(open > last ? open : last + 1, p.weeks * D.length - 1); S.week = Math.floor(k / D.length) + 1; S.day = k % D.length;
}

/* ---------- viste ---------- */
function render() {
  const inner = { login, scheda, storico, atleti, atleta, editor, importa }[S.view] || scheda;
  app.innerHTML = (db.demo ? `<div class="demo"><div class="wrap wide row sp"><span>Demo con dati inventati, salvati solo in questo browser</span><span class="row"><button data-a="role" data-v="athlete" aria-pressed="${S.role === 'athlete'}">Allievo</button><button data-a="role" data-v="trainer" aria-pressed="${S.role === 'trainer'}">Trainer</button></span></div></div>` : '') + inner();
  document.title = NAME; if (S.view === 'storico' || S.view === 'atleta') drawChart();
}
const go = async v => { if (S.dirty && v !== 'editor') { if (!await ask('Ci sono modifiche non salvate alla scheda. Uscire senza salvare?', 'Esci senza salvare', true)) return; S.dirty = false; S.draft = null; } if (v !== 'atleta') S.inv = ''; S.view = v; render(); scrollTo(0, 0); };
const nav = () => { const L = S.role === 'trainer' ? [['atleti', 'Allievi'], ['importa', 'Importa Excel']] : [['scheda', 'Scheda'], ['storico', 'Storico']];
  return `<nav class="nav" aria-label="Sezioni">${L.map(([v, t]) => `<button data-a="go" data-v="${v}" ${S.view === v || (v === 'atleti' && S.view === 'atleta') ? 'aria-current="page"' : ''}>${t}</button>`).join('')}${db.demo ? '' : '<button data-a="logout" style="margin-left:auto">Esci</button>'}</nav>`; };
const top_ = (title, sub, extra = '') => `<header class="top"><div class="wrap ${S.role === 'trainer' ? 'wide' : ''}">${nav()}<h1 style="margin-top:12px">${esc(title)}</h1><p style="padding-bottom:${extra ? 0 : 20}px">${sub}</p>${extra}</div></header>`;

function login() {
  return `<header class="top" style="padding:48px 0"><div class="wrap"><h1>${esc(NAME)}</h1><p>La tua scheda, i tuoi carichi, i tuoi progressi.</p></div></header>
  <main class="wrap"><form id="fcode" class="stackv"><p>Apri il link personale che ti ha mandato il trainer, oppure incollalo qui.</p>
  <label>Link o codice personale<input id="icode" required autocomplete="off" autocapitalize="off" spellcheck="false"></label>
  <div><button class="pri">Entra</button></div>
  <small>Il link apre la tua scheda a chiunque lo abbia: non condividerlo. Se lo perdi, chiedine uno nuovo: lo storico resta.</small></form></main>`;
}

function scheda() {
  const p = P(); if (!p) return top_('Nessuna scheda', 'Il trainer non ha ancora pubblicato la tua scheda.') + '<main></main>';
  const d = p.data.days[S.day], done = ses(p, S.week, d);
  const weeks = Array.from({ length: p.weeks }, (_, i) => i + 1).map(w => `<button data-a="week" data-v="${w}" aria-pressed="${w === S.week}" class="${p.data.days.every(x => ses(p, w, x)) ? 'full' : ''}" aria-label="Settimana ${w}">W${w}</button>`).join('');
  const days = p.data.days.map((x, i) => `<button data-a="day" data-v="${i}" aria-pressed="${i === S.day}">${esc(x.name.length > 22 ? x.name.slice(0, 20) + '…' : x.name)}${ses(p, S.week, x) ? ' ✓' : ''}</button>`).join('');
  const sub = [d.name.length > 22 ? d.name : '', d.sub].filter(Boolean).join(' · ');
  return top_(p.title, esc(p.type), `<div class="weeks" role="group" aria-label="Settimana">${weeks}</div><div class="days" role="group" aria-label="Giorno">${days}</div>`) +
    `<main class="wrap">${sub ? `<h2>${esc(sub)}</h2>` : ''}${p.notes ? `<details><summary>Note del trainer</summary><p class="note">${esc(p.notes)}</p></details>` : ''}
    ${d.ex.map(e => card(p, d, e)).join('')}
    ${d.note ? `<p class="box note" style="margin-top:20px">${esc(d.note)}</p>` : ''}
    <div class="row" style="margin-top:24px">${done ? `<b class="grow">Seduta conclusa${done.done_at ? ' il ' + date(done.done_at) : ''} ✓</b><button data-a="undone">Riapri</button>` : '<button class="pri grow" data-a="done" style="min-height:54px">Concludi seduta</button>'}</div></main>`;
}
function card(p, d, e) {
  const w = wk(e, S.week), pl = plan(w.sets), l = getLog(p, e, S.week), pr = prior(e, p, S.week), g = group(e.name);
  const n = Math.max(pl.n, l?.sets.length || 0), i = d.ex.indexOf(e), nx = e.ss && d.ex[i + 1];
  const rows = Array.from({ length: n }, (_, k) => {
    const s = l?.sets[k] || {}, ps = pr?.sets[k] || pr?.sets.at(-1);
    return `<div class="set ${s.done ? 'ok' : ''}"><b>${k + 1}</b><div class="u"><input id="kg-${e.id}-${k}" data-k="${k}" data-f="kg" inputmode="decimal" autocomplete="off" aria-label="Carico serie ${k + 1}" value="${fmt(s.kg)}" placeholder="${fmt(ps?.kg) || '–'}"><span>kg</span></div><div class="u"><input id="rp-${e.id}-${k}" data-k="${k}" data-f="reps" inputmode="numeric" autocomplete="off" aria-label="Ripetizioni serie ${k + 1}" value="${fmt(s.reps)}" placeholder="${esc((pl.reps[k] || '–').replace(/\s*(secondi|sec|").*/i, '″').slice(0, 7))}"><span>${/sec|"/i.test(pl.reps[0] || '') ? 'sec' : 'rip'}</span></div><button class="tick" data-a="tick" data-k="${k}" aria-pressed="${!!s.done}" aria-label="Serie ${k + 1} fatta">✓</button></div>`;
  }).join('');
  return `<section class="ex ${nx ? 'link' : ''}" data-e="${e.id}">
    <div class="row sp">${g ? `<span class="grp" style="--g:${COL[g]}"><i></i>${cap(g)}</span>` : '<span></span>'}${/^https:\/\//.test(e.video) ? `<a href="${esc(e.video)}" target="_blank" rel="noopener">Guarda esecuzione</a>` : ''}</div>
    <h3>${esc(short(e.name))}</h3>
    <div class="pres"><b>${esc(w.sets || 'Libero')}</b>${w.rir ? `<span>RIR <b>${esc(w.rir)}</b></span>` : ''}${nx ? '<span>senza pausa</span>' : w.rec ? `<span>Rec <b>${esc(w.rec)}${/^\d+$/.test(w.rec) ? '″' : ''}</b></span>` : ''}</div>
    ${e.note ? `<p class="note">${esc(e.note)}</p>` : ''}${w.note ? `<p class="wk">${esc(w.note)}</p>` : ''}
    ${pr ? `<p><small>Ultima volta (${esc(S.programs.find(x => x.id === pr.program_id).title)} W${pr.week}): ${esc(setsText(pr))}</small></p>` : ''}
    <div style="margin-top:8px">${rows}</div><div class="row"><button class="txt" data-a="addset">+ Serie</button>${l?.note ? `<small>Nota: ${esc(l.note)}</small>` : ''}</div>
    ${nx ? `<p class="ss">Superserie con ${esc(short(nx.name))}</p>` : ''}</section>`;
}
const setsText = l => { const v = l.sets.filter(s => s.kg !== null || s.reps !== null).map(s => s.kg !== null ? fmt(s.kg) + (s.reps !== null ? '×' + s.reps : ' kg') : s.reps + ' rip');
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
function atleti() {
  const rows = S.athletes.map(a => {
    const p = S.allP.filter(p => p.athlete_id === a.id).find(p => p.active), ss = S.allS.filter(s => s.athlete_id === a.id), last = ss.map(s => s.done_at || '').sort().at(-1);
    const n = p ? ss.filter(s => s.program_id === p.id).length : 0, tot = p ? p.weeks * p.data.days.length : 0;
    return `<button data-a="open" data-v="${a.id}"><span><h3>${esc(a.name)}</h3><small>${p ? esc(p.title) : 'Nessuna scheda attiva'}${last ? ' · ultima seduta ' + date(last) : ''}${a.access ? '' : ' · senza link'}</small></span>${p ? `<span style="text-align:right"><small>${n} di ${tot} sedute</small><div class="bar"><i style="width:${Math.min(100, n / tot * 100)}%"></i></div></span>` : ''}</button>`;
  }).join('');
  return top_('Allievi', `${S.athletes.length} ${S.athletes.length === 1 ? 'allievo' : 'allievi'}`) + `<main class="wrap wide"><form id="fnew" class="row"><input id="inew" class="grow" placeholder="Nome del nuovo allievo" aria-label="Nome del nuovo allievo" required maxlength="80"><button class="pri">Aggiungi</button></form><div class="list" style="margin-top:14px">${rows || '<p>Aggiungi il primo allievo o importa un Excel.</p>'}</div>${db.demo ? '<p style="margin-top:24px"><button class="txt" data-a="restart">Ripristina i dati della demo</button></p>' : ''}</main>`;
}
function atleta() {
  const a = S.athletes.find(a => a.id === S.aid);
  const pr = S.programs.slice().reverse().map(p => `<div><span><h3>${esc(p.title)}</h3><small>${p.active ? 'Attiva · ' : ''}${p.data.days.length} giorni, ${p.weeks} settimane${p.type ? ' · ' + esc(p.type) : ''}</small></span><span class="row"><button data-a="edit" data-v="${p.id}">Modifica</button><button class="txt" data-a="dup" data-v="${p.id}">Duplica</button>${p.active ? '' : `<button class="txt" data-a="activate" data-v="${p.id}">Attiva</button>`}</span></div>`).join('');
  return top_(a.name, a.access ? 'Link personale attivo' : 'Non ha ancora un link personale') + `<main class="wrap wide"><div class="stackv" style="gap:36px">
  <section><div class="row sp"><h2>Schede</h2><span class="row"><button data-a="new">Nuova scheda</button><button data-a="go" data-v="importa">Importa Excel</button></span></div><div class="list">${pr || '<p>Nessuna scheda.</p>'}</div></section>
  <section><h2 style="margin-bottom:12px">Progressi</h2>${histBody()}</section>
  <section class="box stackv"><h2>Accesso</h2>${S.inv ? `<p>Manda questo link solo a ${esc(a.name)}. Per sicurezza non verrà più mostrato: se serve ne crei un altro.</p><p class="plink">${esc(S.inv)}</p><div class="row"><button class="pri" data-a="copyinv">Copia link</button></div>` : a.access ? '<p>Se il link è stato perso o condiviso, creane uno nuovo: il precedente smette di funzionare. Schede e storico restano.</p><div class="row"><button data-a="invite">Nuovo link</button><button class="txt del" data-a="revoke">Revoca accesso</button></div>' : '<p>Crea il link con cui l\'allievo entra, senza email né password.</p><div><button class="pri" data-a="invite">Crea link</button></div>'}</section>
  <div><button class="txt del" data-a="delath">Elimina allievo e tutti i suoi dati</button></div></div></main>`;
}
function editor() {
  const p = S.draft, F = (path, v, ph = '', x = '') => `<input data-p="${path}" value="${esc(v)}" placeholder="${ph}" aria-label="${ph || path}" ${x}>`;
  return top_(p.title || 'Nuova scheda', esc(S.athletes.find(a => a.id === p.athlete_id).name)) + `<main class="wrap wide"><datalist id="lib">${S.lib.map(e => `<option value="${esc(e.name)}">`).join('')}</datalist>
  <div class="stackv"><div class="row" style="align-items:end"><label class="grow">Titolo del blocco${F('title', p.title)}</label><label class="grow">Tipo di allenamento${F('type', p.type)}</label><label style="width:110px">Settimane<input id="nweeks" type="number" min="1" max="16" value="${p.weeks}"></label></div><label>Note<textarea data-p="notes" rows="3">${esc(p.notes)}</textarea></label></div>
  ${p.data.days.map((d, i) => `<section class="eday" style="margin-top:28px"><div class="row" style="align-items:end"><label class="grow">Giorno${F(`data.days.${i}.name`, d.name)}</label><label class="grow">Focus${F(`data.days.${i}.sub`, d.sub)}</label><button class="txt del" data-a="delday" data-i="${i}">Elimina giorno</button></div>
    ${d.ex.map((e, j) => { const q = `data.days.${i}.ex.${j}`; return `<details class="eex" data-id="${e.id}" ${S.openEx === e.id ? 'open' : ''}><summary><span class="grow"><b>${esc(short(e.name) || 'Nuovo esercizio')}</b> <small>${esc(e.w[0].sets)}${e.ss ? ' · superserie col successivo' : ''}</small></span></summary><div class="in">
      <label>Esercizio${F(q + '.name', e.name, 'Cerca nella libreria', 'list="lib"')}</label>
      <label>Nota tecnica<textarea data-p="${q}.note" rows="2">${esc(e.note)}</textarea></label>
      <label>Link al video${F(q + '.video', e.video, 'https://')}</label>
      <label class="row"><input type="checkbox" data-p="${q}.ss" ${e.ss ? 'checked' : ''}> Superserie con l'esercizio successivo</label>
      <div class="gw"><span></span><small>Serie/Rip.</small><small>RIR</small><small>Rec</small><small class="hn">Nota settimana</small>${e.w.map((w, k) => `<b>W${k + 1}</b>${F(`${q}.w.${k}.sets`, w.sets, '4*8/10')}${F(`${q}.w.${k}.rir`, w.rir, 'RIR')}${F(`${q}.w.${k}.rec`, w.rec, '90')}${F(`${q}.w.${k}.note`, w.note, 'Nota', 'class="n"')}`).join('')}</div>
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
      <details><summary>Controlla contenuto</summary>${s.days.map(d => `<p style="margin:8px 0"><b>${esc(d.name)}${d.sub ? ' · ' + esc(d.sub) : ''}</b><br>${d.ex.map(e => esc(short(e.name)) + ' <small>' + esc([...new Set(e.w.map(w => w.sets))].join(' → ') || 'senza serie') + (e.ss ? ' + superserie' : '') + '</small>').join('<br>')}</p>`).join('')}</details>
      ${s.warnings.length ? `<details><summary>${s.warnings.length} ${s.warnings.length === 1 ? 'punto' : 'punti'} da verificare</summary>${s.warnings.map(w => `<p><small>${esc(w)}</small></p>`).join('')}</details>` : ''}</div>`).join('')}</div>
    <div><button class="pri" data-a="doimp">Importa i fogli selezionati</button></div>` : ''}</div>`;
  }
  return top_('Importa Excel', 'Legge le tue Schede Maschera, comprese progressioni settimanali, superserie e link ai video') + `<main class="wrap wide"><label>File .xlsx<input id="xls" type="file" accept=".xlsx"></label>${S.impErr ? `<p class="err">${esc(S.impErr)}</p>` : ''}${body}</main>`;
}

/* ---------- timer di recupero ---------- */
const T = { end: 0, id: 0, ac: null }, tb = $('#timer');
function startTimer(s) { T.end = Date.now() + s * 1000; tb.className = ''; clearInterval(T.id); T.id = setInterval(tickT, 250);
  tb.innerHTML = `<div class="wrap row sp"><span>Recupero<br><b id="tv"></b></span><span class="row"><button data-t="-15">−15″</button><button data-t="15">+15″</button><button data-t="x">Chiudi</button></span></div>`; tb.hidden = false; tickT(); }
function tickT() { const s = Math.ceil((T.end - Date.now()) / 1000); $('#tv').textContent = s > 0 ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : 'Vai';
  if (s <= 0 && !tb.classList.contains('end')) { tb.classList.add('end'); clearInterval(T.id); try { navigator.vibrate?.([200, 100, 200]); [0, .25].forEach(d => { const o = T.ac.createOscillator(), g = T.ac.createGain(); g.gain.value = .15; o.frequency.value = 880; o.connect(g).connect(T.ac.destination); o.start(T.ac.currentTime + d); o.stop(T.ac.currentTime + d + .15); }); } catch {} } }
tb.onclick = e => { const v = e.target.dataset.t; if (!v) return; if (v === 'x') { clearInterval(T.id); tb.hidden = true; } else startTimer(Math.max(0, Math.ceil((T.end - Date.now()) / 1000)) + +v || 1); };

/* ---------- azioni ---------- */
const loadTrainer = async () => { [S.athletes, S.allP, S.allS] = await Promise.all([db.athletes(), db.programs(), db.sessions()]); S.athletes.sort((a, b) => a.name.localeCompare(b.name, 'it')); };
const dirty = () => { S.dirty = true; };
const blankEx = n => ({ id: uid(), name: '', video: '', note: '', ss: false, w: Array.from({ length: n }, () => ({ sets: '', rir: '', rec: '', note: '' })) });
const nextSort = () => Math.max(-1, ...S.programs.map(p => p.sort)) + 1;
const invUrl = c => location.href.split('#')[0] + '#accesso-' + c;
async function openEditor(p) { S.draft = structuredClone(p); S.dirty = false; if (!S.lib.length) S.lib = await db.library(); S.openEx = null; await go('editor'); }
const A = {
  async role(b) { if (S.dirty && !await ask('Uscire senza salvare le modifiche alla scheda?', 'Esci senza salvare', true)) return; S.dirty = false; S.draft = null; S.role = b.dataset.v; await loadTrainer(); if (S.role === 'athlete') { const a = S.athletes.find(a => a.id === S.aid) || S.athletes.find(a => S.allP.some(p => p.athlete_id === a.id)); if (a) await openAthlete(a.id); S.view = 'scheda'; } else S.view = 'atleti'; render(); },
  async go(b) { const v = b.dataset.v; if (v === 'atleti') await loadTrainer(); if (v === 'importa' && S.view !== 'importa') { S.impA = S.view === 'atleta' && !b.closest('.nav') ? S.aid : ''; S.imp = null; S.impErr = ''; } await go(v); },
  async logout() { await db.logout(); tb.hidden = true; S.role = null; S.logs.clear(); S.programs = []; S.view = 'login'; render(); },
  week(b) { S.week = +b.dataset.v; const y = scrollY; render(); scrollTo(0, y); }, day(b) { S.day = +b.dataset.v; const y = scrollY; render(); scrollTo(0, y); },
  tick(b, sec) {
    try { T.ac ||= new AudioContext(); } catch {}
    const k = +b.dataset.k, [p, d, e, l] = edit(sec.dataset.e, (l, e, p) => {
      const s = l.sets[k]; s.done = !s.done; if (!s.done) return;
      const pr = prior(e, p, S.week), r = plan(wk(e, S.week).sets).reps[k];
      if (s.kg === null) s.kg = l.sets.slice(0, k).findLast(x => x.kg !== null)?.kg ?? (pr?.sets[k] || pr?.sets.at(-1))?.kg ?? null;
      if (s.reps === null && /^\d+/.test(r || '') && !/\//.test(r)) s.reps = parseInt(r);
    });
    sec.outerHTML = card(p, d, e); $(`[data-e="${e.id}"] [data-a=tick][data-k="${k}"]`)?.focus({ preventScroll: true });
    if (l.sets[k].done && !e.ss) { const s = secs(wk(e, S.week).rec); if (s) startTimer(s); }
  },
  addset(b, sec) { const [p, d, e] = edit(sec.dataset.e, l => l.sets.push({ kg: null, reps: null, done: false })); sec.outerHTML = card(p, d, e); },
  async done() { const p = P(), d = p.data.days[S.day], open = d.ex.some(e => !getLog(p, e, S.week)?.sets.some(s => s.done)); if (open && !await ask('Alcuni esercizi non hanno serie segnate. Concludere comunque la seduta?', 'Concludi')) return;
    const s = { program_id: p.id, athlete_id: p.athlete_id, week: S.week, day_id: d.id, done_at: new Date().toISOString() }; S.sessions.set(sesKey(s), s); Promise.resolve(db.putSession(s)).catch(say); clearInterval(T.id); tb.hidden = true; const y = scrollY; render(); scrollTo(0, y); toast('Seduta conclusa'); },
  undone() { const p = P(), s = ses(p, S.week, p.data.days[S.day]); S.sessions.delete(sesKey(s)); Promise.resolve(db.delSession(s)).catch(say); const y = scrollY; render(); scrollTo(0, y); },
  async open(b) { await openAthlete(b.dataset.v); S.inv = ''; await go('atleta'); },
  async restart() { await db.restart(); S.aid = null; await loadTrainer(); render(); toast('Demo ripristinata'); },
  async edit(b) { await openEditor(S.programs.find(p => p.id === b.dataset.v)); },
  async new() { await openEditor({ id: uid(), athlete_id: S.aid, title: '', type: '', notes: '', weeks: 6, active: true, sort: nextSort(), data: { days: [{ id: uid(), name: 'Day 1', sub: '', note: '', ex: [blankEx(6)] }] } }); S.openEx = S.draft.data.days[0].ex[0].id; render(); },
  async dup(b) { const p = structuredClone(S.programs.find(p => p.id === b.dataset.v)); p.id = uid(); p.title += ' (copia)'; p.sort = nextSort(); p.active = false; delete p.updated_at; p.data.days.forEach(d => { d.id = uid(); d.ex.forEach(e => e.id = uid()); }); await openEditor(p); dirty(); },
  async activate(b) { await db.saveProgram({ ...S.programs.find(p => p.id === b.dataset.v), active: true }); await openAthlete(S.aid); render(); toast('Scheda attivata'); },
  async invite() { const a = S.athletes.find(a => a.id === S.aid); if (a.access && !await ask('Il link attuale smetterà di funzionare. Crearne uno nuovo?', 'Crea nuovo link')) return; S.inv = invUrl(await db.invite(S.aid)); await loadTrainer(); render(); $(".plink").scrollIntoView({ block: 'center' }); },
  async revoke() { if (!await ask('L\'allievo non potrà più entrare finché non crei un nuovo link. Revocare?', 'Revoca', true)) return; await db.revoke(S.aid); S.inv = ''; await loadTrainer(); render(); toast('Accesso revocato'); },
  copyinv() { copy(S.inv); },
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
    p.data.days.forEach(d => { const l = d.ex.at(-1); if (l?.ss) l.ss = false; });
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
      S.imp = null; await loadTrainer(); await openAthlete(aid); S.inv = ''; await go('atleta'); toast('Import completato');
    } catch (e) { say(e); render(); }
  }
};
let nb = 0; async function busy(p) { nb++; const t = setTimeout(() => document.body.classList.add('busy'), 250); try { return await p; } finally { nb--; clearTimeout(t); if (!nb) document.body.classList.remove('busy'); } }
const SLOW = new Set(['open', 'save', 'delprog', 'doimp', 'dolib', 'invite', 'revoke', 'delath', 'activate', 'edit', 'new', 'dup', 'logout']); let lockA = false;
function redraw() { dirty(); const y = scrollY; render(); scrollTo(0, y); }
app.addEventListener('click', async e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled || lockA) return; const slow = SLOW.has(b.dataset.a); lockA = slow; try { const p = A[b.dataset.a](b, b.closest('[data-e]')); await (slow ? busy(p) : p); } catch (x) { say(x); } finally { if (slow) lockA = false; } });
app.addEventListener('toggle', e => { if (e.target.matches?.('.eex') && e.target.open) S.openEx = e.target.dataset.id; }, true);
app.addEventListener('input', e => { const p = e.target.dataset.p; if (!p) return; const k = p.split('.'), last = k.pop(), o = k.reduce((o, x) => o[x], S.draft); o[last] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; dirty(); });
app.addEventListener('change', async e => {
  const t = e.target; try {
    if (t.dataset.f) { const v = toNum(t.value), sec = t.closest('[data-e]'); if (t.value.trim() && v === null) { t.value = ''; toast('Scrivi solo un numero.'); } edit(sec.dataset.e, l => { l.sets[t.dataset.k][t.dataset.f] = t.dataset.f === 'reps' && v !== null ? Math.round(v) : v; }); }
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
    if (e.target.id === 'fcode') { const c = (v('icode').match(/[0-9a-f]{64}/) || [])[0]; if (!c) return toast('Il link non è completo. Copialo di nuovo per intero.'); await busy(db.enter(c)); await start(); }
    else if (e.target.id === 'fnew') { await busy(db.addAthlete(v('inew'))); await loadTrainer(); render(); }
  } catch (x) { say(x); } finally { if (b) b.disabled = false; }
});
const script = (src, g) => globalThis[g] ? Promise.resolve() : new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => ko(new Error('Componente non caricato: controlla la rete.')); document.head.append(s); });
addEventListener('beforeunload', e => { if (S.dirty) e.preventDefault(); });

async function start() {
  const m = await db.me(); if (!m) { S.view = 'login'; return render(); }
  if (db.demo) return A.role({ dataset: { v: 'athlete' } });
  S.role = m.role;
  if (m.role === 'trainer') { await loadTrainer(); S.view = 'atleti'; }
  else { S.athletes = [m.athlete]; await openAthlete(m.athlete.id); S.view = 'scheda'; }
  render(); if (db.pending()) toast('Allenamenti in attesa di rete: verranno inviati da soli.');
}
// dati piu' recenti arrivati da Google mentre l'app e' gia' aperta: non disturba chi sta scrivendo
async function fresh() {
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || $('#dlg').open) return void setTimeout(fresh, 3000);
  const y = scrollY;
  if (S.role === 'trainer') { if (S.view !== 'atleti') return; await loadTrainer(); }
  else { const o = [S.pid, S.week, S.day, S.hist]; await openAthlete(S.aid); if (S.pid === o[0] && P()?.data.days[o[2]] && o[1] <= P().weeks) [, S.week, S.day, S.hist] = o; }
  render(); scrollTo(0, y);
}
db.on?.(fresh, toast, m => { S.view = 'login'; S.role = null; render(); toast(m); });
(async () => {
  const c = (location.hash.match(/^#accesso-([0-9a-f]{64})$/) || [])[1];
  // iPhone: l'icona in Home ha una memoria separata dal browser, quindi il link deve restare nell'indirizzo
  const ios = navigator.standalone !== undefined; if (ios) $('link[rel=manifest]')?.remove();
  if (c && !db.demo) { if (navigator.standalone !== false) history.replaceState(null, '', location.pathname); if (Store.ls.get('scheda-codice') !== c) await db.enter(c); }
  await start();
})().catch(e => { say(e); if (e.code === 'NOAUTH' || !db.hasCode?.()) { S.view = 'login'; render(); } else app.innerHTML = '<p class="boot">Non riesco a caricare i dati. Controlla la rete e riapri l\'app.</p>'; });
if ('serviceWorker' in navigator && !db.demo) navigator.serviceWorker.register('sw.js').catch(() => {});
}
