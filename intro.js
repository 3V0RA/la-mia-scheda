// Intro: il disco rotola dentro, si ferma e compare il nome. Una volta al giorno, un tocco la salta. Sotto, l'app intanto carica.
const DISCO = (() => {
  const P = (r, a) => [r * Math.cos(a * Math.PI / 180), r * Math.sin(a * Math.PI / 180)].map(x => x.toFixed(2)).join(' ');
  const slot = a => `<path d="M${P(112, a - 33)}A112 112 0 0 1 ${P(112, a + 33)}"/>`;
  return `<g fill="#ffb52e"><circle r="196"/></g><g fill="none" stroke="#00606f"><circle r="172" stroke-width="7"/><g stroke-width="44" stroke-linecap="round">${[-90, 30, 150].map(slot).join('')}</g></g><circle r="34" fill="#00606f"/>`;
})();
(() => {
  const K = 'scheda-intro', d = new Date(), oggi = [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-');
  let gia; try { gia = localStorage.getItem(K) === oggi; localStorage.setItem(K, oggi); } catch { gia = true; }
  if (gia || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const el = document.createElement('div'); el.id = 'intro'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<svg viewBox="-200 -200 400 400">${DISCO}</svg><b></b>`; el.querySelector('b').textContent = window.CONFIG?.nome || 'La mia scheda';
  const via = () => el.remove(); el.onclick = via; el.onanimationend = e => { if (e.target === el) via(); }; setTimeout(via, 3000);
  document.body.append(el);
})();
