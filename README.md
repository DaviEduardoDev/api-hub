# API Hub Escallo

Portal estático de consulta às documentações das APIs usadas nas integrações da Escallo. Feito com HTML, CSS e JavaScript puro, sem backend, sem etapa de build e sem dependências externas.

O portal só exibe documentação. Ele não executa requisições nem guarda tokens.

| Sistema | Documentação | Endpoints | Arquivo |
|---|---|---:|---|
| Escallo | Escallo API | 86 | `data/escallo/escallo-api.json` |
| Feegow | Feegow API Oficial | 60 | `data/feegow/api-oficial.json` |
| Feegow | Feegow REST API | 92 | `data/feegow/rest-api.json` |
| TOTVS | Appointment API | 5 | `data/totvs/appointment.json` |
| DataSIGH | API de Integração | 76 | `data/datasigh/integracao.json` |
| DataSIGH | Web API | 56 | `data/datasigh/web-api.json` |
| Genesis | Clinux API | 34 | `data/clinux/api.json` |
| Animati | NETPACS API Gateway | 153 | `data/animati/netpacs.json` |

## Abrir no computador

O navegador bloqueia a leitura dos JSON quando o `index.html` é aberto com dois cliques. Use o servidor local (requer Node.js 18 ou mais novo):

```
node ferramentas/servir.mjs
```

Acesse `http://localhost:8080`.

## Estrutura

```text
api-hub/
├── index.html
├── assets/
│   ├── css/
│   │   ├── style.css          paleta, tipografia, estrutura e página inicial
│   │   ├── components.css     botões, tabelas, código, busca, cartões
│   │   └── responsive.css     tablet e celular
│   ├── js/
│   │   ├── app.js             rotas e páginas gerais
│   │   ├── data.js            leitura dos arquivos de dados
│   │   ├── navigation.js      menu lateral
│   │   ├── documentation.js   páginas de documentação e de endpoint
│   │   ├── search.js          pesquisa global e filtro por documentação
│   │   ├── favorites.js       favoritos (localStorage)
│   │   ├── code.js            destaque de sintaxe, árvore JSON e cURL
│   │   ├── json-ast.js        leitor de JSON que preserva o texto original
│   │   └── util.js            funções comuns
│   ├── fonts/  icons/  images/
├── data/
│   ├── systems.json           catálogo: sistemas, documentações e histórico
│   └── <sistema>/<doc>.json   conteúdo de cada documentação
└── ferramentas/               uso opcional, não é necessário para publicar
    ├── servir.mjs             servidor local
    ├── validar.mjs            confere os dados antes de publicar
    ├── extrair.mjs            refaz a extração das fontes oficiais
    ├── html.mjs  mascarar.mjs apoio ao extrator
```

Para incluir ou alterar conteúdo, mexa apenas em `data/`. Totais, menu, busca e páginas se ajustam sozinhos.

## Adicionar um sistema

Inclua um item na lista `sistemas` de `data/systems.json`:

```json
{
  "id": "novo-sistema",
  "nome": "Novo Sistema",
  "sigla": "NS",
  "descricao": "Descrição curta do sistema.",
  "documentacoes": []
}
```

O sistema já aparece no menu, com o aviso de que ainda não há documentação.

## Adicionar uma documentação

1. Inclua a ficha em `documentacoes`, dentro do sistema:

```json
{
  "id": "novo-sistema-api",
  "nome": "Novo Sistema API",
  "nomeCurto": "API",
  "arquivo": "novo-sistema/api.json",
  "resumo": "Frase sobre o que a documentação cobre.",
  "fonte": "https://endereco-da-fonte-oficial",
  "formato": "Coleção Postman",
  "atualizacao": { "data": "2026-12-28", "tipo": "De onde veio essa data." }
}
```

Sem data conhecida, remova `atualizacao`; o portal mostra "Não informado na documentação."

Se a fonte não tiver link público (um PDF, por exemplo), use `"fonte": null` e descreva-a em `"fonteDescricao"`. O botão da fonte original deixa de aparecer.

2. Crie `data/novo-sistema/api.json`:

```json
{
  "id": "novo-sistema-api",
  "urlBase": "https://servidor/api",
  "nome": "Novo Sistema API",
  "versao": null,
  "extraidoEm": "2026-12-28",
  "descricao": "<p>Descrição geral.</p>",
  "autenticacao": { "descricao": "<p>Como autenticar.</p>", "exemplo": "Authorization: <token>" },
  "limitacoes": [],
  "modulos": [
    { "id": "agendamentos", "nome": "Agendamentos", "endpoints": [] }
  ]
}
```

Para fluxos e regras gerais, a documentação aceita também `guias`: lista de `{ "titulo", "texto", "tabelas": [{ "titulo", "colunas", "linhas" }] }`. Nas células, `[nome](id-do-endpoint)` vira link. Há um exemplo em `data/clinux/api.json`.

3. Registre a mudança na lista `atualizacoes`, no fim de `data/systems.json`.

## Adicionar um endpoint

Inclua um item em `endpoints`, dentro do módulo. Só `id`, `nome` e `metodo` são obrigatórios. Omita o que a fonte não informa.

