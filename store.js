// Accesso ai dati. Due versioni con le stesse funzioni: Demo (nel browser) e Drive (Google Sheet).
(() => {
const uid = SchedaImport.uid;
const ls = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch {} }
};
const logKey = l => [l.program_id, l.week, l.ex_id].join('|');
const sesKey = s => [s.program_id, s.week, s.day_id].join('|');

/* ---------- demo ---------- */
function demoData() {
  const G = { q: '🌀 SQUAT ', c: '🔴 CHEST ', d: '🟤 DORSO ', g: '🔵 GAMBE ', s: '🟡 SPALLE ', b: '🟣 BICIPITI ', t: '🟪 TRICIPITI ', st: '🟦 STACCHI ', a: '🟢 ABS ', p: '🧼 PLANK ' };
  const ex = (name, s12, s34, s5, s6, rir, rec, note = '', ss = false) => ({
    id: uid(), name, video: '', note, ss,
    w: [s12, s12, s34, s34, s5, s6].map((sets, i) => ({ sets, rir: i === 5 ? '4' : rir, rec: ss ? '' : rec, note: i === 5 ? 'Scarico' : i === 4 && s5 !== s34 ? 'Eccentrica 4 secondi' : '' }))
  });
  const days = () => [
    { id: uid(), name: 'Day 1', sub: 'Spinta e quadricipiti', note: '', ex: [
      ex(G.q + 'Squat con bilanciere', '3*8/10', '4*8/10', '4*8', '2*8', '2', '150', 'Discesa controllata, risalita esplosiva.'),
      ex(G.c + 'Spinte manubri panca inclinata', '3*8/10', '4*8/10', '4*8', '2*8', '2', '', 'Spalle depresse, petto in fuori.', true),
      ex(G.d + 'Rematore panca 45°', '3*10', '4*10', '4*10', '2*10', '2', '90', 'Petto in appoggio, tira di gomito.'),
      ex(G.g + 'Leg Extension', '3*12/15', '3*12/15', '3*12/15', '2*12', '1', '60'),
      ex(G.p + 'Plank', '3*30 secondi', '3*40 secondi', '3*45 secondi', '2*30 secondi', '', '60')] },
    { id: uid(), name: 'Day 2', sub: 'Catena posteriore e dorso', note: '', ex: [
      ex(G.st + 'Stacco rumeno bilanciere', '3*8', '4*8', '4*8', '2*8', '2', '120', 'Bilanciere a contatto con le cosce.'),
      ex(G.d + 'Lat Machine presa neutra', '3*10/12', '4*10/12', '4*10', '2*10', '2', '90'),
      ex(G.g + 'Leg Curl sdraiato', '3*12', '4*12', '4*10', '2*12', '1', '60'),
      ex(G.b + 'Hammer Curl alternato', '3*10', '3*10', '3*10', '2*10', '1', '', '', true),
      ex(G.t + 'Push Down con corda', '3*12', '3*12', '3*12', '2*12', '1', '60')] },
    { id: uid(), name: 'Day 3', sub: 'Glutei e spalle', note: 'Chiudi con 5 minuti di mobilità toracica.', ex: [
      ex(G.g + 'Hip Thrust', '4*8/10', '4*8/10', '4*8', '2*10', '2', '120', 'Fermo di 1 secondo in alto, mento allo sterno.'),
      ex(G.s + 'Military Press seduto', '3*8/10', '4*8/10', '4*8', '2*8', '2', '90', 'Schienale a 70/80°.'),
      ex(G.q + 'Affondi Bulgari con Manubri', '3*10', '3*10', '3*10', '2*8', '2', '', '', true),
      ex(G.s + 'Alzate laterali', '3*12/15', '4*12/15', '4*12', '2*12', '1', '60'),
      ex(G.a + 'Crunch ai cavi in ginocchio', '3*15', '3*15', '3*15', '2*15', '', '45')] }];
  const base = { 'Squat con bilanciere': 60, 'Spinte manubri panca inclinata': 16, 'Rematore panca 45°': 14, 'Leg Extension': 35, 'Stacco rumeno bilanciere': 55, 'Lat Machine presa neutra': 42.5, 'Leg Curl sdraiato': 27.5, 'Hammer Curl alternato': 9, 'Push Down con corda': 17.5, 'Hip Thrust': 80, 'Military Press seduto': 11, 'Affondi Bulgari con Manubri': 10, 'Alzate laterali': 6, 'Crunch ai cavi in ginocchio': 25 };
  const D = { athletes: [], programs: [], logs: {}, sessions: {}, lib: [] };
  const now = Date.now(), DAY = 864e5;
  const add = (name, blocks) => {
    const a = { id: uid(), name, access: true, created_at: new Date(now - 90 * DAY).toISOString() };
    D.athletes.push(a);
    blocks.forEach(([title, mult, doneW, doneD, startAgo], bi) => {
      const p = { id: uid(), athlete_id: a.id, title, type: 'Full Body Supersets', notes: 'Week 1-2 base, week 3-4 più volume, week 5 eccentrica lenta, week 6 scarico.', weeks: 6, active: bi === blocks.length - 1, sort: bi, data: { days: days() } };
      D.programs.push(p);
      for (let w = 1; w <= doneW; w++) p.data.days.forEach((d, di) => {
        if (w === doneW && di >= doneD) return;
        const at = new Date(now - (startAgo - (w - 1) * 7 - di * 2) * DAY).toISOString();
        const s = { program_id: p.id, athlete_id: a.id, week: w, day_id: d.id, done_at: at }; D.sessions[sesKey(s)] = s;
        d.ex.forEach(e => {
          const n = e.name.replace(SchedaImport.EMOJI, '').replace(/^[A-Z ]+ (?=[A-Z][a-z])/, ''), b = base[n]; if (!b) return;
          const step = b > 40 ? 2.5 : b > 20 ? 2.5 : 1, kg = Math.round((b * mult + (w === 6 ? -2 : Math.floor((w - 1) * .8)) * step) / step) * step;
          const m = e.w[w - 1].sets.match(/^(\d+)\*(\d+)/);
          const l = { program_id: p.id, athlete_id: a.id, week: w, day_id: d.id, ex_id: e.id, ex_name: n, note: '', updated_at: at, sets: Array.from({ length: +m[1] }, (_, i) => ({ kg, reps: +m[2] + (i ? 0 : 1), done: true })) };
          D.logs[logKey(l)] = l;
        });
      });
    });
  };
  add('Giulia (esempio)', [['Ottobre', 1, 6, 3, 66], ['Dicembre', 1.12, 3, 1, 17]]);
  add('Luca (esempio)', [['Novembre', 1.35, 4, 2, 25]]);
  D.lib = [...new Set(D.programs.flatMap(p => p.data.days.flatMap(d => d.ex.map(e => e.name))))].map(name => ({ name, video: '' }));
  return D;
}

