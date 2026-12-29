/** Páginas de documentação e de endpoint. */
import { NAO_INFORMADO, esc, icone, data, plural, vazio, metodo, htmlSeguro, textoDe, botaoCopiar, urlDoc, urlEndpoint, urlModulo } from './util.js';
import { nomeCurto } from './data.js';
import { blocoCodigo, montarCurl } from './code.js';
import { botaoFavorito } from './favorites.js';
import { camposDe, caminhoDe, termos, pontuar } from './search.js';

/** Sem link público (um PDF, por exemplo), o botão não aparece. */
export const botaoFonte = (url, texto = 'Abrir fonte original') => !url ? '' : `<a class="botao" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${icone('external-link')}<span>${texto}</span></a>`;

const trilha = partes => `<nav class="trilha" aria-label="Você está em">${partes.map(([t, h]) => h ? `<a href="${h}">${esc(t)}</a>` : `<span aria-current="page">${esc(t)}</span>`).join(icone('chevron-right'))}</nav>`;

export const linhaEndpoint = (e, d) => `<div class="linha-ep" data-ep="${esc(e.id)}"><a href="${urlEndpoint(d.id, e.id)}">${metodo(e.metodo)}<span class="linha-ep-texto"><strong>${esc(e.nome)}</strong><code>${esc(caminhoDe(e, d)) || NAO_INFORMADO}</code></span></a>${botaoFavorito(d.id, e.id)}</div>`;

/* ------------------------------------------------------------ Documentação */

