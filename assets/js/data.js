/** Carrega o catálogo (data/systems.json) e os arquivos de cada documentação. */

export let catalogo = { sistemas: [], atualizacoes: [] };
const docs = new Map();      // id → documentação carregada
const pedidos = new Map();   // id → promessa em andamento

async function lerArquivo(caminho) {
  const r = await fetch(`data/${caminho}`, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`Não foi possível ler data/${caminho} (erro ${r.status}).`);
  try { return await r.json(); } catch { throw new Error(`O arquivo data/${caminho} não contém um JSON válido.`); }
}

export async function carregarCatalogo() {
  catalogo = { atualizacoes: [], ...await lerArquivo('systems.json') };
  return catalogo;
}

export const sistema = id => catalogo.sistemas.find(s => s.id === id);
export const fichas = () => catalogo.sistemas.flatMap(s => s.documentacoes.map(d => ({ ...d, sistema: s })));
export const ficha = id => fichas().find(d => d.id === id);
export const doc = id => docs.get(id);
export const nomeCurto = d => d.nomeCurto || d.nome;

export function carregarDoc(id) {
  if (!pedidos.has(id)) {
    const f = ficha(id);
    pedidos.set(id, !f ? Promise.reject(new Error('Documentação não encontrada.')) : lerArquivo(f.arquivo).then(d => {
      d.id = id; d.ficha = f; d.porId = new Map();
      for (const m of d.modulos) for (const e of m.endpoints) d.porId.set(e.id, { ...e, modulo: m });
      docs.set(id, d);
      return d;
    }).catch(e => { pedidos.delete(id); throw e; }));
  }
  return pedidos.get(id);
}

export const carregarTodas = () => Promise.allSettled(fichas().map(f => carregarDoc(f.id)));

/** Total de endpoints, ou null enquanto o arquivo não foi carregado. */
export const totalDoc = id => docs.get(id)?.porId.size ?? null;
export const totalSistema = s => s.documentacoes.reduce((n, d) => n === null || totalDoc(d.id) === null ? null : n + totalDoc(d.id), 0);
