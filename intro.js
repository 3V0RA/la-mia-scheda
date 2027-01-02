// Intro: il marchio si scopre lungo un taglio diagonale, poi compare il nome. Una volta al giorno, un tocco la salta. Sotto, l'app intanto carica.
(() => {
  const K = 'scheda-intro', d = new Date(), oggi = [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-');
  let gia; try { gia = localStorage.getItem(K) === oggi; localStorage.setItem(K, oggi); } catch { gia = true; }
  if (gia || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const el = document.createElement('div'); el.id = 'intro'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<div class="mk"><img src="as.png" alt=""><i></i></div><b></b><span>Gym workout planner</span>'; el.querySelector('b').textContent = window.CONFIG?.nome || 'AS Performance';
  const via = () => el.remove(); el.onclick = via; el.onanimationend = e => { if (e.target === el) via(); }; setTimeout(via, 3000);
  document.body.append(el);
})();
