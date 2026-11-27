/* Painel UP Contact: lê e grava os dados do Agente de Clientes no repositório
   privado do GitHub, com a chave que o próprio CEO cola neste navegador. */
'use strict';

const CONFIG = {
  dono: 'wendelgonzaga81-alt',
  repo: 'Agente-de-clientes',
  ramo: 'main',
  fluxos: { prospeccao: 'prospeccao.yml', envio: 'enviar-emails.yml', respostas: 'respostas.yml' },
  nomeFluxo: { 'prospeccao.yml': 'Prospecção', 'enviar-emails.yml': 'Envio de e-mails', 'respostas.yml': 'Busca de respostas' },
  arquivos: { leads: 'leads/leads.csv', mensagens: 'leads/mensagens.json', envios: 'leads/envios.json' },
  limiteEmailsDia: 20,
};
const CHAVE_TOKEN = 'upcontact.painel.token';
const COLUNAS = ['Empresa', 'Status', 'Fit', 'Nicho', 'Cidade/UF', 'Decisor', 'Cargo', 'WhatsApp', 'E-mail', 'Site',
  'Sinais encontrados', 'Canal', 'Data da pesquisa', 'Data do 1º contato', 'Data da resposta', 'Resposta',
  'Próximo passo', 'Data do próximo passo', 'Fonte dos dados', 'Observações'];

/* Funil e desfechos. "passo" é a posição no funil (para os pontinhos). */
const STATUS = {
  'Novo': { tom: 'novo', passo: 1 },
  'Aprovado': { tom: 'fila', passo: 1, rotulo: 'Na fila de envio' },
  'Contatado': { tom: 'contato', passo: 2 },
  'Respondeu': { tom: 'resposta', passo: 3 },
  'Reunião marcada': { tom: 'resposta', passo: 4 },
  'Proposta enviada': { tom: 'resposta', passo: 5 },
  'Fechado': { tom: 'ganho', passo: 6 },
  'Não interessado': { tom: 'perdido', passo: 0 },
  'Sem resposta': { tom: 'perdido', passo: 0 },
  'Erro no envio': { tom: 'erro', passo: 1 },
};
const FUNIL = ['Novo', 'Contatado', 'Respondeu', 'Reunião marcada', 'Proposta enviada', 'Fechado'];
const NOME_ETAPA = { 'Novo': 'Encontrados', 'Contatado': 'Contatados', 'Respondeu': 'Responderam', 'Reunião marcada': 'Reunião', 'Proposta enviada': 'Proposta', 'Fechado': 'Fechados' };
const DESFECHOS = ['Não interessado', 'Sem resposta', 'Erro no envio'];
const STATUS_MANUAIS = ['Novo', 'Contatado', 'Respondeu', 'Reunião marcada', 'Proposta enviada', 'Fechado', 'Não interessado', 'Sem resposta'];
const ORDEM_PRIORIDADE = ['Respondeu', 'Reunião marcada', 'Proposta enviada', 'Novo', 'Erro no envio', 'Aprovado', 'Contatado', 'Fechado', 'Sem resposta', 'Não interessado'];
const GRUPOS = [
  { id: 'todos', nome: 'Todos', filtro: () => true },
  { id: 'abordar', nome: 'Para abordar', filtro: (l) => ['Novo', 'Erro no envio'].includes(l.Status) },
  { id: 'andamento', nome: 'Em andamento', filtro: (l) => ['Aprovado', 'Contatado'].includes(l.Status) },
  { id: 'conversa', nome: 'Em conversa', filtro: (l) => ['Respondeu', 'Reunião marcada', 'Proposta enviada'].includes(l.Status) },
  { id: 'fechados', nome: 'Fechados', filtro: (l) => l.Status === 'Fechado' },
  { id: 'encerrados', nome: 'Encerrados', filtro: (l) => ['Não interessado', 'Sem resposta'].includes(l.Status) },
];

/* ---------------------------------------------------------------- utilidades */

