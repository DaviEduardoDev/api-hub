/** Funções pequenas usadas por todas as telas. */

export const NAO_INFORMADO = 'Não informado na documentação.';

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const icone = nome => `<svg class="ic" aria-hidden="true"><use href="assets/icons/sprite.svg#${nome}"></use></svg>`;

export const semAcento = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export const textoDe = html => String(html ?? '').replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

export const plural = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;

/** Datas do tipo AAAA-MM-DD, sem conversão de fuso. */
export const data = iso => iso ? iso.split('-').reverse().join('/') : null;

export const vazio = (texto = NAO_INFORMADO) => `<p class="vazio">${texto}</p>`;

export const metodo = m => `<span class="metodo m-${esc(m.toLowerCase())}">${m === 'DELETE' ? 'DEL' : esc(m)}</span>`;

/** Só permite HTML simples vindo dos arquivos de dados. */
const PERMITIDAS = new Set(['P', 'STRONG', 'B', 'EM', 'I', 'CODE', 'UL', 'OL', 'LI', 'BR', 'A']);
export function htmlSeguro(html) {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const el of [...doc.body.querySelectorAll('*')]) {
    if (!PERMITIDAS.has(el.tagName)) { el.replaceWith(...(/^(SCRIPT|STYLE)$/.test(el.tagName) ? [] : el.childNodes)); continue; }
    const href = el.tagName === 'A' ? el.getAttribute('href') : null;
    for (const a of [...el.attributes]) el.removeAttribute(a.name);
    if (href && /^https?:\/\//.test(href)) { el.href = href; el.target = '_blank'; el.rel = 'noopener noreferrer'; }
  }
  return doc.body.innerHTML;
}

export const urlDoc = doc => `#/doc/${doc}`;
export const urlEndpoint = (doc, ep, secao) => `#/doc/${doc}/${ep}${secao ? `/${secao}` : ''}`;
export const urlModulo = (doc, modulo) => `#/doc/${doc}/m/${modulo}`;

/* Cópia: o HTML leva só um número; ligarCopias() associa cada botão ao seu
   texto assim que a página é inserida e esvazia o registro. */
let registro = [];
const textos = new WeakMap();
export function ligarCopias(raiz) {
  for (const b of raiz.querySelectorAll('[data-copia]')) textos.set(b, registro[+b.dataset.copia]);
  registro = [];
}
export function botaoCopiar(texto, rotulo, { soIcone = false } = {}) {
  const n = registro.push(texto) - 1;
  return `<button type="button" class="copiar${soIcone ? ' so-icone' : ''}" data-copia="${n}" ${soIcone ? `aria-label="${esc(rotulo)}" title="${esc(rotulo)}"` : ''}>${icone('copy')}${soIcone ? '' : `<span>${esc(rotulo)}</span>`}</button>`;
}

export async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); return true; } catch {
    const t = Object.assign(document.createElement('textarea'), { value: texto });
    t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select();
    const ok = document.execCommand('copy'); t.remove(); return ok;
  }
}

let relogio;
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-copia]'); if (!b) return;
  ev.preventDefault(); ev.stopPropagation();
  const ok = await copiar(textos.get(b) ?? '');
  const uso = b.querySelector('use'), aviso = document.getElementById('aviso-copia');
  if (ok) { uso?.setAttribute('href', 'assets/icons/sprite.svg#check'); b.classList.add('copiado'); }
  setTimeout(() => { uso?.setAttribute('href', 'assets/icons/sprite.svg#copy'); b.classList.remove('copiado'); }, 1600);
  aviso.textContent = ok ? 'Copiado' : 'O navegador bloqueou a cópia. Selecione o texto e use Ctrl+C.';
  aviso.classList.add('visivel'); clearTimeout(relogio);
  relogio = setTimeout(() => aviso.classList.remove('visivel'), ok ? 1400 : 4000);
});