function Demo() {
  const K = 'scheda-demo-1';
  let D = ls.get(K) || demoData();
  D.athletes.forEach(a => { a.access ??= !!a.user_id; if (a.access) a.code ??= 'demo'; }); // dati salvati dalla prima versione della demo
  const save = () => ls.set(K, D), copy = x => structuredClone(x);
  return {
    demo: true, pending: () => 0,
    async me() { return { role: 'trainer' }; },
    async athletes() { return copy(D.athletes); },
    async links() {},
    async collega(id) { throw new Error('Nella demo non si possono collegare Google Sheet.'); },
    async addAthlete(name) { const a = { id: uid(), name, access: true, code: 'demo', created_at: new Date().toISOString() }; D.athletes.push(a); save(); return copy(a); },
    async deleteAthlete(id) {
      D.athletes = D.athletes.filter(a => a.id !== id); D.programs = D.programs.filter(p => p.athlete_id !== id);
      for (const t of ['logs', 'sessions']) for (const k in D[t]) if (D[t][k].athlete_id === id) delete D[t][k];
      save();
    },
    async programs(aid) { return copy(D.programs.filter(p => !aid || p.athlete_id === aid)); },
    async saveProgram(p) {
      if (p.active) D.programs.forEach(q => { if (q.athlete_id === p.athlete_id) q.active = false; });
      const i = D.programs.findIndex(q => q.id === p.id); i < 0 ? D.programs.push(copy(p)) : D.programs[i] = copy(p); save();
    },
    async deleteProgram(id) { D.programs = D.programs.filter(p => p.id !== id); for (const t of ['logs', 'sessions']) for (const k in D[t]) if (D[t][k].program_id === id) delete D[t][k]; save(); },
    async logs(aid) { return copy(Object.values(D.logs).filter(l => l.athlete_id === aid)); },
    async sessions(aid) { return copy(Object.values(D.sessions).filter(s => !aid || s.athlete_id === aid)); },
    async putLog(l) { D.logs[logKey(l)] = copy(l); save(); },
    async putSession(s) { D.sessions[sesKey(s)] = copy(s); save(); },
    async delSession(s) { delete D.sessions[sesKey(s)]; save(); },
    async library() { return copy(D.lib); },
    async importa(programs, logs, lib) {
      for (const p of programs) await this.saveProgram(p);
      logs.forEach(l => D.logs[logKey(l)] = copy(l)); const m = new Map(D.lib.map(e => [e.name, e])); lib.forEach(e => m.set(e.name, e)); D.lib = [...m.values()]; save();
    },
    async invite(id) { Object.assign(D.athletes.find(a => a.id === id), { access: true, code: 'demo', revoked: false }); save(); },
    async revoke(id) { Object.assign(D.athletes.find(a => a.id === id), { access: false, code: '', revoked: true }); save(); },
    async restart() { ls.del(K); D = demoData(); save(); }
  };
}