function h(tag, attrs, ...filhos) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'href') { if (hrefSeguro(v)) el.setAttribute('href', v); }
      else if (k === 'value') el.value = v;
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, String(v));
    }
  }
  for (const f of filhos.flat(Infinity)) {
    if (f == null || f === false) continue;
    el.append(f instanceof Node ? f : document.createTextNode(String(f)));
  }
  return el;
}
function hrefSeguro(u) { return typeof u === 'string' && (/^https:\/\//i.test(u) || u.startsWith('#')); }
function linkExterno(href, texto, cls) {
  return h('a', { href, target: '_blank', rel: 'noopener noreferrer', class: cls }, texto);
}

const ICONES = {
  zap: 'M3.5 20.5l1.3-4.2A8.5 8.5 0 1 1 8 19.4zM9 8.5c0 3.5 3 6.5 6.5 6.5l1.2-1.5-2.2-1-1 .8c-1-.4-2-1.4-2.4-2.4l.8-1-1-2.2z',
  mail: 'M3.5 6.5h17v11h-17zM3.8 7l8.2 6 8.2-6',
  hoje: 'M4 5.5h16v14H4zM4 9.5h16M8.5 3.5v4M15.5 3.5v4',
  leads: 'M4 6h16M4 12h16M4 18h10',
  agente: 'M12 3.5v3M7 8.5h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM9.5 13h.01M14.5 13h.01M3 13v2M21 13v2',
  ajustes: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2-1.2L14.3 3h-4l-.3 2.7a7 7 0 0 0-2 1.2l-2.3-1-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2 1.2l.3 2.7h4l.3-2.7a7 7 0 0 0 2-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z',
  atualizar: 'M20 11a8 8 0 0 0-14.6-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.6 4.5L20 16M20 20v-4h-4',
  play: 'M7 4.5v15l12-7.5z',
  fechar: 'M6 6l12 12M18 6L6 18',
  externo: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  check: 'M4.5 12.5l5 5 10-11',
  alerta: 'M12 4l9 16H3zM12 10v4M12 17h.01',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5h.01',
  busca: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM20 20l-4.8-4.8',
  enviar: 'M4 12l16-8-6 16-2.5-6.5z',
  relogio: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  chave: 'M14.5 4a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM10.5 13.5L4 20M6.5 17.5l2 2M8.5 15.5l2 2',
  sair: 'M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h10',
  pergunta: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.5v.7M12 17h.01',
  circulo: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
};
function icone(nome) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', ICONES[nome] || ICONES.circulo);
  svg.append(p);
  return svg;
}

function chave(nome) {
  return (nome || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}
function emailValido(v) { return /^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/.test((v || '').trim()); }
function vazio(v) { const t = (v || '').trim().toLowerCase(); return !t || t.startsWith('não encontrado') || t === '-' || t === '–'; }

/* Horário de Brasília (o CEO e os leads estão no Brasil). */
function partesBrasilia(data = new Date()) {
  const f = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: 'numeric', hourCycle: 'h23', day: '2-digit', month: '2-digit', year: 'numeric', minute: '2-digit' });
  const p = Object.fromEntries(f.formatToParts(data).map((x) => [x.type, x.value]));
  return { hora: Number(p.hour), minuto: p.minute, dia: p.day, mes: p.month, ano: p.year };
}
function saudacao(data) {
  const { hora } = partesBrasilia(data);
  if (hora >= 5 && hora < 12) return 'Bom dia';
  if (hora >= 12 && hora < 18) return 'Boa tarde';
  return 'Boa noite';
}
function hojeBr() { const p = partesBrasilia(); return `${p.dia}/${p.mes}/${p.ano}`; }
function dataBrParaIso(br) { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((br || '').trim()); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; }
function isoParaDataBr(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; }
function diasDesde(br) {
  const iso = dataBrParaIso(br); if (!iso) return null;
  const hoje = dataBrParaIso(hojeBr());
  return Math.round((Date.parse(hoje) - Date.parse(iso)) / 86400000);
}
function tempoRelativo(data) {
  const seg = Math.round((Date.now() - new Date(data).getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });
  if (seg < 45) return 'agora há pouco';
  if (seg < 3600) return rtf.format(-Math.round(seg / 60), 'minute');
  if (seg < 86400) return rtf.format(-Math.round(seg / 3600), 'hour');
  return rtf.format(-Math.round(seg / 86400), 'day');
}
function dataHoraCurta(iso) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}
function duracao(ini, fim) {
  const s = Math.max(0, Math.round((new Date(fim) - new Date(ini)) / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
function plural(n, um, varios) { return `${n} ${n === 1 ? um : varios}`; }

function lerArmazenado(k) { try { return localStorage.getItem(k); } catch { return null; } }
function gravarArmazenado(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* sem armazenamento */ } }

/* ---------------------------------------------------------------- CSV */

function campoCsv(v) { v = v == null ? '' : String(v); return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; }
function lerCsv(texto) {
  const quebra = texto.includes('\r\n') ? '\r\n' : '\n';
  const registros = [];
  let i = 0;
  const n = texto.length;
  if (texto.charCodeAt(0) === 0xfeff) i = 1;
  while (i < n) {
    const ini = i;
    const campos = [];
    let campo = '';
    let aspas = false;
    let fimLinha = n;
    while (i < n) {
      const c = texto[i];
      if (aspas) {
        if (c === '"') { if (texto[i + 1] === '"') { campo += '"'; i += 2; continue; } aspas = false; i++; continue; }
        campo += c; i++; continue;
      }
      if (c === '"') { aspas = true; i++; continue; }
      if (c === ',') { campos.push(campo); campo = ''; i++; continue; }
      if (c === '\r' && texto[i + 1] === '\n') { fimLinha = i; i += 2; break; }
      if (c === '\n') { fimLinha = i; i++; break; }
      campo += c; i++;
      fimLinha = i;
    }
    campos.push(campo);
    if (campos.length === 1 && campos[0] === '') continue;
    registros.push({ campos, raw: texto.slice(ini, fimLinha) });
  }
  return { quebra, registros, fimComQuebra: /\r?\n$/.test(texto) };
}
function csvParaLeads(texto) {
  const { quebra, registros, fimComQuebra } = lerCsv(texto);
  const cab = registros.shift();
  const leads = registros.map((r) => {
    const l = { _raw: r.raw, _mudou: false };
    COLUNAS.forEach((c, i) => { l[c] = r.campos[i] ?? ''; });
    return l;
  });
  return { cab, leads, quebra, fimComQuebra };
}
function leadsParaCsv(doc) {
  const linhas = [doc.cab ? doc.cab.raw : COLUNAS.map(campoCsv).join(',')];
  for (const l of doc.leads) linhas.push(l._mudou ? COLUNAS.map((c) => campoCsv(l[c])).join(',') : l._raw);
  return linhas.join(doc.quebra) + (doc.fimComQuebra ? doc.quebra : '');
}

/* ---------------------------------------------------------------- texto <-> base64 */

function b64ParaTexto(b64) {
  const bin = atob((b64 || '').replace(/\s/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder('utf-8').decode(bytes);
}
function textoParaB64(t) {
  const bytes = new TextEncoder().encode(t);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/* ---------------------------------------------------------------- fontes de dados */

class ErroPainel extends Error {
  constructor(mensagem, status) { super(mensagem); this.status = status; }
}
function erroDoGitHub(status, corpo) {
  if (status === 401) return new ErroPainel('A chave do GitHub não vale mais (expirou ou foi apagada). Crie outra em Ajustes.', 401);
  if (status === 403 && /rate limit/i.test(corpo)) return new ErroPainel('O GitHub limitou os pedidos por alguns minutos. Tente de novo daqui a pouco.', 403);
  if (status === 403) return new ErroPainel('A chave não tem permissão para isso. Ela precisa de Contents e Actions com leitura e escrita.', 403);
  if (status === 404) return new ErroPainel('Não encontrei o repositório ou o fluxo. Confira se a chave tem acesso ao Agente-de-clientes.', 404);
  if (status === 409) return new ErroPainel('O arquivo mudou no GitHub enquanto você editava.', 409);
  if (status === 422) return new ErroPainel('O GitHub recusou o pedido. Confira se os fluxos do agente estão no repositório.', 422);
  return new ErroPainel(`O GitHub respondeu com erro ${status}. Tente de novo.`, status);
}

function fonteGitHub(token) {
  const base = `https://api.github.com/repos/${CONFIG.dono}/${CONFIG.repo}`;
  const cache = new Map();
  const caminho = (p) => p.split('/').map(encodeURIComponent).join('/');
  async function api(rota, { metodo = 'GET', corpo, semCache = false, nuloSe404 = metodo === 'GET' } = {}) {
    const url = base + rota;
    const headers = { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28' };
    const guardado = metodo === 'GET' ? cache.get(url) : null;
    if (guardado && !semCache) headers['If-None-Match'] = guardado.etag;
    let r;
    try {
      r = await fetch(url, { method: metodo, headers, body: corpo ? JSON.stringify(corpo) : undefined, cache: 'no-store' });
    } catch {
      throw new ErroPainel('Sem conexão com o GitHub. Confira a internet e tente de novo.', 0);
    }
    if (r.status === 304 && guardado) return guardado.dados;
    if (r.status === 404 && nuloSe404) return null;
    if (!r.ok) throw erroDoGitHub(r.status, await r.text().catch(() => ''));
    if (r.status === 204) return true;
    const dados = await r.json();
    const etag = r.headers.get('ETag');
    if (metodo === 'GET' && etag) cache.set(url, { etag, dados });
    return dados;
  }
  return {
    tipo: 'github',
    async verificar() {
      const repo = await api('', { nuloSe404: false, semCache: true });
      if (repo.permissions && repo.permissions.push === false) throw new ErroPainel('A chave só tem leitura. Dê "Read and write" para Contents e Actions.', 403);
      return repo;
    },
    async ler(arquivo, opcoes = {}) {
      const d = await api(`/contents/${caminho(arquivo)}?ref=${CONFIG.ramo}`, opcoes);
      if (!d || Array.isArray(d)) return null;
      return { texto: b64ParaTexto(d.content), sha: d.sha };
    },
    async gravar(arquivo, texto, sha, mensagem) {
      const corpo = { message: mensagem, content: textoParaB64(texto), branch: CONFIG.ramo };
      if (sha) corpo.sha = sha;
      return api(`/contents/${caminho(arquivo)}`, { metodo: 'PUT', corpo });
    },
    async listar(pasta) {
      const d = await api(`/contents/${caminho(pasta)}?ref=${CONFIG.ramo}`);
      return Array.isArray(d) ? d.map((x) => ({ nome: x.name, tipo: x.type })) : [];
    },
    async execucoes(fluxo) {
      const d = await api(`/actions/workflows/${fluxo}/runs?per_page=6`);
      return d ? d.workflow_runs.map((r) => ({ ...r, fluxo })) : [];
    },
    async disparar(fluxo, inputs) {
      return api(`/actions/workflows/${fluxo}/dispatches`, { metodo: 'POST', corpo: { ref: CONFIG.ramo, inputs: inputs || {} }, nuloSe404: false });
    },
  };
}

/* Modo de teste no próprio computador (localhost com ?local): lê os arquivos
   do repositório pelo servidor local e não grava nada. */
function fonteLocal() {
  const memoria = new Map();
  return {
    tipo: 'local',
    async verificar() { return { full_name: 'modo local' }; },
    async ler(arquivo) {
      if (memoria.has(arquivo)) return { texto: memoria.get(arquivo), sha: 'local' };
      const r = await fetch(`/__local/${arquivo}`, { cache: 'no-store' });
      return r.ok ? { texto: await r.text(), sha: 'local' } : null;
    },
    async gravar(arquivo, texto) { memoria.set(arquivo, texto); return {}; },
    async listar(pasta) {
      const r = await fetch(`/__local/${pasta}?listar=1`, { cache: 'no-store' });
      return r.ok ? r.json() : [];
    },
    async execucoes() { return []; },
    async disparar(fluxo) { aviso(`Modo local: o fluxo "${CONFIG.nomeFluxo[fluxo]}" não foi disparado.`); return true; },
  };
}

/* ---------------------------------------------------------------- estado */

const estado = {
  fonte: null,
  doc: null,
  leads: [],
  mensagens: [],
  envios: [],
  pastas: [],
  duvidas: [],
  execucoes: [],
  carregando: false,
  erro: null,
  atualizadoEm: null,
  filtro: { grupo: 'todos', fit: '', nicho: '', busca: '', ordem: 'prioridade' },
  leadAberto: null,
  rascunhos: new Map(),
  confirmando: null,
  waAberto: new Set(),
  ocupado: new Set(),
  cacheDuvidas: new Map(),
};
let temporizador = null;

const msgDe = (empresa) => estado.mensagens.find((m) => chave(m.empresa) === chave(empresa)) || null;
const enviosDe = (empresa) => estado.envios.filter((e) => chave(e.empresa) === chave(empresa));
const leadPorChave = (k) => estado.leads.find((l) => chave(l.Empresa) === k) || null;

function numeroWhatsApp(lead, msg) {
  const bruto = (msg && msg.whatsapp && msg.whatsapp.numero) || (vazio(lead.WhatsApp) ? '' : lead.WhatsApp);
  return bruto.replace(/\s*\(.*\)\s*$/, '').trim();
}
function digitosWhatsApp(numero) {
  let d = (numero || '').replace(/\D/g, '');
  if (d.length === 10 || d.length === 11) d = '55' + d;
  return d.length >= 12 ? d : '';
}
function emailDe(lead, msg) {
  const e = (msg && msg.email && msg.email.para) || lead['E-mail'];
  return emailValido(e) ? e.trim() : '';
}
function waNaoConfirmado(lead) { return /não verificado/i.test(lead.WhatsApp || ''); }
function temMsgWhats(lead) { const m = msgDe(lead.Empresa); return !!(m && m.whatsapp && m.whatsapp.texto); }
function temMsgEmail(lead) { const m = msgDe(lead.Empresa); return !!(m && m.email && m.email.corpo && m.email.assunto); }

function jaEnviou(lead, canal) { return enviosDe(lead.Empresa).some((e) => e.canal === canal && e.ok); }
function podeWhats(lead) {
  return ['Novo', 'Aprovado', 'Contatado'].includes(lead.Status) && !jaEnviou(lead, 'WhatsApp')
    && !!digitosWhatsApp(numeroWhatsApp(lead, msgDe(lead.Empresa))) && temMsgWhats(lead);
}
/* E-mail pode ir para quem ainda não foi abordado ou para quem só recebeu
   WhatsApp, quando o agente sugeriu os dois canais. */
function podeAprovarEmail(lead) {
  if (jaEnviou(lead, 'E-mail')) return false;
  if (['Novo', 'Erro no envio'].includes(lead.Status)) return true;
  return lead.Status === 'Contatado' && /e-mail/i.test(lead.Canal || '');
}
function filas() {
  const novos = estado.leads.filter((l) => l.Status === 'Novo');
  const whats = estado.leads.filter(podeWhats);
  const emails = estado.leads.filter((l) => l.Status !== 'Erro no envio' && podeAprovarEmail(l) && emailDe(l, msgDe(l.Empresa)) && temMsgEmail(l));
  const respostas = estado.leads.filter((l) => l.Status === 'Respondeu');
  const semContato = novos.filter((l) => !whats.includes(l) && !emails.includes(l));
  const erros = estado.leads.filter((l) => l.Status === 'Erro no envio');
  const naFila = estado.leads.filter((l) => l.Status === 'Aprovado');
  const lembretes = estado.leads.filter((l) => l.Status === 'Contatado' && (diasDesde(l['Data do 1º contato']) ?? 0) >= 5);
  const agenda = estado.leads.filter((l) => {
    const d = diasDesde(l['Data do próximo passo']);
    return d != null && d >= 0 && !['Fechado', 'Não interessado'].includes(l.Status);
  });
  return { whats, emails, respostas, semContato, erros, naFila, lembretes, agenda };
}

/* ---------------------------------------------------------------- carregar */

async function carregar({ semCache = false, silencioso = false } = {}) {
  if (!estado.fonte || estado.carregando) return;
  estado.carregando = true;
  if (!silencioso) desenharSinc();
  const f = estado.fonte;
  try {
    const [csv, msgs, envios, pastas, ...runs] = await Promise.all([
      f.ler(CONFIG.arquivos.leads, { semCache }),
      f.ler(CONFIG.arquivos.mensagens, { semCache }).catch(() => null),
      f.ler(CONFIG.arquivos.envios, { semCache }).catch(() => null),
      f.listar('leads').catch(() => []),
      ...Object.values(CONFIG.fluxos).map((fl) => f.execucoes(fl).catch(() => [])),
    ]);
    if (csv) {
      estado.doc = csvParaLeads(csv.texto);
      estado.doc.sha = csv.sha;
      estado.leads = estado.doc.leads;
    } else {
      estado.doc = null;
      estado.leads = [];
    }
    estado.mensagens = analisarJson(msgs, []);
    estado.envios = analisarJson(envios, []);
    estado.pastas = pastas.filter((p) => p.tipo === 'dir' && /^\d{4}-\d{2}-\d{2}_\d{2}h\d{2}$/.test(p.nome)).map((p) => p.nome).sort().reverse();
    estado.execucoes = runs.flat().sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    await carregarDuvidas();
    estado.erro = null;
    estado.atualizadoEm = new Date();
  } catch (e) {
    estado.erro = e;
    if (e.status === 401) { desconectar(false); aviso(e.message, true); return; }
  } finally {
    estado.carregando = false;
  }
  desenharTudo();
  agendarAtualizacao();
}
function analisarJson(arquivo, padrao) {
  if (!arquivo) return padrao;
  try { const d = JSON.parse(arquivo.texto); return Array.isArray(d) ? d : padrao; } catch { return padrao; }
}
async function carregarDuvidas() {
  const recentes = estado.pastas.slice(0, 6);
  await Promise.all(recentes.map(async (p) => {
    if (estado.cacheDuvidas.has(p)) return;
    const arq = await estado.fonte.ler(`leads/${p}/duvidas-para-o-ceo.md`).catch(() => null);
    estado.cacheDuvidas.set(p, arq ? analisarDuvidas(arq.texto) : []);
  }));
  estado.duvidas = recentes.map((p) => ({ pasta: p, itens: estado.cacheDuvidas.get(p) || [] })).filter((d) => d.itens.length);
}
function analisarDuvidas(md) {
  const itens = [];
  let atual = null;
  for (const linha of md.split(/\r?\n/)) {
    const m = /^\s*(?:\d+[.)]|[-*])\s+(.*)$/.exec(linha);
    if (m) { if (atual) itens.push(atual); atual = m[1]; continue; }
    if (atual && linha.trim() && !/^#/.test(linha)) atual += ' ' + linha.trim();
    else if (!linha.trim() && atual) { itens.push(atual); atual = null; }
  }
  if (atual) itens.push(atual);
  return itens;
}

function emAndamento() { return estado.execucoes.some((r) => r.status !== 'completed'); }
function agendarAtualizacao() {
  clearTimeout(temporizador);
  if (!estado.fonte) return;
  const espera = emAndamento() ? 12000 : 60000;
  temporizador = setTimeout(() => {
    if (document.visibilityState === 'visible') carregar({ silencioso: true });
    else agendarAtualizacao();
  }, espera);
}

/* Altera um arquivo relendo a versão mais nova antes, para não apagar o que
   outra pessoa (ou o próprio agente) gravou nesse meio-tempo. */
async function alterarArquivo(arquivo, transformar, mensagem) {
  for (let tentativa = 0; tentativa < 4; tentativa++) {
    const atual = await estado.fonte.ler(arquivo, { semCache: true });
    const novo = transformar(atual ? atual.texto : null);
    if (novo == null || (atual && novo === atual.texto)) return false;
    try {
      await estado.fonte.gravar(arquivo, novo, atual && atual.sha, mensagem);
      return true;
    } catch (e) {
      if (e.status === 409 || e.status === 422) continue;
      throw e;
    }
  }
  throw new ErroPainel('Não consegui gravar: o arquivo mudou várias vezes seguidas. Atualize e tente de novo.', 409);
}
async function alterarLead(empresa, mudar, mensagem) {
  return alterarArquivo(CONFIG.arquivos.leads, (texto) => {
    if (texto == null) throw new ErroPainel('leads/leads.csv não existe no repositório.', 404);
    const doc = csvParaLeads(texto);
    const lead = doc.leads.find((l) => chave(l.Empresa) === chave(empresa));
    if (!lead) throw new ErroPainel(`${empresa} não está mais na lista de leads.`, 404);
    const antes = JSON.stringify(COLUNAS.map((c) => lead[c]));
    mudar(lead);
    if (JSON.stringify(COLUNAS.map((c) => lead[c])) === antes) return null;
    lead._mudou = true;
    return leadsParaCsv(doc);
  }, mensagem);
}
async function alterarMensagem(empresa, mudar, mensagem) {
  return alterarArquivo(CONFIG.arquivos.mensagens, (texto) => {
    let lista = [];
    try { lista = texto ? JSON.parse(texto) : []; } catch { lista = []; }
    if (!Array.isArray(lista)) lista = [];
    let m = lista.find((x) => chave(x.empresa) === chave(empresa));
    if (!m) { m = { empresa, execucao: '', whatsapp: { numero: '', texto: '' }, email: { para: '', assunto: '', corpo: '' } }; lista.push(m); }
    m.whatsapp = m.whatsapp || { numero: '', texto: '' };
    m.email = m.email || { para: '', assunto: '', corpo: '' };
    mudar(m);
    return JSON.stringify(lista, null, 2) + '\n';
  }, mensagem);
}
async function registrarEnvio(registro) {
  return alterarArquivo(CONFIG.arquivos.envios, (texto) => {
    let lista = [];
    try { lista = texto ? JSON.parse(texto) : []; } catch { lista = []; }
    if (!Array.isArray(lista)) lista = [];
    lista.push(registro);
    return JSON.stringify(lista, null, 2) + '\n';
  }, `Painel: WhatsApp enviado para ${registro.empresa}`);
}

async function acao(id, fn) {
  if (estado.ocupado.has(id)) return;
  estado.ocupado.add(id);
  desenharFolha();
  try {
    await fn();
  } catch (e) {
    aviso(e.message || 'Algo deu errado. Tente de novo.', true);
  } finally {
    estado.ocupado.delete(id);
    await carregar({ semCache: true, silencioso: true });
  }
}

/* ---------------------------------------------------------------- ações */

function marcarWhatsEnviado(lead) {
  return acao(`wa:${chave(lead.Empresa)}`, async () => {
    await alterarLead(lead.Empresa, (l) => {
      if (['Novo', 'Erro no envio'].includes(l.Status)) l.Status = 'Contatado';
      if (vazio(l['Data do 1º contato'])) l['Data do 1º contato'] = hojeBr();
      if (vazio(l.Canal)) l.Canal = 'WhatsApp';
    }, `Painel: ${lead.Empresa} contatado por WhatsApp`);
    await registrarEnvio({ id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), empresa: lead.Empresa, canal: 'WhatsApp', ok: true, manual: true, enviado_em: new Date().toISOString() });
    estado.waAberto.delete(chave(lead.Empresa));
    aviso(`${lead.Empresa} marcado como contatado.`);
  });
}

function rascunhoDe(lead) {
  const k = chave(lead.Empresa);
  if (!estado.rascunhos.has(k)) {
    const m = msgDe(lead.Empresa) || {};
    estado.rascunhos.set(k, {
      waNumero: numeroWhatsApp(lead, m),
      waTexto: (m.whatsapp && m.whatsapp.texto) || '',
      para: emailDe(lead, m),
      assunto: (m.email && m.email.assunto) || '',
      corpo: (m.email && m.email.corpo) || '',
      proximo: lead['Próximo passo'] || '',
      dataProximo: dataBrParaIso(lead['Data do próximo passo']),
      sujo: false,
    });
  }
  return estado.rascunhos.get(k);
}

function salvarMensagens(lead, { silencioso = false } = {}) {
  const r = rascunhoDe(lead);
  return alterarMensagem(lead.Empresa, (m) => {
    m.whatsapp.numero = r.waNumero.trim();
    m.whatsapp.texto = r.waTexto.trim();
    m.email.para = r.para.trim();
    m.email.assunto = r.assunto.trim();
    m.email.corpo = r.corpo.trim();
  }, `Painel: mensagens de ${lead.Empresa} editadas`).then((mudou) => {
    r.sujo = false;
    if (!silencioso) aviso(mudou ? 'Textos salvos.' : 'Nada mudou nos textos.');
  });
}

function aprovarEmail(lead) {
  const r = rascunhoDe(lead);
  return acao(`email:${chave(lead.Empresa)}`, async () => {
    if (!emailValido(r.para)) throw new ErroPainel('Coloque um e-mail válido em "Para".', 0);
    if (!r.assunto.trim() || !r.corpo.trim()) throw new ErroPainel('Preencha o assunto e o texto do e-mail.', 0);
    const marcador = /\[(?!SAUDAÇÃO\])[A-ZÀ-Ý0-9 _/]+\]/.exec(r.corpo + ' ' + r.assunto);
    if (marcador) throw new ErroPainel(`O texto ainda tem o marcador ${marcador[0]} para preencher.`, 0);
    await salvarMensagens(lead, { silencioso: true });
    await alterarLead(lead.Empresa, (l) => {
      l.Status = 'Aprovado';
      if (vazio(l['E-mail'])) l['E-mail'] = r.para.trim();
      if (vazio(l.Canal)) l.Canal = 'E-mail';
      else if (!/e-mail/i.test(l.Canal)) l.Canal = 'WhatsApp + E-mail';
    }, `Painel: e-mail para ${lead.Empresa} aprovado`);
    await estado.fonte.disparar(CONFIG.fluxos.envio);
    estado.confirmando = null;
    estado.rascunhos.delete(chave(lead.Empresa));
    aviso('E-mail aprovado. O GitHub começa o envio em instantes.');
  });
}

function cancelarEnvio(lead) {
  return acao(`email:${chave(lead.Empresa)}`, async () => {
    await alterarLead(lead.Empresa, (l) => { if (l.Status === 'Aprovado') l.Status = 'Novo'; }, `Painel: envio para ${lead.Empresa} cancelado`);
    aviso('Envio cancelado. O e-mail voltou para revisão.');
  });
}

function mudarStatus(lead, novo) {
  return acao(`status:${chave(lead.Empresa)}`, async () => {
    await alterarLead(lead.Empresa, (l) => {
      l.Status = novo;
      if (novo === 'Contatado' && vazio(l['Data do 1º contato'])) l['Data do 1º contato'] = hojeBr();
      if (['Respondeu', 'Reunião marcada', 'Proposta enviada', 'Fechado'].includes(novo) && vazio(l['Data da resposta'])) l['Data da resposta'] = hojeBr();
    }, `Painel: ${lead.Empresa} agora está "${novo}"`);
    aviso(`${lead.Empresa}: ${novo}.`);
  });
}

function salvarAndamento(lead) {
  const r = rascunhoDe(lead);
  return acao(`andamento:${chave(lead.Empresa)}`, async () => {
    const mudou = await alterarLead(lead.Empresa, (l) => {
      l['Próximo passo'] = r.proximo.trim();
      l['Data do próximo passo'] = isoParaDataBr(r.dataProximo);
    }, `Painel: próximo passo de ${lead.Empresa}`);
    aviso(mudou ? 'Próximo passo salvo.' : 'Nada mudou.');
  });
}

function rodarAgente(dados) {
  return acao('rodar', async () => {
    await estado.fonte.disparar(CONFIG.fluxos.prospeccao, dados);
    aviso('Agente disparado. A pesquisa leva cerca de 4 minutos por lead.');
  });
}
function buscarRespostas() {
  return acao('respostas', async () => {
    await estado.fonte.disparar(CONFIG.fluxos.respostas);
    aviso('Buscando respostas no Gmail. Leva cerca de 1 minuto.');
  });
}

/* ---------------------------------------------------------------- avisos */

function aviso(texto, erro = false) {
  const area = document.getElementById('avisos');
  const el = h('div', { class: 'aviso' + (erro ? ' erro' : '') }, icone(erro ? 'alerta' : 'check'), h('span', { text: texto }));
  area.append(el);
  setTimeout(() => el.remove(), erro ? 7000 : 4200);
}

/* ---------------------------------------------------------------- pedaços visuais */

function pilulaFit(fit) {
  const f = ['Alto', 'Médio', 'Baixo'].includes(fit) ? fit : null;
  return f ? h('span', { class: `pilula fit-${f}`, title: `Fit ${f}` }, `Fit ${f}`) : h('span', { class: 'pilula fit-Baixo' }, 'Sem fit');
}
function pilulaStatus(status) {
  const s = STATUS[status] || { tom: 'contato' };
  return h('span', { class: `pilula status tom-${s.tom}` }, s.rotulo || status || 'Sem status');
}
function passos(status) {
  const s = STATUS[status];
  const n = s ? s.passo : 0;
  const el = h('span', { class: 'passos' + (status === 'Fechado' ? ' ganho' : ''), 'aria-label': n ? `Etapa ${n} de 6 do funil` : 'Fora do funil' });
  for (let i = 1; i <= 6; i++) el.append(h('i', { class: i <= n ? 'feito' : '' }));
  return el;
}
function canais(lead) {
  const m = msgDe(lead.Empresa);
  const temWa = !!digitosWhatsApp(numeroWhatsApp(lead, m));
  const temEmail = !!emailDe(lead, m);
  return h('span', { class: 'canais' },
    h('span', { class: 'canal' + (temWa ? ' sim' : ''), title: temWa ? 'Tem WhatsApp' : 'Sem WhatsApp verificado' }, icone('zap')),
    h('span', { class: 'canal email' + (temEmail ? ' sim' : ''), title: temEmail ? 'Tem e-mail' : 'Sem e-mail' }, icone('mail')));
}
function metaLead(lead) {
  return [lead['Cidade/UF'], lead.Nicho].filter((x) => !vazio(x)).join(' · ');
}
function botao(texto, attrs = {}, nomeIcone) {
  return h('button', { type: 'button', class: 'botao', ...attrs }, nomeIcone ? icone(nomeIcone) : null, texto);
}
function linkWhats(lead, texto) {
  const d = digitosWhatsApp(texto != null ? texto.numero : numeroWhatsApp(lead, msgDe(lead.Empresa)));
  const corpo = (texto != null ? texto.texto : (msgDe(lead.Empresa)?.whatsapp?.texto || '')).replace('[SAUDAÇÃO]', saudacao());
  return d ? `https://wa.me/${d}?text=${encodeURIComponent(corpo)}` : '';
}
function botaoWhats(lead, pequeno) {
  const href = linkWhats(lead);
  const a = h('a', { class: 'botao zap' + (pequeno ? ' pequeno' : ''), href, target: '_blank', rel: 'noopener noreferrer' }, icone('zap'), 'Abrir WhatsApp');
  a.addEventListener('click', () => { estado.waAberto.add(chave(lead.Empresa)); setTimeout(desenharTudo, 400); });
  return a;
}

/* ---------------------------------------------------------------- navegação */

const VISTAS = [
  { id: 'hoje', nome: 'Hoje', icone: 'hoje' },
  { id: 'leads', nome: 'Leads', icone: 'leads' },
  { id: 'agente', nome: 'Agente', icone: 'agente' },
  { id: 'ajustes', nome: 'Ajustes', icone: 'ajustes' },
];
function vistaAtual() {
  const id = (location.hash || '#hoje').slice(1).split('-')[0];
  return VISTAS.some((v) => v.id === id) ? id : 'hoje';
}
function desenharNav() {
  const atual = estado.fonte ? vistaAtual() : null;
  const f = estado.fonte ? filas() : null;
  const pendentes = f ? f.whats.length + f.emails.length + f.respostas.length : 0;
  for (const alvo of ['nav-topo', 'nav-celular']) {
    const nav = document.getElementById(alvo);
    nav.replaceChildren();
    nav.hidden = !estado.fonte;
    for (const v of VISTAS) {
      const a = h('a', { href: `#${v.id}`, 'aria-current': v.id === atual ? 'page' : null },
        alvo === 'nav-celular' ? icone(v.icone) : null, v.nome,
        v.id === 'hoje' && pendentes ? h('span', { class: 'contador', 'aria-label': `${pendentes} pendentes` }, String(pendentes)) : null);
      nav.append(a);
    }
  }
}
function desenharSinc() {
  const el = document.getElementById('sinc');
  el.replaceChildren();
  if (!estado.fonte) return;
  let classe = 'ponto';
  let texto;
  if (estado.carregando) { classe += ' carregando'; texto = 'Atualizando…'; }
  else if (estado.erro) { classe += ' erro'; texto = 'Sem conexão'; }
  else if (estado.fonte.tipo === 'local') { classe += ' local'; texto = 'Modo local (nada é gravado)'; }
  else texto = estado.atualizadoEm ? `Atualizado ${tempoRelativo(estado.atualizadoEm)}` : '';
  el.append(h('span', { class: classe, 'aria-hidden': 'true' }), h('span', { class: 'sinc-texto', text: texto }),
    botao('', { class: 'botao fantasma pequeno icone', 'aria-label': 'Atualizar agora', title: 'Atualizar agora', onclick: () => carregar({ semCache: true }) }, 'atualizar'));
}

/* ---------------------------------------------------------------- vista: conectar */

function vistaConectar() {
  const entrada = h('input', { class: 'entrada mono', id: 'token', type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: 'github_pat_…', 'aria-describedby': 'token-ajuda' });
  const lembrar = h('input', { type: 'checkbox', id: 'lembrar', checked: true });
  const erro = h('div', { class: 'aviso-inline erro', hidden: true });
  const enviar = botao('Conectar', { class: 'botao primario largo', type: 'submit' }, 'chave');
  const form = h('form', { class: 'form', novalidate: true },
    h('div', { class: 'campo' }, h('label', { for: 'token' }, 'Chave do GitHub'), entrada,
      h('span', { class: 'ajuda', id: 'token-ajuda' }, 'Começa com github_pat_. Fica só neste navegador e é usada só para falar com o GitHub.')),
    h('label', { class: 'marcar' }, lembrar, 'Lembrar neste aparelho'),
    erro, enviar);
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const token = entrada.value.trim();
    erro.hidden = true;
    if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(token)) {
      erro.replaceChildren(icone('alerta'), h('span', { text: 'Essa não parece uma chave do GitHub. Ela começa com github_pat_.' }));
      erro.hidden = false;
      return;
    }
    enviar.disabled = true;
    enviar.lastChild.textContent = 'Conectando…';
    try {
      const fonte = fonteGitHub(token);
      await fonte.verificar();
      if (lembrar.checked) gravarArmazenado(CHAVE_TOKEN, token);
      else sessionToken = token;
      conectar(fonte);
    } catch (e) {
      erro.replaceChildren(icone('alerta'), h('span', { text: e.message }));
      erro.hidden = false;
      enviar.disabled = false;
      enviar.lastChild.textContent = 'Conectar';
    }
  });
  return h('section', { class: 'conectar' },
    h('div', { class: 'conectar-intro' },
      h('span', { class: 'olho' }, 'UP Contact · Agente de Clientes'),
      h('h1', null, 'Seus leads, prontos para a abordagem.'),
      h('p', { class: 'sub' }, 'O agente pesquisa clínicas e restaurantes que precisam de site e escreve as mensagens. Aqui você revisa, aprova o e-mail e manda o WhatsApp com um toque.'),
      h('ul', { class: 'vantagens' },
        h('li', null, h('strong', null, icone('zap'), 'WhatsApp com 1 toque'), 'Abre a conversa com a mensagem pronta e o cumprimento da hora certa.'),
        h('li', null, h('strong', null, icone('mail'), 'E-mail aprovado por você'), 'Nada sai sem o seu clique. O envio vai do seu Gmail.'),
        h('li', null, h('strong', null, icone('relogio'), 'Respostas no painel'), 'O GitHub confere o Gmail ao longo do dia e marca quem respondeu.'),
        h('li', null, h('strong', null, icone('agente'), 'Agente sob comando'), 'Escolha nicho, cidade e quantidade e dispare uma nova pesquisa.'))),
    h('div', { class: 'cartao' },
      h('div', null, h('h2', { class: 'titulo-vista' }, 'Conectar'), h('p', { class: 'sub' }, 'Uma vez por aparelho. Leva 2 minutos.')),
      h('ol', { class: 'passos-lista' },
        h('li', null, h('span', null, 'Abra ', linkExterno('https://github.com/settings/personal-access-tokens/new', 'a página de chaves do GitHub'), ' (já logado na sua conta).')),
        h('li', null, h('span', null, 'Dê um nome (ex.: ', h('b', null, 'Painel UP Contact'), ') e escolha a validade de ', h('b', null, '1 ano'), '.')),
        h('li', null, h('span', null, 'Em ', h('b', null, 'Repository access'), ', marque ', h('b', null, 'Only select repositories'), ' e escolha ', h('b', null, 'Agente-de-clientes'), '.')),
        h('li', null, h('span', null, 'Em ', h('b', null, 'Permissions'), ', dê ', h('b', null, 'Read and write'), ' para ', h('b', null, 'Contents'), ' e ', h('b', null, 'Actions'), '.')),
        h('li', null, h('span', null, 'Clique em ', h('b', null, 'Generate token'), ', copie a chave e cole abaixo.'))),
      form,
      h('p', { class: 'nota' }, 'Não mande essa chave para ninguém. Se perder o celular, apague a chave no GitHub e crie outra.')));
}
let sessionToken = null;

/* ---------------------------------------------------------------- vista: hoje */

function itemFila(lead, acoes, extra) {
  return h('li', { class: 'item' },
    h('div', { class: 'item-info' },
      h('button', { type: 'button', class: 'item-nome', onclick: () => abrirLead(lead) }, lead.Empresa),
      h('div', { class: 'item-meta' }, pilulaFit(lead.Fit), h('span', { text: metaLead(lead) })),
      extra || null),
    h('div', { class: 'item-acoes' }, acoes));
}
function cartaoFila({ titulo, iconeNome, cor, itens, vazioTexto, desenharItem, limite = 5, rodape }) {
  const lista = h('ul', { class: 'itens' });
  itens.slice(0, limite).forEach((l) => lista.append(desenharItem(l)));
  return h('section', { class: 'cartao fila' },
    h('div', { class: 'cartao-topo' }, h('h2', null, h('span', { class: cor }, icone(iconeNome)), titulo), h('span', { class: 'contagem num' }, String(itens.length))),
    itens.length ? lista : h('p', { class: 'cartao-vazio' }, vazioTexto),
    itens.length > limite ? h('button', { type: 'button', class: 'mais', onclick: rodape }, `Ver todos os ${itens.length}`) : null);
}

function trilhoFunil() {
  const contagem = Object.fromEntries([...FUNIL, ...DESFECHOS, 'Aprovado'].map((s) => [s, 0]));
  for (const l of estado.leads) if (l.Status in contagem) contagem[l.Status]++;
  // Quem já passou de uma etapa conta nela também: o trilho mostra até onde cada lead chegou.
  const alcance = FUNIL.map((s, i) => estado.leads.filter((l) => (STATUS[l.Status]?.passo || 0) >= i + 1 || (i === 1 && l.Status === 'Sem resposta') || (i === 1 && l.Status === 'Não interessado')).length);
  const max = Math.max(1, ...alcance);
  const trilho = h('div', { class: 'trilho', role: 'list', 'aria-label': 'Funil de vendas' });
  FUNIL.forEach((s, i) => {
    const valor = alcance[i];
    trilho.append(h('button', { type: 'button', class: 'etapa', role: 'listitem', title: `${valor} chegaram a "${s}". Ver leads`, onclick: () => irParaLeads(grupoDoStatus(s)) },
      h('span', { class: 'nome' }, NOME_ETAPA[s] || s),
      h('span', { class: 'valor' + (valor ? '' : ' zero') }, String(valor)),
      h('span', { class: 'barra', 'aria-hidden': 'true' }, (() => { const i2 = h('i'); i2.style.width = `${(valor / max) * 100}%`; return i2; })())));
  });
  const desfechos = h('div', { class: 'desfechos' });
  for (const s of ['Aprovado', ...DESFECHOS]) {
    if (!contagem[s]) continue;
    desfechos.append(h('button', { type: 'button', class: 'desfecho', onclick: () => irParaLeads(grupoDoStatus(s)) }, pilulaStatus(s), h('span', { class: 'num' }, String(contagem[s]))));
  }
  return h('div', null, trilho, desfechos.childElementCount ? desfechos : null);
}
function grupoDoStatus(s) { return (GRUPOS.find((g) => g.id !== 'todos' && g.filtro({ Status: s })) || GRUPOS[0]).id; }
function irParaLeads(grupo) { estado.filtro.grupo = grupo; location.hash = '#leads'; }

function cartaoAgente() {
  const ultima = estado.execucoes.find((r) => r.fluxo === CONFIG.fluxos.prospeccao);
  let classe = '';
  let titulo = 'O agente ainda não rodou no GitHub';
  let detalhe = 'Dispare a primeira pesquisa abaixo.';
  if (ultima) {
    if (ultima.status !== 'completed') { classe = 'rodando'; titulo = 'Pesquisando agora'; detalhe = `Começou ${tempoRelativo(ultima.run_started_at || ultima.created_at)}`; }
    else if (ultima.conclusion === 'success') { classe = 'ok'; titulo = 'Última pesquisa concluída'; detalhe = `${dataHoraCurta(ultima.updated_at)} · ${duracao(ultima.run_started_at || ultima.created_at, ultima.updated_at)}`; }
    else { classe = 'falhou'; titulo = 'A última pesquisa falhou'; detalhe = `${dataHoraCurta(ultima.updated_at)} · veja o motivo no GitHub`; }
  }
  return h('section', { class: 'cartao' },
    h('div', { class: 'cartao-topo' }, h('h2', null, 'Agente'), ultima ? linkExterno(ultima.html_url, 'Ver no GitHub', 'nota') : null),
    h('div', { class: 'agente-estado' }, h('span', { class: `anel ${classe}` }, icone(classe === 'rodando' ? 'atualizar' : classe === 'falhou' ? 'alerta' : classe === 'ok' ? 'check' : 'agente')),
      h('div', null, h('strong', null, titulo), h('span', null, detalhe))),
    h('div', { class: 'cartao-corpo' }, formRodar(true)));
}
function cartaoDuvidas(todas) {
  const lista = todas ? estado.duvidas : estado.duvidas.slice(0, 1);
  const corpo = h('div', { class: 'cartao-corpo' });
  if (!lista.length) corpo.append(h('p', { class: 'sub' }, 'Nenhuma dúvida pendente nas últimas pesquisas.'));
  for (const d of lista) {
    if (todas) corpo.append(h('p', { class: 'olho' }, `Pesquisa de ${rotuloPasta(d.pasta)}`));
    const ul = h('ol', { class: 'duvidas' });
    d.itens.forEach((t) => ul.append(h('li', null, h('div', null, markdownSimples(t)))));
    corpo.append(ul);
  }
  return h('section', { class: 'cartao' },
    h('div', { class: 'cartao-topo' }, h('h2', null, h('span', { class: 'mail-cor' }, icone('pergunta')), 'Dúvidas do agente'),
      lista[0] ? linkExterno(urlRepo(`leads/${lista[0].pasta}/duvidas-para-o-ceo.md`), 'Abrir', 'nota') : null),
    corpo);
}
function rotuloPasta(p) { const m = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})h(\d{2})$/.exec(p); return m ? `${m[3]}/${m[2]} às ${m[4]}h${m[5]}` : p; }
function urlRepo(caminho) { return `https://github.com/${CONFIG.dono}/${CONFIG.repo}/blob/${CONFIG.ramo}/${caminho.split('/').map(encodeURIComponent).join('/')}`; }
/* Só **negrito** e `código`; todo o resto vira texto puro. */
function markdownSimples(texto) {
  const frag = document.createDocumentFragment();
  const partes = texto.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  for (const p of partes) {
    if (!p) continue;
    if (p.startsWith('**') && p.endsWith('**')) frag.append(h('strong', { text: p.slice(2, -2) }));
    else if (p.startsWith('`') && p.endsWith('`')) frag.append(h('code', { text: p.slice(1, -1) }));
    else frag.append(document.createTextNode(p));
  }
  return frag;
}

