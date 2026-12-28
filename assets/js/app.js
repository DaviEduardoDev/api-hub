/** Ponto de entrada: rotas por hash (compatíveis com GitHub Pages) e páginas gerais. */
import { NAO_INFORMADO, esc, icone, data, plural, ligarCopias, urlDoc, urlModulo } from './util.js';
import { catalogo, carregarCatalogo, carregarDoc, carregarTodas, sistema, ficha, fichas, doc, totalDoc, totalSistema, nomeCurto } from './data.js';
import { iniciarNavegacao, posicionar, fecharMenu } from './navigation.js';
import { iniciarBusca, paginaBusca } from './search.js';
import { paginaDoc, ligarDoc, paginaEndpoint, linhaEndpoint, botaoFonte } from './documentation.js';
import { favoritos } from './favorites.js';

const palco = document.getElementById('conteudo');
let busca;

const contagem = n => n === null ? '…' : plural(n, 'endpoint', 'endpoints');
const dataFonte = f => f.atualizacao ? data(f.atualizacao.data) : 'Não informada';

/* ----------------------------------------------------------------- Páginas */

function paginaInicio() {
  const todas = fichas(), total = catalogo.sistemas.reduce((n, s) => n === null || totalSistema(s) === null ? null : n + totalSistema(s), 0);
  const recentes = [...todas].sort((a, b) => (b.atualizacao?.data || '').localeCompare(a.atualizacao?.data || ''));
  return `<div class="inicio">
    <section class="abertura">
      <div><h1 tabindex="-1">Central de Documentação de APIs</h1>
      <p>As documentações técnicas das integrações utilizadas pela Escallo, reunidas em um só lugar: endpoints, parâmetros, exemplos de requisição e respostas.</p>
      <form id="busca-inicio"><label class="campo">${icone('search')}<input type="search" id="campo-inicio" placeholder="Ex.: cancelar agendamento, paciente_id, REL003" aria-label="Pesquisar em todas as documentações" autocomplete="off"></label><button class="botao cheio" type="submit">Pesquisar</button></form></div>
      <dl class="numeros"><div><dt>Sistemas</dt><dd>${catalogo.sistemas.length}</dd></div><div><dt>Documentações</dt><dd>${todas.length}</dd></div><div><dt>Endpoints</dt><dd>${total ?? '…'}</dd></div></dl>
    </section>

    <section class="faixa"><h2>Sistemas</h2>
      <div class="sistemas">${catalogo.sistemas.map(s => `<article class="sistema">
        <a class="sistema-topo" href="#/sistema/${s.id}"><span class="sigla" aria-hidden="true">${esc(s.sigla || s.nome.slice(0, 2))}</span><span><strong>${esc(s.nome)}</strong><small>${plural(s.documentacoes.length, 'documentação', 'documentações')}, ${contagem(totalSistema(s))}</small></span>${icone('arrow-right')}</a>
        <p>${esc(s.descricao)}</p>
        <ul class="galhos">${s.documentacoes.map(d => `<li><a href="${urlDoc(d.id)}">${esc(nomeCurto(d))}<span class="qtd">${totalDoc(d.id) ?? '…'}</span></a></li>`).join('')}</ul></article>`).join('')}</div>
    </section>

    <section class="faixa"><div class="faixa-topo"><h2>Últimas documentações atualizadas</h2><a href="#/atualizacoes">Ver histórico</a></div>
      <div class="lista recentes">${recentes.slice(0, 6).map(f => `<a href="${urlDoc(f.id)}"><strong>${esc(f.nome)}</strong><span>${esc(f.formato)}</span><time>${dataFonte(f)}</time></a>`).join('')}</div>
      <p class="nota-tabela">Data informada por cada fonte oficial.</p>
    </section></div>`;
}

function paginaSistema(s) {
  return `<div class="pagina"><nav class="trilha" aria-label="Você está em"><a href="#/">Início</a>${icone('chevron-right')}<span aria-current="page">${esc(s.nome)}</span></nav>
    <header class="cabeca"><div><h1 tabindex="-1">${esc(s.nome)}</h1><p class="intro">${esc(s.descricao)}</p></div></header>
    <p class="resumo-sistema">${plural(s.documentacoes.length, 'documentação', 'documentações')}, ${contagem(totalSistema(s))}</p>
    ${s.documentacoes.length ? s.documentacoes.map(f => { const d = doc(f.id); return `<section class="cartao-doc">
      <div class="cartao-doc-topo"><h2><a href="${urlDoc(f.id)}">${esc(f.nome)}</a></h2><div class="cabeca-acoes"><a class="botao cheio" href="${urlDoc(f.id)}">Ver endpoints</a>${botaoFonte(f.fonte, 'Fonte original')}</div></div>
      <p>${esc(f.resumo || '')}</p>
      <dl class="fatos linha"><div><dt>Endpoints</dt><dd>${totalDoc(f.id) ?? '…'}</dd></div><div><dt>Última atualização</dt><dd>${f.atualizacao ? dataFonte(f) : NAO_INFORMADO}</dd></div><div><dt>Formato</dt><dd>${esc(f.formato)}</dd></div></dl>
      ${d ? `<h3>Módulos</h3><ul class="etiquetas">${d.modulos.map(m => `<li><a href="${urlModulo(f.id, m.id)}">${esc(m.nome)}<span class="qtd">${m.endpoints.length}</span></a></li>`).join('')}</ul>` : ''}</section>`; }).join('') : '<p class="vazio">Nenhuma documentação cadastrada para este sistema.</p>'}</div>`;
}

