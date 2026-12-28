/**
 * Leitor de JSON que preserva o texto original dos números, a ordem e as
 * chaves repetidas (o JSON.parse nativo perde "40.00" e chaves duplicadas).
 * É usado pelo portal, para a árvore recolhível, e pelo extrator de dados.
 *
 * Nós: { t: 'obj', e: [[chave, nó]] } | { t: 'arr', i: [nó] }
 *      { t: 'str', v: 'texto' }       | { t: 'lit', v: '12.50' | 'true' | 'null' }
 */
export function lerJson(texto) {
  let p = 0;
  const erro = () => { throw new SyntaxError(`JSON inválido na posição ${p}`); };
  const espaco = () => { while (p < texto.length && /[\s\uFEFF]/.test(texto[p])) p++; };

  const cadeia = () => {
    const inicio = p++;
    while (p < texto.length && texto[p] !== '"') p += texto[p] === '\\' ? 2 : 1;
    if (texto[p++] !== '"') erro();
    const bruto = texto.slice(inicio, p);
    try { return JSON.parse(bruto); } catch {
      // Tolera quebras de linha reais dentro do texto, comuns em exemplos.
      try { return JSON.parse(bruto.replace(/\r/g, '\\r').replace(/\n/g, '\\n').replace(/\t/g, '\\t')); } catch { return erro(); }
    }
  };

  const valor = () => {
    espaco();
    const c = texto[p];
    if (c === '{') {
      p++; const e = []; espaco();
      if (texto[p] === '}') { p++; return { t: 'obj', e }; }
      for (;;) {
        espaco(); if (texto[p] !== '"') erro();
        const chave = cadeia(); espaco();
        if (texto[p++] !== ':') erro();
        e.push([chave, valor()]); espaco();
        if (texto[p] === ',') { p++; continue; }
        if (texto[p] === '}') { p++; return { t: 'obj', e }; }
        erro();
      }
    }
    if (c === '[') {
      p++; const i = []; espaco();
      if (texto[p] === ']') { p++; return { t: 'arr', i }; }
      for (;;) {
        i.push(valor()); espaco();
        if (texto[p] === ',') { p++; continue; }
        if (texto[p] === ']') { p++; return { t: 'arr', i }; }
        erro();
      }
    }
    if (c === '"') return { t: 'str', v: cadeia() };
    const m = /^(-?\d+(\.\d+)?([eE][+-]?\d+)?|true|false|null)/.exec(texto.slice(p, p + 60));
    if (!m) erro();
    p += m[0].length;
    return { t: 'lit', v: m[0] };
  };

  const raiz = valor(); espaco();
  if (p < texto.length) erro();
  return raiz;
}

export function escreverJson(no, recuo = 0) {
  const pad = '  '.repeat(recuo), dentro = '  '.repeat(recuo + 1);
  if (no.t === 'str') return JSON.stringify(no.v);
  if (no.t === 'lit') return no.v;
  if (no.t === 'arr') {
    if (!no.i.length) return '[]';
    return `[\n${no.i.map(x => dentro + escreverJson(x, recuo + 1)).join(',\n')}\n${pad}]`;
  }
  if (!no.e.length) return '{}';
  return `{\n${no.e.map(([k, v]) => `${dentro}${JSON.stringify(k)}: ${escreverJson(v, recuo + 1)}`).join(',\n')}\n${pad}}`;
}

export function tentarLerJson(texto) {
  try { return lerJson(texto); } catch { return null; }
}