function vistaHoje() {
  const f = filas();
  const nome = 'Wendel';
  const partes = [];
  if (f.whats.length) partes.push([String(f.whats.length), f.whats.length === 1 ? ' WhatsApp pronto para enviar' : ' WhatsApps prontos para enviar']);
  if (f.emails.length) partes.push([String(f.emails.length), f.emails.length === 1 ? ' e-mail para aprovar' : ' e-mails para aprovar']);
  if (f.respostas.length) partes.push([String(f.respostas.length), f.respostas.length === 1 ? ' resposta para ler' : ' respostas para ler']);
  const resumo = h('p', { class: 'resumo' });
  if (!estado.leads.length) resumo.append('Ainda não há leads. Rode o agente para a primeira pesquisa.');
  else if (!partes.length) resumo.append('Nada pendente agora. Os próximos leads aparecem aqui quando o agente rodar.');
  else {
    resumo.append('Você tem ');
    partes.forEach(([n, t], i) => { if (i) resumo.append(i === partes.length - 1 ? ' e ' : ', '); resumo.append(h('b', { text: n + t })); });
    resumo.append('.');
  }
  const dataExtenso = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());

  const avisosTopo = [];
  if (estado.erro) avisosTopo.push(h('div', { class: 'aviso-inline erro' }, icone('alerta'), h('span', { text: estado.erro.message })));
  if (!estado.doc && !estado.erro && estado.fonte.tipo === 'github') avisosTopo.push(h('div', { class: 'aviso-inline' }, icone('info'), h('span', null, 'Não achei leads/leads.csv no repositório.')));

  const atencao = [...f.erros, ...f.semContato, ...f.lembretes.filter((l) => !f.erros.includes(l)), ...f.agenda.filter((l) => !f.erros.includes(l) && !f.semContato.includes(l) && !f.lembretes.includes(l))];
  const motivoAtencao = (l) => {
    if (l.Status === 'Erro no envio') { const e = enviosDe(l.Empresa).filter((x) => x.ok === false).pop(); return e ? e.erro : (l.Resposta || 'O envio do e-mail falhou.'); }
    if (l.Status === 'Novo') return 'Sem WhatsApp nem e-mail verificados: veja o próximo passo na ficha.';
    if (l.Status === 'Contatado') return `Contatado há ${diasDesde(l['Data do 1º contato'])} dias sem resposta: cabe 1 lembrete educado.`;
    return `Próximo passo para ${l['Data do próximo passo']}: ${l['Próximo passo'] || 'ver ficha'}`;
  };

  return h('div', { class: 'grade' },
    h('div', { class: 'coluna' },
      h('div', { class: 'saudacao' }, h('span', { class: 'data' }, dataExtenso), h('h1', null, `${saudacao()}, ${nome}`), resumo),
      avisosTopo,
      estado.leads.length ? trilhoFunil() : null,
      h('div', { class: 'filas' },
        cartaoFila({
          titulo: 'WhatsApp para enviar', iconeNome: 'zap', cor: 'zap-cor', itens: f.whats, vazioTexto: 'Nenhum WhatsApp pendente.', rodape: () => irParaLeads('abordar'),
          desenharItem: (l) => {
            const aberto = estado.waAberto.has(chave(l.Empresa));
            return itemFila(l, aberto
              ? botao('Já enviei', { class: 'botao pequeno', onclick: () => marcarWhatsEnviado(l) }, 'check')
              : botaoWhats(l, true), waNaoConfirmado(l) ? h('div', { class: 'item-meta' }, h('span', { class: 'pilula tom-fila' }, 'Número sem confirmação de WhatsApp')) : null);
          },
        }),
        cartaoFila({
          titulo: 'E-mails para aprovar', iconeNome: 'mail', cor: 'mail-cor', itens: f.emails, vazioTexto: 'Nenhum e-mail esperando aprovação.', rodape: () => irParaLeads('abordar'),
          desenharItem: (l) => itemFila(l, botao('Revisar', { class: 'botao pequeno primario', onclick: () => abrirLead(l, 'email') }, 'mail')),
        }),
        cartaoFila({
          titulo: 'Respostas', iconeNome: 'enviar', cor: 'zap-cor', itens: f.respostas, vazioTexto: 'Nenhuma resposta nova. O GitHub confere o Gmail às 8h, 11h, 14h, 17h e 20h.', rodape: () => irParaLeads('conversa'),
          desenharItem: (l) => itemFila(l, botao('Abrir', { class: 'botao pequeno', onclick: () => abrirLead(l) }), l.Resposta ? h('p', { class: 'item-trecho', text: l.Resposta }) : null),
        }),
        cartaoFila({
          titulo: 'Precisa de atenção', iconeNome: 'alerta', cor: '', itens: atencao, vazioTexto: 'Tudo em ordem.', rodape: () => irParaLeads('todos'),
          desenharItem: (l) => itemFila(l, botao('Ver', { class: 'botao pequeno', onclick: () => abrirLead(l) }), h('p', { class: 'item-meta', text: motivoAtencao(l) })),
        }))),
    h('div', { class: 'coluna lateral' },
      cartaoAgente(),
      f.naFila.length ? h('section', { class: 'cartao' }, h('div', { class: 'cartao-topo' }, h('h2', null, 'Na fila de envio'), h('span', { class: 'contagem num' }, String(f.naFila.length))),
        h('ul', { class: 'itens' }, f.naFila.map((l) => itemFila(l, botao('Ver', { class: 'botao pequeno', onclick: () => abrirLead(l) }))))) : null,
      cartaoDuvidas(false)));
}

