#!/usr/bin/env node
/**
 * Extrai as documentações das fontes oficiais para data/<sistema>/<doc>.json.
 *
 *   node ferramentas/extrair.mjs                    todas as documentações
 *   node ferramentas/extrair.mjs feegow-rest-api    apenas uma
 *
 * A NETPACS não tem endereço público único: cada cliente tem o seu. Informe-o na
 * variável de ambiente NETPACS_URL (ex.: https://servidor/api-gateway). Ele é
 * usado só para baixar a especificação e nunca é gravado nos arquivos.
 *
 * ATENÇÃO: o arquivo da documentação é regravado por inteiro. Edições manuais
 * feitas nele são perdidas. O conteúdo bruto da fonte nunca é salvo em disco.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepararExemplo, mascararCampo, mascararTexto } from './mascarar.mjs';
import { decodificar, textoPuro, limparHtml, markdown, lerTabela, slug, escapar, linhasParaParametros, linhasParaCodigos, ehTabelaDeCodigos } from './html.mjs';
import { tentarLerJson } from '../assets/js/json-ast.js';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const postman = (dono, id) => `https://documenter.getpostman.com/api/collections/${dono}/${id}?segregateAuth=true&versionTag=latest`;
const TOTVS = 'https://raw.githubusercontent.com/totvs/ttalk-standard-message/master/jsonschema/apis/Appointment_v2_000.json';

const FONTES = {
  'escallo-api': { url: postman(14161534, 'TVzSiwcU'), ler: lerPostman, opcoes: { urlBase: 'ESCALLO-HOST' } },
  'feegow-api-oficial': { url: postman(15364482, 'TzK2auKQ'), ler: lerPostman, opcoes: {
    urlBase: 'https://api.feegow.com/v1/api', trocarHost: /^http:\/\/localhost:8\d{3}\/api/, clinico: /Pacientes|Prontu|Laudos|Relat|Financeiro|Propostas/ } },
  'feegow-rest-api': { url: 'https://docs.feegow.com/', ler: lerFeegowRest, opcoes: { urlBase: 'https://api.feegow.com/v1/api', clinico: /Pacientes|Laudos/ } },
  'totvs-appointment': { url: TOTVS, ler: lerOpenApi, opcoes: { mascarar: false } },
  'datasigh-integracao': { url: 'https://ws.datasigh.com.br/api/integracao/v1/docs/openapi', ler: lerOpenApi, opcoes: { mascarar: false } },
  'netpacs-api': { url: process.env.NETPACS_URL && `${process.env.NETPACS_URL.replace(/\/+$/, '')}/v2/api-docs`, origem: 'https://<endereco>/api-gateway/v2/api-docs', ler: lerSwagger2, opcoes: { urlBase: 'https://<endereco>/api-gateway', limiteId: 80 } },
  'datasigh-web-api': { url: postman(10612156, '2sA3rwLtY7'), ler: lerPostman, opcoes: { urlBase: '{{datasigh-web-ws}}/api/integracao/v1', agruparPorCaminho: true } },
};

const baixar = async url => {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(90000) });
  if (!r.ok) throw new Error(`${r.status} em ${url}`);
  return (await r.text()).replace(/^\uFEFF/, '');
};

/** Remove chaves vazias para manter os arquivos legíveis. */
const enxugar = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)));

function atribuirIds(modulos, limite = Infinity) {
  const usados = new Set();
  for (const m of modulos) {
    m.id = slug(m.nome);
    m.endpoints = m.endpoints.map(e => {
      let id = slug(`${e.metodo} ${e.nome}`);
      if (id.length > limite) id = id.slice(0, limite).replace(/-[^-]*$/, '');
      if (usados.has(id)) id = slug(`${id} ${m.nome}`);
      for (let n = 2, base = id; usados.has(id); n++) id = `${base}-${n}`;
      usados.add(id);
      return { id, ...e };
    });
  }
  return modulos;
}

const separarUrl = u => { const i = u.indexOf('?'); return i < 0 ? [u, ''] : [u.slice(0, i), u.slice(i + 1)]; };
const mascararQuery = q => q.split('&').map(par => {
  const i = par.indexOf('='); if (i < 0) return par;
  const k = par.slice(0, i), v = par.slice(i + 1);
  return `${k}=${mascararCampo(k, v)}`;
}).join('&');

const protegerDescricoes = ps => ps.map(p => ({ ...p, descricao: p.descricao && mascararTexto(p.descricao) }));