async function paginaFavoritos() {
  await carregarTodas();
  const grupos = new Map();
  for (const ref of favoritos()) {
    const [id, ep] = ref.split('/'), d = doc(id), e = d?.porId.get(ep); if (!e) continue;
    if (!grupos.has(d)) grupos.set(d, []); grupos.get(d).push(e);
  }
  return `<div class="pagina"><h1 tabindex="-1">Favoritos</h1><p class="intro">Endpoints marcados por você. A lista fica salva só neste navegador.</p>
    ${grupos.size ? [...grupos].map(([d, es]) => `<section class="grupo-achados"><h2>${esc(d.ficha.sistema.nome)} <span>${esc(nomeCurto(d.ficha))}</span></h2><div class="lista">${es.map(e => linhaEndpoint(e, d)).join('')}</div></section>`).join('')
    : `<p class="vazio grande">${icone('star')}Nenhum favorito ainda. Abra um endpoint e use a estrela para guardar os que você mais consulta.</p>`}</div>`;
}

function paginaAtualizacoes() {
  return `<div class="pagina"><h1 tabindex="-1">Atualizações</h1><p class="intro">Data de cada fonte oficial e histórico de cargas do portal.</p>
    <h2 class="titulo-secao">Situação das documentações</h2>
    <div class="tabela"><table><thead><tr><th>Documentação</th><th>Atualizada na fonte</th><th>Extraída em</th><th>Origem da data</th></tr></thead><tbody>${fichas().map(f => `<tr><td data-t="Documentação"><div><a href="${urlDoc(f.id)}">${esc(f.nome)}</a></div></td><td data-t="Atualizada na fonte"><div>${f.atualizacao ? dataFonte(f) : NAO_INFORMADO}</div></td><td data-t="Extraída em"><div>${data(doc(f.id)?.extraidoEm) || '…'}</div></td><td data-t="Origem da data"><div>${esc(f.atualizacao?.tipo || 'A fonte não publica data de atualização.')}</div></td></tr>`).join('')}</tbody></table></div>
    <h2 class="titulo-secao">Histórico do portal</h2>
    <ol class="historico">${[...catalogo.atualizacoes].sort((a, b) => b.data.localeCompare(a.data)).map(a => `<li><time>${data(a.data)}</time><div><strong>${esc(a.titulo)}</strong><p>${esc(a.descricao)}</p><ul class="etiquetas">${(a.documentacoes || []).map(ficha).filter(Boolean).map(f => `<li><a href="${urlDoc(f.id)}">${esc(f.nome)}</a></li>`).join('')}</ul></div></li>`).join('')}</ol></div>`;
}

const paginaErro = (titulo, texto) => `<div class="pagina"><h1 tabindex="-1">${esc(titulo)}</h1><p class="intro">${esc(texto)}</p><p><a class="botao" href="#/">Voltar ao início</a></p></div>`;

/* ------------------------------------------------------------------- Rotas */