/* ---------------------------------------------------------------- vista: leads */

function leadsFiltrados() {
  const { grupo, fit, nicho, busca, ordem } = estado.filtro;
  const g = GRUPOS.find((x) => x.id === grupo) || GRUPOS[0];
  const termo = chave(busca);
  const lista = estado.leads.filter((l) => g.filtro(l) && (!fit || l.Fit === fit) && (!nicho || l.Nicho === nicho)
    && (!termo || chave(`${l.Empresa} ${l['Cidade/UF']} ${l.Decisor}`).includes(termo)));
  const pesoFit = { Alto: 0, 'Médio': 1, Baixo: 2 };
  const dataNum = (l) => Date.parse(dataBrParaIso(l['Data da pesquisa'])) || 0;
  return lista.sort((a, b) => {
    if (ordem === 'recentes') return dataNum(b) - dataNum(a);
    if (ordem === 'nome') return a.Empresa.localeCompare(b.Empresa, 'pt-BR');
    const pa = ORDEM_PRIORIDADE.indexOf(a.Status); const pb = ORDEM_PRIORIDADE.indexOf(b.Status);
    return (pa < 0 ? 99 : pa) - (pb < 0 ? 99 : pb) || (pesoFit[a.Fit] ?? 3) - (pesoFit[b.Fit] ?? 3) || dataNum(b) - dataNum(a);
  });
}
function vistaLeads() {
  const seg = h('div', { class: 'segmentos', role: 'group', 'aria-label': 'Filtrar por andamento' });
  for (const g of GRUPOS) {
    const n = estado.leads.filter(g.filtro).length;
    seg.append(h('button', { type: 'button', 'aria-pressed': String(estado.filtro.grupo === g.id), onclick: () => { estado.filtro.grupo = g.id; desenharVista(); } }, g.nome, h('span', { class: 'num' }, String(n))));
  }
  const busca = h('input', { class: 'entrada', id: 'busca-leads', type: 'search', placeholder: 'Buscar empresa, cidade ou decisor', value: estado.filtro.busca, 'aria-label': 'Buscar leads' });
  busca.addEventListener('input', () => { estado.filtro.busca = busca.value; desenharTabela(); });
  const sel = (id, rotulo, opcoes, campo) => {
    const s = h('select', { class: 'entrada', id, 'aria-label': rotulo }, opcoes.map(([v, t]) => h('option', { value: v }, t)));
    s.value = estado.filtro[campo];
    s.addEventListener('change', () => { estado.filtro[campo] = s.value; desenharTabela(); });
    return s;
  };
  const nichos = [...new Set(estado.leads.map((l) => l.Nicho).filter((x) => !vazio(x)))];
  return h('div', { class: 'coluna' },
    h('div', { class: 'cabeca-secao' },
      h('div', null, h('span', { class: 'olho' }, 'Histórico completo'), h('h1', { class: 'titulo-vista' }, 'Leads')),
      h('span', { class: 'sub' }, plural(estado.leads.length, 'empresa encontrada', 'empresas encontradas'))),
    h('div', { class: 'filtros' }, seg),
    h('div', { class: 'filtros' },
      h('div', { class: 'busca' }, icone('busca'), busca),
      sel('filtro-fit', 'Fit', [['', 'Todo fit'], ['Alto', 'Fit Alto'], ['Médio', 'Fit Médio'], ['Baixo', 'Fit Baixo']], 'fit'),
      sel('filtro-nicho', 'Nicho', [['', 'Todos os nichos'], ...nichos.map((n) => [n, n])], 'nicho'),
      sel('filtro-ordem', 'Ordem', [['prioridade', 'Prioridade'], ['recentes', 'Mais recentes'], ['nome', 'Nome']], 'ordem')),
    h('div', { id: 'tabela-leads' }));
}
function desenharTabela() {
  const alvo = document.getElementById('tabela-leads');
  if (!alvo) return;
  const lista = leadsFiltrados();
  if (!lista.length) {
    alvo.replaceChildren(h('div', { class: 'tabela' }, h('div', { class: 'vazio-grande' }, h('h3', null, estado.leads.length ? 'Nenhum lead com esses filtros' : 'Ainda não há leads'),
      h('p', null, estado.leads.length ? 'Mude o filtro ou a busca.' : 'Rode o agente na aba Agente para encontrar os primeiros.'))));
    return;
  }
  const tabela = h('div', { class: 'tabela', role: 'table', 'aria-label': 'Leads' },
    h('div', { class: 'tabela-cabeca', role: 'row' }, ['Empresa', 'Nicho', 'Fit', 'Andamento', 'Contato', 'Pesquisa'].map((t) => h('span', { role: 'columnheader' }, t))));
  for (const l of lista) {
    tabela.append(h('button', { type: 'button', class: 'lead-linha', role: 'row', onclick: () => abrirLead(l) },
      h('span', { class: 'lead-empresa', role: 'cell' }, h('span', { text: l.Empresa }), h('small', { text: vazio(l['Cidade/UF']) ? '' : l['Cidade/UF'] })),
      h('span', { class: 'celula-nicho', role: 'cell', text: l.Nicho }),
      h('span', { class: 'celula-fit', role: 'cell' }, pilulaFit(l.Fit)),
      h('span', { class: 'lead-status', role: 'cell' }, pilulaStatus(l.Status), passos(l.Status)),
      h('span', { class: 'celula-canais', role: 'cell' }, canais(l)),
      h('span', { class: 'celula-data', role: 'cell', text: l['Data da pesquisa'] })));
  }
  alvo.replaceChildren(tabela);
}

