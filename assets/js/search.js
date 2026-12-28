/** Pesquisa global (cabeçalho e página de resultados) e filtro por documentação. */
import { esc, icone, metodo, semAcento, textoDe, urlDoc, urlEndpoint, plural } from './util.js';
import { catalogo, fichas, doc, carregarTodas, nomeCurto } from './data.js';

const METODOS = new Set(['get', 'post', 'put', 'patch', 'delete']);
const IGNORAR = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'o', 'a', 'por', 'para']);
let indice = null;

export const caminhoDe = (e, d) => {
  const u = e.url || '';
  return d.urlBase && u.startsWith(d.urlBase) ? u.slice(d.urlBase.length) || '/' : u;
};

/** Texto de pesquisa de um endpoint, separado por importância. */
export function camposDe(e, d) {
  const params = [...(e.parametros || []), ...(e.headers || [])].map(p => p.nome);
  return {
    metodo: e.metodo.toLowerCase(), params,
    pesos: [[semAcento(e.nome), 10], [semAcento(e.url), 7], [semAcento(params.join(' ')), 4], [semAcento(textoDe(e.descricao)), 2]],
  };
}

export const termos = q => { const t = semAcento(q).split(/\s+/).filter(Boolean); const u = t.filter(x => !IGNORAR.has(x)); return u.length ? u : t; };

/** Pontua; devolve 0 se algum termo não aparecer em campo nenhum. */
export function pontuar(campos, ts) {
  let total = 0;
  for (const t of ts) {
    let melhor = METODOS.has(t) && campos.metodo === t ? 12 : 0;
    if (METODOS.has(t) && !melhor) return 0;
    for (const [texto, peso] of campos.pesos) {
      const i = texto.indexOf(t); if (i < 0) continue;
      const inicio = i === 0 || /[^a-z0-9]/.test(texto[i - 1]);
      melhor = Math.max(melhor, peso * (inicio ? 1.6 : 1));
    }
    if (!melhor) return 0;
    total += melhor;
  }
  return total;
}

async function montarIndice() {
  if (indice) return indice;
  const cargas = await carregarTodas();
  const lista = [];
  for (const s of catalogo.sistemas) lista.push({ tipo: 'sistema', titulo: s.nome, origem: plural(s.documentacoes.length, 'documentação', 'documentações'), href: `#/sistema/${s.id}`, campos: { pesos: [[semAcento(s.nome), 14]] } });
  for (const f of fichas()) {
    lista.push({ tipo: 'doc', titulo: f.nome, origem: f.sistema.nome, href: urlDoc(f.id), campos: { pesos: [[semAcento(`${f.sistema.nome} ${f.nome}`), 13]] } });
    const d = doc(f.id); if (!d) continue;
    for (const e of d.porId.values()) {
      const campos = camposDe(e, d);
      campos.pesos.push([semAcento(e.modulo.nome), 5], [semAcento(`${f.sistema.nome} ${f.nome}`), 3]);
      lista.push({ tipo: 'endpoint', titulo: e.nome, metodo: e.metodo, caminho: caminhoDe(e, d), origem: `${f.sistema.nome} › ${nomeCurto(f)} › ${e.modulo.nome}`, doc: f, href: urlEndpoint(f.id, e.id), campos });
    }
  }
  if (cargas.every(c => c.status === 'fulfilled')) indice = lista; // se algo falhou, tenta de novo na próxima
  return lista;
}

export async function pesquisar(q) {
  const ts = termos(q); if (!ts.length) return [];
  return (await montarIndice()).map(x => ({ ...x, pontos: pontuar(x.campos, ts) })).filter(x => x.pontos)
    .sort((a, b) => b.pontos - a.pontos || a.titulo.localeCompare(b.titulo, 'pt-BR'));
}

/** Realça os termos sem perder acentos do texto original. */
export function realcar(texto, ts) {
  const base = [...texto].map(semAcento), plano = base.join('');
  const marcas = new Array(plano.length).fill(false);
  for (const t of ts) for (let i = plano.indexOf(t); i >= 0; i = plano.indexOf(t, i + t.length)) marcas.fill(true, i, i + t.length);
  let html = '', aberto = false, p = 0;
  [...texto].forEach((c, i) => {
    const m = base[i].length ? marcas[p] : aberto; p += base[i].length;
    if (m !== aberto) { html += m ? '<mark>' : '</mark>'; aberto = m; }
    html += esc(c);
  });
  return html + (aberto ? '</mark>' : '');
}

