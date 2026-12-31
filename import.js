// Legge gli Excel della "Scheda Maschera" e li trasforma in schede dell'app.
// Funziona per righe: nome esercizio, poi 6 righe settimana. Nessun dato viene dedotto in silenzio:
// ogni interpretazione dubbia finisce in `warnings`.
(() => {
const EMOJI = /^[^\p{L}\p{N}]+/u;
const clean = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const GROUP = /^(FULL BODY|SQUAT|AFFONDI|CHEST|PUSH UP|GAMBE|SHRUGS|SPALLE|ABS|BICIPITI|DORSO|STACCHI|TRICIPITI|PLANK)\s+(?=\S)/;
const short0 = s => { const t = clean(s).replace(EMOJI, ''); return t === clean(s) ? t : t.replace(GROUP, ''); };
const norm = s => clean(s).replace(EMOJI, '').toLowerCase();
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id' + Math.random().toString(36).slice(2) + Date.now().toString(36));
const isWeek = s => /^week\s*\d+\s*$/i.test(s);
const isNote = s => /^note\s*:?/i.test(s);
const num = s => { const v = String(s).trim().replace(',', '.'); return /^\d+(\.\d+)?$/.test(v) ? +v : null; };

function parseWorkbook(buf, fileName) {
  const wb = XLSX.read(buf, { type: 'array', cellNF: true, cellFormula: false });
  const lib = [], videos = new Map();
  const db = wb.Sheets['Database_Link'];
  if (db) {
    for (const r of XLSX.utils.sheet_to_json(db, { header: 1, defval: '' }).slice(1)) {
      const name = clean(r[0]); if (!name) continue;
      const video = [r[3], r[1], r[2]].map(clean).find(u => /^https:\/\//.test(u)) || '';
      if (!videos.has(norm(name))) { videos.set(norm(name), video); lib.push({ name, video }); }
    }
  }
  const sheets = [];
  wb.SheetNames.forEach((title, i) => {
    if (/^(Foglio 3|Database_Link)$/.test(title) || wb.Workbook?.Sheets?.[i]?.Hidden) return;
    const s = parseSheet(wb.Sheets[title], clean(title), videos);
    if (s) sheets.push(s);
  });
  return { sheets, lib, fileName };
}

// Alcuni file hanno la barra nel nome della GIF e non in quello dell'MP4 ("Gatto/Botte", "Gatto Botte"): stesso esercizio
const isMp4 = u => /\/preview/.test(u || ''), flat = s => norm(s).replace(/[^\p{L}\p{N}]/gu, '');
function videoOf(videos, name) {
  const v = videos.get(norm(name)) || ''; if (isMp4(v)) return v;
  for (const [k, u] of videos) if (isMp4(u) && flat(k) === flat(name)) return u;
  return v;
}
function parseSheet(ws, title, videos) {
  if (!ws['!ref']) return null;
  const rows = XLSX.utils.decode_range(ws['!ref']).e.r + 1, warnings = [];
  const merged = new Map();
  for (const m of ws['!merges'] || []) for (let r = m.s.r; r <= m.e.r; r++) for (let c = m.s.c; c <= m.e.c; c++)
    if (r !== m.s.r || c !== m.s.c) merged.set(r + ',' + c, [m.s.r, m.s.c]);
  const cell = (r, c) => ws[XLSX.utils.encode_cell({ r, c })];
  // valore testuale; `span` = segue le celle unite in verticale
  const get = (r, c, where, span) => {
    let x = cell(r, c);
    if (span && (!x || x.v === undefined)) { const m = merged.get(r + ',' + c); if (m && m[1] === c) x = cell(...m); }
    if (!x || x.v === undefined || x.v === null || x.t === 'e') return '';
    if (x.dm) { if (where) warnings.push(`${where}: Google Sheets aveva convertito il valore in una data, letto come "${x.v}"`); return x.v; }
    if (x.t === 'n' && x.z && XLSX.SSF.is_date(x.z)) {
      const d = XLSX.SSF.parse_date_code(x.v), t = d.d + '-' + d.m;
      if (where) warnings.push(`${where}: Excel aveva convertito il valore in una data, letto come "${t}"`);
      return t;
    }
    return x.t === 'n' ? String(Math.round(x.v * 1000) / 1000) : clean(x.v);
  };
  const A = r => r < rows ? get(r, 0) : '';
  const exAt = r => {
    const a = A(r);
    if (!a || isWeek(a) || isNote(a) || /^(day|giorno)\b/i.test(a) || /^(esercizio|nome|tipo di allenamento)$/i.test(a)) return 0;
    if (isWeek(A(r + 1))) return 1;
    return !A(r + 1) && isWeek(A(r + 2)) ? 2 : 0;
  };
  const p = { title, type: '', notes: '', weeks: 6, days: [] }, logs = [], extra = [];
  let athlete = '', day = null, map = null;
  const oldStyle = !/^nome$/i.test(A(0));
  if (oldStyle) { athlete = A(0); p.type = A(1); }
  else { athlete = get(0, 1); p.type = get(1, 1); p.notes = String(cell(2, 1)?.v ?? '').trim(); }

  for (let r = oldStyle ? 2 : 3; r < rows; r++) {
    const a = A(r); if (!a || isWeek(a)) continue;
    if (/^esercizio$/i.test(a)) { map = [1, 2, 3].find(c => /^serie/i.test(get(r, c))) || null; continue; }
    const off = exAt(r);
    if (off) {
      if (!day) p.days.push(day = { id: uid(), name: 'Day 1', sub: '', note: '', ex: [] });
      const ex = readExercise(r, off); day.ex.push(ex);
      r += off + 5; // le 6 righe settimana, poi si riparte
      while (r > 0 && r < rows && exAt(r)) r--; // blocchi piu' corti di 6 righe
      continue;
    }
    if (isNote(a)) {
      const t = [1, 2, 3, 4, 5].map(c => get(r, c)).filter(Boolean).join(' '), own = a.replace(/^note\s*:?/i, '').trim();
      if (day && (t || own)) day.note = [day.note, own, t].filter(Boolean).join(' ');
      continue;
    }
    if (/^(day|giorno)\b/i.test(a) || exAt(r + 1) || (/^esercizio$/i.test(A(r + 1)) && exAt(r + 2))) {
      const sub = [3, 4, 5].map(c => get(r, c)).filter(t => t && !/^durata/i.test(t) && !/week\s*\/\s*day/i.test(t)).join(' ');
      p.days.push(day = { id: uid(), name: a.replace(/\p{Extended_Pictographic}\uFE0F?/gu, '').trim(), sub, note: '', ex: [] });
      continue;
    }
    if (!oldStyle) extra.push([a, get(r, 1)].filter(Boolean).join(' ')); // nei fogli vecchi sono nomi di esercizi senza settimane
  }

  function readExercise(r, off) {
    const name = A(r), short = short0(name);
    let cS = 2, cR = -1, cT = 3, head = false;
    for (let c = 1; c < 7; c++) {
      const h = get(r, c).toLowerCase();
      if (h.startsWith('serie')) { cS = c; head = true; } else if (h === 'rir') cR = c; else if (h === 'rec') cT = c;
    }
    if (head && cT === 3 && cR === 3) cT = 4; // intestazione "Rec" dimenticata: sta dopo il RIR
    const own = head; // intestazione sulla riga dell'esercizio; nei fogli vecchi e' solo sopra il primo
    if (!head && map) { cS = map; cT = map + 1; head = true; }
    let note = ''; for (let c = cT + 1; c < 12 && !note; c++) { note = String(cell(r, c)?.v ?? '').trim(); if (/^(kg|legame)$/i.test(note) || num(note) !== null) note = ''; }
    const src = own ? r + 1 : r, hasDefault = !own || off === 2;
    let sets = hasDefault ? get(src, cS, short) : '', rir = hasDefault && cR > 0 ? get(src, cR, short + ' (RIR)') : '', rec = hasDefault ? get(src, cT) : '';
    if (/^@/.test(sets)) { note = [sets, note].filter(Boolean).join(' · '); sets = ''; }
    // colonna "Legame": superset o jump set con l'esercizio successivo. Se c'e', vale piu' di "SS" scritto nel recupero
    let link = ''; for (let c = cT + 1; c < 13; c++) if (/^legame$/i.test(get(r, c))) { link = get(r + 1, c); break; }
    const jump = /jump/i.test(link), sup = !jump && /super|^ss\b/i.test(link);
    const id = uid(), w = [], baseRec = rec;
    let n = 0; const first = r + off;
    while (n < 6 && first + n < rows && !(n && exAt(first + n))) n++;
    for (let i = 0; i < 6; i++) {
      const q = first + i; let kg = [], wn = '', raw = '';
      if (i < n) {
        if (head) {
          const st = get(q, cS, `${short} W${i + 1}`, true);
          // nei fogli vecchi la stessa colonna puo' contenere i carichi della settimana
          if (st && !own && !/[x*]/i.test(st) && /^\d+([.,]\d+)?\s*(kg\b.*|[,;/-]?\s*[\d.,;/\s-]*)$/i.test(st)) kg.push(...st.replace(/kg/gi, ' ').split(/[,;/\s-]+/).map(num).filter(v => v !== null));
          else sets = st || sets;
          if (cR > 0) rir = get(q, cR, `${short} W${i + 1} (RIR)`, true) || rir;
          const b = get(q, 1, '', true); if (b && !/guarda esecuzione|link mancante|\.(gif|mp4)$/i.test(b) && cS !== 1) wn = b;
          const t = get(q, cT, '', true);
          // carichi scritti nella colonna del recupero (nessun recupero e' sotto i 30 secondi, ma 2 e 3 accanto a un recupero in minuti sono minuti)
          if (t) { const v = num(t); const min = x => x !== null && x > 0 && x <= 5; if ((v !== null && v > 0 && v < 30 && baseRec && !(min(v) && min(num(baseRec)))) || /^\d+([.,]\d+)?\s*[+*x×]\s*\d/i.test(t)) raw = t; else if (/^[a-zà-ù]{4,}/i.test(t) && !/^(super|second|minut)/i.test(t)) wn = [wn, t].filter(Boolean).join(' · '); else rec = t; } // parole nella colonna del recupero: sono un'indicazione della settimana
        }
        for (let c = head ? cT + 1 : 2; c < 12; c++) {
          let t = get(q, c); if (!t || /^kg$/i.test(t)) continue;
          const pres = t.match(/^\d+\s*[x*]\s*\d.*/i);
          if (pres && !/kg/i.test(t)) { sets = t; continue; } // prescrizione, non carico
          t = t.replace(/\s*kg\b\.?/gi, '').trim();
          const parts = t.split(/[,;/-]\s*|\s+/).map(num);
          if (num(t) !== null) kg.push(num(t));
          else if (parts.length > 1 && parts.every(v => v !== null)) kg.push(...parts);
          else if (/^\d/.test(t) && !/serie|cluster|rip|rep|sec|eccentr|ferm|tempo|week|settiman/i.test(t)) raw = raw ? raw + ' ' + t : t;
          else wn = [wn, t].filter(Boolean).join(' · ');
        }
        if (raw) {
          if (num(raw) !== null) kg.push(num(raw));
          warnings.push(`${short} W${i + 1}: "${raw}" nella colonna sbagliata o in formato libero, letto come carico`);
        }
      }
      w.push({ sets, rir, rec: /^(ss|0)$/i.test(rec) ? '' : rec, note: wn });
      if (kg.length || raw) logs.push({ week: i + 1, day_id: day.id, ex_id: id, ex_name: short, sets: kg.map(k => ({ kg: k, reps: null, done: true })), note: num(raw) === null ? raw : '' });
    }
    if (w.some(x => !x.sets)) warnings.push(`${short}: serie/ripetizioni mancanti`);
    return { id, name, video: videoOf(videos, name), note, ...(jump && { jump }), ss: jump || sup || /^(ss|0)$/i.test(baseRec || rec) || (!baseRec && !w[0].rec && /^(ss|0)$/i.test(get(first, cT))), w };
  }

  p.days = p.days.filter(d => d.ex.length);
  if (!p.days.length) return null;
  if (!logs.length && p.days.every(d => d.ex.every(e => e.w.every(x => !x.sets)))) return null; // modello vuoto, non una scheda
  if (extra.length) p.notes = [p.notes, ...extra].filter(Boolean).join('\n');
  // un SS sull'ultimo esercizio del giorno non ha un compagno
  for (const d of p.days) d.ex.forEach((e, i) => { const n = d.ex[i + 1]; if (e.jump && n && !(e.w.some(x => x.rec) && n.w.some(x => x.rec))) warnings.push(`${short0(e.name)} e ${short0(n.name)}: nel jump set manca un recupero`); });
  for (const d of p.days) { const l = d.ex[d.ex.length - 1]; if (l.ss) { l.ss = false; delete l.jump; warnings.push(`${short0(l.name)}: superset o jump set senza esercizio successivo in ${d.name}`); } }
  return { ...p, athlete, logs, warnings };
}
// Griglia letta da Google Sheets: stessa interpretazione degli Excel
function parseGrid(g, lib) {
  const ws = {}, videos = new Map(); let mc = 0;
  g.rows.forEach((row, r) => row.forEach((v, c) => { if (v === '' || v === null) return; mc = Math.max(mc, c); ws[XLSX.utils.encode_cell({ r, c })] = v.d ? { t: 's', v: v.d, dm: true } : { t: typeof v === 'number' ? 'n' : 's', v: typeof v === 'boolean' ? String(v) : v }; }));
  if (!g.rows.length) return null;
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: g.rows.length - 1, c: mc } }); ws['!merges'] = g.merges.map(m => ({ s: { r: m[0], c: m[1] }, e: { r: m[2], c: m[3] } }));
  [...lib, ...g.lib].forEach(e => { if (e.video || !videos.has(norm(e.name))) videos.set(norm(e.name), e.video); });
  const s = parseSheet(ws, clean(g.title), videos); if (!s) return s;
  // nel foglio di lavoro i kg accanto alle settimane sono il carico da fare: diventano la proposta dell'app, non un allenamento fatto
  const by = new Map(s.days.flatMap(d => d.ex.map(e => [e.id, e])));
  for (const l of s.logs) { const w = by.get(l.ex_id).w[l.week - 1], k = l.sets.map(x => x.kg); if (k.length) w.kg = (k.every(x => x === k[0]) ? [k[0]] : k).map(x => String(x).replace('.', ',')).join(' '); else if (l.note) w.note = [w.note, l.note].filter(Boolean).join(' '); }
  s.logs = []; return s;
}
// Aggiorna una scheda esistente conservando gli identificativi, quindi anche i carichi registrati
function mergeIds(old, s) {
  const free = new Map(old.data.days.flatMap(d => d.ex.map(e => [e.id, { e, d }]))), days = new Set(), nm = e => norm(short0(e.name)), diff = { added: [], removed: [], changed: [] };
  const val = e => JSON.stringify([e.w, e.ss, e.note, !!e.jump]);
  s.days.forEach((d, i) => { const o = old.data.days.find(x => !days.has(x.id) && norm(x.name) === norm(d.name)) || (old.data.days[i] && !days.has(old.data.days[i].id) && old.data.days[i]); if (o) { d.id = o.id; days.add(o.id); } });
  const take = (e, f) => { for (const [id, x] of free) if (nm(x.e) === nm(e) && f(x)) { free.delete(id); e.id = id; e._k = 1; if (val(x.e) !== val(e)) diff.changed.push(short0(e.name)); return; } };
  s.days.forEach(d => d.ex.forEach(e => take(e, x => x.d.id === d.id))); s.days.forEach(d => d.ex.forEach(e => { if (!e._k) take(e, () => true); }));
  s.days.forEach(d => d.ex.forEach(e => { if (!e._k) diff.added.push(short0(e.name)); delete e._k; })); free.forEach(x => diff.removed.push(short0(x.e.name)));
  return diff;
}
globalThis.SchedaImport = { parseGrid, mergeIds, parseWorkbook, clean, uid, EMOJI, short: short0 };
})();
