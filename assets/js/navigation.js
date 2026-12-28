/** Menu lateral: Sistema → Documentação → Módulo → Endpoint. */
import { esc, icone, metodo, urlDoc, urlEndpoint, urlModulo } from './util.js';
import { catalogo, doc, ficha, carregarDoc, totalDoc, nomeCurto } from './data.js';

const raiz = document.getElementById('arvore'), lateral = document.getElementById('lateral');
const veu = document.getElementById('veu'), botaoMenu = document.getElementById('abrir-menu');
const abertos = new Set();
const automaticos = new Set();   // ramos abertos pela navegação, não pela pessoa
let atual = {};

const no = ({ chave, href, rotulo, conta, nivel, ativo, filhos }) => {
  const aberto = abertos.has(chave), id = `ramo-${chave.replace(/[^\w-]/g, '-')}`;
  return `<li class="n${nivel}"><div class="ramo${ativo ? ' ativo' : ''}">
    <button type="button" class="seta" data-ramo="${esc(chave)}" aria-expanded="${aberto}" aria-controls="${id}" aria-label="${aberto ? 'Recolher' : 'Expandir'} ${esc(rotulo)}">${icone('chevron-right')}</button>
    <a href="${href}"${ativo ? ' aria-current="page"' : ''}>${esc(rotulo)}</a>${conta != null ? `<span class="qtd">${conta}</span>` : ''}</div>
    <ul id="${id}"${aberto ? '' : ' hidden'}>${aberto ? filhos() : ''}</ul></li>`;
};

function modulos(id) {
  const d = doc(id); if (!d) return '<li class="ramo-info">Carregando…</li>';
  return d.modulos.map(m => no({
    chave: `m:${id}/${m.id}`, nivel: 3, rotulo: m.nome, conta: m.endpoints.length, href: urlModulo(id, m.id), ativo: atual.doc === id && atual.modulo === m.id && !atual.ep,
    filhos: () => m.endpoints.map(e => { const a = atual.doc === id && atual.ep === e.id; return `<li class="n4"><a href="${urlEndpoint(id, e.id)}"${a ? ' class="ativo" aria-current="page"' : ''}>${metodo(e.metodo)}<span>${esc(e.nome)}</span></a></li>`; }).join(''),
  })).join('');
}

function desenhar() {
  const topo = lateral.scrollTop;
  raiz.innerHTML = `<p class="lateral-titulo">Sistemas</p><ul class="arvore">${catalogo.sistemas.map(s => no({
    chave: `s:${s.id}`, nivel: 1, rotulo: s.nome, href: `#/sistema/${s.id}`, ativo: atual.sistema === s.id && !atual.doc,
    filhos: () => s.documentacoes.length ? s.documentacoes.map(d => no({
      chave: `d:${d.id}`, nivel: 2, rotulo: nomeCurto(d), conta: totalDoc(d.id), href: urlDoc(d.id), ativo: atual.doc === d.id && !atual.ep && !atual.modulo, filhos: () => modulos(d.id),
    })).join('') : '<li class="ramo-info">Nenhuma documentação cadastrada.</li>',
  })).join('')}</ul>`;
  lateral.scrollTop = topo;
}

raiz.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-ramo]'); if (!b) return;
  const k = b.dataset.ramo;
  abertos.has(k) ? abertos.delete(k) : abertos.add(k);
  automaticos.delete(k);
  desenhar();
  raiz.querySelector(`[data-ramo="${CSS.escape(k)}"]`)?.focus();
  if (k.startsWith('d:') && abertos.has(k) && !doc(k.slice(2))) { await carregarDoc(k.slice(2)).catch(() => {}); desenhar(); }
});

/** Marca a posição atual, abre os níveis até ela e fecha os que a navegação abriu antes. */
export function posicionar(rota) {
  const mudou = JSON.stringify(rota) !== JSON.stringify(atual);
  atual = rota;
  if (rota.doc) atual.sistema = ficha(rota.doc)?.sistema.id;
  const caminho = [atual.sistema && `s:${atual.sistema}`, rota.doc && `d:${rota.doc}`, rota.modulo && `m:${rota.doc}/${rota.modulo}`].filter(Boolean);
  for (const k of [...automaticos]) if (!caminho.includes(k)) { automaticos.delete(k); abertos.delete(k); }
  for (const k of caminho) if (!abertos.has(k)) { abertos.add(k); automaticos.add(k); }
  desenhar();
  if (mudou) {
    const a = raiz.querySelector('.ativo'); if (!a) return;
    const r = a.getBoundingClientRect(), l = lateral.getBoundingClientRect();
    if (r.top < l.top + 40 || r.bottom > l.bottom - 40) lateral.scrollTop += r.top - l.top - l.height / 3;
  }
}

/** Todos os sistemas começam abertos; documentações e módulos, fechados. */
export function iniciarNavegacao() {
  for (const s of catalogo.sistemas) abertos.add(`s:${s.id}`);
  desenhar();
}

export function fecharMenu() { definirMenu(false); }
function definirMenu(aberto) {
  lateral.classList.toggle('aberta', aberto); veu.hidden = !aberto;
  document.body.classList.toggle('menu-aberto', aberto);
  botaoMenu.setAttribute('aria-expanded', aberto); botaoMenu.setAttribute('aria-label', aberto ? 'Fechar menu' : 'Abrir menu');
}
botaoMenu.addEventListener('click', () => definirMenu(!lateral.classList.contains('aberta')));
veu.addEventListener('click', fecharMenu);
document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && lateral.classList.contains('aberta')) { fecharMenu(); botaoMenu.focus(); } });
