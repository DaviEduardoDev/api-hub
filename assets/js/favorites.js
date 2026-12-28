/** Favoritos, guardados apenas neste navegador (localStorage). */
import { icone } from './util.js';

const CHAVE = 'api-hub.favoritos';

function ler() {
  try { const v = JSON.parse(localStorage.getItem(CHAVE)); return Array.isArray(v) ? v.filter(x => typeof x === 'string') : []; } catch { return []; }
}
let lista = ler();

export const favoritos = () => [...lista];
export const ehFavorito = (doc, ep) => lista.includes(`${doc}/${ep}`);

function atualizarContador() {
  const c = document.getElementById('conta-favoritos');
  c.textContent = lista.length; c.hidden = !lista.length;
}

function alternar(ref) {
  lista = lista.includes(ref) ? lista.filter(x => x !== ref) : [...lista, ref];
  try { localStorage.setItem(CHAVE, JSON.stringify(lista)); } catch { /* navegação privada: vale só até fechar */ }
  atualizarContador();
  document.dispatchEvent(new CustomEvent('favoritos', { detail: ref }));
}

const rotulo = sim => sim ? 'Remover dos favoritos' : 'Adicionar aos favoritos';
export function botaoFavorito(doc, ep, { texto = false } = {}) {
  const sim = ehFavorito(doc, ep);
  return `<button type="button" class="favorito${texto ? ' com-texto' : ''}" data-favorito="${doc}/${ep}" aria-pressed="${sim}" aria-label="${rotulo(sim)}" title="${rotulo(sim)}">${icone('star')}${texto ? '<span>Favorito</span>' : ''}</button>`;
}

document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-favorito]'); if (!b) return;
  ev.preventDefault();
  const ref = b.dataset.favorito; alternar(ref);
  for (const x of document.querySelectorAll('[data-favorito]')) if (x.dataset.favorito === ref) {
    const sim = lista.includes(ref);
    x.setAttribute('aria-pressed', sim); x.setAttribute('aria-label', rotulo(sim)); x.title = rotulo(sim);
  }
});
// Mantém abas diferentes sincronizadas.
addEventListener('storage', ev => { if (ev.key === CHAVE) { lista = ler(); atualizarContador(); document.dispatchEvent(new CustomEvent('favoritos')); } });
atualizarContador();
