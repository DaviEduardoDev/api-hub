/**
 * Proteção dos exemplos antes da publicação.
 *
 * As coleções de origem trazem tokens de acesso e dados de pessoas reais em
 * algumas respostas. O portal é público, então esses VALORES são mascarados.
 * Nomes de campos, tipos e estrutura não são alterados.
 */
import { lerJson, escreverJson, tentarLerJson } from '../assets/js/json-ast.js';

const NOME = '[nome omitido]', EMAIL = '[e-mail omitido]', CRED = '[credencial omitida]', TEXTO = '[texto omitido]', ENDERECO = '[endereço omitido]';
const LIMITE = 24000;

const chaveLimpa = k => k.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const zerar = s => s.replace(/\d/g, '0');
const jaMascarado = s => !s.trim() || /^[*\-\s().@/:]+$/.test(s) || /^\[.*omitid[oa].*\]$/.test(s);

const RE = {
  jwt: /eyJ[\w-]{8,}\.[\w-]{8,}(?:\.[\w-]+)?/g,
  email: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,
  cpf: /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g,
  fone: /\(?\b\d{2}\)?[ -]?9?\d{4}-\d{4}\b/g,
  assinada: /(https?:\/\/[^\s"?]+)\?[^\s"]*(?:X-Amz-|Signature=|token=)[^\s"]*/gi,
  hostInterno: /(?:https?:\/\/)?escallo-dev[\w.-]*/g,
  saudacao: /\b(Ol[áa]|Oi|Prezad[oa])\s+(?!Maria\b)[A-ZÀ-Ú][\wà-ú]+/g,
};

const K = {
  credencial: /^(token|accesstoken|xaccesstoken|senha|password|secret|apikey|hash)$/,
  documento: /(cpf|cnpj|^rg$|passaporte|^cns$|^documento$|^document$|^documentos$)/,
  fone: /(telefone|celular|cellphone|whatsapp|^phone|^fone|^contato$|^numero$|^origem$|^destino$|callerid|^src$|^dst$|^tel\d$|^cel\d$|contatonovo|canalcliente|^cliente$|^numeroorigem$|^numerodestino$)/,
  nascimento: /(nascimento|birth|datanasc)/,
  endereco: /^(endereco|logradouro|address|rua|bairro|complemento|cep|enderecocompleto|bairro\d|endereco\d|streetaddress|neighborhood|zipcode|additionaladdressline\d)$/,
  pessoa: /(paciente|cliente|profissional|medico|patient|responsavel|titular|solicitante|proposer|executante|agente|avaliador|contato|usuario|user|dependente|funcionario|holder|depositor)/,
  nome: /(nome|name)/,
  nomeDireto: /^(nomepaciente|nomeprofissional|nomemae|nomepai|nomesocial|nomecompleto|nomecliente|nomecontato|nomeusuario|patientname|proposername|agente|agentenome|cliente|paciente|profissional|medico|avaliador|usuario|remetente|titular|solicitante|responsavel|nomeagente|contatonome|fullname|nomeresponsavel|nomeoriginal|executante|usuarioatendeu|agendadopor|entidade)$/,
  naoPessoa: /(arquivo|convenio|procedimento|especialidade|unidade|fila|pausa|midia|campanha|tabela|fantasia|grupo|status|report)/,
};

/** Nomes que a própria fonte já usa como marcador, como "Cliente A" ou "João Teste". */
const generico = s => /^(cliente|agente|paciente|usu[áa]rio|profissional|nome|sem agente|none)\b|teste|lorem ipsum|exemplo|^\d+ - agente/i.test(s);

const objetoDePessoa = no => no.e.some(([k]) => /^(cpf|cpfpaciente|nascimento|datanascimento|sexo|sexoid|genero|crm|conselho|conselhoid|documentos?|documentoconselho|celular|celulares|telefones|email|phone|cellphone|document|prontuario|tratamento|profissionalid|pacienteid|patientid|tipoagente|percentualpausa)$/.test(chaveLimpa(k)))
  // Linha de agente nos relatórios da Escallo: nome, codigo e tempoMedio.
  || ['codigo', 'tempoMedio', 'nome'].every(c => no.e.some(([k]) => k === c));

function mascararTexto(s) {
  return s
    .replace(RE.jwt, CRED).replace(RE.assinada, `$1?${CRED}`).replace(RE.email, EMAIL)
    .replace(RE.cpf, zerar).replace(RE.fone, zerar).replace(RE.hostInterno, 'ESCALLO-HOST')
    .replace(RE.saudacao, `$1 ${NOME}`).replace(/^0[1-9]\d{9,10}$/, zerar);
}

/** Mantém códigos ao final, como em "Fulano (3333)" → "[nome omitido] (3333)". */
function mascararNome(s) {
  if (jaMascarado(s) || /^\d+$/.test(s.trim()) || generico(s)) return s;
  const fim = /\s*\(\d+\)\s*$|\s- [\d.-]{11,14}$/.exec(s);
  if (fim && fim[0].includes('- ')) return `${NOME}${zerar(fim[0])}`;
  return NOME + (fim ? ` ${fim[0].trim()}` : '');
}

export function mascararCampo(nome, valor, { pessoa = false, clinico = false } = {}) {
  if (typeof valor !== 'string' || !valor) return valor;
  const k = chaveLimpa(nome);
  if (jaMascarado(valor)) return valor;
  if (K.credencial.test(k) && valor.length > 12) return CRED;
  if (K.documento.test(k) && /\d{5}/.test(valor)) return zerar(valor);
  if (K.nascimento.test(k)) return zerar(valor);
  if (K.fone.test(k) && /^[\d\s()+\-,]{8,}$/.test(valor)) return zerar(valor);
  if (clinico && /^(paciente|patient)id$/.test(k)) return zerar(valor);
  if (K.endereco.test(k)) return ENDERECO;
  if (K.nomeDireto.test(k) || (/(origem|destino)$/.test(k) && /^[A-Za-zÀ-ú].*\(\d+\)$/.test(valor))) return mascararNome(valor);
  if (clinico && k === 'nomeunidade') return '[unidade omitida]';
  if (K.nome.test(k) && !K.naoPessoa.test(k) && (K.pessoa.test(k) || (pessoa && /^(nome|name)$/.test(k)))) return mascararNome(valor);
  if (/^[A-Za-z0-9+/=\s]{400,}$/.test(valor) || /^data:[\w/+.-]+;base64,/.test(valor)) return `[conteúdo binário omitido: ${valor.length.toLocaleString('pt-BR')} caracteres]`;
  if (clinico && (valor.length > 60 || /<[a-z]/i.test(valor) || /^(obs|observacao|observacoes|notas|descricao|diagnostico|texto|conteudo|value|valor|resposta|titulo|conclusao|laudo|prescricao|medicamento|posologia)$/.test(k) && /[a-z]{3}/i.test(valor))) return TEXTO;
  return mascararTexto(valor);
}

function percorrer(no, chave, opc) {
  if (no.t === 'str') return { t: 'str', v: mascararCampo(chave, no.v, opc) };
  if (no.t === 'lit') {
    const k = chaveLimpa(chave);
    if (opc.clinico && /^(paciente|patient)id$/.test(k) && /^\d+$/.test(no.v)) return { t: 'lit', v: '0' };
    return /^\d{8,}$/.test(no.v) && (K.documento.test(k) || K.fone.test(k)) ? { t: 'lit', v: '0' } : no;
  }
  if (no.t === 'arr') return { t: 'arr', i: no.i.map(x => percorrer(x, chave, opc)) };
  const pessoa = objetoDePessoa(no) || K.pessoa.test(chaveLimpa(chave));
  // Pares { variavel: "AGENTE", valor: "Fulano" }
  const variavel = no.e.find(([k]) => k === 'variavel')?.[1].v;
  if (/^(agente|nome|cliente|contato)$/i.test(variavel || '')) return { t: 'obj', e: no.e.map(([k, v]) => [k, k === 'valor' && v.t === 'str' ? { t: 'str', v: mascararNome(v.v) } : v]) };
  return { t: 'obj', e: no.e.map(([k, v]) => [mascararTexto(k), percorrer(v, k, { ...opc, pessoa })]) };
}

function reduzir(no, max) {
  if (no.t === 'arr') return { t: 'arr', i: no.i.slice(0, max).map(x => reduzir(x, max)) };
  if (no.t === 'obj') {
    // Objetos muito largos são listas indexadas (por data, por id), não registros.
    const largo = no.e.length > 80 || (no.e.length > max && no.e.every(([k]) => /^[\d:/-]+$/.test(k)));
    return { t: 'obj', e: (largo ? no.e.slice(0, max) : no.e).map(([k, v]) => [k, reduzir(v, max)]) };
  }
  if (no.t === 'str' && no.v.length > 400) return { t: 'str', v: `${no.v.slice(0, 160)}… [texto truncado]` };
  return no;
}

/**
 * Prepara um exemplo para publicação.
 * Devolve { conteudo, linguagem, mascarado, reduzido }.
 */
export function prepararExemplo(bruto, { mascarar = true, clinico = false } = {}) {
  const texto = (bruto || '').replace(/\r\n?/g, '\n').trim();
  if (!texto) return null;
  let no = tentarLerJson(texto);
  const saida = {};

  if (!no) {
    const pessoa = /"(cpf|sexo|conselho|email|celular)"/.test(texto);
    let t = mascarar ? mascararTexto(texto).replace(/("([^"\n]+)"\s*:\s*")((?:[^"\\\n]|\\.)*)"/g, (_, ini, k, v) => `${ini}${mascararCampo(k, v, { clinico, pessoa })}"`) : texto;
    saida.mascarado = t !== texto;
    if (t.length > LIMITE) { saida.reduzido = texto.length; t = `${t.slice(0, 6000)}\n… [conteúdo truncado]`; }
    saida.conteudo = t;
    saida.linguagem = /^\s*<\?xml/.test(t) ? 'xml' : /^\s*</.test(t) ? 'html' : /^\s*[{[]/.test(t) ? 'json' : 'texto';
    return saida;
  }

  saida.linguagem = 'json';
  const antes = escreverJson(no);
  if (antes.length > LIMITE) {
    let menor = no;
    for (const max of [3, 2, 1]) { menor = reduzir(no, max); if (escreverJson(menor).length <= LIMITE) break; }
    no = menor;
    saida.reduzido = texto.length;
  }
  if (mascarar) {
    const original = escreverJson(no);
    no = percorrer(no, '', { clinico });
    saida.mascarado = escreverJson(no) !== original;
  }
  saida.conteudo = escreverJson(no);
  return saida;
}

export { lerJson, mascararTexto };
