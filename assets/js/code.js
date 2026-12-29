/** Blocos de código: destaque de sintaxe, árvore JSON recolhível e cURL. */
import { esc, icone, botaoCopiar } from './util.js';
import { tentarLerJson } from './json-ast.js';

const marca = (classe, t) => `<span class="${classe}">${esc(t)}</span>`;

/** Percorre o texto com uma expressão e aplica classes por grupo. */
function colorir(texto, re, classes) {
  let fim = 0, html = '';
  for (const m of texto.matchAll(re)) {
    html += esc(texto.slice(fim, m.index));
    const i = m.slice(1).findIndex(g => g !== undefined);
    html += marca(classes[i], m[0]);
    fim = m.index + m[0].length;
  }
  return html + esc(texto.slice(fim));
}

const LINGUAGENS = {
  json: [/("(?:[^"\\\n]|\\.)*"(?=\s*:))|("(?:[^"\\\n]|\\.)*")|(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(-?\b\d+(?:\.\d+)?\b|\btrue\b|\bfalse\b|\bnull\b)/g, ['c-chave', 'c-texto', 'c-nota', 'c-valor']],
  curl: [/(^curl\b)|((?<=\s)--?[a-z][\w-]*)|('(?:[^']|'\\'')*')|(\b(?:GET|POST|PUT|PATCH|DELETE)\b)/g, ['c-cmd', 'c-chave', 'c-texto', 'c-valor']],
  http: [/(^(?:GET|POST|PUT|PATCH|DELETE)\b)|(^[\w-]+(?=:\s))|(https?:\/\/\S+)/gm, ['c-cmd', 'c-chave', 'c-texto']],
  xml: [/(<!--[\s\S]*?-->)|(<\/?[\w:.-]+|\/?>|\?>|<\?[\w]+)|("[^"]*")/g, ['c-nota', 'c-chave', 'c-texto']],
};
LINGUAGENS.html = LINGUAGENS.xml;

export const destacar = (texto, ling) => LINGUAGENS[ling] ? colorir(texto, ...LINGUAGENS[ling]) : esc(texto);

/** Árvore JSON com <details>, que recolhe e expande sem script extra. */
function arvore(no, chave, virgula) {
  const k = chave === null ? '' : `${marca('c-chave', JSON.stringify(chave))}: `, v = virgula ? ',' : '';
  if (no.t === 'str') return `<div class="jl">${k}${marca('c-texto', JSON.stringify(no.v))}${v}</div>`;
  if (no.t === 'lit') return `<div class="jl">${k}${marca('c-valor', no.v)}${v}</div>`;
  const obj = no.t === 'obj', filhos = obj ? no.e : no.i, [a, f] = obj ? '{}' : '[]';
  if (!filhos.length) return `<div class="jl">${k}${a}${f}${v}</div>`;
  const dentro = filhos.map((x, i) => obj ? arvore(x[1], x[0], i < filhos.length - 1) : arvore(x, null, i < filhos.length - 1)).join('');
  const n = filhos.length, conta = obj ? (n === 1 ? 'campo' : 'campos') : (n === 1 ? 'item' : 'itens');
  return `<details class="jd" open><summary>${k}${a}<span class="jr"> ${n} ${conta} ${f}${v}</span></summary><div class="ji">${dentro}</div><div class="jl jf">${f}${v}</div></details>`;
}

const NOMES = { json: 'JSON', curl: 'cURL', http: 'HTTP', xml: 'XML', html: 'HTML', texto: 'Texto' };

export function blocoCodigo(texto, ling, { rotulo } = {}) {
  const no = ling === 'json' ? tentarLerJson(texto) : null;
  const recolhivel = no && no.t !== 'str' && no.t !== 'lit';
  return `<div class="codigo">
    <div class="codigo-topo"><span>${esc(rotulo || NOMES[ling] || ling)}</span>
      ${recolhivel ? `<button type="button" data-json="recolher">${icone('fold-vertical')}<span>Recolher</span></button>` : ''}
      ${botaoCopiar(texto, 'Copiar')}
    </div>
    ${recolhivel ? `<div class="codigo-corpo json" tabindex="0">${arvore(no, null, false)}</div>` : `<pre class="codigo-corpo" tabindex="0"><code>${destacar(texto, ling)}</code></pre>`}
  </div>`;
}

/** Recolhe tudo abaixo do primeiro nível ou volta a expandir. */
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-json]'); if (!b) return;
  const recolher = b.dataset.json === 'recolher';
  const nos = [...b.closest('.codigo').querySelectorAll('.jd')];
  nos.forEach((d, i) => { d.open = i === 0 || !recolher; });
  b.dataset.json = recolher ? 'expandir' : 'recolher';
  b.innerHTML = `${icone(recolher ? 'unfold-vertical' : 'fold-vertical')}<span>${recolher ? 'Expandir' : 'Recolher'}</span>`;
});

/** Monta o cURL só com o que está documentado: método, URL, headers e corpo. */
export function montarCurl(e) {
  if (e.curl) return e.curl;
  if (!e.url) return null;
  const aspas = s => `'${s.replace(/'/g, "'\\''")}'`;
  const corpo = e.corpo?.[0]?.exemplo, form = corpo?.formulario;
  const linhas = [`curl --request ${e.metodo}`, `--url ${aspas(e.urlExemplo || e.url)}`];
  for (const h of e.headers || []) if (!/^host$/i.test(h.nome) && !(form && /^content-type$/i.test(h.nome))) linhas.push(`--header ${aspas(`${h.nome}: ${h.valor ?? ''}`)}`);
  // Envio de arquivo: o próprio curl define o Content-Type.
  if (form) for (const l of corpo.conteudo.split('\n')) linhas.push(`--form ${aspas(l)}`);
  else if (corpo) linhas.push(`--data ${aspas(corpo.conteudo)}`);
  return linhas.join(' \\\n  ');
}
