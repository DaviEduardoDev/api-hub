/** Utilitários de texto e HTML para o extrator. */

export const decodificar = s => s
  .replace(/&quot;/g, '"').replace(/&#x27;|&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&');

export const textoPuro = h => decodificar((h || '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

export const escapar = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const PERMITIDAS = new Set(['p', 'strong', 'b', 'em', 'i', 'code', 'ul', 'ol', 'li', 'br', 'a']);

/** Mantém só formatação simples; remove atributos, exceto links http(s). */
export function limparHtml(h) {
  return (h || '')
    .replace(/<!--[\s\S]*?-->|<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<(\/?)([a-z][a-z0-9]*)([^>]*)>/gi, (_, fecha, tag, attrs) => {
      tag = tag.toLowerCase();
      if (!PERMITIDAS.has(tag)) return '';
      if (tag !== 'a') return tag === 'br' ? '<br>' : `<${fecha}${tag}>`;
      if (fecha) return '</a>';
      const url = /href="(https?:\/\/[^"]+)"/i.exec(attrs);
      return url ? `<a href="${url[1]}" target="_blank" rel="noopener noreferrer">` : '<a>';
    })
    .replace(/<a>([\s\S]*?)<\/a>/g, '$1')
    .replace(/<p>(\s|&nbsp;|\u00a0)*<\/p>/g, '')
    .replace(/\s*\n\s*/g, ' ').trim();
}

/** Markdown mínimo usado nas descrições OpenAPI: parágrafos, **negrito** e `código`. */
export const markdown = s => (s || '').trim().split(/\n{2,}/).filter(Boolean)
  .map(p => `<p>${escapar(p).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>')}</p>`).join('');

export function lerTabela(h) {
  const linhas = [...h.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(m => [...m[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map(c => c[1]));
  return { colunas: (linhas[0] || []).map(textoPuro), linhas: linhas.slice(1) };
}

export const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Converte linhas "Parâmetro | Tipo | Descrição" em parâmetros. */
export function linhasParaParametros(linhas) {
  return linhas.filter(l => textoPuro(l[0])).map(([nome, tipo, desc]) => {
    // A fonte às vezes escreve "(opcional ...)" ou "*" junto do nome, sem formatação.
    nome = nome.replace(/(\(opcional[^)]*\))(?!\s*<\/em>)/i, '<em>$1</em>').replace(/\s\*\s*$/, ' <em>(marcado com * na fonte)</em>');
    const notas = [...nome.matchAll(/<em>([\s\S]*?)<\/em>/g)].map(m => textoPuro(m[1]));
    const tudo = `${textoPuro(nome)} ${textoPuro(desc)}`;
    const nota = notas.filter(n => !/^\(?opcional\)?$/i.test(n)).join(' ');
    const descricao = [limparHtml(desc).replace(/<br>\s*<em>\(opcional\)<\/em>/i, ''), nota && `<em>${escapar(nota)}</em>`].filter(Boolean).join(' ');
    return {
      nome: textoPuro(nome.replace(/<em>[\s\S]*?<\/em>/g, '')),
      tipo: textoPuro(tipo) || null,
      obrigatorio: /\(\s*(não obrigat|opcional)/i.test(tudo) ? false : /obrigat[óo]ri/i.test(tudo) && !/não (é )?obrigat/i.test(tudo) ? true : null,
      descricao: descricao || null,
    };
  });
}

export const ehTabelaDeCodigos = t => t.linhas.length > 0 && t.linhas.every(l => /^\s*[1-5](\d\d|xx)\s*$/i.test(textoPuro(l[0])));
export const linhasParaCodigos = ls => ls.map(([c, tipo, desc]) => ({ codigo: textoPuro(c), tipo: textoPuro(tipo) || null, descricao: limparHtml(desc) || null }));