/* ---------------------------------------------------------------- vista: agente */

function formRodar(compacto) {
  const nicho = h('select', { class: 'entrada', id: compacto ? 'rodar-nicho-c' : 'rodar-nicho' },
    ['Ambos', 'Clínicas e consultórios', 'Restaurantes, cafés e delivery'].map((n) => h('option', { value: n }, n)));
  const cidade = h('input', { class: 'entrada', id: compacto ? 'rodar-cidade-c' : 'rodar-cidade', value: 'Brasil', autocomplete: 'off' });
  const qtd = h('input', { class: 'entrada mono', id: compacto ? 'rodar-qtd-c' : 'rodar-qtd', type: 'number', min: '1', max: '20', value: '10', inputmode: 'numeric' });
  const rodando = estado.execucoes.some((r) => r.fluxo === CONFIG.fluxos.prospeccao && r.status !== 'completed');
  const enviar = botao(rodando ? 'Pesquisa em andamento' : 'Rodar o agente agora', { class: 'botao primario largo', type: 'submit', disabled: rodando || estado.ocupado.has('rodar') }, 'play');
  const form = h('form', { class: 'form', novalidate: true },
    h('div', { class: 'campo' }, h('label', { for: nicho.id }, 'Nicho'), nicho),
    h('div', { class: 'linha-campos' },
      h('div', { class: 'campo' }, h('label', { for: cidade.id }, 'Cidade/UF'), cidade),
      h('div', { class: 'campo' }, h('label', { for: qtd.id }, 'Quantidade'), qtd)),
    compacto ? null : h('p', { class: 'nota' }, 'Escreva "Brasil" para o agente variar as cidades. Cada lead leva cerca de 4 minutos; 10 leads gastam uns 40 dos 2.000 minutos grátis do mês.'),
    enviar);
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const q = Math.min(20, Math.max(1, parseInt(qtd.value, 10) || 10));
    rodarAgente({ nicho: nicho.value, cidade: cidade.value.trim() || 'Brasil', quantidade: String(q) });
  });
  return form;
}
function vistaAgente() {
  const lista = h('ul', { class: 'execucoes' });
  for (const r of estado.execucoes.slice(0, 12)) {
    let cls = 'bolinha';
    let txt;
    if (r.status !== 'completed') { cls += ' rodando'; txt = r.status === 'queued' ? 'Na fila' : 'Rodando'; }
    else if (r.conclusion === 'success') { cls += ' ok'; txt = 'Concluído'; }
    else if (r.conclusion === 'cancelled' || r.conclusion === 'skipped') { cls += ' cancelado'; txt = 'Cancelado'; }
    else { cls += ' falhou'; txt = 'Falhou'; }
    lista.append(h('li', { class: 'execucao' }, h('span', { class: cls, 'aria-hidden': 'true' }),
      h('div', null, h('div', { class: 'rotulo' }, CONFIG.nomeFluxo[r.fluxo] || r.name),
        h('div', { class: 'meta' }, `${txt} · ${dataHoraCurta(r.created_at)}${r.status === 'completed' ? ' · ' + duracao(r.run_started_at || r.created_at, r.updated_at) : ''}${r.event === 'schedule' ? ' · automático' : ''}`)),
      linkExterno(r.html_url, 'Detalhes', 'nota')));
  }
  const relatorios = h('ul', { class: 'execucoes' });
  for (const p of estado.pastas.slice(0, 8)) {
    const n = estado.mensagens.filter((m) => m.execucao === p).length;
    relatorios.append(h('li', { class: 'execucao' }, h('span', { class: 'bolinha ok', 'aria-hidden': 'true' }),
      h('div', null, h('div', { class: 'rotulo' }, `Pesquisa de ${rotuloPasta(p)}`), h('div', { class: 'meta' }, n ? plural(n, 'lead com mensagem', 'leads com mensagem') : 'Relatório completo no GitHub')),
      linkExterno(urlRepo(`leads/${p}/relatorio.md`), 'Relatório', 'nota')));
  }
  return h('div', { class: 'coluna' },
    h('div', { class: 'cabeca-secao' }, h('div', null, h('span', { class: 'olho' }, 'GitHub Actions'), h('h1', { class: 'titulo-vista' }, 'Agente'))),
    h('div', { class: 'grade' },
      h('div', { class: 'coluna' },
        h('section', { class: 'cartao' }, h('div', { class: 'cartao-topo' }, h('h2', null, 'Execuções')),
          estado.execucoes.length ? lista : h('p', { class: 'cartao-vazio' }, estado.fonte.tipo === 'local' ? 'No modo local não há execuções do GitHub.' : 'Nenhuma execução ainda.')),
        h('section', { class: 'cartao' }, h('div', { class: 'cartao-topo' }, h('h2', null, 'Relatórios das pesquisas')),
          estado.pastas.length ? relatorios : h('p', { class: 'cartao-vazio' }, 'Nenhuma pesquisa salva ainda.')),
        cartaoDuvidas(true)),
      h('div', { class: 'coluna' },
        h('section', { class: 'cartao' }, h('div', { class: 'cartao-topo' }, h('h2', null, 'Nova pesquisa')), h('div', { class: 'cartao-corpo' }, formRodar(false))),
        h('section', { class: 'cartao' }, h('div', { class: 'cartao-topo' }, h('h2', null, 'Respostas do Gmail')),
          h('div', { class: 'cartao-corpo form' },
            h('p', { class: 'sub' }, 'O GitHub confere o Gmail às 8h, 11h, 14h, 17h e 20h e marca quem respondeu. Para conferir agora:'),
            botao('Buscar respostas agora', { class: 'botao largo', disabled: estado.ocupado.has('respostas'), onclick: buscarRespostas }, 'atualizar'))))));
}