function linha(x, ts, i) {
  const achados = x.tipo === 'endpoint' ? x.campos.params.filter(p => ts.some(t => !METODOS.has(t) && semAcento(p).includes(t))) : [];
  const foraDoTitulo = achados.length && !ts.every(t => semAcento(x.titulo + x.caminho).includes(t));
  return `<a class="achado" role="option" id="achado-${i}" aria-selected="false" href="${esc(x.href)}">
    ${x.tipo === 'endpoint' ? metodo(x.metodo) : `<span class="metodo m-doc">${icone(x.tipo === 'doc' ? 'file-text' : 'layers')}</span>`}
    <span class="achado-texto"><strong>${realcar(x.titulo, ts)}</strong>
      ${x.caminho ? `<code>${realcar(x.caminho, ts)}</code>` : ''}
      <small>${realcar(x.origem, ts)}${foraDoTitulo ? ` · parâmetro ${[...new Set(achados)].slice(0, 3).map(p => `<b>${realcar(p, ts)}</b>`).join(', ')}` : ''}</small></span></a>`;
}

/* ------------------------------------------------------ Campo do cabeçalho */

export function iniciarBusca() {
  const caixa = document.getElementById('busca-global'), campo = document.getElementById('campo-busca'), lista = document.getElementById('lista-busca');
  let ativo = -1, vez = 0;
  const fechar = () => { vez++; lista.hidden = true; campo.setAttribute('aria-expanded', 'false'); campo.removeAttribute('aria-activedescendant'); ativo = -1; };
  const marcar = n => {
    const ops = [...lista.querySelectorAll('[role=option]')]; if (!ops.length) return;
    ops[ativo]?.setAttribute('aria-selected', 'false');
    ativo = (n + ops.length) % ops.length;
    ops[ativo].setAttribute('aria-selected', 'true'); ops[ativo].scrollIntoView({ block: 'nearest' });
    campo.setAttribute('aria-activedescendant', ops[ativo].id);
  };

  async function atualizar() {
    const q = campo.value.trim(), minha = ++vez;
    if (!q) return fechar();
    const rs = await pesquisar(q); if (minha !== vez) return;
    const ts = termos(q); ativo = -1; campo.removeAttribute('aria-activedescendant');
    lista.innerHTML = rs.length
      ? rs.slice(0, 8).map((x, i) => linha(x, ts, i)).join('') + (rs.length > 8 ? `<a class="achado-todos" role="option" id="achado-8" aria-selected="false" href="#/busca/${encodeURIComponent(q)}">Ver os ${rs.length} resultados ${icone('arrow-right')}</a>` : '')
      : `<p class="vazio">Nenhum resultado para “${esc(q)}”. Tente parte do nome, do caminho ou de um parâmetro.</p>`;
    lista.hidden = false; lista.scrollTop = 0; campo.setAttribute('aria-expanded', 'true');
  }

  campo.addEventListener('input', atualizar);
  campo.addEventListener('focus', () => { if (campo.value.trim()) atualizar(); });
  campo.addEventListener('keydown', ev => {
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); marcar(ev.key === 'ArrowDown' ? ativo + 1 : ativo < 0 ? -1 : ativo - 1); }
    else if (ev.key === 'Enter' && campo.value.trim()) {
      const alvo = lista.querySelector('[aria-selected=true]');
      location.hash = alvo ? alvo.getAttribute('href') : `#/busca/${encodeURIComponent(campo.value.trim())}`;
      campo.blur(); fechar();
    } else if (ev.key === 'Escape') { if (lista.hidden) campo.blur(); else fechar(); }
  });
  lista.addEventListener('click', ev => { if (ev.target.closest('a')) fechar(); });
  document.addEventListener('pointerdown', ev => { if (!caixa.contains(ev.target)) fechar(); });
  document.addEventListener('keydown', ev => {
    const digitando = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
    if ((ev.key.toLowerCase() === 'k' && (ev.ctrlKey || ev.metaKey)) || (ev.key === '/' && !digitando)) { ev.preventDefault(); campo.focus(); campo.select(); }
  });
  return { definir: q => { campo.value = q; }, fechar };
}

/* ------------------------------------------------------ Página de resultados */

export async function paginaBusca(q) {
  const rs = await pesquisar(q), ts = termos(q);
  const grupos = new Map();
  for (const x of rs) { const k = x.doc?.id || ''; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(x); }
  let n = 0;
  return `<div class="pagina">
    <h1>Resultados para “${esc(q)}”</h1>
    <p class="intro">${rs.length ? `${plural(rs.length, 'resultado', 'resultados')} nas documentações do portal.` : 'Nenhum resultado. Tente parte do nome, do caminho ou de um parâmetro.'}</p>
    ${[...grupos].map(([id, itens]) => `<section class="grupo-achados"><h2>${id ? `${esc(itens[0].doc.sistema.nome)} <span>${esc(nomeCurto(itens[0].doc))}</span>` : 'Sistemas e documentações'} <small>${itens.length}</small></h2><div class="lista">${itens.map(x => linha(x, ts, `p${n++}`).replace('role="option" ', '').replace('aria-selected="false" ', '')).join('')}</div></section>`).join('')}
  </div>`;
}