/** Chaves de primeiro nível do corpo, usadas para localizar parâmetros. */
function chavesDoCorpo(conteudo) {
  let no = conteudo && tentarLerJson(conteudo);
  if (conteudo && !no) {
    // Corpo com comentários: lê as chaves do primeiro nível e aproveita o texto após "//".
    const linhas = conteudo.split('\n').map(l => /^(\s+)"([^"]+)"\s*:\s*(.*?),?\s*(?:\/\/\s*(.*?)\s*)?$/.exec(l.replace(/\t/g, '    '))).filter(Boolean);
    const recuo = linhas.length ? linhas[0][1].length : 0;
    return linhas.filter(l => l[1].length === recuo).map(([, , nome, v, nota]) => ({ nome, exemplo: /^[{[]\s*$/.test(v) ? undefined : v.replace(/^"|"$/g, ''), descricao: nota ? escapar(nota) : undefined }));
  }
  if (no?.t === 'arr') no = no.i[0];
  return no?.t === 'obj' ? no.e.map(([k, v]) => ({ nome: k, exemplo: v.t === 'str' || v.t === 'lit' ? v.v : undefined })) : [];
}

/** Une a tabela documentada com o que aparece na query e no corpo do exemplo. */
function unirParametros(documentados, query, corpo, localPadrao) {
  const chave = n => n.toLowerCase().replace(/\[\]$/, '');
  const q = new Map(query.map(x => [chave(x.nome), x])), c = new Map(corpo.map(x => [chave(x.nome), x]));
  const vistos = new Set();
  const saida = documentados.map(p => {
    const k = chave(p.nome); vistos.add(k);
    const noQuery = q.get(k), noCorpo = c.get(k);
    return { ...p, local: p.local || (noQuery ? noQuery.local || 'query' : noCorpo ? 'body' : localPadrao), exemplo: p.exemplo ?? (noQuery?.exemplo || noCorpo?.exemplo), descricao: p.descricao || noQuery?.descricao || noCorpo?.descricao };
  });
  for (const [k, x] of q) if (!vistos.has(k)) { saida.push({ nome: x.nome, local: x.local || 'query', exemplo: x.exemplo, descricao: x.descricao, foraDoExemplo: x.foraDoExemplo }); vistos.add(k); }
  for (const [k, x] of c) if (!vistos.has(k)) saida.push({ nome: x.nome, local: 'body', exemplo: x.exemplo, descricao: x.descricao });
  return saida.map(p => enxugar({ ...p, obrigatorio: p.obrigatorio ?? undefined }));
}

/* ------------------------------------------------------------------ Postman */

function lerPostman(bruto, op) {
  const c = JSON.parse(bruto), modulos = [], limitacoes = [];
  const ignorados = [];

  /** As descrições da Feegow trazem tabelas HTML com títulos em negrito. */
  function lerDescricao(h) {
    const r = { params: [], codigos: [], tabelas: [], descricao: '' };
    let titulo = '';
    const resto = (h || '').replace(/<\/?(html|head|body|div)[^>]*>/g, '').replace(/<p><strong>([^<]*)<\/strong>(?:\s|&nbsp;|\u00a0)*<\/p>|<table[\s\S]*?<\/table>/g, (m, t) => {
      if (t !== undefined) { const limpo = textoPuro(t); if (/^(Par|Respostas|Tipos de|Lista de)/i.test(limpo)) { titulo = limpo; return ''; } return m; }
      const tab = lerTabela(m);
      if (ehTabelaDeCodigos(tab)) r.codigos.push(...linhasParaCodigos(tab.linhas));
      else if (/^Par[âa]metros?$/i.test(tab.colunas[0]) && /^Par[âa]metros?$/i.test(titulo || 'Parâmetros')) r.params.push(...protegerDescricoes(linhasParaParametros(tab.linhas)));
      else r.tabelas.push({ titulo: titulo || tab.colunas.join(' / '), colunas: tab.colunas, linhas: tab.linhas.map(l => l.map(textoPuro)) });
      return '';
    });
    r.descricao = mascararTexto(limparHtml(resto));
    return r;
  }

  function endpoint(i, nomeModulo) {
    const r = i.request || {}, u = r.urlObject || {}, clinico = !!op.clinico?.test(nomeModulo);
    const observacoes = [];
    let bruta = typeof r.url === 'string' ? r.url : r.url?.raw || '';
    if (!bruta && !r.description && !r.body?.raw && !(i.response || []).length && /^New Request$/i.test(i.name)) { ignorados.push(i.name); return null; }
    if (op.trocarHost?.test(bruta)) {
      observacoes.push(`A fonte publica esta URL com o host de desenvolvimento "${bruta.match(op.trocarHost)[0]}". Aqui foi usado o prefixo oficial informado na própria documentação.`);
      bruta = bruta.replace(op.trocarHost, op.urlBase);
    }
    const [url, q] = separarUrl(bruta);
    if (!url) observacoes.push('A fonte lista este item sem URL, parâmetros ou exemplos.');

    const descTexto = d => limparHtml(typeof d === 'string' ? d : d?.content);
    const query = [
      ...(u.variable || []).map(v => ({ nome: v.key, local: 'path', exemplo: v.value, descricao: descTexto(v.description) })),
      ...(u.query || []).filter(x => x.key).map(x => ({ nome: x.key, exemplo: mascararCampo(x.key, x.value || ''), descricao: mascararTexto(descTexto(x.description)), foraDoExemplo: x.disabled || undefined })),
    ];
    const d = lerDescricao(r.description);
    const corpo = r.body?.mode === 'raw' ? prepararExemplo(r.body.raw, { clinico }) : null;

    const headers = (r.header || []).map(h => enxugar({ nome: h.key, valor: mascararTexto(h.value || ''), descricao: descTexto(h.description) }));
    const ak = r.auth?.type === 'apikey' && Object.fromEntries(r.auth.apikey.basicConfig.map(x => [x.key, x.value]));
    if (ak && !headers.some(h => h.nome.toLowerCase() === ak.key.toLowerCase())) headers.unshift({ nome: ak.key, valor: ak.value === '<value>' ? '<token>' : ak.value, descricao: 'Chave de autorização da requisição.' });

    const respostas = (i.response || []).map(x => {
      const ex = prepararExemplo(x.body, { clinico });
      return enxugar({ titulo: x.name, codigo: x.code ? String(x.code) : undefined, descricao: x.status, ...(ex && { exemplo: ex }) });
    });
    if (respostas.some(x => !x.exemplo)) observacoes.push('A fonte registra ao menos um exemplo de resposta sem conteúdo.');

    return enxugar({
      nome: i.name, metodo: r.method || 'GET', url, urlExemplo: q ? `${url}?${mascararQuery(q)}` : undefined,
      descricao: d.descricao, observacoes,
      parametros: unirParametros(d.params, query, chavesDoCorpo(corpo?.conteudo)),
      headers, corpo: corpo ? [{ titulo: 'Corpo da requisição', exemplo: corpo }] : undefined,
      respostas, codigos: d.codigos, tabelas: d.tabelas,
    });
  }

  const raiz = [];
  (function andar(itens, trilha) {
    const eps = [];
    for (const i of itens) {
      if (i.item) { andar(i.item, [...trilha, i.name]); }
      else { const e = endpoint(i, trilha.join(' ')); if (e) eps.push(e); }
    }
    if (!eps.length) return;
    if (trilha.length) modulos.push({ nome: trilha.join(' / '), endpoints: eps }); else raiz.push(...eps);
  })(c.item, []);

  if (raiz.length && op.agruparPorCaminho) {
    const grupos = new Map();
    for (const e of raiz) {
      const g = e.url.slice(op.urlBase.length + 1).split('/')[0];
      if (!grupos.has(g)) grupos.set(g, []);
      grupos.get(g).push(e);
    }
    for (const [nome, endpoints] of grupos) modulos.push({ nome, endpoints });
    limitacoes.push('A fonte lista todos os endpoints sem agrupamento. Os módulos daqui foram formados pelo primeiro trecho do caminho de cada URL.');
  } else if (raiz.length) modulos.push({ nome: 'Geral', endpoints: raiz });

  if (ignorados.length) limitacoes.push(`Rascunho vazio da coleção não importado: "${ignorados.join('", "')}".`);
  return { descricao: mascararTexto(limparHtml(c.info.description)), modulos, limitacoes };
}

/* --------------------------------------------------------- Feegow REST (HTML) */

function lerFeegowRest(h, op) {
  const doc = h.slice(h.indexOf('<h1 id="autoriza'));
  const modulos = []; let modulo, descricao = '', erros;
  const codigo = m => decodificar(m.replace(/<[^>]+>/g, '')).trim();

  for (const parte of doc.split(/(?=<h[12] id=)/)) {
    const cab = /^<h([12]) id="([^"]+)">([\s\S]*?)<\/h\1>/.exec(parte);
    if (!cab) continue;
    const nome = textoPuro(cab[3]), corpo = parte.slice(cab[0].length);
    const e = { nome, metodo: 'GET', url: '', observacoes: [], avisos: [], headers: [], corpo: [], respostas: [], codigos: [], tabelas: [], camposResposta: [] };
    const params = []; let query = [], titulo = '', rotulo = '', texto = '', caminhoCitado = '';
    const clinico = !!op.clinico?.test(modulo?.nome || '');

    for (const m of corpo.matchAll(/<h[3-6][^>]*>([\s\S]*?)<\/h[3-6]>|<blockquote>([\s\S]*?)<\/blockquote>|<pre[^>]*><code[^>]*>([\s\S]*?)<\/code><\/pre>|<aside class="(\w+)">([\s\S]*?)<\/aside>|(<table[\s\S]*?<\/table>)|(<ul>[\s\S]*?<\/ul>|<p>[\s\S]*?<\/p>)/g)) {
      const [, h3, citacao, pre, tipoAviso, aviso, tabela, paragrafo] = m;
      if (h3 !== undefined) { titulo = textoPuro(h3); rotulo = ''; }
      else if (citacao !== undefined) rotulo = textoPuro(citacao);
      else if (aviso !== undefined) e.avisos.push({ tipo: tipoAviso === 'warning' ? 'atencao' : 'nota', texto: limparHtml(aviso) });
      else if (pre !== undefined) {
        const t = codigo(pre);
        if (/Request/i.test(rotulo) && /^(GET|POST|PUT|PATCH|DELETE)\s/.test(t)) {
          const [linha, ...resto] = t.split('\n');
          const [, metodo, alvo] = /^(\w+)\s+'?([\s\S]+?)'?\s*$/.exec(linha);
          const [url, q] = separarUrl(alvo);
          e.metodo = metodo; e.url = url;
          if (q) {
            e.urlExemplo = `${url}?${mascararQuery(q)}`;
            query = q.split('&').map(x => x.split('=')).map(([k, ...v]) => ({ nome: k, exemplo: mascararCampo(k, v.join('=')) }));
          }
          e.headers = resto.map(l => /^\s*([\w-]+)\s*:\s*(.+)$/.exec(l)).filter(Boolean).map(([, n, v]) => ({ nome: n, valor: mascararTexto(v.trim().replace(/^"|"$/g, '')) }));
          e.requisicaoOriginal = `${metodo} ${e.urlExemplo || url}${e.headers.map(x => `\n${x.nome}: ${x.valor}`).join('')}`;
        } else if (/Query Params/i.test(rotulo) && !/^\s*[{[]/.test(t)) {
          for (const l of t.split('\n')) { const x = /^\s*([\w[\]]+)\s*=\s*(.*)$/.exec(l); if (x && !query.some(y => y.nome === x[1])) query.push({ nome: x[1], exemplo: mascararCampo(x[1], x[2].trim()) }); }
        } else {
          const ex = prepararExemplo(t, { clinico }); if (!ex) continue;
          if (/Resposta|Error/i.test(rotulo)) e.respostas.push(enxugar({ titulo: rotulo, codigo: /\b([1-5](?:\d\d|xx))\b/.exec(rotulo)?.[1], exemplo: ex }));
          else e.corpo.push({ titulo: rotulo || 'Corpo da requisição', exemplo: ex });
        }
      } else if (tabela !== undefined) {
        const tab = lerTabela(tabela);
        if (ehTabelaDeCodigos(tab)) e.codigos.push(...linhasParaCodigos(tab.linhas));
        else if (/^Respostas/i.test(titulo)) e.camposResposta.push(...protegerDescricoes(linhasParaParametros(tab.linhas)));
        else if (/^(Par[âa]metros$|Query Params|$)/i.test(titulo) && /^Par[âa]metro/i.test(tab.colunas[0])) params.push(...protegerDescricoes(linhasParaParametros(tab.linhas)).map(p => ({ ...p, local: /^Query/i.test(titulo) ? 'query' : undefined })));
        else e.tabelas.push({ titulo: titulo || tab.colunas.join(' / '), colunas: tab.colunas, linhas: tab.linhas.map(l => l.map(c => mascararTexto(textoPuro(c)))) });
      } else {
        const cod = /^<p><code>\s*(GET|POST|PUT|PATCH|DELETE)\s+([\s\S]*?)<\/code>\s*<\/p>$/.exec(paragrafo);
        if (cod) caminhoCitado = separarUrl(decodificar(cod[2]).trim())[0];
        else texto += limparHtml(paragrafo);
      }
    }

    if (cab[1] === '1') {
      if (/^Autoriza/i.test(nome)) descricao = mascararTexto(texto);
      else if (/^Erros/i.test(nome)) erros = { respostas: e.respostas, codigos: e.codigos };
      else { modulo = { nome, descricao: texto || undefined, endpoints: [] }; modulos.push(modulo); }
      continue;
    }

    e.descricao = mascararTexto(texto);
    if (caminhoCitado && e.url && !e.url.endsWith(caminhoCitado.replace(/^https?:\/\/[^/]+/, ''))) e.observacoes.push(`A fonte apresenta dois caminhos para este endpoint: "${e.url}" no exemplo de requisição e "${caminhoCitado}" no texto.`);
    const corpoChaves = e.corpo.flatMap(c => chavesDoCorpo(c.exemplo.conteudo));
    e.parametros = unirParametros(params, query, corpoChaves);
    modulo.endpoints.push(enxugar(e));
  }
  return { descricao, modulos, erros, limitacoes: [] };
}

/* ------------------------------------------------------------------ OpenAPI */

async function lerOpenApi(bruto, op, urlDoc) {
  const cache = new Map([[urlDoc, JSON.parse(bruto)]]);

  async function resolver(no, base) {
    if (Array.isArray(no)) return Promise.all(no.map(x => resolver(x, base)));
    if (!no || typeof no !== 'object') return no;
    if (typeof no.$ref === 'string') {
      const alvo = new URL(no.$ref, base), arq = alvo.href.split('#')[0];
      if (!cache.has(arq)) cache.set(arq, JSON.parse(await baixar(arq)));
      const v = alvo.hash.slice(2).split('/').reduce((o, k) => o?.[decodeURIComponent(k).replace(/~1/g, '/').replace(/~0/g, '~')], cache.get(arq));
      if (v === undefined) throw new Error(`Referência não encontrada: ${no.$ref}`);
      return resolver(v, arq);
    }
    return Object.fromEntries(await Promise.all(Object.entries(no).map(async ([k, v]) => [k, await resolver(v, base)])));
  }

  const o = await resolver(cache.get(urlDoc), urlDoc);
  const urlBase = o.servers?.[0]?.url || '';

  /** Junta allOf em um único objeto. */
  const achatar = s => !s?.allOf ? s || {} : s.allOf.map(achatar).reduce((a, b) => ({
    ...a, ...b, properties: { ...a.properties, ...b.properties }, required: [...(Array.isArray(a.required) ? a.required : []), ...(Array.isArray(b.required) ? b.required : [])],
  }), { type: s.type });

  const tipo = s => s.type === 'array' ? `array<${tipo(achatar(s.items || {}))}>` : [[].concat(s.type || []).join(' | ') || (s.properties ? 'object' : ''), s.format && `(${s.format})`].filter(Boolean).join(' ');
  const mostrar = v => v === undefined ? undefined : typeof v === 'string' ? v : JSON.stringify(v);
  const curto = v => v?.length > 200 ? `${v.slice(0, 120)}…` : v;

  function detalhes(s) {
    const d = [];
    if (s.enum) d.push(`Valores aceitos: ${s.enum.join(', ')}`);
    if (s.default !== undefined) d.push(`Padrão: ${mostrar(s.default)}`);
    if (s.maxLength) d.push(`Tamanho máximo: ${s.maxLength}`);
    if (s.minimum !== undefined) d.push(`Mínimo: ${s.minimum}`);
    if (typeof s.exclusiveMinimum === 'number') d.push(`Maior que ${s.exclusiveMinimum}`);
    if (s.maximum !== undefined) d.push(`Máximo: ${s.maximum}`);
    for (const x of Array.isArray(s['x-totvs']) ? s['x-totvs'] : []) d.push(`${x.product}: ${x.field}${x.canUpdate === undefined ? '' : x.canUpdate ? ' (atualizável)' : ' (não atualizável)'}`);
    return d.join(' · ') || undefined;
  }

  function campos(schema, prefixo = '') {
    let s = achatar(schema);
    if (s.type === 'array') return campos(s.items || {}, `${prefixo}[]`);
    const lista = Array.isArray(s.required) ? s.required : [];
    return Object.entries(s.properties || {}).flatMap(([k, v]) => {
      const p = achatar(v), nome = prefixo ? `${prefixo}.${k}` : k;
      const obrigatorio = lista.includes(k) || p.required === true ? true : p.required === false || Array.isArray(s.required) ? false : undefined;
      const item = enxugar({ nome, tipo: tipo(p), descricao: markdown(p.description), exemplo: curto(mostrar(p.example)), detalhes: detalhes(p) });
      if (obrigatorio !== undefined) item.obrigatorio = obrigatorio;
      const filho = p.type === 'array' ? achatar(p.items || {}) : p;
      return [item, ...(filho.properties ? campos(filho, p.type === 'array' ? `${nome}[]` : nome) : [])];
    });
  }

  /** Estrutura a partir do schema: exemplo do campo quando existe; senão, o tipo entre < >. */
  function estrutura(schema) {
    const s = achatar(schema);
    if (s.example !== undefined) return s.example;
    if (s.type === 'array') return [estrutura(s.items || {})];
    if (s.properties) return Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, estrutura(v)]));
    return `<${tipo(s) || 'não informado'}>`;
  }

  function exemploDe(conteudo) {
    const [mime, c] = Object.entries(conteudo || {})[0] || [];
    if (!c) return {};
    if (/multipart/.test(mime)) return { mime, campos: campos(c.schema), exemplo: { conteudo: Object.keys(c.schema.properties).map(k => `${k}=@<${k}>`).join('\n'), linguagem: 'texto', formulario: true } };
    const direto = c.example ?? Object.values(c.examples || {})[0]?.value ?? achatar(c.schema || {}).example;
    const doSchema = direto === undefined && c.schema && (achatar(c.schema).properties || c.schema.type === 'array');
    const valor = doSchema ? estrutura(c.schema) : direto;
    return { mime, campos: c.schema ? campos(c.schema) : [], exemplo: valor === undefined ? undefined : enxugar({ conteudo: typeof valor === 'string' ? valor : JSON.stringify(valor, null, 2), linguagem: /json/.test(mime) || typeof valor === 'object' ? 'json' : 'texto', doSchema: doSchema ? true : undefined, mascarado: /\[(nome|e-mail) omitido\]|"0{11}"/.test(JSON.stringify(valor)) || undefined }) };
  }

  const auth = Object.values(o.components?.securitySchemes || {})[0];
  const modulos = new Map();
  for (const [caminho, item] of Object.entries(o.paths)) for (const [metodo, r] of Object.entries(item)) {
    if (!/^(get|post|put|patch|delete|head|options)$/.test(metodo)) continue;
    const ps = [...(item.parameters || []), ...(r.parameters || [])];
    const headers = ps.filter(p => p.in === 'header').map(p => enxugar({ nome: p.name, valor: `<${p.name}>`, obrigatorio: p.required, descricao: markdown(p.description) }));
    if (auth?.in === 'header') headers.unshift({ nome: auth.name, valor: (auth.description || '').replace(/`/g, '') || '<valor>', obrigatorio: true, descricao: 'Autenticação da requisição.' });
    const corpo = exemploDe(r.requestBody?.content);
    if (corpo.mime) headers.push({ nome: 'Content-Type', valor: corpo.mime });
    const parametros = ps.filter(p => p.in !== 'header').map(p => {
      const s = achatar(p.schema || {}), item = enxugar({ nome: p.name, local: p.in, tipo: tipo(s), descricao: markdown(p.description), exemplo: mostrar(p.example ?? s.example), detalhes: detalhes(s) });
      if (p.required !== undefined) item.obrigatorio = p.required === true || p.required === 'true';
      return item;
    });
    const respostas = Object.entries(r.responses || {}).map(([codigo, x]) => { const ex = exemploDe(x.content); return enxugar({ codigo, titulo: codigo, descricao: textoPuro(markdown(x.description)), exemplo: ex.exemplo, campos: ex.exemplo?.doSchema || !ex.exemplo ? ex.campos : undefined }); });
    const avisos = (r['x-totvs']?.productInformation || []).map(x => ({ tipo: 'nota', texto: escapar(`Produto ${x.product}: ${x.available ? 'disponível' : 'indisponível'}${x.minimalVersion ? `, versão mínima ${x.minimalVersion}` : ''}.${x.note ? ` ${x.note.replace(/\.?$/, '.')}` : ''}`) }));
    if (r.deprecated) avisos.unshift({ tipo: 'atencao', texto: 'Marcado como obsoleto (deprecated) na fonte.' });
    const obrig = parametros.filter(p => p.local === 'query' && p.obrigatorio);
    const url = urlBase + caminho, tag = r.tags?.[0] || 'Geral';
    if (!modulos.has(tag)) modulos.set(tag, { nome: tag, endpoints: [] });
    modulos.get(tag).endpoints.push(enxugar({
      nome: r.summary || r.operationId || caminho, metodo: metodo.toUpperCase(), url,
      urlExemplo: obrig.length ? `${url}?${obrig.map(p => `${p.nome}=${p.exemplo ?? `{${p.nome}}`}`).join('&')}` : undefined,
      descricao: markdown(r.description), autenticacao: r['x-autenticacao'], avisos, headers,
      parametros: [...parametros, ...(corpo.campos || []).map(c => ({ ...c, local: 'body' }))],
      corpo: corpo.exemplo ? [{ titulo: r.requestBody.description || 'Corpo da requisição', exemplo: corpo.exemplo }] : undefined,
      respostas, codigos: respostas.map(x => enxugar({ codigo: x.codigo, descricao: x.descricao ? escapar(x.descricao) : undefined })),
    }));
  }
  return { descricao: markdown(o.info.description), versao: o.info.version, urlBase, modulos: [...modulos.values()], limitacoes: [] };
}

/* ---------------------------------------------------------------- Swagger 2.0 */

const ACENTOS = { convenio: 'convênio', preco: 'preço', endereco: 'endereço', horario: 'horário', medico: 'médico', prontuario: 'prontuário', situacao: 'situação', integracao: 'integração', dcm: 'DCM', api: 'API', dicom: 'DICOM', print: 'Print', ocr: 'OCR', mevo: 'Mevo' };

const cpfValido = s => {
  const d = s.replace(/\D/g, ''); if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  const dv = n => { let t = 0; for (let i = 0; i < n; i++) t += d[i] * (n + 1 - i); return (t * 10) % 11 % 10; };
  return dv(9) === +d[9] && dv(10) === +d[10];
};

/** Converte o Swagger 2.0 gerado pelo Springfox para OpenAPI 3 e reaproveita a leitura dele. */
async function lerSwagger2(bruto, op, urlDoc) {
  // O Springfox grava listas de exemplo com aspas simples, o que invalida o JSON.
  const o = JSON.parse(bruto.replace(/"example":\[('[^\]]*')\]/g, (_, x) => `"example":[${x.replace(/'([^']*)'/g, '"$1"')}]`));

  // Exemplos com cara de dado real são mascarados; os claramente fictícios ficam como estão.
  for (const d of Object.values(o.definitions)) for (const [k, p] of Object.entries(d.properties || {})) {
    if (typeof p.example !== 'string') continue;
    if (/^(patientName|performingPhysician|referringPhysician|nomeMedicoSolicitante)$/.test(k)) p.example = '[nome omitido]';
    else if (cpfValido(p.example) && /cpf/i.test(k)) p.example = '00000000000';
    else p.example = p.example.replace(/[\w.+-]+@animati\.com/, '[e-mail omitido]').replace(/(m[ée]dico) [A-ZÀ-Ú]\S+ [A-ZÀ-Ú]\S+/, '$1 [nome omitido]');
  }
  // Lista genérica do Spring com todos os códigos HTTP; não descreve esta API.
  delete o.definitions.ResponseEntity?.properties.statusCode?.enum;

  const nomeModulo = tag => { const t = tag.replace(/-controller$/, '').split('-').map(p => ACENTOS[p] || p).join(' '); return t[0].toUpperCase() + t.slice(1); };

  function descricao(r) {
    const d = (r.description || '').trim();
    if (!d.startsWith('Para filtrar os resultados')) return d;
    const operadores = [...d.matchAll(/^[A-Z_]+\("(\w+)","([^"]+)"\)$/gm)].map(([, a, b]) => a === b ? `\`${a}\`` : `\`${a}\` (${b})`).join(', ');
    const [, um, varios] = /Ex: (\S+:1)Também[\s\S]*?pipe: (\S+?)\.?$/.exec(d);
    return `Para filtrar os resultados da consulta, a sintaxe é \`nome_do_campo=operador:valor\`. Operadores: ${operadores}.\n\nEx.: \`${um}\`. Também é possível incluir mais de um operador para o mesmo campo utilizando pipe: \`${varios}\`.`;
  }

  /** Separa "Ex: valor" do fim da descrição do parâmetro. */
  function comExemplo(p) {
    const m = /^([\s\S]*?)\s*\n\s*Ex(?:emplo)?\s*:\s*([^\n]+?)\s*$/i.exec(p.description || '');
    if (!m || /\.\.\.| ou /.test(m[2])) return { description: p.description?.replace(/ *\n */g, '\n'), example: p['x-example'] };
    return { description: m[1], example: p['x-example'] ?? m[2].replace(/^\?\w+=/, '') };
  }

  const semSchema = p => { const { type, format, items, default: padrao, enum: valores } = p; return { type, format, items, default: padrao, enum: valores }; };
  const paths = {};
  for (const [caminho, item] of Object.entries(o.paths)) for (const [metodo, r] of Object.entries(item)) {
    const ps = r.parameters || [], corpo = ps.find(p => p.in === 'body'), form = ps.filter(p => p.in === 'formData');
    let nome = r.summary.replace(/\s+/g, ' ').trim(), desc = descricao(r);
    if (nome.length > 110 && nome.includes(', ')) { desc ||= `${nome}.`; nome = nome.split(', ')[0]; }
    (paths[caminho] ??= {})[metodo] = {
      tags: [nomeModulo(r.tags[0])], summary: nome, description: desc, deprecated: r.deprecated,
      ...(caminho.includes('{Authorization}') && { 'x-autenticacao': 'O valor vai no próprio caminho da URL, no parâmetro Authorization.' }),
      parameters: ps.filter(p => !['body', 'formData'].includes(p.in)).map(p => ({ name: p.name, in: p.in, required: p.required, schema: semSchema(p), ...comExemplo(p) })),
      ...(corpo && { requestBody: { content: { [r.consumes?.[0] || 'application/json']: { schema: corpo.schema } } } }),
      ...(form.length && { requestBody: { content: { 'multipart/form-data': { schema: { type: 'object', required: form.filter(p => p.required).map(p => p.name), properties: Object.fromEntries(form.map(p => [p.name, { type: p.type }])) } } } } }),
      responses: Object.fromEntries(Object.entries(r.responses).map(([c, x]) => [c, { description: x.description, ...(x.schema && { content: { [r.produces?.[0] || '*/*']: { schema: x.schema } } }) }])),
    };
  }

  const r = await lerOpenApi(JSON.stringify({ info: { description: o.info.description, version: o.info.version }, servers: [{ url: op.urlBase }], paths, definitions: o.definitions }), op, urlDoc);
  r.modulos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  r.limitacoes.push(`Extraída de um ambiente com a versão ${o.info.version}. Clientes com outra versão podem ter endpoints diferentes; confira no Swagger do próprio cliente.`);
  r.guias = [{
    titulo: 'Filtros, paginação e ordenação',
    texto: '<p>As consultas que aceitam filtros usam a sintaxe <code>nome_do_campo=operador:valor</code>. Ex.: <code>?id_empresa=eq:1</code>.</p><p>Também é possível incluir mais de um operador para o mesmo campo utilizando pipe: <code>?data=gt:1910-01-01|lt:1920-01-01</code>.</p>',
    tabelas: [
      { titulo: 'Operadores', colunas: ['Operador', 'Significado'], linhas: [['eq', '='], ['gt', '>'], ['gte', '>='], ['lt', '<'], ['lte', '<='], ['ne', '<>'], ['like', 'like'], ['ilike', 'ilike'], ['in', 'in']] },
      { titulo: 'Parâmetros comuns a essas consultas', colunas: ['Parâmetro', 'Uso', 'Exemplo'], linhas: [
        ['limit', 'Limite da consulta. O valor máximo permitido é 100 e o padrão é 10.', 'limit=10'], ['page', 'Paginação da consulta.', 'page=1'],
        ['projection', 'Projeção da consulta, com os nomes dos campos separados por vírgula.', 'projection=id_empresa,nome,cnpj'],
        ['sort', 'Ordenação da consulta. Uma coluna sem ordenação é considerada ascendente.', 'sort=asc:id_empresa,desc:nome,cnpj'], ['distinct', 'Indica se a consulta utiliza distinct. O padrão é false.', 'distinct=true']] }],
  }];
  return r;
}

/* ------------------------------------------------------------------ Execução */

const catalogo = JSON.parse(await readFile(join(RAIZ, 'data/systems.json'), 'utf8'));
const pedidos = process.argv.slice(2);
for (const p of pedidos) if (!FONTES[p]) { console.error(`Documentação desconhecida: ${p}\nDisponíveis: ${Object.keys(FONTES).join(', ')}`); process.exit(1); }

for (const [id, f] of Object.entries(FONTES)) {
  if (pedidos.length && !pedidos.includes(id)) continue;
  if (!f.url) { console.log(`${id}: pulada. Informe o endereço do cliente em NETPACS_URL.`); continue; }
  const sistema = catalogo.sistemas.find(s => s.documentacoes.some(d => d.id === id));
  const ficha = sistema.documentacoes.find(d => d.id === id);
  const r = await f.ler(await baixar(f.url), f.opcoes, f.url);
  atribuirIds(r.modulos, f.opcoes.limiteId);
  const doc = {
    id, sistema: sistema.id, nome: ficha.nome, versao: r.versao || null,
    fonte: ficha.fonte, origemDosDados: f.origem || f.url, extraidoEm: new Date().toLocaleDateString('sv-SE'),
    urlBase: r.urlBase || f.opcoes.urlBase || null, descricao: r.descricao || null,
    autenticacao: ficha.autenticacao || null, limitacoes: [...(ficha.limitacoes || []), ...r.limitacoes],
    ...(r.guias && { guias: r.guias }), ...(r.erros && { erros: r.erros }), modulos: r.modulos,
  };
  const destino = join(RAIZ, 'data', ficha.arquivo);
  await mkdir(dirname(destino), { recursive: true });
  await writeFile(destino, `${JSON.stringify(doc, null, 1)}\n`);
  const total = r.modulos.reduce((n, m) => n + m.endpoints.length, 0);
  console.log(`${id}: ${total} endpoints em ${r.modulos.length} módulos → data/${ficha.arquivo}`);
}