function lerRota() {
  const partes = location.hash.replace(/^#\/?/, '').split('/').map(p => { try { return decodeURIComponent(p); } catch { return p; } });
  return { tipo: partes[0] || 'inicio', partes: partes.slice(1) };
}

let telaAtual = '', vez = 0;

function mostrar(html, { chave, titulo, rota = '', manter = false }) {
  palco.innerHTML = html;
  ligarCopias(palco);
  document.title = titulo ? `${titulo} · API Hub Escallo` : 'API Hub Escallo';
  for (const a of document.querySelectorAll('.topo-nav a')) a.dataset.rota === rota ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  if (!manter) { scrollTo(0, 0); if (telaAtual) palco.querySelector('h1')?.focus({ preventScroll: true }); }
  telaAtual = chave;
}

function rolarAte(id) {
  const el = document.getElementById(id); if (!el) return;
  if (el.tagName === 'DETAILS') el.open = true;
  el.scrollIntoView({ block: 'start' });
  el.classList.remove('destaque'); void el.offsetWidth; el.classList.add('destaque');
}

async function navegar({ manter = false } = {}) {
  const { tipo, partes } = lerRota(), minha = ++vez;
  if (!manter) { fecharMenu(); busca.fechar(); if (tipo !== 'busca') busca.definir(''); }

  if (tipo === 'doc') {
    const [id, ep, secao] = partes, f = ficha(id);
    if (!f) { posicionar({}); return mostrar(paginaErro('Documentação não encontrada', 'O endereço não corresponde a nenhuma documentação cadastrada.'), { chave: location.hash }); }
    if (!doc(id)) { posicionar({ doc: id }); palco.innerHTML = '<p class="carregando">Carregando a documentação…</p>'; }
    let d;
    try { d = await carregarDoc(id); } catch (e) { if (minha === vez) mostrar(paginaErro('Não foi possível abrir a documentação', e.message), { chave: `erro:${id}` }); return; }
    if (minha !== vez) return;

    if (ep && ep !== 'm' && ep !== 'erros') {
      const e = d.porId.get(ep);
      if (!e) { posicionar({ doc: id }); return mostrar(paginaErro('Endpoint não encontrado', `Ele pode ter mudado de nome em ${d.nome}. Use a pesquisa para localizá-lo.`), { chave: location.hash }); }
      const chave = `${id}/${ep}`;
      posicionar({ doc: id, modulo: e.modulo.id, ep });
      if (telaAtual !== chave) mostrar(paginaEndpoint(d, e), { chave, titulo: `${e.nome}, ${d.nome}` });
      if (secao) rolarAte(secao); else if (!manter) scrollTo(0, 0);
      return;
    }
    posicionar({ doc: id, modulo: ep === 'm' ? secao : undefined });
    if (telaAtual !== `doc:${id}`) { mostrar(paginaDoc(d), { chave: `doc:${id}`, titulo: d.nome }); ligarDoc(d, palco); }
    if (ep === 'm') rolarAte(`modulo-${secao}`); else if (ep === 'erros') rolarAte('erros-gerais'); else if (!manter) scrollTo(0, 0);
    return;
  }

  if (tipo === 'sistema') {
    const s = sistema(partes[0]); posicionar(s ? { sistema: s.id } : {});
    return mostrar(s ? paginaSistema(s) : paginaErro('Sistema não encontrado', 'O endereço não corresponde a nenhum sistema cadastrado.'), { chave: location.hash, titulo: s?.nome, manter });
  }
  posicionar({});
  if (tipo === 'busca') {
    const q = partes.join('/'), html = await paginaBusca(q); if (minha !== vez) return;
    busca.definir(q); return mostrar(html, { chave: location.hash, titulo: `Pesquisa: ${q}`, manter });
  }
  if (tipo === 'favoritos') { const html = await paginaFavoritos(); if (minha === vez) mostrar(html, { chave: 'favoritos', titulo: 'Favoritos', rota: 'favoritos', manter }); return; }
  if (tipo === 'atualizacoes') return mostrar(paginaAtualizacoes(), { chave: 'atualizacoes', titulo: 'Atualizações', rota: 'atualizacoes', manter });
  if (tipo !== 'inicio') return mostrar(paginaErro('Página não encontrada', 'O endereço não existe no portal.'), { chave: location.hash });

  const digitado = document.getElementById('campo-inicio')?.value, focado = document.activeElement?.id === 'campo-inicio';
  mostrar(paginaInicio(), { chave: 'inicio', rota: 'inicio', manter });
  const campo = document.getElementById('campo-inicio');
  if (manter && digitado) campo.value = digitado;
  if (manter && focado) campo.focus();
}

/* ------------------------------------------------------------------ Início */

document.addEventListener('submit', ev => {
  if (ev.target.id !== 'busca-inicio') return;
  ev.preventDefault();
  const q = document.getElementById('campo-inicio').value.trim();
  if (q) location.hash = `#/busca/${encodeURIComponent(q)}`;
});
document.querySelector('.pular').addEventListener('click', ev => { ev.preventDefault(); palco.focus(); });
// Clicar de novo no mesmo link de seção volta a rolar até ela.
document.addEventListener('click', ev => {
  const a = ev.target.closest('a[href^="#/"]');
  if (a && a.getAttribute('href') === location.hash) { ev.preventDefault(); navegar(); }
});
document.addEventListener('favoritos', () => { if (lerRota().tipo === 'favoritos') navegar({ manter: true }); });

if (location.protocol !== 'file:') {
  try {
    await carregarCatalogo();
    busca = iniciarBusca(); iniciarNavegacao();
    addEventListener('hashchange', () => navegar());
    navegar();
    // Os totais aparecem quando todos os arquivos terminam de carregar.
    carregarTodas().then(() => { if (/^(inicio|sistema|atualizacoes)$/.test(lerRota().tipo)) navegar({ manter: true }); else posicionar(estadoMenu()); });
  } catch (e) { palco.innerHTML = paginaErro('Não foi possível carregar o portal', e.message); }
}

function estadoMenu() {
  const { tipo, partes: [id, ep, extra] } = lerRota();
  if (tipo !== 'doc' || !ficha(id)) return {};
  const e = doc(id)?.porId.get(ep);
  return e ? { doc: id, modulo: e.modulo.id, ep } : { doc: id, modulo: ep === 'm' ? extra : undefined };
}