/* ---------- Google Sheet tramite Apps Script ---------- */
function Drive(cfg) {
  const K = { code: 'scheda-codice', cache: 'scheda-copia', both: 'scheda-accessi', queue: id => 'scheda-coda-' + id };
  let code = ls.get(K.code), M = null, inflight = null, rev = 0, flushing = null, onFresh = () => {}, onMsg = () => {}, onOut = () => {};
  const err = (m, c) => Object.assign(new Error(m), { code: c });
  async function call(action, body = {}) {
    let r; const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 60000);
    // niente intestazioni particolari: Google rifiuterebbe la richiesta preliminare del browser
    try { r = await (await fetch(cfg.apiUrl, { method: 'POST', body: JSON.stringify({ ...body, action, code }), signal: ctl.signal })).text(); }
    catch { throw err('Rete assente o archivio non raggiungibile. Riprova tra poco.', 'NET'); } finally { clearTimeout(t); }
    try { r = JSON.parse(r); } catch { throw err('L\'archivio Google non risponde correttamente. Riprova tra poco.', 'NET'); }
    if (!r.ok) throw err(r.error, r.code);
    return r.data;
  }
  const isAth = () => M?.role === 'athlete', qKey = () => K.queue(M.athlete.id), queue = () => isAth() ? ls.get(qKey()) || {} : {};
  const keep = () => { if (M) ls.set(K.cache, { ...M, logs: M.role === 'athlete' ? M.logs : [] }); };
  const load = () => inflight ||= (async () => {
    try {
      for (let i = 0; ; i++) { // se nel frattempo si e' registrato qualcosa, la risposta e' gia' vecchia
        const at = rev, d = await call('load');
        if (at === rev || i > 3) { const changed = JSON.stringify(d) !== JSON.stringify(M && { ...M }); M = d; keep(); return changed; }
      }
    } finally { inflight = null; }
  })();
  // stesso telefono, due accessi: si ricorda l'ultimo codice da trainer e l'ultimo da allievo
  const both = () => ls.get(K.both) || {}, note = () => { if (M && code) ls.set(K.both, { ...both(), [M.role]: code }); }, drop = c => ls.set(K.both, Object.fromEntries(Object.entries(both()).filter(e => e[1] !== c)));
  const otherRole = () => M?.role === 'trainer' ? 'athlete' : 'trainer';
  function forget() { if (code) drop(code); ls.del(K.code); ls.del(K.cache); code = null; M = null; }
  async function refresh() { try { if (await load()) onFresh(); } catch (e) { if (e.code === 'NOAUTH') { forget(); onOut(e.message); } } }
  const swap = (list, row, key) => { const i = list.findIndex(x => key(x) === key(row)); i < 0 ? list.push(row) : list[i] = row; };

  // Ogni registrazione resta in coda sul telefono finche' Google non conferma.
  let memQ = false;
  function enqueue(op, table, key, row) {
    rev++; const list = M[table], kf = table === 'logs' ? logKey : sesKey;
    if (op === 'del') M[table] = list.filter(x => kf(x) !== key); else swap(list, structuredClone(row), kf);
    keep(); if (!isAth()) return Promise.reject(err('Solo l\'allievo può registrare gli allenamenti.', 'DENIED'));
    const q = queue(); q[table + '|' + key] = { op, table, row, key: table + '|' + key, t: uid() };
    if (!ls.set(qKey(), q)) { memQ = true; return call('sync', { ops: [q[table + '|' + key]] }).then(() => {}); }
    clearTimeout(enqueue.t); enqueue.t = setTimeout(flush, 1500); return Promise.resolve(); // raggruppa le serie ravvicinate
  }
  function flush() {
    return flushing ||= (async () => {
      await null; // senza questo, a coda vuota `flushing` resterebbe occupato per sempre
      try {
        while (isAth()) {
          const ops = Object.values(queue()).slice(0, 200); if (!ops.length) break;
          let bad; try { bad = (await call('sync', { ops })).rejected; } catch (e) { if (e.code === 'NOAUTH') { forget(); onOut(e.message); } break; }
          const q = queue(); ops.forEach(o => { if (q[o.key]?.t === o.t) delete q[o.key]; }); ls.set(qKey(), q); rev++;
          if (bad.length) onMsg('Una registrazione è stata rifiutata: la scheda è stata eliminata dal trainer.');
        }
      } finally { flushing = null; }
    })();
  }
  addEventListener('online', flush); addEventListener('visibilitychange', () => { if (isAth() && Object.keys(queue()).length) flush(); });
  setInterval(() => { if (isAth() && Object.keys(queue()).length) flush(); }, 20000);
  const overlay = (table, kf) => { const m = new Map(M[table].map(r => [kf(r), r])); for (const o of Object.values(queue())) if (o.table === table) o.op === 'del' ? m.delete(kf(o.row)) : m.set(kf(o.row), o.row); return structuredClone([...m.values()]); };
  const saved = p => { if (p.active) M.programs.forEach(q => { if (q.athlete_id === p.athlete_id) q.active = false; }); swap(M.programs, structuredClone(p), x => x.id); };
  return {
    demo: false, pending: () => Object.keys(queue()).length, hasCode: () => !!code,
    on(f, m, o) { onFresh = f; onMsg = m; onOut = o; },
    async enter(c) { // primo accesso con link o codice
      await inflight?.catch(() => {}); note(); const old = code, was = M; code = c;
      try { M = null; await load(); ls.set(K.code, c); note(); } catch (e) { code = old; M = was; if (e.code === 'NOAUTH') drop(c); throw e; }
    },
    async me() {
      if (!code) return null;
      if (!M) { M = ls.get(K.cache); if (M) refresh(); else try { await load(); } catch (e) { if (e.code === 'NOAUTH') { forget(); return null; } throw e; } }
      flush(); return { role: M.role, athlete: M.athlete };
    },
    async logout() { await flush(); if (this.pending()) throw err('Ci sono registrazioni non ancora inviate. Riconnettiti e riprova.'); if (isAth() && both().trainer) { const c = code; await this.enter(both().trainer); drop(c); return true; } if (!isAth()) await call('esci').catch(() => {}); forget(); },
    async logoutAll() { await call('esciTutti'); forget(); },
    async login(user, pass) { const c = (await call('login', { user, pass })).code; await this.enter(c); },
    other: () => both()[otherRole()] ? otherRole() : '',
    async swap() { await flush(); if (this.pending()) throw err('Ci sono serie non ancora inviate. Riconnettiti e riprova.'); await this.enter(both()[otherRole()]); },
    alerts: () => M?.avvisi || [],
    refresh: load,
    async athletes() { return structuredClone(M.athletes); },
    async programs(aid) { return structuredClone(M.programs.filter(p => !aid || p.athlete_id === aid)); },
    async sessions(aid) { return overlay('sessions', sesKey).filter(s => !aid || s.athlete_id === aid); },
    async logs(aid) { return isAth() ? overlay('logs', logKey) : call('logs', { athlete_id: aid }); },
    async addAthlete(name) { const a = await call('addAthlete', { name }); M.athletes.push(a); keep(); return a; },
    async deleteAthlete(id) { await call('deleteAthlete', { id }); M.athletes = M.athletes.filter(a => a.id !== id); for (const t of ['programs', 'sessions']) M[t] = M[t].filter(x => x.athlete_id !== id); keep(); },
    async invite(id) { const c = await call('invite', { id }); Object.assign(M.athletes.find(a => a.id === id), { access: true, revoked: false, code: c }); keep(); },
    async revoke(id) { await call('revoke', { id }); Object.assign(M.athletes.find(a => a.id === id), { access: false, revoked: true, code: '' }); keep(); },
    async links() { if (M.athletes.some(a => !a.access && !a.revoked)) { M.athletes = await call('links'); keep(); } },
    async clip(v) { return call('clip', { v }); },
    async collega(id, sheet) { const r = await call('collega', { id, sheet }); M.athletes.find(a => a.id === id).sheet = r.sheet; keep(); return r; },
    async cartella() { return call('cartella'); },
    async ignora(sheet, on) { return call('ignora', { sheet, on }); },
    async adotta(sheet) { const a = await call('adotta', { sheet }); swap(M.athletes, a, x => x.id); keep(); return a; },
    async foglio(id, gid) { return call('foglio', gid === undefined ? { id } : { id, gid }); },
    async riporta(id) { return call('riporta', { program_id: id }); },
    async saveProgram(p) { await call('saveProgram', { program: p }); saved(p); keep(); },
    async deleteProgram(id) { await call('deleteProgram', { id }); M.programs = M.programs.filter(p => p.id !== id); M.sessions = M.sessions.filter(s => s.program_id !== id); keep(); },
    async importa(programs, logs, lib) { const have = new Map((await this.library()).map(e => [e.name, e.video])); await call('importa', { programs, logs, lib: lib.filter(e => have.get(e.name) !== e.video) }); programs.forEach(saved); this._lib = null; keep(); },
    async library() { return this._lib ||= await call('library'); },
    putLog: l => enqueue('put', 'logs', logKey(l), l),
    putSession: s => enqueue('put', 'sessions', sesKey(s), s),
    delSession: s => enqueue('del', 'sessions', sesKey(s), s)
  };
}
globalThis.Store = { create: cfg => cfg.apiUrl ? Drive(cfg) : Demo(), logKey, sesKey, ls };
})();