/** Tabela de texto. Nas células, [nome](id-do-endpoint) vira link para o endpoint. */
const tabelaTexto = (t, d) => {
  const celula = c => (esc(c) || '–').replace(/\[([^\]]+)\]\(([a-z0-9-]+)\)/g, (tudo, nome, id) => d.porId.has(id) ? `<a href="${urlEndpoint(d.id, id)}">${nome}</a>` : nome);
  return `<div class="tabela"><table><thead><tr>${t.colunas.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${t.linhas.map(l => `<tr>${l.map((c, i) => `<td data-t="${esc(t.colunas[i])}"><div>${celula(c)}</div></td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
};

const secaoGuias = d => !d.guias?.length ? '' : `<section class="guias" aria-label="Guia de uso"><h2>Guia de uso</h2>${d.guias.map(g => `<details class="dobra"><summary>${icone('chevron-right')}${esc(g.titulo)}</summary>
  ${g.texto ? `<div class="prosa">${htmlSeguro(g.texto)}</div>` : ''}${(g.tabelas || []).map(t => `${t.titulo ? `<h3>${esc(t.titulo)}</h3>` : ''}${tabelaTexto(t, d)}`).join('')}</details>`).join('')}</section>`;

export function paginaDoc(d) {
  const f = d.ficha, s = f.sistema, total = d.porId.size, a = d.autenticacao, at = f.atualizacao;
  const fato = (t, v) => `<div><dt>${t}</dt><dd>${v}</dd></div>`;
  return `<div class="pagina doc">
    ${trilha([['Início', '#/'], [s.nome, `#/sistema/${s.id}`], [nomeCurto(f)]])}
    ${s.documentacoes.length > 1 ? `<nav class="abas" aria-label="Documentações de ${esc(s.nome)}">${s.documentacoes.map(x => `<a href="${urlDoc(x.id)}"${x.id === d.id ? ' aria-current="page"' : ''}>${esc(nomeCurto(x))}</a>`).join('')}</nav>` : ''}
    <header class="cabeca"><div><h1 tabindex="-1">${esc(d.nome)}</h1><p class="intro">${esc(f.resumo || '')}</p></div>${botaoFonte(f.fonte)}</header>

    <div class="doc-grade">
      <div class="doc-lista">${secaoGuias(d)}<section aria-label="Endpoints">
        <div class="filtro"><label class="campo">${icone('search')}<input type="search" id="filtro-doc" placeholder="Filtrar endpoints e parâmetros desta documentação" aria-label="Pesquisar nesta documentação" autocomplete="off"></label>
          <button type="button" class="botao" data-modulos="recolher">${icone('fold-vertical')}<span>Recolher módulos</span></button></div>
        <p class="filtro-conta" id="filtro-conta" role="status">${plural(total, 'endpoint', 'endpoints')} em ${plural(d.modulos.length, 'módulo', 'módulos')}</p>
        ${d.modulos.map(m => `<details class="modulo" id="modulo-${esc(m.id)}" open><summary>${icone('chevron-right')}<h2>${esc(m.nome)}</h2><span class="qtd">${m.endpoints.length}</span></summary>
          ${m.descricao ? `<div class="prosa">${htmlSeguro(m.descricao)}</div>` : ''}<div class="lista">${m.endpoints.map(e => linhaEndpoint(e, d)).join('')}</div></details>`).join('')}
        <p class="vazio" id="filtro-vazio" hidden>Nenhum endpoint desta documentação corresponde ao filtro.</p>
      </section></div>

      <aside class="ficha" aria-label="Informações gerais">
        <dl>
          ${fato('URL-base', d.urlBase ? `<span class="com-copia"><code>${esc(d.urlBase)}</code>${botaoCopiar(d.urlBase, 'Copiar URL-base', { soIcone: true })}</span>` : NAO_INFORMADO)}
          ${fato('Autenticação', a ? `<div class="prosa">${htmlSeguro(a.descricao)}</div>${a.exemplo ? `<span class="com-copia"><code>${esc(a.exemplo)}</code>${botaoCopiar(a.exemplo, 'Copiar header', { soIcone: true })}</span>` : ''}` : NAO_INFORMADO)}
          ${fato('Versão', esc(d.versao || NAO_INFORMADO))}
          ${fato('Formato da fonte', `${esc(f.formato || NAO_INFORMADO)}${f.fonteDescricao ? `<small>${esc(f.fonteDescricao)}</small>` : ''}`)}
          ${fato('Última atualização', at ? `${data(at.data)}<small>${esc(at.tipo)}</small>` : NAO_INFORMADO)}
          ${fato('Extraída em', data(d.extraidoEm) || NAO_INFORMADO)}
        </dl>
        ${d.descricao ? `<details class="dobra" open><summary>${icone('chevron-right')}Descrição geral</summary><div class="prosa">${htmlSeguro(d.descricao)}</div></details>` : ''}
        ${d.limitacoes?.length ? `<details class="dobra" open><summary>${icone('chevron-right')}Limitações da fonte</summary><ul class="prosa">${d.limitacoes.map(l => `<li>${esc(l)}</li>`).join('')}</ul></details>` : ''}
        ${d.erros ? `<details class="dobra" id="erros-gerais"><summary>${icone('chevron-right')}Erros gerais da API</summary>${tabelaCodigos(d.erros.codigos || [])}${(d.erros.respostas || []).map(r => blocoCodigo(r.exemplo.conteudo, r.exemplo.linguagem, { rotulo: r.titulo })).join('')}</details>` : ''}
      </aside>
    </div></div>`;
}

export function ligarDoc(d, raiz) {
  const campo = raiz.querySelector('#filtro-doc'), botao = raiz.querySelector('[data-modulos]'), modulos = [...raiz.querySelectorAll('.modulo')];
  const campos = new Map([...d.porId.values()].map(e => [e.id, camposDe(e, d)]));
  campo.addEventListener('input', () => {
    const ts = termos(campo.value); let n = 0;
    for (const m of modulos) {
      let visiveis = 0;
      for (const l of m.querySelectorAll('.linha-ep')) { const ok = !ts.length || pontuar(campos.get(l.dataset.ep), ts) > 0; l.hidden = !ok; visiveis += ok; }
      m.hidden = !visiveis; n += visiveis;
      if (ts.length && visiveis) m.open = true;
    }
    raiz.querySelector('#filtro-vazio').hidden = n > 0;
    raiz.querySelector('#filtro-conta').textContent = ts.length ? `${n} de ${plural(d.porId.size, 'endpoint', 'endpoints')}` : `${plural(d.porId.size, 'endpoint', 'endpoints')} em ${plural(d.modulos.length, 'módulo', 'módulos')}`;
  });
  botao.addEventListener('click', () => {
    const recolher = botao.dataset.modulos === 'recolher';
    modulos.forEach(m => { m.open = !recolher; });
    botao.dataset.modulos = recolher ? 'expandir' : 'recolher';
    botao.innerHTML = `${icone(recolher ? 'unfold-vertical' : 'fold-vertical')}<span>${recolher ? 'Expandir' : 'Recolher'} módulos</span>`;
  });
}

/* ---------------------------------------------------------------- Endpoint */

const LOCAIS = { path: 'Parâmetros de caminho', query: 'Parâmetros de consulta (query)', body: 'Campos do corpo (body)', '': 'Parâmetros' };

const obrig = p => p.obrigatorio === true ? '<span class="selo selo-sim">Obrigatório</span>' : p.obrigatorio === false ? '<span class="selo">Opcional</span>' : null;
/** Nomes longos só quebram depois de ponto, sublinhado ou antes de maiúscula. */
const quebravel = n => n.length > 14 ? esc(n).replace(/([._])/g, '$1<wbr>').replace(/([a-z])(?=[A-Z])/g, '$1<wbr>') : esc(n);
const falta = '<span class="falta">Não informado</span>';

/** Tabela de campos. Colunas sem nenhum dado saem e viram uma única nota. */
function tabelaCampos(ps, { nomeColuna = 'Nome' } = {}) {
  const colunas = [
    ['Tipo', p => p.tipo ? `<code class="tipo">${esc(p.tipo)}</code>` : null],
    ['Obrigatoriedade', obrig],
    ['Descrição', p => [p.descricao && htmlSeguro(p.descricao), p.detalhes && `<small>${esc(p.detalhes)}</small>`, p.foraDoExemplo && '<small>Desativado no exemplo da fonte.</small>'].filter(Boolean).join('') || null],
    ['Exemplo', p => p.exemplo != null && p.exemplo !== '' ? `<code>${esc(p.exemplo)}</code>` : null],
  ].map(([t, f]) => ({ t, celulas: ps.map(f) }));
  const com = colunas.filter(c => c.celulas.some(Boolean)), sem = colunas.filter(c => !c.celulas.some(Boolean)).map(c => c.t);
  // Tipo e obrigatoriedade dividem a mesma coluna, para sobrar largura à descrição.
  const [tipo, uso] = ['Tipo', 'Obrigatoriedade'].map(t => com.find(c => c.t === t));
  if (tipo && uso) {
    tipo.celulas = ps.map((_, i) => `${tipo.celulas[i] || '<span class="falta">Tipo não informado</span>'}<br>${uso.celulas[i] || '<span class="falta">Obrigatoriedade não informada</span>'}`);
    com.splice(com.indexOf(uso), 1);
  }
  return `<div class="tabela"><table><thead><tr><th>${nomeColuna}</th>${com.map(c => `<th>${c.t}</th>`).join('')}</tr></thead><tbody>
    ${ps.map((p, i) => `<tr><td data-t="${nomeColuna}"><div><span class="com-copia"><code class="nome">${quebravel(p.nome)}</code>${botaoCopiar(p.nome, `Copiar ${p.nome}`, { soIcone: true })}</span></div></td>${com.map(c => `<td data-t="${c.t}"><div>${c.celulas[i] || falta}</div></td>`).join('')}</tr>`).join('')}
  </tbody></table></div>${sem.length ? `<p class="nota-tabela">${sem.join(', ').replace(/, ([^,]*)$/, ' e $1')}: ${NAO_INFORMADO}</p>` : ''}`;
}

function secaoParametros(ps) {
  const grupos = ['path', 'query', '', 'body'].map(l => [l, ps.filter(p => (p.local || '') === l)]).filter(g => g[1].length);
  const outros = ps.filter(p => p.local && !(p.local in LOCAIS)); if (outros.length) grupos.push(['', outros]);
  return grupos.map(([l, itens]) => `<details class="dobra grupo" open><summary>${icone('chevron-right')}${LOCAIS[l]}<span class="qtd">${itens.length}</span></summary>${tabelaCampos(itens)}</details>`).join('');
}

const tabelaCodigos = cs => `<div class="tabela"><table><thead><tr><th>Código</th>${cs.some(c => c.tipo) ? '<th>Tipo</th>' : ''}<th>Descrição</th></tr></thead><tbody>${cs.map(c => `<tr><td data-t="Código"><div>${selo(c.codigo)}</div></td>${cs.some(x => x.tipo) ? `<td data-t="Tipo"><div>${esc(c.tipo) || falta}</div></td>` : ''}<td data-t="Descrição"><div>${[c.descricao && htmlSeguro(c.descricao), c.causa && `Causa: ${esc(c.causa)}`].filter(Boolean).join('<br>') || falta}</div></td></tr>`).join('')}</tbody></table></div>`;

const selo = c => `<span class="http h-${esc(String(c)[0])}">${esc(c)}</span>`;

function notasExemplo(x) {
  const n = [];
  if (x.doSchema) n.push('Estrutura montada a partir do schema da fonte. Onde não há exemplo, aparece o tipo do campo entre &lt; &gt;.');
  if (x.reduzido) n.push(`Exemplo reduzido aos primeiros itens de cada lista. O original tem ${x.reduzido.toLocaleString('pt-BR')} caracteres.`);
  if (x.mascarado) n.push('Dados pessoais e credenciais do exemplo original foram mascarados.');
  return n.length ? `<p class="nota-exemplo">${icone('info')}<span>${n.join(' ')}</span></p>` : '';
}

function secaoRespostas(rs) {
  const rotulo = r => `${r.codigo ? selo(r.codigo) : ''}${r.titulo && r.titulo !== r.codigo ? `<span>${esc(r.titulo)}</span>` : r.codigo ? '' : '<span>Resposta</span>'}`;
  const painel = (r, i) => `<div class="painel" role="${rs.length > 1 ? 'tabpanel' : 'group'}" id="resposta-${i}"${i ? ' hidden' : ''}>
    ${r.descricao && r.descricao !== r.titulo ? `<p class="resposta-desc">${esc(r.descricao)}</p>` : ''}
    ${r.exemplo ? blocoCodigo(r.exemplo.conteudo, r.exemplo.linguagem) + notasExemplo(r.exemplo) : vazio(`Exemplo de resposta: ${NAO_INFORMADO}`)}
    ${r.campos?.length ? `<details class="dobra"><summary>${icone('chevron-right')}Campos da resposta<span class="qtd">${r.campos.length}</span></summary>${tabelaCampos(r.campos, { nomeColuna: 'Campo' })}</details>` : ''}</div>`;
  const topo = rs.length > 1 ? `<div class="abas-resposta" role="tablist" aria-label="Exemplos de resposta">${rs.map((r, i) => `<button type="button" role="tab" aria-selected="${!i}" aria-controls="resposta-${i}" tabindex="${i ? -1 : 0}">${rotulo(r)}</button>`).join('')}</div>` : `<p class="resposta-unica">${rotulo(rs[0])}</p>`;
  return `<div class="respostas">${topo}${rs.map(painel).join('')}</div>`;
}

const textoParametros = ps => ['Nome\tLocal\tTipo\tObrigatório\tDescrição\tExemplo', ...ps.map(p => [p.nome, p.local || '', p.tipo || '', p.obrigatorio === true ? 'sim' : p.obrigatorio === false ? 'não' : '', textoDe(p.descricao), p.exemplo ?? ''].join('\t'))].join('\n');

export function paginaEndpoint(d, e) {
  const f = d.ficha, s = f.sistema, base = d.urlBase && e.url?.startsWith(d.urlBase) ? d.urlBase : '';
  const caminho = esc(e.url?.slice(base.length)).replace(/(\{[^}]+\}|:[a-zA-Z]\w*)/g, '<b>$1</b>');
  const ps = e.parametros || [], hs = e.headers || [], curl = montarCurl(e);
  const autentica = hs.find(h => /^(authorization|x-access-token)$/i.test(h.nome));
  const codigos = e.codigos?.length ? e.codigos : [];
  const vistos = [...new Set((e.respostas || []).map(r => r.codigo).filter(Boolean))];

  const secao = (id, titulo, corpo, acoes = '') => `<details class="secao" id="${id}" open><summary>${icone('chevron-right')}<h2>${titulo}</h2><span class="secao-acoes">${acoes}<a class="ancora" href="${urlEndpoint(d.id, e.id, id)}" aria-label="Link para ${titulo}" title="Link para esta seção">${icone('link')}</a></span></summary><div class="secao-corpo">${corpo}</div></details>`;

  const esquerda = [
    secao('informacoes', 'Informações gerais', `
      ${e.descricao ? `<div class="prosa">${htmlSeguro(e.descricao)}</div>` : vazio(`Descrição: ${NAO_INFORMADO}`)}
      ${(e.avisos || []).map(a => `<div class="alerta ${a.tipo === 'atencao' ? 'atencao' : ''}">${icone(a.tipo === 'atencao' ? 'triangle-alert' : 'info')}<div>${htmlSeguro(a.texto)}</div></div>`).join('')}
      ${(e.observacoes || []).map(o => `<div class="alerta portal">${icone('info')}<div><strong>Observação do portal.</strong> ${esc(o)}</div></div>`).join('')}
      <dl class="fatos"><div><dt>URL-base</dt><dd>${base ? `<code>${esc(base)}</code>` : e.url ? 'Este endpoint usa outro endereço base. Veja a URL completa acima.' : NAO_INFORMADO}</dd></div>
      <div><dt>Autenticação</dt><dd>${e.autenticacao ? esc(e.autenticacao) : autentica ? `<code>${esc(autentica.nome)}: ${esc(autentica.valor)}</code>` : `${NAO_INFORMADO}${d.autenticacao ? ` <a href="${urlDoc(d.id)}">Ver autenticação da API</a>` : ''}`}</dd></div></dl>`),
    secao('parametros', 'Parâmetros', ps.length ? secaoParametros(ps) : vazio(), ps.length ? botaoCopiar(textoParametros(ps), 'Copiar tabela') : ''),
    secao('headers', 'Headers', hs.length ? tabelaCampos(hs.map(h => ({ ...h, exemplo: h.valor }))).replace('<th>Exemplo</th>', '<th>Valor</th>').replace(/data-t="Exemplo"/g, 'data-t="Valor"').replace(/<p class="nota-tabela">[\s\S]*?<\/p>$/, '') : vazio(), hs.length ? botaoCopiar(hs.map(h => `${h.nome}: ${h.valor ?? ''}`).join('\n'), 'Copiar headers') : ''),
    ...(e.tabelas || []).length ? [secao('referencias', 'Tabelas de referência', e.tabelas.map(t => `<details class="dobra" open><summary>${icone('chevron-right')}${esc(t.titulo)}</summary>${tabelaTexto(t, d)}</details>`).join(''))] : [],
    secao('codigos', 'Códigos de retorno e erros', `${codigos.length ? tabelaCodigos(codigos) : vazio()}
      ${!codigos.length && vistos.length ? `<p class="nota-tabela">Códigos vistos nos exemplos de resposta da fonte: ${vistos.map(selo).join(' ')}</p>` : ''}
      ${codigos.some(c => c.causa) ? '' : `<p class="nota-tabela">Possíveis causas: ${NAO_INFORMADO}</p>`}
      ${d.erros ? `<p class="nota-tabela"><a href="${urlDoc(d.id)}/erros">Ver os erros gerais desta API</a></p>` : ''}`),
  ];
  const direita = [
    secao('requisicao', 'Exemplo de requisição', curl ? blocoCodigo(curl, 'curl') + `<p class="nota-exemplo">${icone('info')}<span>${e.curl ? 'cURL publicado na fonte.' : 'cURL montado com o método, a URL, os headers e o corpo documentados na fonte.'}</span></p>` + (e.requisicaoOriginal ? `<details class="dobra"><summary>${icone('chevron-right')}Requisição HTTP como está na fonte</summary>${blocoCodigo(e.requisicaoOriginal, 'http')}</details>` : '') : vazio()),
    secao('body', 'Body', e.corpo?.length ? e.corpo.map(c => blocoCodigo(c.exemplo.conteudo, c.exemplo.linguagem, { rotulo: c.titulo }) + notasExemplo(c.exemplo)).join('') : vazio()),
    secao('respostas', 'Exemplo de resposta', e.respostas?.length ? secaoRespostas(e.respostas) + (e.camposResposta?.length ? `<details class="dobra"><summary>${icone('chevron-right')}Campos da resposta<span class="qtd">${e.camposResposta.length}</span></summary>${tabelaCampos(e.camposResposta, { nomeColuna: 'Campo' })}</details>` : '') : vazio()),
  ];

  return `<article class="pagina endpoint">
    ${trilha([[s.nome, `#/sistema/${s.id}`], [nomeCurto(f), urlDoc(d.id)], [e.modulo.nome, urlModulo(d.id, e.modulo.id)], [e.nome]])}
    <header class="cabeca"><h1 tabindex="-1">${esc(e.nome)}</h1><div class="cabeca-acoes">${botaoFavorito(d.id, e.id, { texto: true })}${botaoFonte(f.fonte, 'Fonte original')}</div></header>
    <div class="url">${metodo(e.metodo)}<code>${e.url ? `<span>${esc(base)}</span>${caminho}` : NAO_INFORMADO}</code>${e.url ? botaoCopiar(e.url, 'Copiar URL') : ''}</div>
    <nav class="saltos" aria-label="Seções">${[['informacoes', 'Geral'], ['parametros', 'Parâmetros'], ['headers', 'Headers'], ['body', 'Body'], ['requisicao', 'cURL'], ['respostas', 'Resposta'], ['codigos', 'Códigos']].map(([i, t]) => `<a href="${urlEndpoint(d.id, e.id, i)}">${t}</a>`).join('')}</nav>
    <div class="ep-grade"><div class="ep-info">${esquerda.join('')}</div><div class="ep-codigo">${direita.join('')}</div></div>
  </article>`;
}

/* Abas dos exemplos de resposta, com setas do teclado. */
function trocarAba(aba) {
  for (const x of aba.parentElement.children) {
    const sim = x === aba; x.setAttribute('aria-selected', sim); x.tabIndex = sim ? 0 : -1;
    document.getElementById(x.getAttribute('aria-controls')).hidden = !sim;
  }
}
document.addEventListener('click', ev => { const a = ev.target.closest('.abas-resposta [role=tab]'); if (a) trocarAba(a); });
document.addEventListener('keydown', ev => {
  const a = ev.target.closest?.('.abas-resposta [role=tab]'); if (!a || !/^Arrow(Left|Right)$/.test(ev.key)) return;
  const xs = [...a.parentElement.children], p = xs[(xs.indexOf(a) + (ev.key === 'ArrowRight' ? 1 : -1) + xs.length) % xs.length];
  trocarAba(p); p.focus();
});