/* ---------------------------------------------------------------- vista: ajustes */

function vistaAjustes() {
  const ultimoEnvio = estado.execucoes.find((r) => r.fluxo === CONFIG.fluxos.envio && r.status === 'completed');
  const envioOk = ultimoEnvio && ultimoEnvio.conclusion === 'success';
  const item = (feito, titulo, ...texto) => h('li', { class: feito ? 'feito' : '' }, icone(feito ? 'check' : 'circulo'), h('div', null, h('strong', null, titulo), h('span', null, ...texto)));
  return h('div', { class: 'coluna' },
    h('div', { class: 'cabeca-secao' }, h('div', null, h('span', { class: 'olho' }, 'Configuração'), h('h1', { class: 'titulo-vista' }, 'Ajustes'))),
    h('div', { class: 'ajustes' },
      h('section', { class: 'cartao' }, h('div', { class: 'cartao-topo' }, h('h2', null, 'Conexão')),
        h('div', { class: 'cartao-corpo form' },
          h('p', { class: 'sub' }, estado.fonte.tipo === 'local'
            ? 'Modo local: o painel lê os arquivos do seu computador e não grava nada.'
            : `Conectado ao repositório ${CONFIG.dono}/${CONFIG.repo}.`),
          estado.fonte.tipo === 'github' ? botao('Desconectar este aparelho', { class: 'botao perigo', onclick: () => desconectar(true) }, 'sair') : null,
          h('p', { class: 'nota' }, 'Desconectar apaga a chave deste navegador. Para cancelar a chave de vez, apague-a em ', linkExterno('https://github.com/settings/personal-access-tokens', 'github.com/settings/personal-access-tokens'), '.'))),
      h('section', { class: 'cartao' }, h('div', { class: 'cartao-topo' }, h('h2', null, 'Envio de e-mail pelo Gmail')),
        h('div', { class: 'cartao-corpo' },
          h('ul', { class: 'lista-checagem' },
            item(true, 'E-mails só com a sua aprovação', 'Nada sai sem o clique em "Aprovar e enviar".'),
            item(envioOk, 'Senha de app do Gmail no GitHub',
              'Crie uma senha de app em ', linkExterno('https://myaccount.google.com/apppasswords', 'myaccount.google.com/apppasswords'),
              ' (precisa da verificação em duas etapas ligada) e guarde no ', linkExterno(`https://github.com/${CONFIG.dono}/${CONFIG.repo}/settings/secrets/actions/new`, 'secret GMAIL_APP_PASSWORD'), '.',
              ultimoEnvio && !envioOk ? ' O último envio falhou: veja o motivo na aba Agente.' : ''),
            item(true, `Limite de ${CONFIG.limiteEmailsDia} e-mails por dia`, 'Protege o seu Gmail de bloqueio. O que passar fica na fila e sai no dia útil seguinte, às 9h15.'),
            item(true, 'WhatsApp manual', 'O painel abre a conversa pronta; você aperta enviar. Mande poucos por dia para evitar bloqueio.')))),
      h('section', { class: 'cartao' }, h('div', { class: 'cartao-topo' }, h('h2', null, 'Sites de demonstração')),
        h('div', { class: 'cartao-corpo form' },
          h('p', { class: 'sub' }, 'Os links que vão nas mensagens. Abrem para qualquer pessoa, sem login.'),
          linkExterno('https://wendelgonzaga81-alt.github.io/up-contact/clinica/', 'Clínicas e consultórios'),
          linkExterno('https://wendelgonzaga81-alt.github.io/up-contact/restaurante/', 'Restaurantes, cafés e delivery'))),
      h('section', { class: 'cartao' }, h('div', { class: 'cartao-topo' }, h('h2', null, 'Status que o painel usa')),
        h('div', { class: 'cartao-corpo' }, h('div', { class: 'desfechos' }, Object.keys(STATUS).map((s) => pilulaStatus(s))),
          h('p', { class: 'nota' }, '"Na fila de envio" é o e-mail aprovado esperando o GitHub mandar. "Erro no envio" aparece quando o Gmail recusa ou o e-mail volta.')))));
}