```json
{
  "id": "post-criar-agendamento",
  "nome": "Criar agendamento",
  "metodo": "POST",
  "url": "https://servidor/api/agendamentos",
  "descricao": "<p>O que o endpoint faz.</p>",
  "parametros": [
    { "nome": "paciente_id", "local": "body", "tipo": "integer", "obrigatorio": true, "descricao": "Código do paciente.", "exemplo": "15" }
  ],
  "headers": [{ "nome": "Authorization", "valor": "<token>" }],
  "corpo": [
    { "titulo": "Corpo da requisição", "exemplo": { "linguagem": "json", "conteudo": "{ \"paciente_id\": 15 }" } }
  ],
  "respostas": [
    { "codigo": "200", "titulo": "Sucesso", "exemplo": { "linguagem": "json", "conteudo": "{ \"id\": 1 }" } }
  ],
  "codigos": [{ "codigo": "200", "descricao": "Operação realizada." }]
}
```

| Campo | Observação |
|---|---|
| `id` | Letras minúsculas, números e hífen. Faz parte do link; mudar o `id` quebra links e favoritos salvos. |
| `local` | `path`, `query` ou `body`. |
| `obrigatorio` | `true` ou `false`. Omita se a fonte não informa. |
| `urlExemplo` | Opcional. URL com query string, usada no cURL. |
| `conteudo` | Texto. Dentro do JSON, escreva aspas como `\"` e quebras de linha como `\n`. |
| `linguagem` | `json`, `xml`, `html`, `http` ou `texto`. |
| `autenticacao` | Opcional. Texto para rotas que fogem da regra geral, como as públicas. |
| `causa` | Opcional, em `codigos`. O que provoca aquele erro. |
| `curl` | Opcional. Sem ele, o portal monta o cURL com método, URL, headers e corpo. |
| `observacoes` | Lista de textos exibidos como "Observação do portal". |
| `tabelas` | Tabelas de apoio: `{ "titulo", "colunas": [], "linhas": [[]] }`. |

## Atualizar informações

**À mão:** edite o arquivo da documentação, ajuste `extraidoEm` e a `atualizacao` em `systems.json`, e registre em `atualizacoes`.

**Pela fonte oficial:** todas as documentações podem ser extraídas de novo, menos a do Clinux, que veio de um PDF e é editada à mão:

```
node ferramentas/extrair.mjs                    todas
node ferramentas/extrair.mjs feegow-rest-api    apenas uma
```

A NETPACS não tem um endereço único. Informe o de um cliente antes de extrair (PowerShell):

```
$env:NETPACS_URL = 'https://servidor-do-cliente/api-gateway'
node ferramentas/extrair.mjs netpacs-api
```

O endereço serve só para baixar a especificação e não é gravado nos arquivos. Não o escreva no código nem nos dados: o repositório é público.

> A extração regrava o arquivo inteiro. Edições feitas à mão nele são perdidas.

A data em `atualizacao` não muda sozinha: confira na fonte e ajuste em `systems.json`.

**Antes de publicar, sempre:**

```
node ferramentas/validar.mjs
```

Ele acusa JSON inválido, ids repetidos, campos faltando e valores com cara de token, CPF, e-mail ou celular. Nomes de pessoas não são detectados: revise os exemplos novos.

### Dados pessoais e credenciais

Algumas fontes trazem dados de pessoas e tokens nos exemplos. O extrator mascara esses valores e mantém nomes de campos e estrutura. As regras ficam em `ferramentas/mascarar.mjs`. O portal avisa em cada exemplo mascarado ou reduzido.

## Publicar no GitHub Pages

1. Crie um repositório no GitHub, por exemplo `api-hub`.
2. Na pasta do projeto:

```
git init -b main
git add .
git commit -m "Primeira versão do API Hub"
git remote add origin https://github.com/SUA-ORGANIZACAO/api-hub.git
git push -u origin main
```

3. No repositório, abra **Settings → Pages**. Em **Source**, escolha **Deploy from a branch**, branch `main`, pasta `/ (root)`, e salve.
4. Em alguns minutos o portal fica em `https://SUA-ORGANIZACAO.github.io/api-hub/`.

Para atualizar, repita `git add`, `git commit` e `git push`.

O site publicado no GitHub Pages é público. No plano gratuito, o repositório também precisa ser público.

Todos os caminhos são relativos e a navegação usa `#/`, então o portal funciona em qualquer nome de repositório e os links diretos não geram erro 404. O arquivo `.nojekyll` deve ser mantido.

## Limitações conhecidas das fontes

- **Escallo API:** não descreve tipo nem obrigatoriedade dos parâmetros.
- **Feegow API Oficial:** não informa obrigatoriedade. Três itens não têm URL (Busca Telefone, Verificar Eligibilidade e migrate). Parte das URLs usa `localhost:8000` na fonte; o portal mostra o prefixo oficial e avisa.
- **Feegow REST API:** só marca parâmetros opcionais. Em quatro endpoints de Estoque, a fonte cita dois caminhos diferentes.
- **TOTVS:** o link oficial abre um site que lê o JSON do repositório público da TOTVS no GitHub; os dados vêm de lá. A fonte traz schemas, sem exemplos.
- **DataSIGH API de Integração:** a fonte não publica data de atualização.
- **DataSIGH Web API:** não descreve tipos, e parte dos endpoints não tem exemplo de resposta. A fonte não tem módulos; o agrupamento foi feito pelo caminho da URL.
- **Clinux API:** a fonte é um PDF sem link público. Não informa tipos, e só as rotas de login e de versão têm exemplo de resposta. A rota `getToken` não tem seção própria no guia; os dados vêm do exemplo da `doJsonDownload`.
- **NETPACS API Gateway:** o endereço muda por cliente, então não há link da fonte. A especificação não descreve as respostas nem o formato do token, e a versão pode variar entre clientes.

## Licenças de terceiros

Fontes Schibsted Grotesk e JetBrains Mono (SIL Open Font License) e ícones Lucide (ISC). Os textos das licenças estão em `assets/fonts` e `assets/icons`.
