#!/usr/bin/env node
/** Servidor local para testar o portal: node ferramentas/servir.mjs [porta] */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..'), porta = Number(process.argv[2]) || 8080;
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

createServer(async (req, res) => {
  try {
    const caminho = decodeURIComponent(new URL(req.url, 'http://local').pathname);
    const arquivo = normalize(join(RAIZ, caminho.endsWith('/') ? `${caminho}index.html` : caminho));
    if (!arquivo.startsWith(normalize(RAIZ) + sep)) throw new Error('fora da pasta');
    // Pastas e arquivos ocultos (.git, por exemplo) nunca são entregues, nem pelo nome curto do Windows (git~1).
    if (arquivo.slice(normalize(RAIZ).length).split(sep).some(p => p.startsWith('.') || p.includes('~'))) throw new Error('oculto');
    const corpo = await readFile(arquivo);
    res.writeHead(200, { 'Content-Type': TIPOS[extname(arquivo)] || 'application/octet-stream' }).end(corpo);
  } catch { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Não encontrado'); }
}).listen(porta, '127.0.0.1', () => console.log(`Portal em http://localhost:${porta}  (Ctrl+C para parar)`));