/* ---------------------------------------------------------------- folha do lead */

function abrirLead(lead, foco) {
  estado.leadAberto = chave(lead.Empresa);
  estado.confirmando = null;
  estado.focoFolha = foco || null;
  desenharFolha();
}
function fecharFolha() {
  const k = estado.leadAberto;
  const r = k && estado.rascunhos.get(k);
  if (r && !r.sujo) estado.rascunhos.delete(k);
  estado.leadAberto = null;
  desenharFolha();
}
function medidor(valor, limite, unidade) {
  const passou = valor > limite;
  const i = h('i');
  i.style.width = `${Math.min(100, (valor / limite) * 100)}%`;
  return h('div', { class: 'medidor' + (passou ? ' passou' : '') }, h('span', { class: 'trilha', 'aria-hidden': 'true' }, i), h('span', { class: 'num' }, `${valor}/${limite} ${unidade}`));
}

function blocoWhats(lead) {
  const r = rascunhoDe(lead);
  const k = chave(lead.Empresa);
  const ocupado = estado.ocupado.has(`wa:${k}`);
  const fechado = jaEnviou(lead, 'WhatsApp') || !['Novo', 'Aprovado', 'Contatado', 'Erro no envio'].includes(lead.Status);
  const numero = h('input', { class: 'entrada mono', id: 'wa-numero', value: r.waNumero, placeholder: '+55 71 99999-9999', inputmode: 'tel', autocomplete: 'off' });
  const texto = h('textarea', { class: 'entrada', id: 'wa-texto', rows: '7' });
  texto.value = r.waTexto;
  const bolha = h('div', { class: 'bolha' });
  const med = h('div');
  const link = h('a', { class: 'botao zap', target: '_blank', rel: 'noopener noreferrer' }, icone('zap'), 'Abrir no WhatsApp');
  const atualizarPrevia = () => {
    const linhas = r.waTexto.split('\n').filter((x) => x.trim()).length;
    const p = partesBrasilia();
    bolha.replaceChildren(document.createTextNode(r.waTexto.replace('[SAUDAÇÃO]', saudacao()) || 'Sem mensagem preparada.'), h('span', { class: 'hora' }, `${String(p.hora).padStart(2, '0')}:${p.minuto}`));
    med.replaceChildren(medidor(linhas, 5, 'linhas'));
    const href = linkWhats(lead, { numero: r.waNumero, texto: r.waTexto });
    if (href) link.setAttribute('href', href); else link.removeAttribute('href');
    link.classList.toggle('desabilitado', !href);
    link.setAttribute('aria-disabled', String(!href));
  };
  numero.addEventListener('input', () => { r.waNumero = numero.value; r.sujo = true; atualizarPrevia(); });
  texto.addEventListener('input', () => { r.waTexto = texto.value; r.sujo = true; atualizarPrevia(); });
  link.addEventListener('click', (ev) => {
    if (!link.getAttribute('href')) { ev.preventDefault(); aviso('Coloque um número de WhatsApp com DDD.', true); return; }
    estado.waAberto.add(k);
    setTimeout(desenharFolha, 300);
  });
  atualizarPrevia();
  const aberto = estado.waAberto.has(k);
  return h('section', { class: 'bloco', id: 'bloco-whats' },
    h('div', { class: 'bloco-topo' }, h('h3', null, h('span', { class: 'zap-cor' }, icone('zap')), 'WhatsApp'), med),
    waNaoConfirmado(lead) ? h('div', { class: 'aviso-inline' }, icone('alerta'), h('span', null, 'O agente achou este número, mas não confirmou que é WhatsApp.')) : null,
    !r.waNumero ? h('div', { class: 'aviso-inline info' }, icone('info'), h('span', null, 'Sem WhatsApp verificado. Se você achar o número no perfil da empresa, coloque abaixo.')) : null,
    h('div', { class: 'bolha-area' }, bolha),
    aberto && !fechado
      ? h('div', { class: 'confirmar' }, h('p', null, 'Mandou a mensagem no WhatsApp?'),
        h('div', { class: 'acoes' }, botao(ocupado ? 'Gravando…' : 'Sim, marcar como contatado', { class: 'botao primario', disabled: ocupado, onclick: () => marcarWhatsEnviado(lead) }, 'check'),
          botao('Ainda não', { class: 'botao fantasma', onclick: () => { estado.waAberto.delete(k); desenharFolha(); } })))
      : h('div', { class: 'acoes' }, link,
        r.sujo ? botao('Salvar textos', { class: 'botao', onclick: () => acao(`msg:${k}`, () => salvarMensagens(lead)) }) : null,
        !fechado ? botao('Já enviei', { class: 'botao fantasma', onclick: () => marcarWhatsEnviado(lead) }, 'check') : null),
    h('details', { class: 'editar', open: !r.waNumero || r.sujo || estado.editandoWa === k ? true : null, ontoggle: (ev) => { estado.editandoWa = ev.target.open ? k : null; } },
      h('summary', null, 'Editar número ou mensagem'),
      h('div', { class: 'form' },
        h('div', { class: 'campo' }, h('label', { for: 'wa-numero' }, 'Número'), numero),
        h('div', { class: 'campo' }, h('label', { for: 'wa-texto' }, 'Mensagem'), texto, h('span', { class: 'ajuda' }, '[SAUDAÇÃO] vira Bom dia, Boa tarde ou Boa noite na hora de abrir.')))));
}

function blocoEmail(lead) {
  const r = rascunhoDe(lead);
  const k = chave(lead.Empresa);
  const ocupado = estado.ocupado.has(`email:${k}`);
  const enviados = enviosDe(lead.Empresa).filter((e) => e.canal === 'E-mail');
  const ultimoOk = enviados.filter((e) => e.ok).pop();
  const ultimaFalha = enviados.filter((e) => e.ok === false).pop();
  const para = h('input', { class: 'entrada mono', id: 'email-para', type: 'email', value: r.para, placeholder: 'contato@empresa.com.br', autocomplete: 'off' });
  const assunto = h('input', { class: 'entrada', id: 'email-assunto', value: r.assunto });
  const corpo = h('textarea', { class: 'entrada', id: 'email-corpo', rows: '14' });
  corpo.value = r.corpo;
  const med = h('div');
  const contar = () => med.replaceChildren(medidor(r.corpo.trim() ? r.corpo.trim().split(/\s+/).length : 0, 120, 'palavras'));
  para.addEventListener('input', () => { r.para = para.value; r.sujo = true; });
  assunto.addEventListener('input', () => { r.assunto = assunto.value; r.sujo = true; });
  corpo.addEventListener('input', () => { r.corpo = corpo.value; r.sujo = true; contar(); });
  contar();

  let estadoEnvio = null;
  if (lead.Status === 'Aprovado') {
    const rodando = estado.execucoes.some((x) => x.fluxo === CONFIG.fluxos.envio && x.status !== 'completed');
    estadoEnvio = h('div', { class: 'aviso-inline info' }, icone('relogio'), h('span', null, rodando ? 'Enviando agora pelo seu Gmail…' : 'Aprovado e na fila. O GitHub manda em instantes (ou no próximo dia útil, às 9h15, se o limite diário já foi atingido).'));
  } else if (ultimoOk) {
    estadoEnvio = h('div', { class: 'aviso-inline ok' }, icone('check'), h('span', null, `Enviado em ${dataHoraCurta(ultimoOk.enviado_em)} para ${ultimoOk.para}.`));
  } else if (lead.Status === 'Erro no envio') {
    estadoEnvio = h('div', { class: 'aviso-inline erro' }, icone('alerta'), h('span', null, (ultimaFalha && ultimaFalha.erro) || lead.Resposta || 'O envio falhou.', ' Corrija e aprove de novo.'));
  }

  const podeAprovar = podeAprovarEmail(lead);
  let rodape;
  if (estado.confirmando === k) {
    rodape = h('div', { class: 'confirmar' },
      h('p', null, 'Enviar este e-mail para ', h('b', { text: r.para || '(sem e-mail)' }), ' agora, pelo seu Gmail?'),
      h('div', { class: 'acoes' },
        botao(ocupado ? 'Aprovando…' : 'Confirmar e enviar', { class: 'botao primario', disabled: ocupado, onclick: () => aprovarEmail(lead) }, 'enviar'),
        botao('Voltar', { class: 'botao fantasma', disabled: ocupado, onclick: () => { estado.confirmando = null; desenharFolha(); } })));
  } else {
    rodape = h('div', { class: 'acoes' },
      podeAprovar ? botao('Aprovar e enviar', { class: 'botao primario', onclick: () => { estado.confirmando = k; desenharFolha(); } }, 'enviar') : null,
      lead.Status === 'Aprovado' ? botao(ocupado ? 'Cancelando…' : 'Cancelar envio', { class: 'botao perigo', disabled: ocupado, onclick: () => cancelarEnvio(lead) }) : null,
      r.sujo ? botao('Salvar rascunho', { class: 'botao', onclick: () => acao(`msg:${k}`, () => salvarMensagens(lead)) }) : null,
      emailValido(r.para) && !podeAprovar && lead.Status !== 'Aprovado' ? linkExterno(`https://mail.google.com/mail/u/0/#search/${encodeURIComponent('to:' + r.para + ' OR from:' + r.para)}`, 'Ver conversa no Gmail', 'botao fantasma') : null);
  }
  return h('section', { class: 'bloco', id: 'bloco-email' },
    h('div', { class: 'bloco-topo' }, h('h3', null, h('span', { class: 'mail-cor' }, icone('mail')), 'E-mail'), med),
    estadoEnvio,
    !emailValido(r.para) ? h('div', { class: 'aviso-inline info' }, icone('info'), h('span', null, 'O agente não achou e-mail comercial publicado. Se encontrar um no site ou perfil da empresa, coloque em "Para".')) : null,
    h('div', { class: 'campo' }, h('label', { for: 'email-para' }, 'Para'), para),
    h('div', { class: 'campo' }, h('label', { for: 'email-assunto' }, 'Assunto'), assunto),
    h('div', { class: 'campo' }, h('label', { for: 'email-corpo' }, 'Mensagem'), corpo, h('span', { class: 'ajuda' }, 'Sai do seu Gmail. [SAUDAÇÃO] vira o cumprimento da hora do envio.')),
    rodape);
}

