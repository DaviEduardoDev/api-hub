#!/usr/bin/env node
/**
 * Confere os arquivos de dados antes de publicar: node ferramentas/validar.mjs
 * Acusa JSON inválido, campos obrigatórios ausentes, ids repetidos e valores
 * com cara de credencial ou dado pessoal.
 */
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DADOS = join(dirname(fileURLToPath(import.meta.url)), '../data');
const erros = [], avisos = [];
const ler = async f => { try { return JSON.parse(await readFile(join(DADOS, f), 'utf8')); } catch (e) { erros.push(`data/${f}: ${e.message}`); return null; } };

const SENSIVEL = [
  ['token JWT', /eyJ[\w-]{8,}\.[\w-]{8,}/g],
  ['CPF', /\b(?!000\.000\.000-00)\d{3}\.\d{3}\.\d{3}-\d{2}\b/g],
  ['e-mail', /[\w.+-]+@(?!exemplo\.|example\.)[\w-]+(?:\.[\w-]+)+/g],
  ['celular', /\b(?:55)?[1-9][1-9]9[6-9]\d{7}\b/g],
];
// Exemplos que a própria fonte declara como fictícios.
const FICTICIOS = new Set(['529.982.247-25', '11999999999', '5511999999999', '111.222.333-00', '99988877766', '99999999988', 'nome@email.com', 'paciente@operadora.com']);

const cat = await ler('systems.json');
const ids = new Set();
let total = 0;
for (const s of cat?.sistemas || []) {
  for (const c of ['id', 'nome', 'descricao', 'documentacoes']) if (!s[c]) erros.push(`systems.json: sistema "${s.id || '?'}" sem "${c}"`);
  for (const f of s.documentacoes || []) {
    for (const c of ['id', 'nome', 'arquivo']) if (!f[c]) erros.push(`systems.json: documentação "${f.id || '?'}" sem "${c}"`);
    if (!f.fonte && !f.fonteDescricao) erros.push(`systems.json: documentação "${f.id || '?'}" precisa de "fonte" (link) ou "fonteDescricao" (texto)`);
    if (ids.has(f.id)) erros.push(`systems.json: id de documentação repetido: ${f.id}`);
    ids.add(f.id);
    const d = f.arquivo && await ler(f.arquivo); if (!d) continue;
    if (!Array.isArray(d.modulos)) { erros.push(`${f.arquivo}: falta a lista "modulos"`); continue; }
    const eps = new Set(), mods = new Set(); let n = 0;
    for (const m of d.modulos) {
      if (!m.id || !m.nome || !Array.isArray(m.endpoints)) { erros.push(`${f.arquivo}: módulo "${m.nome || '?'}" precisa de id, nome e endpoints`); continue; }
      if (mods.has(m.id)) erros.push(`${f.arquivo}: id de módulo repetido: ${m.id}`); mods.add(m.id);
      for (const e of m.endpoints) {
        n++;
        if (!e.id || !e.nome || !e.metodo) erros.push(`${f.arquivo}: endpoint "${e.nome || e.id || '?'}" precisa de id, nome e metodo`);
        if (!/^[a-z0-9-]+$/.test(e.id || '') || ['m', 'erros'].includes(e.id)) erros.push(`${f.arquivo}: id inválido: "${e.id}" (use letras minúsculas, números e hífen)`);
        if (eps.has(e.id)) erros.push(`${f.arquivo}: id de endpoint repetido: ${e.id}`); eps.add(e.id);
        for (const x of [...(e.corpo || []), ...(e.respostas || [])]) if (x.exemplo && typeof x.exemplo.conteudo !== 'string') erros.push(`${f.arquivo}: ${e.id}: "exemplo.conteudo" deve ser texto`);
        const texto = JSON.stringify(e);
        for (const [nome, re] of SENSIVEL) for (const v of new Set(texto.match(re) || [])) if (!FICTICIOS.has(v)) avisos.push(`${f.arquivo}: ${e.id}: possível ${nome}: ${v.slice(0, 24)}`);
      }
    }
    for (const g of d.guias || []) for (const t of g.tabelas || []) for (const [, nome, id] of JSON.stringify(t.linhas).matchAll(/\[([^\][]+)\]\(([a-z0-9-]+)\)/g)) if (!eps.has(id)) erros.push(`${f.arquivo}: guia "${g.titulo}": o link ${nome} aponta para um endpoint inexistente: ${id}`);
    total += n;
    console.log(`${f.id.padEnd(22)} ${String(n).padStart(4)} endpoints  ${String(d.modulos.length).padStart(3)} módulos`);
  }
}
for (const a of cat?.atualizacoes || []) for (const id of a.documentacoes || []) if (!ids.has(id)) erros.push(`systems.json: atualização cita documentação inexistente: ${id}`);
console.log(`${'Total'.padEnd(22)} ${String(total).padStart(4)} endpoints`);
if (avisos.length) console.log(`\nRevisar antes de publicar:\n- ${avisos.join('\n- ')}`);
if (erros.length) { console.error(`\nErros:\n- ${erros.join('\n- ')}`); process.exit(1); }
console.log(avisos.length ? '\nSem erros de estrutura.' : '\nTudo certo.');