function blocoAndamento(lead) {
  const r = rascunhoDe(lead);
  const k = chave(lead.Empresa);
  const proximo = h('input', { class: 'entrada', id: 'proximo', value: r.proximo });
  const data = h('input', { class: 'entrada mono', id: 'data-proximo', type: 'date', value: r.dataProximo });
  proximo.addEventListener('input', () => { r.proximo = proximo.value; });
  data.addEventListener('input', () => { r.dataProximo = data.value; });
  const historico = h('ul', { class: 'historico' });
  const marco = (quando, texto) => { if (!vazio(quando)) historico.append(h('li', null, h('span', { class: 'quando' }, quando), h('span', { text: texto }))); };
  marco(lead['Data da pesquisa'], 'Encontrado pelo agente');
  for (const e of enviosDe(lead.Empresa)) {
    const quando = e.enviado_em ? dataHoraCurta(e.enviado_em) : '';
    historico.append(h('li', null, h('span', { class: 'quando' }, quando), h('span', { text: e.ok ? `${e.canal} enviado${e.manual ? ' (marcado por você)' : ''}` : `Falha no ${e.canal}: ${e.erro || 'erro'}` })));
  }
  marco(lead['Data da resposta'], `Respondeu`);
  return h('section', { class: 'bloco' },
    h('div', { class: 'bloco-topo' }, h('h3', null, 'Andamento')),
    !vazio(lead.Resposta) && lead.Status !== 'Erro no envio' ? h('div', { class: 'resposta-cliente' }, h('small', null, `Resposta em ${lead['Data da resposta'] || '—'}`), h('span', { text: lead.Resposta })) : null,
    historico.childElementCount ? historico : null,
    h('div', { class: 'linha-campos' },
      h('div', { class: 'campo' }, h('label', { for: 'proximo' }, 'Próximo passo'), proximo),
      h('div', { class: 'campo' }, h('label', { for: 'data-proximo' }, 'Data'), data)),
    h('div', { class: 'acoes' }, botao(estado.ocupado.has(`andamento:${k}`) ? 'Salvando…' : 'Salvar próximo passo', { class: 'botao', disabled: estado.ocupado.has(`andamento:${k}`), onclick: () => salvarAndamento(lead) })));
}

function blocoFicha(lead) {
  const dl = h('dl', { class: 'ficha' });
  const linha = (rotulo, valor) => { dl.append(h('dt', null, rotulo), h('dd', null, valor)); };
  const textoOu = (v) => (vazio(v) ? h('span', { class: 'sub' }, 'não encontrado') : v);
  linha('Decisor', textoOu(lead.Decisor));
  if (!vazio(lead.Cargo)) linha('Cargo', lead.Cargo);
  linha('Site', /^https:\/\//i.test(lead.Site.trim()) ? linkExterno(lead.Site.trim(), lead.Site.trim()) : textoOu(lead.Site));
  linha('WhatsApp', textoOu(lead.WhatsApp));
  linha('E-mail', textoOu(lead['E-mail']));
  linha('Sinais', textoOu(lead['Sinais encontrados']));
  linha('Canal sugerido', textoOu(lead.Canal));
  if (!vazio(lead.Observações)) linha('Observações', lead.Observações);
  const fontes = (lead['Fonte dos dados'] || '').split(/;\s*|\s+(?=https:\/\/)/).map((x) => x.trim()).filter(Boolean);
  if (fontes.length) {
    const ul = h('ul', { class: 'fontes' });
    fontes.forEach((f) => ul.append(h('li', null, /^https:\/\//i.test(f) ? linkExterno(f, f.replace(/^https:\/\/(www\.)?/, '')) : f)));
    linha('Fontes', ul);
  }
  const m = msgDe(lead.Empresa);
  if (m && m.execucao) linha('Relatório', linkExterno(urlRepo(`leads/${m.execucao}/relatorio.md`), `Pesquisa de ${rotuloPasta(m.execucao)}`));
  return h('section', { class: 'bloco' }, h('div', { class: 'bloco-topo' }, h('h3', null, 'Ficha do lead')), dl);
}

function desenharFolha() {
  const folha = document.getElementById('folha');
  const fundo = document.getElementById('folha-fundo');
  const lead = estado.leadAberto ? leadPorChave(estado.leadAberto) : null;
  if (!lead) {
    folha.hidden = true; fundo.hidden = true; folha.replaceChildren();
    document.body.style.overflow = '';
    return;
  }
  const rolagem = folha.querySelector('.folha-corpo')?.scrollTop || 0;
  const ativo = document.activeElement && document.activeElement.id;
  const k = chave(lead.Empresa);
  const status = h('select', { class: 'entrada', id: 'folha-status', 'aria-label': 'Mudar status', disabled: estado.ocupado.has(`status:${k}`) },
    [...new Set([lead.Status, ...STATUS_MANUAIS])].filter(Boolean).map((s) => h('option', { value: s }, STATUS[s]?.rotulo || s)));
  status.value = lead.Status;
  status.style.width = 'auto';
  status.addEventListener('change', () => mudarStatus(lead, status.value));
  const contatoPrimeiro = ['Novo', 'Erro no envio', 'Aprovado'].includes(lead.Status);
  folha.replaceChildren(
    h('div', { class: 'folha-topo' },
      h('div', { class: 'folha-linha1' },
        h('h2', { id: 'folha-titulo', text: lead.Empresa }),
        botao('', { class: 'botao fantasma icone', 'aria-label': 'Fechar ficha', onclick: fecharFolha }, 'fechar')),
      h('div', { class: 'folha-meta' }, pilulaFit(lead.Fit), h('span', { text: metaLead(lead) }), passos(lead.Status)),
      h('div', { class: 'folha-meta' }, h('label', { class: 'sr', for: 'folha-status' }, 'Status'), status)),
    h('div', { class: 'folha-corpo' },
      contatoPrimeiro ? [blocoWhats(lead), blocoEmail(lead), blocoAndamento(lead)] : [blocoAndamento(lead), blocoWhats(lead), blocoEmail(lead)],
      blocoFicha(lead)));
  const abrindo = folha.hidden;
  folha.hidden = false; fundo.hidden = false;
  document.body.style.overflow = 'hidden';
  const corpo = folha.querySelector('.folha-corpo');
  if (abrindo) {
    if (estado.focoFolha === 'email') document.getElementById('bloco-email')?.scrollIntoView({ block: 'start' });
    folha.querySelector('.folha-linha1 button')?.focus();
  } else {
    corpo.scrollTop = rolagem;
    if (ativo) document.getElementById(ativo)?.focus({ preventScroll: true });
  }
}

/* ---------------------------------------------------------------- montar */

function desenharVista() {
  const vista = document.getElementById('vista');
  if (!estado.fonte) { vista.replaceChildren(vistaConectar()); return; }
  if (!estado.atualizadoEm && estado.carregando) {
    vista.replaceChildren(h('div', { class: 'coluna', 'aria-busy': 'true' },
      ...[48, 120, 260].map((alt) => { const d = h('div', { class: 'esqueleto' }); d.style.height = `${alt}px`; return d; })));
    return;
  }
  const v = vistaAtual();
  const ativo = document.activeElement && document.activeElement.id;
  const montar = { hoje: vistaHoje, leads: vistaLeads, agente: vistaAgente, ajustes: vistaAjustes }[v];
  vista.replaceChildren(montar());
  if (v === 'leads') desenharTabela();
  if (ativo && vista.contains(document.getElementById(ativo)) === false) {
    const el = document.getElementById(ativo);
    if (el && vista.contains(el)) el.focus({ preventScroll: true });
  }
  if (ativo === 'busca-leads') document.getElementById('busca-leads')?.focus({ preventScroll: true });
}
function desenharTudo() {
  desenharNav();
  desenharSinc();
  desenharVista();
  desenharFolha();
}

function conectar(fonte) {
  estado.fonte = fonte;
  estado.atualizadoEm = null;
  if (!location.hash) history.replaceState(null, '', '#hoje');
  desenharTudo();
  carregar();
}
function desconectar(manual) {
  gravarArmazenado(CHAVE_TOKEN, null);
  sessionToken = null;
  clearTimeout(temporizador);
  Object.assign(estado, { fonte: null, doc: null, leads: [], mensagens: [], envios: [], pastas: [], duvidas: [], execucoes: [], erro: null, leadAberto: null, atualizadoEm: null });
  estado.rascunhos.clear();
  estado.cacheDuvidas.clear();
  desenharTudo();
  if (manual) aviso('Chave apagada deste aparelho.');
}

function iniciar() {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('local');
  window.addEventListener('hashchange', () => { desenharNav(); desenharVista(); window.scrollTo(0, 0); });
  document.getElementById('folha-fundo').addEventListener('click', fecharFolha);
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && estado.leadAberto) fecharFolha(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && estado.fonte) carregar({ silencioso: true }); });
  setInterval(() => { if (estado.fonte && !estado.carregando) desenharSinc(); }, 30000);
  if (local) { conectar(fonteLocal()); return; }
  const token = lerArmazenado(CHAVE_TOKEN);
  if (token) conectar(fonteGitHub(token));
  else desenharTudo();
}
document.addEventListener('DOMContentLoaded', iniciar);
