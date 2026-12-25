'use strict';

const $ = id => document.getElementById(id);

const CHAVE_SENHA = 'ds-fashion-password';
const CHAVE_DADOS = 'ds-fashion-data';
const CHAVE_BACKUP = 'ds-fashion-backup';

const SUPABASE_URL = 'https://prufsnmbdiiuvdtczuqj.supabase.co';
const SUPABASE_KEY = 'sb_publishable_IN5G1_tyftVkbKwgXViaoQ_1LxzmB1S';
const TABELA_NUVEM = 'ds_fashion_cloud';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

let supabaseClient = null;
let metadadosSenha = null;
let clienteDetalhadoId = null;
let salvamentoEmAndamento = Promise.resolve();
let sincronizacaoEmAndamento = false;
let carregandoNuvem = false;
let envioNuvemPendente = false;
let saidaSincronizando = false;
let revisaoNuvem = null;
let alteracoesLocaisPendentes = false;
let conflitoNuvem = false;
let canalRealtimeNuvem = null;
let usuarioNuvemId = null;
let aplicativoAberto = false; // v32: aberto após login na nuvem (sem senha do app)
let migracaoPendente = null; // v32: migração única da senha antiga

function chaveRevisaoNuvem(userId) {
  return 'ds-fashion-cloud-revision:' + String(userId || '');
}

function chavePendenciaNuvem(userId) {
  return 'ds-fashion-cloud-pending:' + String(userId || '');
}

const CHAVE_PENDENCIA_LOCAL = 'ds-fashion-cloud-pending-local';

/* v33 — exclusão de conta (página excluir-conta.html).
   Ao excluir, a página grava o id da conta excluída nesta chave e
   apaga os dados locais. Se o aplicativo estiver aberto em outra
   aba/aparelho deste navegador, esta trava impede que ele salve ou
   reenvie os dados apagados para a nuvem. Num login novo (conta
   recriada ou outra conta), a trava é removida e o app começa limpo.
   Quem não excluir nada não é afetado. */
const CHAVE_CONTA_EXCLUIDA = 'ds-fashion-conta-excluida';

function contaExcluidaNesteAparelho() {
  try { return localStorage.getItem(CHAVE_CONTA_EXCLUIDA); } catch (e) { return null; }
}

function apagarDadosLocaisDSFashion() {
  try {
    const chaves = [];
    for (let i = 0; i < localStorage.length; i++) {
      const chave = localStorage.key(i);
      if (chave && chave.startsWith('ds-fashion-') && chave !== CHAVE_CONTA_EXCLUIDA) {
        chaves.push(chave);
      }
    }
    chaves.forEach(chave => localStorage.removeItem(chave));
  } catch (e) {}
  dados = { clientes: [], produtos: [], vendas: [], pagamentos: [] };
  revisaoNuvem = null;
  alteracoesLocaisPendentes = false;
  conflitoNuvem = false;
  envioNuvemPendente = false;
}

function salvarPendenciaNuvem(userId, pendente) {
  if (!userId) return;
  const chave = chavePendenciaNuvem(userId);
  if (pendente) {
    localStorage.setItem(chave, '1');
    localStorage.setItem(CHAVE_PENDENCIA_LOCAL, '1');
  } else {
    localStorage.removeItem(chave);
    localStorage.removeItem(CHAVE_PENDENCIA_LOCAL);
  }
}

function salvarRevisaoNuvem(userId, revisao) {
  revisaoNuvem = revisao || null;
  usuarioNuvemId = userId || usuarioNuvemId;

  if (!usuarioNuvemId) return;

  const chave = chaveRevisaoNuvem(usuarioNuvemId);
  if (revisaoNuvem) localStorage.setItem(chave, revisaoNuvem);
  else localStorage.removeItem(chave);
}

function carregarRevisaoNuvem(userId) {
  usuarioNuvemId = userId || null;
  revisaoNuvem = usuarioNuvemId
    ? localStorage.getItem(chaveRevisaoNuvem(usuarioNuvemId))
    : null;
  alteracoesLocaisPendentes = !!(
    localStorage.getItem(CHAVE_PENDENCIA_LOCAL) ||
    (usuarioNuvemId && localStorage.getItem(chavePendenciaNuvem(usuarioNuvemId)))
  );
  return revisaoNuvem;
}

function marcarConflitoNuvem(mensagem) {
  conflitoNuvem = true;
  envioNuvemPendente = false;

  if ($('botaoAtualizarNuvem')) {
    $('botaoAtualizarNuvem').classList.remove('oculto');
  }

  mostrarStatusNuvem(mensagem ||
    'Há uma versão mais recente na nuvem. Seus dados locais foram preservados. Não saia do aplicativo: deixe-o aberto em segundo plano e aguarde até sincronizar. Verifique a internet e se o Supabase está no ar. Não force a saída sem salvar.');
}

function limparConflitoNuvem() {
  conflitoNuvem = false;
  alteracoesLocaisPendentes = false;

  if ($('botaoAtualizarNuvem')) {
    $('botaoAtualizarNuvem').classList.add('oculto');
  }
}


/* =========================================
   v32 — REGISTRO SIMPLES (SEM SENHA DO APP)
   O acesso é só e-mail + senha da conta (nuvem). Os dados ficam
   guardados em formato simples (plain), local e na nuvem, na mesma
   tabela/colunas: password_metadata = {plain:true, versao:31} e
   encrypted_data = JSON do registro simples abaixo.
========================================= */

const META_SIMPLES = { plain: true, versao: 31 };

function normalizarObjetoDados(obj) {
  const o = obj && typeof obj === 'object' ? obj : {};
  return {
    clientes: Array.isArray(o.clientes) ? o.clientes : [],
    produtos: Array.isArray(o.produtos) ? o.produtos : [],
    vendas: Array.isArray(o.vendas) ? o.vendas : [],
    pagamentos: Array.isArray(o.pagamentos) ? o.pagamentos : []
  };
}

function criarRegistroSimples(dadosObj) {
  return JSON.stringify({
    plain: true,
    versao: 31,
    dados: normalizarObjetoDados(dadosObj)
  });
}

function lerRegistroSimples(registro) {
  try {
    const item = typeof registro === 'string' ? JSON.parse(registro) : registro;
    if (!item || item.plain !== true || !item.dados) return null;
    return normalizarObjetoDados(item.dados);
  } catch (e) {
    return null;
  }
}

function registroEhSimples(registro) {
  return lerRegistroSimples(registro) !== null;
}

function registroEhCriptografado(registro) {
  try {
    const item = typeof registro === 'string' ? JSON.parse(registro) : registro;
    return !!(item && Array.isArray(item.iv) && Array.isArray(item.dados));
  } catch (e) {
    return false;
  }
}

function metaEhSimples(meta) {
  const m = typeof meta === 'string' ? safeParseJSON(meta) : meta;
  return !!(m && m.plain === true);
}

function metaEhCriptografada(meta) {
  const m = typeof meta === 'string' ? safeParseJSON(meta) : meta;
  return !!(m && m.salt && m.iv && m.teste);
}

function safeParseJSON(texto) {
  try { return JSON.parse(texto); } catch (e) { return null; }
}

let dados = {
  clientes: [],
  produtos: [],
  vendas: [],
  pagamentos: []
};

/* =========================================
   FUNÇÕES BÁSICAS
========================================= */

const dinheiro = valor => Number(valor || 0).toLocaleString('pt-BR', {
  style: 'currency',
  currency: 'BRL'
});

const numero = valor => Number(valor || 0);

const centavos = valor => Math.round(numero(valor) * 100);
const reaisDeCentavos = c => Math.round(c) / 100;

/* v24 — modelo de parcelas (documentado no README):
   Uma venda com N parcelas guarda em `parcelasDetalhe` um cronograma
   mensal: a 1ª parcela vence na data da venda e as demais no mesmo dia
   dos meses seguintes (dia ajustado ao fim do mês, ex. 31/01 -> 28/02).
   Valor, custo e taxa são rateados em centavos inteiros; o resto dos
   centavos vai para a última parcela. Vendas antigas, sem cronograma,
   valem como 1 parcela no mês da venda. */
function somarMeses(dataISO, meses) {
  const partes = String(dataISO || '').split('-');
  if (partes.length !== 3) return dataISO || '';
  const ano = Number(partes[0]); const mes = Number(partes[1]) - 1; const dia = Number(partes[2]);
  const alvo = new Date(ano, mes + meses, 1);
  const ultimoDia = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
  const d = Math.min(dia, ultimoDia);
  const mm = String(alvo.getMonth() + 1).padStart(2, '0');
  const dd = String(d).padStart(2, '0');
  return `${alvo.getFullYear()}-${mm}-${dd}`;
}

function dividirCentavos(totalCent, n) {
  const base = Math.floor(totalCent / n);
  const resto = totalCent - base * n;
  const partes = Array(n).fill(base);
  if (n > 0) partes[n - 1] += resto;
  return partes;
}

function gerarCronogramaParcelas(v) {
  const n = Math.max(1, Math.min(60, Number(v.parcelas || 1) || 1));
  const valores = dividirCentavos(centavos(v.valor), n);
  const custos = dividirCentavos(centavos(v.custo), n);
  const taxas = dividirCentavos(centavos(v.taxaValor), n);
  return valores.map((valorCent, i) => ({
    n: i + 1,
    data: somarMeses(v.data || dataHoje(), i),
    valorCent,
    custoCent: custos[i],
    taxaCent: taxas[i]
  }));
}

function parcelasDaVenda(v) {
  if (!v) return [];
  if (Array.isArray(v.parcelasDetalhe) && v.parcelasDetalhe.length) {
    return v.parcelasDetalhe.map((parc, i) => ({
      n: parc.n || i + 1,
      data: parc.data || v.data || '',
      valorCent: centavos(parc.valorCent !== undefined ? parc.valorCent / 100 : parc.valor),
      custoCent: centavos(parc.custoCent !== undefined ? parc.custoCent / 100 : parc.custo),
      taxaCent: centavos(parc.taxaCent !== undefined ? parc.taxaCent / 100 : parc.taxa)
    }));
  }
  return gerarCronogramaParcelas(v);
}

function parcelasNoMes(v, mes) {
  const lista = parcelasDaVenda(v).filter(parc => String(parc.data || '').slice(0, 7) === mes);
  return {
    valorCent: lista.reduce((t, parc) => t + parc.valorCent, 0),
    custoCent: lista.reduce((t, parc) => t + parc.custoCent, 0),
    taxaCent: lista.reduce((t, parc) => t + parc.taxaCent, 0),
    quantidade: lista.length
  };
}

const percentual = (custo, venda) => {
  venda = numero(venda);
  return venda <= 0 ? 0 : ((venda - numero(custo)) / venda) * 100;
};

const gerarId = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 9);

function mostrarMensagem(texto) {
  if ($('mensagem')) $('mensagem').textContent = texto;
}

function mostrarStatusNuvem(texto) {
  if ($('statusNuvem')) $('statusNuvem').textContent = texto;
}

function nomeLoja(loja) {
  return loja === 'joias' ? 'Joias' : 'Roupas';
}

function formatarData(data) {
  if (!data) return '';

  const partes = String(data).split('-');

  return partes.length === 3
    ? `${partes[2]}/${partes[1]}/${partes[0]}`
    : data;
}

function dataHoje() {
  const agora = new Date();
  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, '0');
  const dia = String(agora.getDate()).padStart(2, '0');

  return `${ano}-${mes}-${dia}`;
}

function escapar(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, caractere => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[caractere]);
}

function elementoExiste(id) {
  return !!$(id);
}

/* =========================================
   v35 — SAUDAÇÃO COM O NOME DE QUEM ENTROU
   No topo, só com login: "Bem-vindo, [nome]".
   1) Se a conta Supabase tiver nome no perfil
      (user_metadata/identidade), usa esse nome.
   2) Se não tiver, pede o nome uma única vez num campo
      simples e guarda SÓ neste aparelho, numa chave
      vinculada ao uid (ou, sem uid, ao e-mail) da conta:
      outra conta no mesmo aparelho não vê nem mistura
      esse nome, e sem login nada é mostrado.
   Nada é gravado no Supabase por esta função: nenhuma
   tabela é lida ou alterada (a do Registro PM, no mesmo
   projeto, fica intacta), e a sincronização não muda.
   A chave começa com "ds-fashion-", então a exclusão de
   conta apaga esse nome junto com os dados locais.
========================================= */

let contaSaudacaoAtual = null; // { id, email } da conta logada agora
let geracaoSaudacao = 0; // evita resposta antiga sobrescrever a atual

function limparNomeUsuario(valor) {
  if (typeof valor !== 'string') return '';
  const nome = valor.trim().replace(/\s+/g, ' ').slice(0, 60);
  // E-mail não é nome: nunca saudar com o endereço da conta.
  return nome && !nome.includes('@') ? nome : '';
}

function nomeDoPerfilSupabase(usuario) {
  if (!usuario || typeof usuario !== 'object') return '';
  const campos = ['full_name', 'name', 'display_name', 'nome', 'nome_completo', 'first_name'];
  const fontes = [usuario.user_metadata];
  if (Array.isArray(usuario.identities)) {
    usuario.identities.forEach(identidade => {
      if (identidade) fontes.push(identidade.identity_data);
    });
  }
  for (const fonte of fontes) {
    if (!fonte || typeof fonte !== 'object') continue;
    for (const campo of campos) {
      const nome = limparNomeUsuario(fonte[campo]);
      if (nome) return nome;
    }
  }
  return '';
}

function chaveNomeUsuario(usuario) {
  if (!usuario) return null;
  if (usuario.id) return 'ds-fashion-nome-usuario:' + String(usuario.id);
  const email = String(usuario.email || '').trim().toLowerCase();
  return email ? 'ds-fashion-nome-usuario:email:' + email : null;
}

function nomeSalvoLocalmente(usuario) {
  const chave = chaveNomeUsuario(usuario);
  if (!chave) return '';
  try { return limparNomeUsuario(localStorage.getItem(chave) || ''); }
  catch (e) { return ''; }
}

function ocultarSaudacaoUsuario() {
  geracaoSaudacao++;
  contaSaudacaoAtual = null;
  if ($('saudacaoUsuario')) {
    $('saudacaoUsuario').textContent = '';
    $('saudacaoUsuario').classList.add('oculto');
  }
  if ($('painelNomeUsuario')) $('painelNomeUsuario').classList.add('oculto');
  if ($('nomeUsuario')) $('nomeUsuario').value = '';
}

function mostrarSaudacaoUsuario(usuario) {
  const nome = nomeDoPerfilSupabase(usuario) || nomeSalvoLocalmente(usuario);
  if ($('saudacaoUsuario')) {
    $('saudacaoUsuario').textContent = nome ? 'Bem-vindo, ' + nome : '';
    $('saudacaoUsuario').classList.toggle('oculto', !nome);
  }
  if ($('painelNomeUsuario')) {
    // Sem nome no perfil nem salvo neste aparelho: campo uma vez.
    $('painelNomeUsuario').classList.toggle('oculto', !!nome);
  }
  return nome;
}

async function atualizarSaudacaoUsuario() {
  if (!aplicativoAberto || !supabaseClient) {
    ocultarSaudacaoUsuario();
    return;
  }
  const geracao = ++geracaoSaudacao;
  const { data, error } = await supabaseClient.auth.getSession();
  if (geracao !== geracaoSaudacao) return;
  const usuarioSessao = !error && data && data.session ? data.session.user : null;
  if (!aplicativoAberto || !usuarioSessao) {
    ocultarSaudacaoUsuario();
    return;
  }
  contaSaudacaoAtual = { id: usuarioSessao.id || null, email: usuarioSessao.email || null };
  mostrarSaudacaoUsuario(usuarioSessao);

  // Confirma o perfil atual no Supabase (a sessão pode estar
  // desatualizada). Só leitura da própria conta; se falhar
  // (ex.: sem rede), fica o que a sessão/local já mostraram.
  try {
    const { data: dadosUsuario } = await supabaseClient.auth.getUser();
    if (geracao !== geracaoSaudacao || !aplicativoAberto) return;
    const usuarioAtual = dadosUsuario ? dadosUsuario.user : null;
    if (usuarioAtual && usuarioAtual.id === usuarioSessao.id) {
      contaSaudacaoAtual = { id: usuarioAtual.id || null, email: usuarioAtual.email || null };
      mostrarSaudacaoUsuario(usuarioAtual);
    }
  } catch (e) { /* mantém a saudação da sessão/local */ }
}

async function salvarNomeUsuario(evento) {
  if (evento) evento.preventDefault();
  if (!aplicativoAberto || !supabaseClient || !contaSaudacaoAtual) return;

  const nome = limparNomeUsuario($('nomeUsuario') ? $('nomeUsuario').value : '');
  if (!nome) {
    alert('Digite seu nome para salvar.');
    if ($('nomeUsuario')) $('nomeUsuario').focus();
    return;
  }

  // Reconfere a sessão antes de gravar: o nome só pode ir para a
  // chave da conta que está logada neste momento.
  const { data, error } = await supabaseClient.auth.getSession();
  const usuario = !error && data && data.session ? data.session.user : null;
  if (!usuario || (contaSaudacaoAtual.id && usuario.id !== contaSaudacaoAtual.id)) {
    await atualizarSaudacaoUsuario();
    return;
  }

  const chave = chaveNomeUsuario(usuario);
  if (!chave) return;
  try { localStorage.setItem(chave, nome); } catch (e) {
    alert('Não foi possível salvar o nome neste aparelho.');
    return;
  }
  contaSaudacaoAtual = { id: usuario.id || null, email: usuario.email || null };
  mostrarSaudacaoUsuario(usuario);
}

/* =========================================
   SUPABASE
========================================= */

function atualizarBotoesNuvem() {
  if (!supabaseClient) return;

  supabaseClient.auth.getSession().then(({ data, error }) => {
    if (error) return;

    const conectado = !!data.session;

    if ($('botaoCriarContaNuvem')) {
      $('botaoCriarContaNuvem').classList.toggle('oculto', conectado);
    }

    if ($('botaoEntrarNuvem')) {
      $('botaoEntrarNuvem').classList.toggle('oculto', conectado);
    }

    if ($('botaoEsqueciSenha')) {
      $('botaoEsqueciSenha').classList.toggle('oculto', conectado);
    }

    if ($('botaoContinuarConectado')) {
      $('botaoContinuarConectado').classList.toggle('oculto', !conectado || aplicativoAberto);
    }

    if ($('botaoSairNuvem')) {
      $('botaoSairNuvem').classList.toggle('oculto', !conectado);
    }

    if (conectado) {
      mostrarStatusNuvem(
        'Conta conectada. A sincronização está disponível.'
      );
    } else {
      ocultarSaudacaoUsuario();
      mostrarStatusNuvem(
        'Entre com seu e-mail e sua senha para acessar o aplicativo.'
      );
    }
  });
}

function iniciarRealtimeNuvem(userId) {
  if (!supabaseClient || !userId) return;

  if (canalRealtimeNuvem) {
    supabaseClient.removeChannel(canalRealtimeNuvem);
    canalRealtimeNuvem = null;
  }

  canalRealtimeNuvem = supabaseClient
    .channel('ds-fashion-sync-' + userId)
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: TABELA_NUVEM,
      filter: 'user_id=eq.' + userId
    }, payload => {
      const novaRevisao = payload && payload.new
        ? payload.new.updated_at
        : null;

      if (!novaRevisao || novaRevisao === revisaoNuvem) return;

      if (alteracoesLocaisPendentes || conflitoNuvem) {
        marcarConflitoNuvem(
          'A nuvem recebeu alterações de outro aparelho. Seus dados locais foram preservados. Não saia do aplicativo: deixe-o aberto em segundo plano e aguarde até sincronizar. Verifique a internet e se o Supabase está no ar. Não force a saída sem salvar.'
        );
        return;
      }

      sincronizarComNuvem().catch(erro => {
        console.error('Falha ao receber atualização da nuvem:', erro);
        mostrarStatusNuvem('A atualização chegou, mas não pôde ser carregada: ' + erro.message);
      });
    })
    .subscribe(status => {
      if (status === 'SUBSCRIBED') {
        console.info('Sincronização em tempo real conectada.');
      }
    });
}

async function carregarVersaoAtualNuvem() {
  if (!supabaseClient || !aplicativoAberto) return;

  const confirmar = confirm(
    'O aparelho possui alterações locais que podem não estar na nuvem.\n\n' +
    'Antes de continuar, exporte um backup se precisar guardar essas alterações.\n\n' +
    'Deseja carregar a versão atual da nuvem neste aparelho?'
  );

  if (!confirmar) return;

  await sincronizarComNuvem(true);
}

function iniciarSupabase() {
  if (!window.supabase) {
    mostrarStatusNuvem('Biblioteca Supabase indisponível.');
    return;
  }

  try {
    supabaseClient = window.supabase.createClient(
      SUPABASE_URL,
      SUPABASE_KEY
    );
  } catch (erro) {
    console.error('Falha ao inicializar o Supabase:', erro);
    mostrarStatusNuvem('Falha ao inicializar a conexão com o Supabase: ' + erro.message);
    return;
  }

  supabaseClient.auth.onAuthStateChange((evento) => {
    atualizarBotoesNuvem();

    if (evento === 'PASSWORD_RECOVERY') {
      definirNovaSenhaConta();
      return;
    }

    if (evento === 'SIGNED_IN') {
      supabaseClient.auth.getSession().then(({ data }) => {
        const userId = data && data.session ? data.session.user.id : null;
        if (userId) iniciarRealtimeNuvem(userId);
      });
      if (aplicativoAberto) setTimeout(() => sincronizarComNuvem(), 0);
    }

    if (evento === 'SIGNED_OUT') {
      ocultarSaudacaoUsuario();
      if (canalRealtimeNuvem) supabaseClient.removeChannel(canalRealtimeNuvem);
      canalRealtimeNuvem = null;
      usuarioNuvemId = null;
      revisaoNuvem = null;
      limparConflitoNuvem();
      mostrarStatusNuvem('Conta desconectada. Entre com e-mail e senha.');
    }
  });

  atualizarBotoesNuvem();
}

async function definirNovaSenhaConta() {
  const nova = prompt('Digite a nova senha da sua conta (pelo menos 6 caracteres):');
  if (!nova) return;
  if (nova.length < 6) {
    alert('A senha precisa ter pelo menos 6 caracteres.');
    return;
  }
  const { error } = await supabaseClient.auth.updateUser({ password: nova });
  if (error) {
    alert('Não foi possível trocar a senha: ' + error.message);
    return;
  }
  alert('Senha trocada com sucesso! Você já está conectado.');
  await aposLoginNuvem();
}

async function criarContaNuvem() {
  if (!supabaseClient) {
    alert('A conexão com o Supabase não foi inicializada.');
    return;
  }

  const email = $('emailNuvem').value.trim();
  const senha = $('senhaNuvem').value;
  try { localStorage.setItem('ds-fashion-last-email', email); } catch (e) {}

  if (!email || !senha || senha.length < 6) {
    alert('Informe um e-mail válido e uma senha com pelo menos 6 caracteres.');
    return;
  }

  mostrarStatusNuvem('Criando sua conta...');

  const { data, error } = await supabaseClient.auth.signUp({
    email,
    password: senha
  });

  if (error) {
    mostrarStatusNuvem(error.message);
    alert('Não foi possível criar a conta: ' + error.message);
    return;
  }

  $('senhaNuvem').value = '';

  if (data.session) {
    mostrarStatusNuvem('Conta criada e conectada com sucesso.');
    atualizarBotoesNuvem();
    await aposLoginNuvem();
  } else {
    mostrarStatusNuvem(
      'Conta criada. Verifique seu e-mail para confirmar o cadastro e depois entre com e-mail e senha.'
    );
    alert('Confira seu e-mail para confirmar a conta e depois entre com e-mail e senha.');
    atualizarBotoesNuvem();
  }
}

async function entrarNuvem() {
  if (!supabaseClient) {
    alert('A conexão com o Supabase não foi inicializada.');
    return;
  }

  const email = $('emailNuvem').value.trim();
  const senha = $('senhaNuvem').value;
  try { localStorage.setItem('ds-fashion-last-email', email); } catch (e) {}

  if (!email || !senha) {
    alert('Informe o e-mail e a senha da sua conta.');
    return;
  }

  mostrarStatusNuvem('Entrando...');

  const { error } = await supabaseClient.auth.signInWithPassword({
    email,
    password: senha
  });

  if (error) {
    mostrarStatusNuvem(error.message);
    alert('Não foi possível entrar: ' + error.message);
    return;
  }

  $('senhaNuvem').value = '';
  atualizarBotoesNuvem();
  await aposLoginNuvem();
}

async function esqueciMinhaSenha() {
  if (!supabaseClient) {
    alert('A conexão com o Supabase não foi inicializada.');
    return;
  }

  const email = $('emailNuvem').value.trim();
  if (!email) {
    alert('Digite seu e-mail no campo acima e toque em "Esqueci minha senha" de novo.');
    return;
  }

  mostrarStatusNuvem('Enviando e-mail de recuperação...');

  const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.href.split('#')[0]
  });

  if (error) {
    mostrarStatusNuvem(error.message);
    alert('Não foi possível enviar o e-mail de recuperação: ' + error.message);
    return;
  }

  mostrarStatusNuvem('E-mail de recuperação enviado. Confira sua caixa de entrada.');
  alert('Enviamos um e-mail para ' + email + ' com o link para criar uma nova senha.');
}

async function sairNuvem() {
  if (!supabaseClient) return;

  if (!confirm('Deseja sair da sua conta?')) return;

  const { error } = await supabaseClient.auth.signOut();

  if (error) {
    alert('Não foi possível sair: ' + error.message);
    return;
  }

  aplicativoAberto = false;
  ocultarSaudacaoUsuario();
  $('aplicativo').classList.add('oculto');
  $('telaAcesso').classList.remove('oculto');
  atualizarBotoesNuvem();
  mostrarStatusNuvem('Conta desconectada. Os dados locais foram preservados.');
}

async function obterRegistroNuvem() {
  const { data: sessaoData, error: erroSessao } =
    await supabaseClient.auth.getSession();

  if (erroSessao) throw erroSessao;

  const sessao = sessaoData.session;

  if (!sessao) {
    throw new Error('Entre na conta da nuvem primeiro.');
  }

  const { data, error } = await supabaseClient
    .from(TABELA_NUVEM)
    .select('user_id,password_metadata,encrypted_data,updated_at')
    .eq('user_id', sessao.user.id)
    .maybeSingle();

  if (error) throw error;

  return { data, sessao };
}

/*
  v32 — depois do login na nuvem (e-mail + senha da conta):
  - dados locais já simples: abre e sincroniza (conflitos preservados);
  - dados locais ou da nuvem ainda criptografados com a senha antiga
    do aplicativo: pede essa senha UMA última vez (migração), abre os
    dados e salva em formato simples, local e na nuvem;
  - conta nova/vazia: começa vazia, sem criar senha do aplicativo;
  - nuvem simples em aparelho novo: carrega direto após o login.
  Nunca apaga dados locais em falha de login/migração.
*/
async function aposLoginNuvem() {
  if (!supabaseClient) return;

  const { data: sessaoData, error: erroSessao } =
    await supabaseClient.auth.getSession();
  if (erroSessao || !sessaoData.session) {
    mostrarStatusNuvem('Entre com seu e-mail e sua senha para acessar o aplicativo.');
    return;
  }
  const sessao = sessaoData.session;

  // v33: se uma conta foi excluída neste aparelho, qualquer login
  // posterior começa limpo — apaga resíduo local da conta excluída
  // (ex.: outra aba que salvou antes da exclusão) e remove a trava.
  if (contaExcluidaNesteAparelho()) {
    apagarDadosLocaisDSFashion();
    try { localStorage.removeItem(CHAVE_CONTA_EXCLUIDA); } catch (e) {}
  }

  carregarRevisaoNuvem(sessao.user.id);
  iniciarRealtimeNuvem(sessao.user.id);

  const registroLocal = localStorage.getItem(CHAVE_DADOS);
  const localSimples = registroLocal ? lerRegistroSimples(registroLocal) : null;
  const localCriptografado = registroLocal ? registroEhCriptografado(registroLocal) : false;

  let registroNuvem = null;
  let nuvemIndisponivel = false;
  try {
    const resultado = await obterRegistroNuvem();
    registroNuvem = resultado.data;
  } catch (erro) {
    nuvemIndisponivel = true;
    console.error('Falha ao verificar a nuvem:', erro);
  }

  // 1) Dados locais já no formato simples: abre e sincroniza.
  if (localSimples) {
    localStorage.removeItem(CHAVE_SENHA);
    dados = localSimples;
    normalizarDadosFinanceiros();
    metadadosSenha = META_SIMPLES;
    aplicativoAberto = true;
    await entrarNoAplicativo(false);
    if (!nuvemIndisponivel) {
      await sincronizarComNuvem();
    } else {
      mostrarStatusNuvem('Sem conexão com a nuvem agora. Dados deste aparelho preservados.');
    }
    return;
  }

  // 2) Dados locais criptografados: migração única com a senha antiga.
  if (localCriptografado) {
    const metaLocal = safeParseJSON(localStorage.getItem(CHAVE_SENHA) || 'null');
    const metaNuvem = registroNuvem ? registroNuvem.password_metadata : null;
    migracaoPendente = {
      origem: 'local',
      meta: metaEhCriptografada(metaLocal) ? metaLocal : metaNuvem,
      registroLocal,
      registroNuvem,
      userId: sessao.user.id
    };
    mostrarMigracao();
    return;
  }

  // 3) Sem dados locais.
  if (nuvemIndisponivel) {
    mostrarStatusNuvem('Não foi possível verificar a nuvem. Verifique a conexão e tente entrar de novo. Nenhum dado foi apagado.');
    mostrarMensagem('Não foi possível verificar a nuvem agora. Tente novamente.');
    return;
  }

  if (!registroNuvem) {
    // Conta nova/vazia: começa vazia, formato simples, sem senha do app.
    localStorage.removeItem(CHAVE_SENHA);
    dados = { clientes: [], produtos: [], vendas: [], pagamentos: [] };
    metadadosSenha = META_SIMPLES;
    aplicativoAberto = true;
    await salvarLocalSemNuvem();
    await entrarNoAplicativo(false);
    try {
      await enviarDadosNuvem();
      limparConflitoNuvem();
    } catch (erro) {
      console.error('Falha no primeiro envio:', erro);
      mostrarStatusNuvem('Conta criada neste aparelho. Envio para a nuvem pendente: ' + erro.message);
    }
    return;
  }

  if (metaEhSimples(registroNuvem.password_metadata)) {
    const dadosNuvem = lerRegistroSimples(registroNuvem.encrypted_data);
    if (!dadosNuvem) {
      mostrarMensagem('Os dados da nuvem estão em formato inválido. Nenhum dado foi apagado.');
      return;
    }
    localStorage.removeItem(CHAVE_SENHA);
    dados = dadosNuvem;
    normalizarDadosFinanceiros();
    metadadosSenha = META_SIMPLES;
    aplicativoAberto = true;
    carregandoNuvem = true;
    await salvarLocalSemNuvem();
    carregandoNuvem = false;
    salvarRevisaoNuvem(sessao.user.id, registroNuvem.updated_at);
    salvarPendenciaNuvem(sessao.user.id, false);
    limparConflitoNuvem();
    await entrarNoAplicativo(false);
    mostrarStatusNuvem('Dados da nuvem carregados com sucesso.');
    return;
  }

  if (metaEhCriptografada(registroNuvem.password_metadata)) {
    migracaoPendente = {
      origem: 'nuvem',
      meta: registroNuvem.password_metadata,
      registroLocal: null,
      registroNuvem,
      userId: sessao.user.id
    };
    mostrarMigracao();
    return;
  }

  mostrarMensagem('Formato de dados da nuvem não reconhecido. Nenhum dado foi apagado.');
}

function mostrarMigracao() {
  $('painelMigracao').classList.remove('oculto');
  $('tituloAcesso').textContent = 'Última etapa da atualização';
  $('descricaoAcesso').textContent =
    'Você já entrou com e-mail e senha. Para abrir os dados antigos, ' +
    'digite a senha antiga do aplicativo uma última vez. Depois disso, ' +
    'o acesso será só com e-mail e senha da conta.';
  mostrarStatusNuvem('Migração pendente: digite a senha antiga do aplicativo uma última vez.');
  if ($('senhaAntiga')) $('senhaAntiga').focus();
}

async function descriptografarRegistroAntigo(senhaAntiga, meta, registroCriptografado) {
  const m = typeof meta === 'string' ? safeParseJSON(meta) : meta;
  if (!m || !m.salt || !m.iv || !m.teste) {
    throw new Error('Metadados da senha antiga incompletos.');
  }
  const chave = await derivarChave(senhaAntiga, new Uint8Array(m.salt));
  let teste;
  try {
    teste = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(m.iv) },
      chave,
      new Uint8Array(m.teste)
    );
  } catch (e) {
    throw new Error('Senha antiga incorreta.');
  }
  if (decoder.decode(teste) !== 'DS Fashion') {
    throw new Error('Senha antiga incorreta.');
  }
  const conteudo = typeof registroCriptografado === 'string'
    ? safeParseJSON(registroCriptografado)
    : registroCriptografado;
  if (!conteudo || !Array.isArray(conteudo.iv) || !Array.isArray(conteudo.dados)) {
    throw new Error('Conteúdo criptografado inválido.');
  }
  const resultado = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: new Uint8Array(conteudo.iv) },
    chave,
    new Uint8Array(conteudo.dados)
  );
  return normalizarObjetoDados(JSON.parse(decoder.decode(resultado)));
}

async function executarMigracao() {
  if (!migracaoPendente) return;
  const senhaAntiga = $('senhaAntiga') ? $('senhaAntiga').value : '';
  if (!senhaAntiga) {
    mostrarMensagem('Digite a senha antiga do aplicativo para concluir a migração.');
    return;
  }

  const botao = $('botaoMigrar');
  if (botao) { botao.disabled = true; botao.textContent = 'Migrando...'; }

  try {
    const registroOrigem = migracaoPendente.origem === 'local'
      ? migracaoPendente.registroLocal
      : migracaoPendente.registroNuvem.encrypted_data;

    // Senha errada lança erro aqui e nada é alterado/apagado.
    const dadosMigrados = await descriptografarRegistroAntigo(
      senhaAntiga, migracaoPendente.meta, registroOrigem
    );

    const registroNuvem = migracaoPendente.registroNuvem;
    const nuvemSimples = registroNuvem && metaEhSimples(registroNuvem.password_metadata);
    const nuvemCriptografada = registroNuvem && metaEhCriptografada(registroNuvem.password_metadata);

    dados = dadosMigrados;
    normalizarDadosFinanceiros();
    metadadosSenha = META_SIMPLES;
    aplicativoAberto = true;
    await salvarLocalSemNuvem(); // local vira formato simples
    localStorage.removeItem(CHAVE_SENHA);
    if ($('senhaAntiga')) $('senhaAntiga').value = '';
    $('painelMigracao').classList.add('oculto');

    if (nuvemSimples && migracaoPendente.origem === 'local') {
      // Nuvem já simples (outro aparelho migrou): não sobrescrever sem
      // escolha. Dados locais preservados; use carregar a nuvem ou o
      // Não sobrescrever; orientar a aguardar sem sair (v36).
      marcarConflitoNuvem('A nuvem já tem uma versão atualizada e este aparelho tinha dados antigos. Nada foi sobrescrito. Não saia do aplicativo: deixe-o aberto em segundo plano e aguarde até sincronizar. Verifique a internet e se o Supabase está no ar. Não force a saída sem salvar.');
      migracaoPendente = null;
      await entrarNoAplicativo(false);
      alert('Migração concluída neste aparelho.\n\nA nuvem já tinha uma versão atualizada, então nada foi sobrescrito. Não saia do aplicativo: deixe-o aberto em segundo plano e aguarde até sincronizar. Verifique a internet e se o Supabase está no ar. Não force a saída sem salvar.');
      return;
    }

    if (nuvemCriptografada && migracaoPendente.origem === 'local' && !revisaoNuvem) {
      const substituir = confirm(
        'Migração pronta neste aparelho.\n\n' +
        'Enviar os dados DESTE aparelho para a nuvem, substituindo a versão antiga que está lá?\n\n' +
        'OK: enviar os dados deste aparelho (use no aparelho com os dados verdadeiros).\n' +
        'Cancelar: manter os dados só neste aparelho por enquanto.'
      );
      if (!substituir) {
        marcarConflitoNuvem('Dados migrados neste aparelho, sem enviar para a nuvem ainda. Não saia do aplicativo: deixe-o aberto em segundo plano e aguarde até sincronizar. Verifique a internet e se o Supabase está no ar. Não force a saída sem salvar.');
        migracaoPendente = null;
        await entrarNoAplicativo(false);
        return;
      }
    }

    // Envia formato simples para a nuvem (cria ou substitui o registro
    // criptografado antigo da mesma conta).
    try {
      await enviarForcadoSilencioso();
      limparConflitoNuvem();
      mostrarStatusNuvem('Migração concluída. Agora o acesso é só com e-mail e senha.');
    } catch (erro) {
      console.error('Falha ao enviar migração:', erro);
      alteracoesLocaisPendentes = true;
      salvarPendenciaNuvem(migracaoPendente.userId, true);
      mostrarStatusNuvem('Dados migrados neste aparelho. Envio para a nuvem pendente: ' + erro.message);
    }

    migracaoPendente = null;
    await entrarNoAplicativo(false);
    alert('Migração concluída!\n\nDa próxima vez, entre só com seu e-mail e sua senha da conta. Se esquecer a senha, use "Esqueci minha senha".');
  } catch (erro) {
    console.error('Falha na migração:', erro);
    mostrarMensagem(
      erro.message === 'Senha antiga incorreta.'
        ? 'Senha antiga incorreta. Seus dados continuam salvos e nada foi apagado. Tente de novo.'
        : 'Não foi possível migrar: ' + erro.message + ' Seus dados foram preservados.'
    );
  } finally {
    if (botao) { botao.disabled = false; botao.textContent = 'Concluir migração e entrar'; }
  }
}

async function enviarForcadoSilencioso() {
  const { data: sessaoData, error: erroSessao } =
    await supabaseClient.auth.getSession();
  if (erroSessao) throw erroSessao;
  const sessao = sessaoData.session;
  if (!sessao) throw new Error('Entre na conta da nuvem antes de enviar.');

  // v33: conta excluída neste aparelho — nunca reenviar dados apagados.
  if (contaExcluidaNesteAparelho()) {
    throw new Error('Conta excluída neste aparelho. Feche e reabra o aplicativo para começar de novo.');
  }

  const registro = localStorage.getItem(CHAVE_DADOS);
  if (!registro || !registroEhSimples(registro)) {
    throw new Error('Não há dados no formato novo neste aparelho para enviar.');
  }

  const payload = {
    user_id: sessao.user.id,
    password_metadata: META_SIMPLES,
    encrypted_data: registro,
    updated_at: new Date().toISOString()
  };

  const { data, error } = await supabaseClient
    .from(TABELA_NUVEM)
    .upsert(payload, { onConflict: 'user_id' })
    .select('updated_at')
    .single();
  if (error) throw error;

  conflitoNuvem = false;
  alteracoesLocaisPendentes = false;
  envioNuvemPendente = false;
  salvarRevisaoNuvem(sessao.user.id, data.updated_at);
  salvarPendenciaNuvem(sessao.user.id, false);
  return true;
}

function atualizarTelaAcesso() {
  $('tituloAcesso').textContent = 'Bem-vindo!';
  $('descricaoAcesso').textContent = 'Entre com seu e-mail e sua senha.';
  atualizarBotoesNuvem();
}

/* =========================================
   ENVIO DOS DADOS PARA A NUVEM
========================================= */

async function enviarDadosNuvem() {
  if (!supabaseClient) {
    throw new Error('A conexão com a nuvem não está disponível.');
  }

  if (!aplicativoAberto) {
    throw new Error('Entre com e-mail e senha antes de sincronizar.');
  }

  // v33: conta excluída neste aparelho — nunca reenviar dados apagados.
  if (contaExcluidaNesteAparelho()) {
    throw new Error('Conta excluída neste aparelho. Feche e reabra o aplicativo para começar de novo.');
  }

  if (conflitoNuvem) {
    throw new Error('Sincronização pausada para proteger os dados. Não saia do aplicativo: deixe-o aberto em segundo plano e aguarde até sincronizar. Verifique a internet e se o Supabase está no ar. Não force a saída sem salvar.');
  }

  const { data: sessaoData, error: erroSessao } = await supabaseClient.auth.getSession();
  if (erroSessao) throw erroSessao;

  const sessao = sessaoData.session;
  if (!sessao) throw new Error('Entre na conta da nuvem antes de sincronizar.');

  if (usuarioNuvemId && usuarioNuvemId !== sessao.user.id) {
    throw new Error('A conta da nuvem mudou. Entre novamente para vincular a revisão correta.');
  }

  const registro = localStorage.getItem(CHAVE_DADOS);
  if (!registro || !registroEhSimples(registro)) throw new Error('Não há dados salvos neste aparelho para enviar.');

  const payload = {
    user_id: sessao.user.id,
    password_metadata: META_SIMPLES,
    encrypted_data: registro,
    updated_at: new Date().toISOString()
  };

  // Primeira gravação: INSERT, nunca UPSERT. Se outro aparelho criar a linha
  // ao mesmo tempo, a restrição única impede a substituição silenciosa.
  if (!revisaoNuvem) {
    const { data: existente, error: erroConsulta } = await supabaseClient
      .from(TABELA_NUVEM)
      .select('updated_at')
      .eq('user_id', sessao.user.id)
      .maybeSingle();

    if (erroConsulta) throw erroConsulta;

    if (existente) {
      marcarConflitoNuvem('Já existe uma versão na nuvem que este aparelho ainda não carregou. Nenhum dado foi enviado.');
      throw new Error('Versão remota encontrada. Não saia do aplicativo: deixe-o aberto em segundo plano e aguarde até sincronizar. Verifique a internet e se o Supabase está no ar. Não force a saída sem salvar.');
    }

    const { data, error } = await supabaseClient
      .from(TABELA_NUVEM)
      .insert(payload)
      .select('updated_at')
      .single();

    if (error) {
      if (error.code === '23505') {
        marcarConflitoNuvem('Outro aparelho criou a primeira versão na nuvem. Nenhum dado local foi apagado.');
      }
      throw error;
    }

    salvarRevisaoNuvem(sessao.user.id, data.updated_at);
  } else {
    // Compare-and-swap: só atualiza se a revisão remota ainda for a que
    // este aparelho carregou. Evita sobrescrever uma alteração concorrente.
    const revisaoEsperada = revisaoNuvem;
    const { data, error } = await supabaseClient
      .from(TABELA_NUVEM)
      .update(payload)
      .eq('user_id', sessao.user.id)
      .eq('updated_at', revisaoEsperada)
      .select('updated_at')
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      marcarConflitoNuvem('A nuvem foi modificada por outro aparelho. Seus dados locais foram preservados e o envio foi interrompido para evitar perda.');
      throw new Error('Conflito de versão. Não saia do aplicativo: deixe-o aberto em segundo plano e aguarde até sincronizar. Verifique a internet e se o Supabase está no ar. Não force a saída sem salvar.');
    }

    salvarRevisaoNuvem(sessao.user.id, data.updated_at);
  }

  alteracoesLocaisPendentes = false;
  salvarPendenciaNuvem(sessao.user.id, false);
  envioNuvemPendente = false;
  mostrarStatusNuvem('Sincronização concluída em ' + new Date().toLocaleString('pt-BR'));
  return true;
}

async function sincronizarComNuvem(forcarRemoto = false) {
  if (
    !supabaseClient ||
    !aplicativoAberto ||
    sincronizacaoEmAndamento ||
    carregandoNuvem ||
    saidaSincronizando
  ) return;

  sincronizacaoEmAndamento = true;

  try {
    mostrarStatusNuvem('Sincronizando dados...');

    const { data: registro, sessao } = await obterRegistroNuvem();

    if (!sessao || !sessao.user) throw new Error('Sessão da nuvem indisponível.');
    carregarRevisaoNuvem(sessao.user.id);

    if (!registro) {
      await enviarDadosNuvem();
      limparConflitoNuvem();
      mostrarStatusNuvem('Primeiro envio concluído. Dados salvos na nuvem.');
      iniciarRealtimeNuvem(sessao.user.id);
      return;
    }

    if (metaEhCriptografada(registro.password_metadata)) {
      // Versão antiga ainda na nuvem: não sobrescrever nem carregar por
      // cima dos dados locais. O envio forçado resolve no aparelho certo.
      marcarConflitoNuvem('A nuvem ainda tem a versão antiga dos dados. Seus dados locais foram preservados. Não saia do aplicativo: deixe-o aberto em segundo plano e aguarde até sincronizar. Verifique a internet e se o Supabase está no ar. Não force a saída sem salvar.');
      return;
    }

    if (!metaEhSimples(registro.password_metadata)) {
      throw new Error('Formato de dados da nuvem não reconhecido.');
    }

    const novosDados = lerRegistroSimples(registro.encrypted_data);
    if (!novosDados) {
      throw new Error('O conteúdo da nuvem está incompleto ou inválido.');
    }

    if (registro.updated_at === revisaoNuvem && !forcarRemoto) {
      mostrarStatusNuvem('Dados já estão sincronizados.');
      return;
    }

    const localExiste = !!localStorage.getItem(CHAVE_DADOS);
    const localJaVinculado = !!revisaoNuvem;

    if (localExiste && localJaVinculado && alteracoesLocaisPendentes && !forcarRemoto) {
      marcarConflitoNuvem('Este aparelho tem alterações locais ainda não confirmadas na nuvem. Não saia do aplicativo: deixe-o aberto em segundo plano e aguarde até sincronizar. Verifique a internet e se o Supabase está no ar. Não force a saída sem salvar.');
      return;
    }

    if (localExiste && !localJaVinculado && !forcarRemoto) {
      const carregarRemoto = confirm(
        'Encontramos uma cópia na nuvem e dados locais neste aparelho.\n\n' +
        'OK: carregar a versão da nuvem neste aparelho.\n' +
        'Cancelar: manter os dados locais sem enviar nada para a nuvem.\n\n' +
        'A cópia local não será enviada automaticamente para evitar substituir dados mais recentes.'
      );

      if (!carregarRemoto) {
        marcarConflitoNuvem('Dados locais preservados. A sincronização ficou pausada porque a versão local ainda não foi comparada com a nuvem. Não saia do aplicativo: deixe-o aberto em segundo plano e aguarde até sincronizar. Verifique a internet e se o Supabase está no ar. Não force a saída sem salvar.');
        return;
      }
    }

    carregandoNuvem = true;
    dados = novosDados;
    normalizarDadosFinanceiros();
    metadadosSenha = META_SIMPLES;
    localStorage.removeItem(CHAVE_SENHA);

    await salvarLocalSemNuvem();
    salvarRevisaoNuvem(sessao.user.id, registro.updated_at);
    salvarPendenciaNuvem(sessao.user.id, false);
    limparConflitoNuvem();
    carregandoNuvem = false;
    atualizarTudo();
    iniciarRealtimeNuvem(sessao.user.id);
    mostrarStatusNuvem('Dados da nuvem carregados com sucesso.');

  } catch (erro) {
    carregandoNuvem = false;
    console.error('Erro na sincronização:', erro);
    mostrarStatusNuvem('Falha na sincronização: ' + (erro.message || 'erro desconhecido'));

  } finally {
    carregandoNuvem = false;
    sincronizacaoEmAndamento = false;

    if (envioNuvemPendente && !conflitoNuvem && aplicativoAberto && supabaseClient && !saidaSincronizando) {
      try {
        const { data, error } = await supabaseClient.auth.getSession();
        if (error) throw error;
        if (data.session) await enviarDadosNuvem();
      } catch (erro) {
        console.error('Erro ao concluir envio pendente:', erro);
        mostrarStatusNuvem('Dados locais preservados. Envio pendente: ' + (erro.message || 'erro desconhecido'));
      }
    }
  }
}

/* =========================================
   CRIPTOGRAFIA ANTIGA (só para migração/backup antigo)
========================================= */

async function derivarChave(senha, salt) {
  const material = await crypto.subtle.importKey(
    'raw',
    encoder.encode(senha),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: 250000,
      hash: 'SHA-256'
    },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/* =========================================
   SALVAMENTO LOCAL E BACKUP
========================================= */

async function salvarLocalSemNuvem() {
  if (!aplicativoAberto) {
    throw new Error('Aplicativo bloqueado.');
  }

  // v33: conta excluída neste aparelho — não ressuscitar dados apagados.
  if (contaExcluidaNesteAparelho()) {
    throw new Error('Conta excluída neste aparelho. Feche e reabra o aplicativo para começar de novo.');
  }

  const registro = criarRegistroSimples(dados);
  localStorage.setItem(CHAVE_DADOS, registro);

  const backup = {
    versao: 3,
    data: new Date().toISOString(),
    plain: true,
    dados: registro
  };

  localStorage.setItem(CHAVE_BACKUP, JSON.stringify(backup));

  atualizarStatusBackup();
}

async function salvarDados() {
  if (!aplicativoAberto) {
    throw new Error('Aplicativo bloqueado.');
  }

  const operacao = salvamentoEmAndamento
    .catch(() => {})
    .then(async () => {
      await salvarLocalSemNuvem();

      if (!carregandoNuvem) {
        alteracoesLocaisPendentes = true;
        localStorage.setItem(CHAVE_PENDENCIA_LOCAL, '1');
        if (usuarioNuvemId) salvarPendenciaNuvem(usuarioNuvemId, true);
      }
      if (carregandoNuvem || !supabaseClient) return;
      if (conflitoNuvem) {
        mostrarStatusNuvem('Dados salvos neste aparelho. Envio pausado para proteger a versão mais recente da nuvem. Não saia do aplicativo: deixe-o aberto em segundo plano e aguarde até sincronizar. Verifique a internet e se o Supabase está no ar. Não force a saída sem salvar.');
        return;
      }

      const { data, error } = await supabaseClient.auth.getSession();

      if (error) {
        console.error('Erro ao verificar sessão:', error);
        return;
      }

      if (!data.session) return;

      if (sincronizacaoEmAndamento || saidaSincronizando) {
        envioNuvemPendente = true;

        mostrarStatusNuvem(
          'Dados salvos no aparelho. Envio para a nuvem aguardando sincronização.'
        );

        return;
      }

      try {
        await enviarDadosNuvem();
      } catch (erro) {
        console.error('Erro ao enviar dados para a nuvem:', erro);

        envioNuvemPendente = true;

        mostrarStatusNuvem(
          'Dados salvos no aparelho. Falha ao sincronizar: ' +
          erro.message
        );
      }
    });

  salvamentoEmAndamento = operacao;

  return operacao;
}

async function carregarDados() {
  const registro = localStorage.getItem(CHAVE_DADOS);

  if (!registro) {
    dados = { clientes: [], produtos: [], vendas: [], pagamentos: [] };
    return;
  }

  const simples = lerRegistroSimples(registro);
  if (!simples) {
    throw new Error('Dados locais ainda no formato antigo. Conclua a migração com a senha antiga.');
  }

  dados = simples;
  normalizarDadosFinanceiros();
  await salvarLocalSemNuvem();
}

/* =========================================
   ACESSO (v32: só e-mail + senha da conta)
========================================= */

async function entrarNoAplicativo(sincronizar = true) {
  $('telaAcesso').classList.add('oculto');
  $('aplicativo').classList.remove('oculto');

  if ($('senhaNuvem')) $('senhaNuvem').value = '';
  if ($('senhaAntiga')) $('senhaAntiga').value = '';
  mostrarMensagem('');

  criarPainelBackup();
  atualizarTudo();
  atualizarBotoesNuvem();
  // Saudação no topo (v35), sem travar a abertura/sincronização.
  atualizarSaudacaoUsuario().catch(erro => console.error('Falha na saudação:', erro));

  if (sincronizar && supabaseClient) {
    const { data } = await supabaseClient.auth.getSession();
    if (data.session) sincronizarComNuvem();
  }
}

function bloquearAplicativo(confirmar = true) {
  if (confirmar && !confirm('Deseja sair do aplicativo?')) return false;

  aplicativoAberto = false;
  clienteDetalhadoId = null;
  ocultarSaudacaoUsuario();

  $('aplicativo').classList.add('oculto');
  $('telaAcesso').classList.remove('oculto');
  if ($('senhaNuvem')) $('senhaNuvem').value = '';
  mostrarMensagem('');
  atualizarTelaAcesso();

  // Sair de verdade: encerra a sessão da conta.
  if (supabaseClient) {
    supabaseClient.auth.signOut().catch(erro => console.error(erro));
  }

  return true;
}

/* =========================================
   NOVA FUNÇÃO: SALVAR, SINCRONIZAR E SAIR
========================================= */

async function sincronizarESair() {
  const botao = $('botaoSairSincronizando');
  const status = $('statusSaidaNuvem');

  if (!aplicativoAberto) {
    alert('Entre com e-mail e senha antes de sair e sincronizar.');
    return;
  }

  if (saidaSincronizando) return;

  if (sincronizacaoEmAndamento || carregandoNuvem) {
    alert(
      'Existe uma sincronização em andamento. Aguarde ela terminar antes de sair.'
    );
    return;
  }

  saidaSincronizando = true;

  if (botao) {
    botao.disabled = true;
    botao.textContent = 'Sincronizando...';
  }

  if (status) {
    status.textContent = 'Aguardando os salvamentos pendentes...';
  }

  mostrarStatusNuvem('Preparando sincronização para sair...');

  try {
    // 1. Aguarda qualquer salvamento que já esteja em andamento.
    await salvamentoEmAndamento;

    // 2. Faz um salvamento local final, com os dados atuais.
    const salvamentoFinal = salvamentoEmAndamento
      .catch(() => {})
      .then(() => salvarLocalSemNuvem());

    salvamentoEmAndamento = salvamentoFinal;

    await salvamentoFinal;

    if (status) {
      status.textContent = 'Dados salvos neste aparelho. Verificando a nuvem...';
    }

    // 3. Verifica se o Supabase está inicializado.
    if (!supabaseClient) {
      throw new Error(
        'A conexão com a nuvem não está disponível. Verifique a conexão e tente novamente.'
      );
    }

    // 4. Confirma que existe uma sessão válida.
    const { data, error } = await supabaseClient.auth.getSession();

    if (error) throw error;

    if (!data.session) {
      throw new Error(
        'Você não está conectado à conta da nuvem. Entre na sua conta e tente novamente.'
      );
    }

    if (status) {
      status.textContent = 'Enviando dados para a nuvem...';
    }

    mostrarStatusNuvem('Enviando os dados para o Supabase...');

    // 5. Envia o registro criptografado e exige confirmação de sucesso.
    const enviado = await enviarDadosNuvem();

    if (enviado !== true) {
      throw new Error(
        'A nuvem não confirmou o recebimento dos dados.'
      );
    }

    // 6. Só sai depois da confirmação do envio.
    if (status) {
      status.textContent = 'Sincronização concluída.';
    }

    mostrarStatusNuvem('Dados sincronizados com sucesso.');

    alert(
      'Dados sincronizados com sucesso!\n\n' +
      'Seus dados estão salvos neste aparelho e na nuvem.'
    );

    bloquearAplicativo(false);

  } catch (erro) {
    console.error('Falha ao sair e sincronizar:', erro);

    const mensagem = erro && erro.message
      ? erro.message
      : 'Erro desconhecido ao sincronizar.';

    // Os dados locais não são apagados nem o aplicativo é bloqueado.
    if (status) {
      status.textContent =
        'Falha na sincronização. Seus dados continuam salvos neste aparelho.';
    }

    mostrarStatusNuvem(
      'Dados locais preservados. Não foi possível concluir a sincronização: ' +
      mensagem
    );

    alert(
      'Não foi possível sincronizar com a nuvem.\n\n' +
      mensagem +
      '\n\nO aplicativo continuará aberto e seus dados locais foram preservados. Não saia do aplicativo: deixe-o aberto em segundo plano e aguarde até sincronizar. Verifique a internet e se o Supabase está no ar. Não force a saída sem salvar.'
    );

  } finally {
    saidaSincronizando = false;

    if (botao) {
      botao.disabled = false;
      botao.textContent = 'Sair e sincronizar com a nuvem';
    }
  }
}



/* =========================================
   BACKUP
========================================= */

function criarPainelBackup() {
  if ($('painelBackup')) return;

  const painel = document.createElement('div');

  painel.id = 'painelBackup';

  painel.style.cssText = `
    margin:0 0 16px;
    padding:0;
    background:transparent;
  `;

  painel.innerHTML = `
    <button type="button" id="botaoSairSincronizando"
      style="display:block;width:100%;padding:14px;
      border:0;border-radius:999px;background:#176b45;color:white;
      font-weight:bold;font-size:15px;">
      Sair e sincronizar com a nuvem
    </button>



    <p id="statusSaidaNuvem"
      style="font-size:13px;margin:8px 0 0;text-align:center;color:#716779;">
    </p>
  `;

  const banner = document.querySelector('#inicio .banner');

  if (banner) {
    banner.parentNode.insertBefore(painel, banner.nextSibling);
  } else {
    $('aplicativo').prepend(painel);
  }

  // Botão para sincronizar e bloquear o aplicativo.
  $('botaoSairSincronizando').addEventListener(
    'click',
    sincronizarESair
  );


}

function atualizarStatusBackup() {
  const status = $('statusBackup');
  if (!status) return;

  const backup = localStorage.getItem(CHAVE_BACKUP);

  if (!backup) {
    status.textContent = 'Aguardando primeiro salvamento.';
    return;
  }

  try {
    const item = JSON.parse(backup);

    status.textContent =
      'Backup automático atualizado em ' +
      new Date(item.data).toLocaleString('pt-BR');

  } catch {
    status.textContent = 'Backup disponível no aparelho.';
  }
}

async function exportarBackup() {
  try {
    await salvamentoEmAndamento;

    const backupSalvo = localStorage.getItem(CHAVE_BACKUP);

    if (!backupSalvo) {
      alert('Ainda não existe um backup para exportar.');
      return;
    }

    const arquivo = new File(
      [
        JSON.stringify({
          aplicativo: 'Controle DS Fashion',
          formato: 'Backup DS Fashion',
          backup: JSON.parse(backupSalvo)
        }, null, 2)
      ],
      'backup-ds-fashion.json',
      { type: 'application/json' }
    );

    if (
      navigator.share &&
      navigator.canShare &&
      navigator.canShare({ files: [arquivo] })
    ) {
      await navigator.share({
        files: [arquivo],
        title: 'Backup Controle DS Fashion'
      });

      return;
    }

    const url = URL.createObjectURL(arquivo);
    const link = document.createElement('a');

    link.href = url;
    link.download = 'backup-ds-fashion.json';

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);

    alert('Backup exportado. Escolha onde deseja guardar o arquivo.');

  } catch (erro) {
    if (erro.name === 'AbortError') return;

    console.error(erro);

    alert('Não foi possível exportar o backup.');
  }
}

/* =========================================
   IMPORTAR BACKUP (v24)
   Lê o arquivo exportado por exportarBackup(), valida o formato,
   descriptografa com a senha do aplicativo e restaura os dados
   (clientes, produtos, vendas, pagamentos) após confirm().
   Não altera criptografia, Supabase nem o formato do backup.
========================================= */

async function importarBackup(evento) {
  const arquivo = evento && evento.target && evento.target.files
    ? evento.target.files[0]
    : null;
  if (!arquivo) return;
  try {
    const texto = await arquivo.text();
    const conteudo = JSON.parse(texto);
    const embrulho = conteudo && conteudo.backup ? conteudo.backup : conteudo;
    if (!embrulho || typeof embrulho !== 'object' || !embrulho.dados) {
      alert('Arquivo inválido. Escolha um backup-ds-fashion.json exportado por este aplicativo.');
      return;
    }

    let restaurado = lerRegistroSimples(embrulho.dados);

    if (!restaurado) {
      // Backup antigo, criptografado com a senha antiga do aplicativo.
      const metaImportada = typeof embrulho.senha === 'string'
        ? safeParseJSON(embrulho.senha)
        : embrulho.senha;
      if (!metaEhCriptografada(metaImportada)) {
        alert('Backup em formato não reconhecido. Não foi possível restaurar.');
        return;
      }
      const senhaAntiga = prompt('Digite a senha antiga do aplicativo deste backup para restaurar:');
      if (!senhaAntiga) return;
      try {
        restaurado = await descriptografarRegistroAntigo(senhaAntiga, metaImportada, embrulho.dados);
      } catch (e) {
        alert('A senha antiga não corresponde a este backup. Nada foi alterado.');
        return;
      }
    }

    const confirmar = confirm(
      'Restaurar backup de ' + (embrulho.data ? new Date(embrulho.data).toLocaleString('pt-BR') : 'data desconhecida') + '?\n\n' +
      'Clientes: ' + restaurado.clientes.length + '\n' +
      'Produtos: ' + restaurado.produtos.length + '\n' +
      'Vendas: ' + restaurado.vendas.length + '\n' +
      'Pagamentos: ' + restaurado.pagamentos.length + '\n\n' +
      'Os dados atuais deste aparelho serão substituídos pelo backup.'
    );
    if (!confirmar) return;

    dados = restaurado;
    normalizarDadosFinanceiros();
    metadadosSenha = META_SIMPLES;
    localStorage.removeItem(CHAVE_SENHA);
    await salvarDados();
    atualizarTudo();
    alert('Backup restaurado com sucesso!');
  } catch (erro) {
    console.error('Falha ao importar backup:', erro);
    alert('Não foi possível importar o backup: ' + (erro && erro.message ? erro.message : 'arquivo inválido.'));
  } finally {
    if (evento && evento.target) evento.target.value = '';
  }
}

/* =========================================
   NAVEGAÇÃO
========================================= */

function abrirSecao(id, botao) {
  document.querySelectorAll('.secao').forEach(secao => {
    secao.classList.remove('ativa');
  });

  document.querySelectorAll('nav button').forEach(btn => {
    btn.classList.remove('ativo');
  });

  if ($(id)) $(id).classList.add('ativa');

  if (botao) botao.classList.add('ativo');
}


/*
  Ganho real do mês (mês atual):
  - Vendas recebidas (cartão/dinheiro/Pix): só a parcela que vence
    neste mês conta. Recebido = valor da parcela; ganho = valor da
    parcela menos custo e taxa rateados da parcela.
  - Fiado: conta o pagamento recebido neste mês; o ganho é a parte
    proporcional do lucro da venda, menos a taxa do pagamento.
  Assim, uma venda parcelada não entra inteira num mês só.
*/
function atualizarGanhoMes() {
  const elRecebido = $('homeRecebidoMes');
  const elGanho = $('homeGanhoMes');
  if (!elRecebido || !elGanho) return;

  const mesAtual = dataHoje().slice(0, 7);
  let recebidoCent = 0;
  let ganhoCent = 0;

  dados.vendas.forEach(v => {
    const forma = normalizarTextoFinanceiro(v.pagamento || v.formaPagamento || '');
    if (forma === 'fiado') return; // fiado entra pelos pagamentos
    if (vendaPendente(v)) return;
    const parc = parcelasNoMes(v, mesAtual);
    recebidoCent += parc.valorCent;
    ganhoCent += parc.valorCent - parc.custoCent - parc.taxaCent;
  });

  const dataPagamento = new Map();
  dados.pagamentos.forEach(pg => dataPagamento.set(String(pg.id), String(pg.data || '')));
  const clientesComPagamento = [...new Set(
    dados.pagamentos.map(pg => obterClienteIdRelacionado(pg)).filter(Boolean)
  )];
  clientesComPagamento.forEach(clienteId => {
    calcularAlocacoes(clienteId).alocacoes.forEach(aloc => {
      if ((dataPagamento.get(String(aloc.pagamentoId)) || '').slice(0, 7) !== mesAtual) return;
      const venda = dados.vendas.find(v => String(v.id) === String(aloc.vendaId));
      const aplicadoCent = centavos(aloc.valor);
      const taxaCent = centavos(aloc.taxa);
      let custoCent = 0;
      if (venda && centavos(venda.valor) > 0) {
        custoCent = Math.round(aplicadoCent * centavos(venda.custo) / centavos(venda.valor));
      }
      recebidoCent += aplicadoCent;
      ganhoCent += aplicadoCent - custoCent - taxaCent;
    });
  });

  elRecebido.textContent = dinheiro(reaisDeCentavos(recebidoCent));
  elGanho.textContent = dinheiro(reaisDeCentavos(ganhoCent));
}

function atualizarTudo() {
  atualizarClientes();
  atualizarProdutos();
  atualizarVendas();
  atualizarPainel();
  atualizarSeletores();
  atualizarMargens();
  atualizarRanking();
  atualizarGanhoMes();

  if (clienteDetalhadoId) atualizarDetalheCliente();
}

/* =========================================
   CLIENTES
========================================= */

function limparCliente() {
  $('formCliente').reset();
  $('clienteId').value = '';
  $('botaoCliente').textContent = 'Cadastrar cliente';
}

function atualizarClientes() {
  const pesquisa = $('pesquisaCliente').value.toLowerCase();
  const lista = $('listaClientes');

  const filtrados = dados.clientes.filter(c =>
    (c.nome || '').toLowerCase().includes(pesquisa) ||
    (c.telefone || '').toLowerCase().includes(pesquisa)
  );

  lista.innerHTML = '';

  if (!filtrados.length) {
    lista.innerHTML =
      '<tr><td colspan="3" class="vazio">Nenhum cliente cadastrado.</td></tr>';
    return;
  }

  filtrados.forEach(c => {
    const tr = document.createElement('tr');

    tr.innerHTML = `
      <td>
        <strong>${escapar(c.nome)}</strong>
        <button type="button"
          style="margin-top:6px;padding:7px 10px;font-size:12px"
          onclick="abrirDetalheCliente('${escapar(c.id)}')">
          Dívidas
        </button>
      </td>
      <td>${escapar(c.telefone || '-')}</td>
      <td>
        <div class="acoes">
          <button type="button" onclick="editarCliente('${escapar(c.id)}')">Editar</button>
          <button type="button" class="perigo"
            onclick="excluirCliente('${escapar(c.id)}')">Excluir</button>
        </div>
      </td>`;

    lista.appendChild(tr);
  });
}

$('formCliente').addEventListener('submit', async event => {
  event.preventDefault();

  const id = $('clienteId').value;
  const anterior = dados.clientes.find(c => c.id === id);

  const cliente = {
    ...(anterior || {}),
    id: id || gerarId(),
    nome: $('clienteNome').value.trim(),
    telefone: $('clienteTelefone').value.trim(),
    observacao: $('clienteObservacao').value.trim()
  };

  if (!cliente.nome) return;

  if (id) {
    const indice = dados.clientes.findIndex(c => c.id === id);
    if (indice >= 0) dados.clientes[indice] = cliente;
  } else {
    dados.clientes.push(cliente);
  }

  await salvarDados();

  limparCliente();
  atualizarTudo();

  alert('Cliente salvo com sucesso!');
});

function editarCliente(id) {
  const c = dados.clientes.find(item => item.id === id);
  if (!c) return;

  $('clienteId').value = c.id;
  $('clienteNome').value = c.nome || '';
  $('clienteTelefone').value = c.telefone || '';
  $('clienteObservacao').value = c.observacao || '';

  $('botaoCliente').textContent = 'Salvar alterações';

  abrirSecao('clientes', document.querySelectorAll('nav button')[1]);

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function excluirCliente(id) {
  const cliente = dados.clientes.find(c => String(c.id) === String(id));
  if (!cliente) {
    alert('Cliente não encontrado. Atualize a lista e tente novamente.');
    return;
  }

  // Identifica todo o histórico financeiro associado ao cliente.
  // A função também reconhece os formatos antigos de vínculo.
  const clienteId = String(cliente.id);
  const vendasVinculadas = dados.vendas.filter(v =>
    obterClienteIdRelacionado(v) === clienteId
  );
  const pagamentosVinculados = dados.pagamentos.filter(p =>
    obterClienteIdRelacionado(p) === clienteId
  );

  const confirmar = confirm(
    'CONFIRMAR EXCLUSÃO DEFINITIVA\n\n' +
    'Cliente: ' + (cliente.nome || 'Sem nome') + '\n\n' +
    'Também serão excluídos:\n' +
    '• Vendas: ' + vendasVinculadas.length + '\n' +
    '• Pagamentos recebidos/registrados: ' + pagamentosVinculados.length + '\n\n' +
    'Isso inclui compras, fiado, parcelas e pagamentos parciais vinculados a este cliente.\n\n' +
    'O cadastro e todo o histórico financeiro dele serão apagados. ' +
    'Os produtos e os dados dos demais clientes serão preservados.\n\n' +
    'Esta ação não pode ser desfeita. Deseja continuar?'
  );
  if (!confirmar) return;

  // Mantém referências anteriores para restaurar os dados se o salvamento local falhar.
  const clientesAnteriores = dados.clientes;
  const vendasAnteriores = dados.vendas;
  const pagamentosAnteriores = dados.pagamentos;

  dados.vendas = dados.vendas.filter(v =>
    !vendasVinculadas.includes(v)
  );
  dados.pagamentos = dados.pagamentos.filter(p =>
    !pagamentosVinculados.includes(p)
  );
  dados.clientes = dados.clientes.filter(c =>
    String(c.id) !== clienteId
  );

  try {
    await salvarDados();

    if (String(clienteDetalhadoId) === clienteId) {
      fecharDetalheCliente();
    }
    if ($('clienteId') && String($('clienteId').value) === clienteId) {
      limparCliente();
    }

    atualizarTudo();

    const mensagemNuvem = conflitoNuvem
      ? '\n\nA exclusão foi salva neste aparelho, mas o envio à nuvem está pausado por um conflito. Resolva a sincronização antes de considerar a nuvem atualizada.'
      : (envioNuvemPendente || alteracoesLocaisPendentes
        ? '\n\nA exclusão foi salva neste aparelho. A sincronização com a nuvem está pendente; mantenha o aplicativo conectado e verifique o status da nuvem.'
        : '\n\nConfira o status da nuvem no aplicativo para confirmar a sincronização.');

    alert(
      'Cliente e histórico financeiro vinculado excluídos deste aparelho.' +
      '\n\nVendas excluídas: ' + vendasVinculadas.length +
      '\nPagamentos excluídos: ' + pagamentosVinculados.length +
      mensagemNuvem
    );
  } catch (erro) {
    // Restaura os três conjuntos de dados se o salvamento local falhar.
    dados.clientes = clientesAnteriores;
    dados.vendas = vendasAnteriores;
    dados.pagamentos = pagamentosAnteriores;
    atualizarTudo();
    console.error('Falha ao excluir cliente e histórico:', erro);
    alert(
      'Não foi possível salvar a exclusão. Os dados do cliente foram restaurados.\n\n' +
      (erro && erro.message ? erro.message : 'Verifique o aplicativo e tente novamente.')
    );
  }
}

$('pesquisaCliente').addEventListener('input', atualizarClientes);
if ($('pesquisaProduto')) $('pesquisaProduto').addEventListener('input', atualizarProdutos);

/* =========================================
   DÍVIDAS E PAGAMENTOS
========================================= */

// Compatibilidade com cadastros antigos. Versões anteriores gravaram o
// vínculo do cliente em campos diferentes e, em alguns casos, como texto.
function normalizarTextoFinanceiro(valor) {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase('pt-BR');
}

function obterClienteIdRelacionado(registro) {
  if (!registro || typeof registro !== 'object') return '';

  const cliente = registro.cliente;
  const idsPossiveis = [
    registro.clienteId,
    registro.cliente_id,
    registro.idCliente,
    registro.client_id,
    cliente && typeof cliente === 'object'
      ? (cliente.id || cliente.clienteId || cliente.cliente_id)
      : null,
    // Em versões antigas, "cliente" também podia guardar diretamente o ID.
    typeof cliente === 'string' ? cliente : null
  ];

  // Primeiro tenta identificar um ID real, sem associar por aproximação.
  for (const id of idsPossiveis) {
    if (id === null || id === undefined || String(id).trim() === '') continue;
    const encontrado = dados.clientes.find(c => String(c.id) === String(id));
    if (encontrado) return String(encontrado.id);
  }

  // Se o campo antigo guardava o nome no lugar do ID, só associa quando
  // houver exatamente um cliente com o mesmo nome (ignorando acentos/caixa).
  const nomesPossiveis = [
    registro.clienteNome,
    registro.nomeCliente,
    registro.nome_cliente,
    cliente && typeof cliente === 'object'
      ? (cliente.nome || cliente.name || '')
      : (typeof cliente === 'string' ? cliente : ''),
    registro.clienteId,
    registro.cliente_id,
    registro.idCliente,
    registro.client_id
  ];

  for (const nomeInformado of nomesPossiveis) {
    const nome = normalizarTextoFinanceiro(nomeInformado);
    if (!nome) continue;

    const encontrados = dados.clientes.filter(c =>
      normalizarTextoFinanceiro(c.nome) === nome
    );

    if (encontrados.length === 1) return String(encontrados[0].id);
  }

  return '';
}

function normalizarDadosFinanceiros() {
  dados = dados && typeof dados === 'object' ? dados : {};
  dados.clientes = Array.isArray(dados.clientes) ? dados.clientes : [];
  dados.produtos = Array.isArray(dados.produtos) ? dados.produtos : [];
  dados.vendas = Array.isArray(dados.vendas) ? dados.vendas : [];
  dados.pagamentos = Array.isArray(dados.pagamentos) ? dados.pagamentos : [];

  // Não apaga o vínculo legado quando não for possível resolvê-lo com
  // segurança. Assim, um registro ambíguo não perde a informação original.
  dados.vendas = dados.vendas.map(v => {
    const clienteId = obterClienteIdRelacionado(v);
    const base = { ...v, quantidade: Math.max(1, Number(v.quantidade || 1) || 1), parcelas: Math.max(1, Number(v.parcelas || 1) || 1) };
    return clienteId ? { ...base, clienteId } : base;
  });
  dados.produtos = dados.produtos.map(prod => ({ ...prod, estoque: prod.estoque === undefined || prod.estoque === null || prod.estoque === '' ? null : Number(prod.estoque) }));
  dados.pagamentos = dados.pagamentos.map(p => {
    const clienteId = obterClienteIdRelacionado(p);
    return clienteId ? { ...p, clienteId } : { ...p };
  });
}

function vendaPendente(v) {
  if (!v || typeof v !== 'object') return false;
  if (v.quitado === true) return false; // v24: marcada como paga no Histórico

  // Compatibilidade com os nomes usados pelas versões antigas do app.
  // A venda pode aparecer no histórico mesmo quando o campo financeiro
  // foi gravado com outro nome.
  const formasPagamento = [
    v.pagamento,
    v.formaPagamento,
    v.forma_pagamento,
    v.metodoPagamento,
    v.metodo_pagamento,
    v.payment_method,
    v.tipoPagamento,
    v.tipo_pagamento
  ]
    .filter(valor => valor !== null && valor !== undefined && valor !== '')
    .map(normalizarTextoFinanceiro);

  const situacoes = [
    v.status,
    v.statusPagamento,
    v.status_pagamento,
    v.situacao,
    v.situacaoPagamento,
    v.situacao_pagamento,
    v.payment_status
  ]
    .filter(valor => valor !== null && valor !== undefined && valor !== '')
    .map(normalizarTextoFinanceiro);

  const formasQueIndicamDivida = [
    'fiado',
    'a prazo',
    'prazo'
  ];

  const situacoesQueIndicamDivida = [
    'pendente',
    'em aberto',
    'aberto',
    'a receber',
    'nao pago',
    'nao paga',
    'nao recebido',
    'nao recebida',
    'parcial',
    'parcialmente pago',
    'parcialmente paga',
    'fiado',
    'a prazo',
    'prazo'
  ];

  return formasPagamento.some(valor =>
    formasQueIndicamDivida.includes(valor)
  ) || situacoes.some(valor =>
    situacoesQueIndicamDivida.includes(valor)
  );
}

function calcularAlocacoes(clienteId) {
  const vendasPendentes = dados.vendas
    .filter(v => obterClienteIdRelacionado(v) === String(clienteId) && vendaPendente(v))
    .slice()
    .sort((a, b) =>
      String(a.data || '').localeCompare(String(b.data || '')) ||
      String(a.id || '').localeCompare(String(b.id || ''))
    );

  const saldos = new Map();
  vendasPendentes.forEach(v => saldos.set(String(v.id), centavos(v.valor)));

  const pagamentos = dados.pagamentos
    .filter(p => obterClienteIdRelacionado(p) === String(clienteId))
    .slice()
    .sort((a, b) =>
      String(a.data || '').localeCompare(String(b.data || '')) ||
      String(a.id || '').localeCompare(String(b.id || ''))
    );

  const alocacoes = [];

  pagamentos.forEach(p => {
    let restante = Math.max(0, centavos(p.valor));
    const valorPagamento = restante;
    const taxaTotal = Math.max(0, centavos(
      p.taxaValor !== undefined && p.taxaValor !== null
        ? p.taxaValor
        : numero(p.valor) * numero(p.taxaPercentual) / 100
    ));
    let taxaJaAlocada = 0;
    const registrar = (venda, aplicado) => {
      const acumuladoAposAplicacao = valorPagamento - restante + aplicado;
      const taxaAcumuladaAposAplicacao = valorPagamento > 0
        ? Math.min(taxaTotal, Math.round(taxaTotal * acumuladoAposAplicacao / valorPagamento))
        : 0;
      const taxaParte = Math.max(0, taxaAcumuladaAposAplicacao - taxaJaAlocada);
      taxaJaAlocada += taxaParte;
      alocacoes.push({
        pagamentoId: p.id,
        vendaId: venda.id,
        loja: venda.loja,
        valor: aplicado / 100,
        taxa: taxaParte / 100,
        liquido: (aplicado - taxaParte) / 100
      });
      saldos.set(String(venda.id), (saldos.get(String(venda.id)) || 0) - aplicado);
      restante -= aplicado;
    };

    // v24: pagamento vinculado a uma venda vai primeiro para ela (e para
    // a loja dela), mesmo que a data da venda seja posterior à do
    // pagamento. O restante, se houver, segue o FIFO de antes.
    const vendaVinculada = p.vendaId
      ? vendasPendentes.find(v => String(v.id) === String(p.vendaId))
      : null;
    if (vendaVinculada && restante > 0) {
      const aplicado = Math.min(restante, saldos.get(String(vendaVinculada.id)) || 0);
      if (aplicado > 0) registrar(vendaVinculada, aplicado);
    }

    const vendasElegiveis = vendasPendentes.filter(v =>
      !p.data || !v.data || String(v.data) <= String(p.data)
    );

    for (const venda of vendasElegiveis) {
      if (restante <= 0) break;
      const saldoAtual = saldos.get(String(venda.id)) || 0;
      if (saldoAtual <= 0) continue;
      registrar(venda, Math.min(restante, saldoAtual));
    }
  });

  return { saldos, alocacoes, vendasPendentes, pagamentos };
}

function obterResumoCliente(clienteId) {
  const calculo = calcularAlocacoes(clienteId);
  const vendasCliente = dados.vendas
    .filter(v => obterClienteIdRelacionado(v) === String(clienteId))
    .slice()
    .sort((a, b) =>
      String(b.data || '').localeCompare(String(a.data || '')) ||
      String(a.id || '').localeCompare(String(b.id || ''))
    );

  const totalDivida = calculo.vendasPendentes.reduce(
    (s, v) => s + numero(v.valor), 0
  );
  const totalPago = calculo.alocacoes.reduce(
    (s, a) => s + a.valor, 0
  );

  return {
    totalDivida,
    totalPago,
    saldoDevedor: Math.max(0, totalDivida - totalPago),
    vendasCliente,
    ...calculo
  };
}

function abrirDetalheCliente(id) {
  const cliente = dados.clientes.find(c => c.id === id);
  if (!cliente) return;

  clienteDetalhadoId = id;

  $('detalheCliente').classList.remove('oculto');

  $('tituloDetalheCliente').textContent =
    'Financeiro de ' + cliente.nome;

  limparPagamento();
  atualizarDetalheCliente();

  $('detalheCliente').scrollIntoView({
    behavior: 'smooth',
    block: 'start'
  });
}

function fecharDetalheCliente() {
  clienteDetalhadoId = null;

  $('detalheCliente').classList.add('oculto');

  limparPagamento();
}

function atualizarDetalheCliente() {
  const cliente = dados.clientes.find(c => c.id === clienteDetalhadoId);

  if (!cliente) {
    fecharDetalheCliente();
    return;
  }

  const resumo = obterResumoCliente(cliente.id);
  atualizarSeletorPagamentoVenda();

  $('tituloDetalheCliente').textContent =
    'Financeiro de ' + cliente.nome;

  $('clienteTotalDivida').textContent = dinheiro(resumo.totalDivida);
  $('clienteTotalPago').textContent = dinheiro(resumo.totalPago);
  $('clienteSaldoDevedor').textContent = dinheiro(resumo.saldoDevedor);

  let painelCompras = $('painelComprasCliente');

  if (!painelCompras) {
    painelCompras = document.createElement('div');
    painelCompras.id = 'painelComprasCliente';

    painelCompras.style.cssText =
      'margin:16px 0;padding:14px;border:1px solid #ddd;border-radius:10px;';

    $('formPagamento').parentNode.insertBefore(
      painelCompras,
      $('formPagamento')
    );
  }

  const vendas = resumo.vendasCliente;
  const dividasAbertas = vendas
    .filter(v => vendaPendente(v))
    .map(v => ({
      venda: v,
      saldo: (resumo.saldos.get(String(v.id)) || 0) / 100
    }))
    .filter(item => item.saldo > 0.001);

  const painelDividasAnterior = $('painelDividasAbertasCliente');
  if (painelDividasAnterior) painelDividasAnterior.remove();

  const painelDividas = document.createElement('div');
  painelDividas.id = 'painelDividasAbertasCliente';
  painelDividas.style.cssText = 'margin:14px 0;padding:12px;border:1px solid #e7dfea;border-radius:10px;background:#fffaf2;';

  if (!dividasAbertas.length) {
    painelDividas.innerHTML = '<h3>Dívidas em aberto</h3><p class="vazio">Nenhuma dívida pendente. As dívidas quitadas não aparecem nesta lista; o histórico permanece abaixo.</p>';
  } else {
    const linhasAbertas = dividasAbertas.map(item => `
      <tr>
        <td>${escapar(formatarData(item.venda.data))}</td>
        <td>${escapar(nomeLoja(item.venda.loja))}</td>
        <td>${escapar(item.venda.descricao || 'Venda sem descrição')}</td>
        <td><strong>${dinheiro(item.saldo)}</strong></td>
      </tr>`).join('');

    painelDividas.innerHTML = `
      <h3>Dívidas em aberto</h3>
      <div class="listas"><table>
        <thead><tr><th>Data</th><th>Loja</th><th>Compra</th><th>Saldo pendente</th></tr></thead>
        <tbody>${linhasAbertas}</tbody>
      </table></div>`;
  }

  painelCompras.parentNode.insertBefore(painelDividas, painelCompras);

  if (!vendas.length) {
    painelCompras.innerHTML = `
      <h3>Compras e dívidas</h3>
      <p class="vazio">Este cliente ainda não possui vendas vinculadas.</p>`;
  } else {
    const linhas = vendas.map(v => {
      const original = numero(v.valor);
      const pendente = vendaPendente(v);
      const saldo = pendente ? (resumo.saldos.get(String(v.id)) || 0) / 100 : 0;
      const pago = pendente ? Math.max(0, original - saldo) : original;
      const situacao = saldo > 0.001 ? 'Em aberto' : 'Quitada / recebida';

      return `
        <tr>
          <td>${escapar(formatarData(v.data))}</td>
          <td>${escapar(nomeLoja(v.loja))}</td>
          <td>${escapar(v.descricao || 'Venda sem descrição')}</td>
          <td>${dinheiro(original)}</td>
          <td>${dinheiro(pago)}</td>
          <td><strong>${dinheiro(saldo)}</strong></td>
          <td>${situacao}</td>
        </tr>`;
    }).join('');

    painelCompras.innerHTML = `
      <h3>Histórico de compras e dívidas</h3>
      <div class="listas">
        <table>
          <thead>
            <tr>
              <th>Data</th>
              <th>Loja</th>
              <th>Produto / descrição</th>
              <th>Valor original</th>
              <th>Já pago</th>
              <th>Falta pagar</th>
              <th>Situação</th>
            </tr>
          </thead>
          <tbody>${linhas}</tbody>
        </table>
      </div>`;
  }

  const lista = $('listaPagamentos');
  lista.innerHTML = '';

  const pagamentos = dados.pagamentos
    .filter(p => obterClienteIdRelacionado(p) === String(cliente.id))
    .slice()
    .sort((a, b) => (b.data || '').localeCompare(a.data || ''));

  if (!pagamentos.length) {
    lista.innerHTML =
      '<tr><td colspan="6" class="vazio">Nenhum pagamento registrado.</td></tr>';
  } else {
    pagamentos.forEach(p => {
      const taxa = numero(
        p.taxaValor !== undefined
          ? p.taxaValor
          : numero(p.valor) * numero(p.taxaPercentual) / 100
      );

      const liquido = numero(p.valor) - taxa;

      const tr = document.createElement('tr');

      const vendaVinculada = p.vendaId ? dados.vendas.find(v => String(v.id) === String(p.vendaId)) : null;
      tr.innerHTML = `
        <td>${escapar(formatarData(p.data))}</td>
        <td>${dinheiro(p.valor)}</td>
        <td>${escapar(p.metodo || '-')}${vendaVinculada ? '<br><small>' + escapar(vendaVinculada.descricao || 'Venda vinculada') + '</small>' : ''}</td>
        <td>${dinheiro(taxa)}</td>
        <td>${dinheiro(liquido)}</td>
        <td>
          <div class="acoes">
            <button type="button" onclick="editarPagamento('${escapar(p.id)}')">Editar</button>
            <button type="button" class="perigo"
              onclick="excluirPagamento('${escapar(p.id)}')">Excluir</button>
          </div>
        </td>`;

      lista.appendChild(tr);
    });
  }
}

function atualizarSeletorPagamentoVenda() {
  const seletor = $('pagamentoVenda');
  if (!seletor || !clienteDetalhadoId) return;
  const atual = seletor.value;
  const resumo = obterResumoCliente(clienteDetalhadoId);
  const abertas = resumo.vendasPendentes
    .map(v => ({ venda: v, saldo: (resumo.saldos.get(String(v.id)) || 0) / 100 }))
    .filter(item => item.saldo > 0.001);
  seletor.innerHTML = '<option value="">Alocar automaticamente (mais antiga primeiro)</option>';
  abertas.forEach(item => {
    const option = document.createElement('option');
    option.value = item.venda.id;
    option.textContent = formatarData(item.venda.data) + ' — ' + nomeLoja(item.venda.loja) + ' — ' + (item.venda.descricao || 'Venda') + ' — saldo ' + dinheiro(item.saldo);
    seletor.appendChild(option);
  });
  // v24: só uma dívida em aberto -> já vem selecionada.
  if (abertas.length === 1) seletor.value = abertas[0].venda.id;
  else if (atual) seletor.value = atual;
}

function limparPagamento() {
  if (!$('formPagamento')) return;

  $('formPagamento').reset();

  $('pagamentoId').value = '';
  $('pagamentoData').value = dataHoje();
  $('pagamentoTaxa').value = 0;

  $('botaoPagamento').textContent = 'Registrar pagamento';

  atualizarCamposTaxaPagamento();
  atualizarSeletorPagamentoVenda();
}

function atualizarCamposTaxaPagamento() {
  const metodo = $('pagamentoMetodo').value;

  const usaCartao = [
    'Débito',
    'Crédito à vista',
    'Crédito parcelado'
  ].includes(metodo);

  $('camposTaxaPagamento').classList.toggle('oculto', !usaCartao);

  if (!usaCartao) $('pagamentoTaxa').value = 0;

  atualizarCalculoPagamento();
}

function atualizarCalculoPagamento() {
  const valor = numero($('pagamentoValor').value);
  const taxa = numero($('pagamentoTaxa').value);

  const taxaValor = valor * taxa / 100;

  $('pagamentoTaxaValor').textContent = dinheiro(taxaValor);
  $('pagamentoLiquido').textContent = dinheiro(valor - taxaValor);
}

$('pagamentoMetodo').addEventListener('change', atualizarCamposTaxaPagamento);
$('pagamentoValor').addEventListener('input', atualizarCalculoPagamento);
$('pagamentoTaxa').addEventListener('input', atualizarCalculoPagamento);

$('formPagamento').addEventListener('submit', async event => {
  event.preventDefault();

  const clienteId = clienteDetalhadoId;

  if (!clienteId) {
    alert('Selecione um cliente primeiro.');
    return;
  }

  const id = $('pagamentoId').value;
  const anterior = dados.pagamentos.find(p => p.id === id);

  const valor = numero($('pagamentoValor').value);
  const metodo = $('pagamentoMetodo').value;
  const taxaPercentual = numero($('pagamentoTaxa').value);

  if (valor <= 0) {
    alert('Informe um pagamento maior que zero.');
    return;
  }

  if (taxaPercentual < 0 || taxaPercentual > 100) {
    alert('Confira a taxa da maquininha.');
    return;
  }

  const resumo = obterResumoCliente(clienteId);

  const limiteDisponivel =
    resumo.saldoDevedor + (anterior ? numero(anterior.valor) : 0);

  if (valor > limiteDisponivel + 0.001) {
    alert(
      'O pagamento não pode ser maior que a dívida disponível. ' +
      'Saldo disponível: ' + dinheiro(limiteDisponivel)
    );

    return;
  }

  const usaCartao = [
    'Débito',
    'Crédito à vista',
    'Crédito parcelado'
  ].includes(metodo);

  const taxaReal = usaCartao ? taxaPercentual : 0;
  const taxaValor = valor * taxaReal / 100;

  const vendaVinculadaId = ($('pagamentoVenda') ? $('pagamentoVenda').value : '') || (anterior ? anterior.vendaId || '' : '');
  const vendaVinculada = vendaVinculadaId ? dados.vendas.find(v => String(v.id) === String(vendaVinculadaId)) : null;
  const pagamento = {
    ...(anterior || {}),
    id: id || gerarId(),
    clienteId,
    vendaId: vendaVinculada ? vendaVinculada.id : '',
    loja: vendaVinculada ? vendaVinculada.loja : (anterior ? anterior.loja || '' : ''),
    data: $('pagamentoData').value,
    valor,
    metodo,
    taxaPercentual: taxaReal,
    taxaValor,
    liquido: valor - taxaValor,
    observacao: $('pagamentoObservacao').value.trim()
  };

  if (!pagamento.data) {
    alert('Informe a data do pagamento.');
    return;
  }

  if (id) {
    const indice = dados.pagamentos.findIndex(p => p.id === id);
    if (indice >= 0) dados.pagamentos[indice] = pagamento;
  } else {
    dados.pagamentos.push(pagamento);
  }

  await salvarDados();

  limparPagamento();
  atualizarTudo();

  alert('Pagamento registrado com sucesso!');
});

function editarPagamento(id) {
  const p = dados.pagamentos.find(item => item.id === id);

  if (!p || obterClienteIdRelacionado(p) !== String(clienteDetalhadoId)) return;

  $('pagamentoId').value = p.id;
  $('pagamentoData').value = p.data || '';
  $('pagamentoValor').value = p.valor;
  $('pagamentoMetodo').value = p.metodo || 'Dinheiro';
  $('pagamentoTaxa').value = p.taxaPercentual || 0;
  $('pagamentoObservacao').value = p.observacao || '';
  atualizarSeletorPagamentoVenda();
  if ($('pagamentoVenda')) $('pagamentoVenda').value = p.vendaId || '';

  $('botaoPagamento').textContent = 'Salvar alterações';

  atualizarCamposTaxaPagamento();

  $('formPagamento').scrollIntoView({
    behavior: 'smooth',
    block: 'start'
  });
}

async function excluirPagamento(id) {
  const pagamento = dados.pagamentos.find(p => p.id === id);

  if (!pagamento || obterClienteIdRelacionado(pagamento) !== String(clienteDetalhadoId)) return;

  if (!confirm(
    'Deseja excluir este pagamento? A dívida será recalculada automaticamente.'
  )) return;

  dados.pagamentos = dados.pagamentos.filter(p => p.id !== id);

  await salvarDados();

  limparPagamento();
  atualizarTudo();
}

/* =========================================
   PRODUTOS
========================================= */

function limparProduto() {
  $('formProduto').reset();
  $('produtoId').value = '';
  $('botaoProduto').textContent = 'Cadastrar produto';
  atualizarMargens();
}

function atualizarMargens() {
  const custoProduto = $('produtoCusto')
    ? numero($('produtoCusto').value)
    : 0;

  const vendaProduto = $('produtoVenda')
    ? numero($('produtoVenda').value)
    : 0;

  if ($('produtoLucro')) {
    $('produtoLucro').textContent =
      dinheiro(vendaProduto - custoProduto);
  }

  if ($('produtoMargem')) {
    $('produtoMargem').textContent =
      percentual(custoProduto, vendaProduto)
        .toFixed(2)
        .replace('.', ',') + '%';
  }

  const quantidade = Math.max(1, Number($('vendaQuantidade') ? $('vendaQuantidade').value : 1) || 1);
  const custoUnitario = numero($('vendaCusto').value);
  const valorUnitario = numero($('vendaValor').value);
  const custoVenda = custoUnitario * quantidade;
  const valorVenda = valorUnitario * quantidade;
  const taxa = numero($('vendaTaxa').value);

  const bruto = valorVenda - custoVenda;
  const taxaValor = valorVenda * taxa / 100;
  const liquido = valorVenda - taxaValor;
  const lucroReal = liquido - custoVenda;
  const parcelas = Math.max(1, Number($('vendaParcelas') ? $('vendaParcelas').value : 1) || 1);

  $('vendaLucroBruto').textContent = dinheiro(bruto);

  $('vendaMargem').textContent =
    percentual(custoVenda, valorVenda).toFixed(2).replace('.', ',') + '%';

  $('vendaTaxaValor').textContent = dinheiro(taxaValor);
  $('vendaLiquido').textContent = dinheiro(liquido);
  $('vendaLucroReal').textContent = dinheiro(lucroReal);
  if ($('vendaTotal')) $('vendaTotal').textContent = dinheiro(valorVenda);
  if ($('vendaValorParcela')) $('vendaValorParcela').textContent = dinheiro(valorVenda / parcelas) + (parcelas > 1 ? ' × ' + parcelas : '');
}

/* v24: taxa da maquininha só existe para cartão na venda (igual ao
   pagamento de dívida). Dinheiro, Pix e Fiado zeram e escondem o campo. */
function atualizarCamposTaxaVenda() {
  const metodo = $('vendaPagamento') ? $('vendaPagamento').value : 'Dinheiro';
  const usaCartao = ['Débito', 'Crédito à vista', 'Crédito parcelado'].includes(metodo);
  const campo = $('campoTaxaVenda');
  if (campo) campo.classList.toggle('oculto', !usaCartao);
  if (!usaCartao && $('vendaTaxa')) $('vendaTaxa').value = 0;
  atualizarMargens();
}

$('produtoCusto').addEventListener('input', atualizarMargens);
$('produtoVenda').addEventListener('input', atualizarMargens);
$('vendaCusto').addEventListener('input', atualizarMargens);
$('vendaValor').addEventListener('input', atualizarMargens);
$('vendaTaxa').addEventListener('input', atualizarMargens);
if ($('vendaQuantidade')) $('vendaQuantidade').addEventListener('input', atualizarMargens);
if ($('vendaParcelas')) $('vendaParcelas').addEventListener('change', atualizarMargens);

function atualizarProdutos() {
  const lista = $('listaProdutos');
  const pesquisa = ($('pesquisaProduto') ? $('pesquisaProduto').value : '').toLowerCase();

  lista.innerHTML = '';

  const filtrados = dados.produtos.filter(prod =>
    (prod.nome || '').toLowerCase().includes(pesquisa)
  );

  if (!filtrados.length) {
    lista.innerHTML =
      '<tr><td colspan="6" class="vazio">Nenhum produto cadastrado.</td></tr>';

    atualizarSeletores();
    return;
  }

  filtrados.forEach(p => {
    const tr = document.createElement('tr');

    tr.innerHTML = `
      <td>${escapar(nomeLoja(p.loja))}</td>
      <td>${escapar(p.nome)}</td>
      <td>${dinheiro(p.custo)}</td>
      <td>${dinheiro(p.venda)}</td>
      <td>${p.estoque === null || p.estoque === undefined ? '—' : escapar(String(p.estoque))}</td>
      <td>
        <div class="acoes">
          <button type="button" onclick="editarProduto('${escapar(p.id)}')">Editar</button>
          <button type="button" class="perigo"
            onclick="excluirProduto('${escapar(p.id)}')">Excluir</button>
        </div>
      </td>`;

    lista.appendChild(tr);
  });

  atualizarSeletores();
}

$('formProduto').addEventListener('submit', async event => {
  event.preventDefault();

  const id = $('produtoId').value;
  const anterior = dados.produtos.find(p => p.id === id);

  const estoqueDigitado = $('produtoEstoque').value;
  const produto = {
    ...(anterior || {}),
    id: id || gerarId(),
    loja: $('produtoLoja').value,
    nome: $('produtoNome').value.trim(),
    custo: numero($('produtoCusto').value),
    venda: numero($('produtoVenda').value),
    estoque: estoqueDigitado === '' ? null : Math.max(0, Math.floor(Number(estoqueDigitado) || 0))
  };

  if (!produto.nome) {
    alert('Informe o nome do produto.');
    return;
  }

  if (produto.custo < 0 || produto.venda < 0) {
    alert('Os valores não podem ser negativos.');
    return;
  }

  if (id) {
    const indice = dados.produtos.findIndex(p => p.id === id);
    if (indice >= 0) dados.produtos[indice] = produto;
  } else {
    dados.produtos.push(produto);
  }

  await salvarDados();

  limparProduto();
  atualizarTudo();

  alert('Produto salvo com sucesso!');
});

function editarProduto(id) {
  const p = dados.produtos.find(item => item.id === id);
  if (!p) return;

  $('produtoId').value = p.id;
  $('produtoLoja').value = p.loja;
  $('produtoNome').value = p.nome || '';
  $('produtoCusto').value = numero(p.custo);
  $('produtoVenda').value = numero(p.venda);
  $('produtoEstoque').value = p.estoque === null || p.estoque === undefined ? '' : p.estoque;

  $('botaoProduto').textContent = 'Salvar alterações';

  atualizarMargens();

  abrirSecao('produtos', document.querySelectorAll('nav button')[2]);

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function excluirProduto(id) {
  if (!confirm('Deseja excluir este produto? As vendas serão mantidas.')) return;

  dados.produtos = dados.produtos.filter(p => p.id !== id);

  await salvarDados();
  atualizarTudo();
}

/* =========================================
   VENDAS
========================================= */

function alternarCadastroRapido(id) {
  const elemento = $(id);
  if (elemento) elemento.classList.toggle('oculto');
}

async function salvarClienteRapido() {
  const nome = $('novoClienteNome').value.trim();
  const telefone = $('novoClienteTelefone').value.trim();
  const observacao = $('novoClienteObservacao').value.trim();

  if (!nome) {
    alert('Informe o nome do cliente.');
    $('novoClienteNome').focus();
    return;
  }

  const cliente = {
    id: gerarId(),
    nome,
    telefone,
    observacao
  };

  try {
    dados.clientes.push(cliente);

    await salvarDados();

    atualizarTudo();

    $('vendaCliente').value = cliente.id;

    $('novoClienteNome').value = '';
    $('novoClienteTelefone').value = '';
    $('novoClienteObservacao').value = '';

    $('cadastroRapidoCliente').classList.add('oculto');

    alert('Cliente cadastrado e selecionado para esta venda!');

  } catch (erro) {
    console.error(erro);

    dados.clientes = dados.clientes.filter(c => c.id !== cliente.id);

    alert('Não foi possível salvar o cliente.');
  }
}

function limparVenda() {
  $('formVenda').reset();

  $('vendaId').value = '';
  $('vendaData').value = dataHoje();
  $('vendaTaxa').value = 0;
  $('vendaStatus').value = 'recebido';
  $('vendaParcelas').value = '1';
  $('vendaQuantidade').value = 1;
  $('vendaProduto').value = '';

  $('botaoVenda').textContent = 'Registrar venda';

  atualizarSeletores();
  atualizarCamposTaxaVenda();
}

function atualizarSeletores() {
  const clienteAtual = $('vendaCliente').value;
  const produtoAtual = $('vendaProduto').value;
  const lojaVenda = $('vendaLoja').value;

  $('vendaCliente').innerHTML =
    '<option value="">Venda sem cliente cadastrado</option>';

  dados.clientes.forEach(c => {
    const option = document.createElement('option');

    option.value = c.id;
    option.textContent = c.nome;

    $('vendaCliente').appendChild(option);
  });

  $('vendaCliente').value = clienteAtual;

  if ($('vendaProduto')) {
    $('vendaProduto').innerHTML =
      '<option value="">Venda sem produto cadastrado</option>';

    dados.produtos
      .filter(p => p.loja === lojaVenda)
      .forEach(p => {
        const option = document.createElement('option');

        option.value = p.id;
        option.textContent = p.nome;

        $('vendaProduto').appendChild(option);
      });

    $('vendaProduto').value = produtoAtual;
  }
}

function preencherVendaComProduto() {
  const id = $('vendaProduto').value;

  if (!id) return;

  const produto = dados.produtos.find(p => p.id === id);

  if (!produto) return;

  $('vendaLoja').value = produto.loja;
  atualizarSeletores();

  $('vendaProduto').value = produto.id;
  $('vendaDescricao').value = produto.nome;
  $('vendaCusto').value = numero(produto.custo);
  $('vendaValor').value = numero(produto.venda);

  atualizarMargens();
}

$('vendaProduto').addEventListener('change', preencherVendaComProduto);

$('vendaLoja').addEventListener('change', () => {
  $('vendaProduto').value = '';
  atualizarSeletores();
});

$('vendaPagamento').addEventListener('change', () => {
  if ($('vendaPagamento').value === 'Fiado') {
    $('vendaStatus').value = 'pendente';
  }
  atualizarCamposTaxaVenda();
});

$('vendaStatus').addEventListener('change', () => {
  if ($('vendaPagamento').value === 'Fiado') {
    $('vendaStatus').value = 'pendente';
  }
});

$('formVenda').addEventListener('submit', async event => {
  event.preventDefault();

  const id = $('vendaId').value;
  const quantidade = Math.max(1, Math.floor(Number($('vendaQuantidade').value || 1)) || 1);
  const custoUnitario = numero($('vendaCusto').value);
  const valorUnitario = numero($('vendaValor').value);
  const custo = Math.round(custoUnitario * quantidade * 100) / 100;
  const valor = Math.round(valorUnitario * quantidade * 100) / 100;
  const pagamentoMetodo = $('vendaPagamento').value;
  const usaCartao = ['Débito', 'Crédito à vista', 'Crédito parcelado'].includes(pagamentoMetodo);
  const taxaPercentual = usaCartao ? numero($('vendaTaxa').value) : 0;

  if (valor <= 0) {
    alert('Informe um valor de venda maior que zero.');
    return;
  }

  if (custo < 0 || taxaPercentual < 0 || taxaPercentual > 100) {
    alert('Confira os valores de custo e taxa.');
    return;
  }

  const clienteSelecionadoId = String($('vendaCliente').value || '').trim();
  if (!clienteSelecionadoId) {
    alert('Selecione um cliente para vincular esta venda ao cadastro. Se necessário, use “Cadastrar cliente nesta venda”.');
    $('vendaCliente').focus();
    return;
  }

  if (
    valor < custo &&
    !confirm('O preço de venda está abaixo do custo. Deseja continuar?')
  ) return;

  const taxaValor = Math.round(valor * taxaPercentual) / 100;

  const produtoId = $('vendaProduto').value;
  const numeroParcelas = Math.max(1, Math.min(12, Number($('vendaParcelas').value || 1) || 1));
  const statusVenda = pagamentoMetodo === 'Fiado'
    ? 'pendente'
    : $('vendaStatus').value;

  const venda = {
    id: id || gerarId(),
    loja: $('vendaLoja').value,
    data: $('vendaData').value,
    clienteId: clienteSelecionadoId,
    produtoId: produtoId || '',
    descricao: $('vendaDescricao').value.trim() || 'Venda sem descrição',
    custo,
    valor,
    quantidade,
    pagamento: pagamentoMetodo,
    taxaPercentual,
    taxaValor,
    parcelas: numeroParcelas,
    status: statusVenda,
    quitado: statusVenda === 'recebido',
    observacao: $('vendaObservacao').value.trim()
  };

  if (!venda.data) {
    alert('Informe a data da venda.');
    return;
  }

  venda.parcelasDetalhe = gerarCronogramaParcelas(venda);

  // Estoque (v24): na edição, devolve a quantidade antiga antes de
  // baixar a nova; na venda nova, só baixa. Aviso sem travar se ficar
  // negativo; produto sem estoque cadastrado não é controlado.
  const vendaAnterior = id ? dados.vendas.find(v => v.id === id) : null;
  let produtoAfetado = null;
  if (vendaAnterior && vendaAnterior.produtoId) {
    const prodAntigo = dados.produtos.find(prod => prod.id === vendaAnterior.produtoId);
    if (prodAntigo && prodAntigo.estoque !== null && prodAntigo.estoque !== undefined) {
      prodAntigo.estoque = Number(prodAntigo.estoque) + (vendaAnterior.quantidade || 1);
    }
  }
  if (produtoId) {
    produtoAfetado = dados.produtos.find(prod => prod.id === produtoId);
    if (produtoAfetado && produtoAfetado.estoque !== null && produtoAfetado.estoque !== undefined) {
      produtoAfetado.estoque = Number(produtoAfetado.estoque) - quantidade;
    }
  }

  if (id) {
    const indice = dados.vendas.findIndex(v => v.id === id);

    if (indice >= 0) {
      dados.vendas[indice] = {
        ...dados.vendas[indice],
        ...venda
      };
    }
  } else {
    dados.vendas.push(venda);
  }

  await salvarDados();

  limparVenda();
  atualizarTudo();

  if (produtoAfetado && produtoAfetado.estoque !== null && produtoAfetado.estoque !== undefined && Number(produtoAfetado.estoque) < 0) {
    alert('Atenção: o estoque de "' + produtoAfetado.nome + '" ficou negativo (' + produtoAfetado.estoque + '). A venda foi registrada.');
  }

  alert('Venda registrada com sucesso!');
});

function atualizarVendas() {
  const lista = $('listaVendas');
  const filtro = $('filtroHistorico').value;
  const filtroMes = $('filtroMesHistorico')
    ? $('filtroMesHistorico').value
    : '';
  const filtroStatus = $('filtroStatusHistorico') ? $('filtroStatusHistorico').value : 'todas';
  const pesquisa = ($('pesquisaHistorico') ? $('pesquisaHistorico').value : '').toLowerCase();

  lista.innerHTML = '';

  const vendas = dados.vendas
    .filter(v => filtro === 'todas' || v.loja === filtro)
    .filter(v => !filtroMes || (v.data || '').slice(0, 7) === filtroMes)
    .filter(v => filtroStatus === 'todas' || (filtroStatus === 'pendente' ? vendaPendente(v) : !vendaPendente(v)))
    .filter(v => {
      if (!pesquisa) return true;
      const cliente = dados.clientes.find(c => String(c.id) === obterClienteIdRelacionado(v));
      return (v.descricao || '').toLowerCase().includes(pesquisa) ||
        (cliente ? (cliente.nome || '').toLowerCase().includes(pesquisa) : false);
    })
    .slice()
    .sort((a, b) => (b.data || '').localeCompare(a.data || ''));

  // v24 — resumo em centavos, por parcela: no mês filtrado, somam-se só
  // as parcelas que vencem naquele mês; sem filtro de mês, somam-se
  // todas as parcelas (= o total da venda). Taxa só conta em venda
  // não pendente, para Faturamento − Custos − Taxas = Lucro fechar.
  // Ex. da auditoria: recebida R$ 1.000/custo 400/taxa 50 + pendente
  // R$ 500/custo 200/taxa 25 -> Taxas R$ 50, Lucro R$ 850.
  let fatCent = 0; let cusCent = 0; let taxCent = 0;
  vendas.forEach(v => {
    const pendente = vendaPendente(v);
    if (filtroMes) {
      const parc = parcelasNoMes(v, filtroMes);
      fatCent += parc.valorCent;
      cusCent += parc.custoCent;
      if (!pendente) taxCent += parc.taxaCent;
    } else {
      fatCent += centavos(v.valor);
      cusCent += centavos(v.custo);
      if (!pendente) taxCent += centavos(v.taxaValor);
    }
  });
  const resumoMensal = {
    faturamento: reaisDeCentavos(fatCent),
    taxas: reaisDeCentavos(taxCent),
    lucro: reaisDeCentavos(fatCent - cusCent - taxCent),
    quantidade: vendas.length
  };

  if ($('resumoMesFaturamento')) {
    $('resumoMesFaturamento').textContent = dinheiro(resumoMensal.faturamento);
    $('resumoMesTaxas').textContent = dinheiro(resumoMensal.taxas);
    $('resumoMesLucro').textContent = dinheiro(resumoMensal.lucro);
    $('resumoMesQuantidade').textContent = String(resumoMensal.quantidade);
    $('tituloResumoMes').textContent = filtroMes
      ? 'Resumo de ' + filtroMes.split('-').reverse().join('/')
      : 'Resumo do período selecionado';
  }

  if (!vendas.length) {
    lista.innerHTML =
      '<tr><td colspan="8" class="vazio">Nenhuma venda encontrada.</td></tr>';

    return;
  }

  vendas.forEach(v => {
    const pendente = vendaPendente(v);
    const taxa = pendente ? 0 : numero(v.taxaValor);
    const lucro = numero(v.valor) - numero(v.custo) - taxa;
    const nParcelas = Math.max(1, Number(v.parcelas || 1) || 1);

    const tr = document.createElement('tr');

    tr.innerHTML = `
      <td>${escapar(formatarData(v.data))}</td>
      <td>${escapar(nomeLoja(v.loja))}</td>
      <td>${escapar(v.descricao)}${nParcelas > 1 ? '<br><small>' + nParcelas + 'x de ' + dinheiro(numero(v.valor) / nParcelas) + '</small>' : ''}</td>
      <td>${dinheiro(v.valor)}</td>
      <td>${dinheiro(taxa)}</td>
      <td>${dinheiro(lucro)}</td>
      <td>${pendente ? 'A receber' : 'Recebido'}</td>
      <td>
        <div class="acoes">
          ${pendente ? `<button type="button" onclick="marcarVendaComoPaga('${escapar(v.id)}')">Marcar como pago</button>` : ''}
          <button type="button" onclick="editarVenda('${escapar(v.id)}')">Editar</button>
          <button type="button" class="perigo"
            onclick="excluirVenda('${escapar(v.id)}')">Excluir</button>
        </div>
      </td>`;

    lista.appendChild(tr);
  });
}

async function marcarVendaComoPaga(id) {
  const venda = dados.vendas.find(v => v.id === id);
  if (!venda || !vendaPendente(venda)) return;
  if (!confirm('Marcar esta venda como paga (recebida)?\n\n' + (venda.descricao || 'Venda') + ' — ' + dinheiro(venda.valor))) return;
  venda.quitado = true;
  venda.status = 'recebido';
  await salvarDados();
  atualizarTudo();
}

$('filtroHistorico').addEventListener('change', atualizarVendas);

if ($('filtroMesHistorico')) {
  $('filtroMesHistorico').addEventListener('change', atualizarVendas);
}
if ($('filtroStatusHistorico')) {
  $('filtroStatusHistorico').addEventListener('change', atualizarVendas);
}
if ($('pesquisaHistorico')) {
  $('pesquisaHistorico').addEventListener('input', atualizarVendas);
}

function editarVenda(id) {
  const v = dados.vendas.find(item => item.id === id);
  if (!v) return;

  $('vendaId').value = v.id;
  $('vendaLoja').value = v.loja;

  atualizarSeletores();

  $('vendaData').value = v.data || '';
  $('vendaCliente').value = obterClienteIdRelacionado(v) || '';
  $('vendaProduto').value = v.produtoId || '';
  $('vendaDescricao').value = v.descricao || '';
  const qtdEdicao = Math.max(1, Number(v.quantidade || 1) || 1);
  $('vendaQuantidade').value = qtdEdicao;
  $('vendaCusto').value = Math.round(numero(v.custo) / qtdEdicao * 100) / 100;
  $('vendaValor').value = Math.round(numero(v.valor) / qtdEdicao * 100) / 100;
  $('vendaPagamento').value = v.pagamento || 'Dinheiro';
  $('vendaTaxa').value = v.taxaPercentual || 0;
  $('vendaParcelas').value = String(v.parcelas || 1);
  $('vendaStatus').value = v.status || 'recebido';
  $('vendaObservacao').value = v.observacao || '';

  $('botaoVenda').textContent = 'Salvar alterações';

  if (v.pagamento === 'Fiado') {
    $('vendaStatus').value = 'pendente';
  }

  atualizarCamposTaxaVenda();

  abrirSecao('vendas', document.querySelectorAll('nav button')[3]);

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function excluirVenda(id) {
  const venda = dados.vendas.find(v => v.id === id);
  if (!venda) return;
  // v24: pagamentos vinculados (por vendaId ou pela alocação) nunca
  // ficam órfãos. Ou saem junto com a venda, ou a exclusão é cancelada.
  const resumoPorCliente = obterClienteIdRelacionado(venda)
    ? calcularAlocacoes(obterClienteIdRelacionado(venda))
    : null;
  const idsAlocados = new Set(resumoPorCliente ? resumoPorCliente.alocacoes.filter(a => String(a.vendaId) === String(id)).map(a => a.pagamentoId) : []);
  const pagamentosVinculados = dados.pagamentos.filter(p =>
    String(p.vendaId || '') === String(id) || idsAlocados.has(String(p.id))
  );
  if (pagamentosVinculados.length) {
    const confirmar = confirm(
      'Excluir esta venda?\n\n' +
      (venda.descricao || 'Venda') + ' — ' + dinheiro(venda.valor) + '\n\n' +
      'Ela tem ' + pagamentosVinculados.length + ' pagamento(s) vinculado(s).\n' +
      'OK: excluir a venda E os pagamentos vinculados.\n' +
      'Cancelar: não excluir nada (os pagamentos não ficam órfãos).'
    );
    if (!confirmar) return;
    const ids = new Set(pagamentosVinculados.map(p => String(p.id)));
    dados.pagamentos = dados.pagamentos.filter(p => !ids.has(String(p.id)));
  } else if (!confirm('Deseja excluir esta venda?')) {
    return;
  }

  dados.vendas = dados.vendas.filter(v => v.id !== id);

  await salvarDados();
  atualizarTudo();
}

/* =========================================
   RANKING ANUAL DE CLIENTES
========================================= */

function prepararAnosRanking() {
  if (!$('anoRanking')) return;

  const seletor = $('anoRanking');
  const anoAtual = new Date().getFullYear();

  const anosExistentes = new Set([
    anoAtual,
    ...dados.vendas
      .filter(v => v.data)
      .map(v => Number(v.data.slice(0, 4)))
  ]);

  const selecionado = seletor.value || String(anoAtual);

  seletor.innerHTML = '';

  [...anosExistentes]
    .filter(ano => Number.isFinite(ano))
    .sort((a, b) => b - a)
    .forEach(ano => {
      const option = document.createElement('option');
      option.value = String(ano);
      option.textContent = String(ano);
      seletor.appendChild(option);
    });

  seletor.value = anosExistentes.has(Number(selecionado))
    ? selecionado
    : String(anoAtual);
}

function atualizarRanking() {
  if (!$('listaRanking')) return;

  prepararAnosRanking();

  const ano = $('anoRanking').value;
  const loja = $('lojaRanking').value;

  const totais = new Map();

  dados.vendas
    .filter(v => obterClienteIdRelacionado(v))
    .filter(v => (v.data || '').startsWith(ano))
    .filter(v => loja === 'todas' || v.loja === loja)
    .forEach(v => {
      const clienteId = obterClienteIdRelacionado(v);
      const atual = totais.get(clienteId) || 0;
      totais.set(clienteId, atual + numero(v.valor));
    });

  const ranking = [...totais.entries()]
    .map(([clienteId, total]) => {
      const cliente = dados.clientes.find(c => c.id === clienteId);

      return {
        clienteId,
        nome: cliente ? cliente.nome : 'Cliente excluído',
        total
      };
    })
    .sort((a, b) => b.total - a.total);

  const lista = $('listaRanking');
  lista.innerHTML = '';

  if (!ranking.length) {
    lista.innerHTML =
      '<tr><td colspan="3" class="vazio">Nenhuma compra encontrada neste período.</td></tr>';
    return;
  }

  ranking.forEach((item, indice) => {
    const tr = document.createElement('tr');

    tr.innerHTML = `
      <td>${indice + 1}º</td>
      <td>${escapar(item.nome)}</td>
      <td><strong>${dinheiro(item.total)}</strong></td>`;

    lista.appendChild(tr);
  });
}

$('anoRanking').addEventListener('change', atualizarRanking);
$('lojaRanking').addEventListener('change', atualizarRanking);

/* =========================================
   PAINÉIS FINANCEIROS
========================================= */

function criarResumoLoja(loja) {
  const vendas = dados.vendas.filter(v => v.loja === loja);

  // v24: somas em centavos inteiros (o resto do app já usa centavos na
  // alocação de dívidas). Faturamento/custos somam todas as parcelas
  // (= total da venda); taxas só de vendas não pendentes, como antes.
  const faturamentoCent = vendas.reduce((t, v) => t + centavos(v.valor), 0);
  const custosCent = vendas.reduce((t, v) => t + centavos(v.custo), 0);

  let taxasCent = 0;
  let recebidoCent = 0;
  let aReceberCent = 0;

  vendas.forEach(v => {
    if (!vendaPendente(v)) {
      taxasCent += centavos(v.taxaValor);
      recebidoCent += centavos(v.valor) - centavos(v.taxaValor);
    } else {
      aReceberCent += centavos(v.valor);
    }
  });

  const clientesComMovimento = new Set([
    ...vendas.map(v => obterClienteIdRelacionado(v)).filter(Boolean),
    ...dados.pagamentos.map(p => obterClienteIdRelacionado(p)).filter(Boolean)
  ]);

  clientesComMovimento.forEach(clienteId => {
    const calculo = calcularAlocacoes(clienteId);

    calculo.alocacoes.forEach(a => {
      if (a.loja !== loja) return;

      aReceberCent -= centavos(a.valor);
      recebidoCent += centavos(a.liquido);
      taxasCent += centavos(a.taxa);
    });
  });

  aReceberCent = Math.max(0, aReceberCent);

  const lucroCent = faturamentoCent - custosCent - taxasCent;

  const clientes = new Set(
    vendas.map(v => obterClienteIdRelacionado(v)).filter(Boolean)
  );

  return {
    faturamento: reaisDeCentavos(faturamentoCent),
    custos: reaisDeCentavos(custosCent),
    taxas: reaisDeCentavos(taxasCent),
    lucro: reaisDeCentavos(lucroCent),
    recebido: reaisDeCentavos(recebidoCent),
    aReceber: reaisDeCentavos(aReceberCent),
    quantidadeVendas: vendas.length,
    quantidadeClientes: clientes.size
  };
}

function preencherPainel(prefixo, resumo) {
  $(prefixo + 'Faturamento').textContent = dinheiro(resumo.faturamento);
  $(prefixo + 'Custos').textContent = dinheiro(resumo.custos);
  $(prefixo + 'Taxas').textContent = dinheiro(resumo.taxas);
  $(prefixo + 'Lucro').textContent = dinheiro(resumo.lucro);
  $(prefixo + 'Recebido').textContent = dinheiro(resumo.recebido);
  $(prefixo + 'AReceber').textContent = dinheiro(resumo.aReceber);
  $(prefixo + 'Vendas').textContent = resumo.quantidadeVendas;
  $(prefixo + 'Clientes').textContent = resumo.quantidadeClientes;
}

function atualizarPainel() {
  const roupas = criarResumoLoja('roupas');
  const joias = criarResumoLoja('joias');

  preencherPainel('roupas', roupas);
  preencherPainel('joias', joias);

  const total = {
    faturamento: roupas.faturamento + joias.faturamento,
    custos: roupas.custos + joias.custos,
    taxas: roupas.taxas + joias.taxas,
    lucro: roupas.lucro + joias.lucro,
    recebido: roupas.recebido + joias.recebido,
    aReceber: roupas.aReceber + joias.aReceber,
    quantidadeVendas: roupas.quantidadeVendas + joias.quantidadeVendas,
    // v24: mesma definição dos painéis por loja — clientes com pelo
    // menos uma venda (antes era todos os cadastrados, e Roupas +
    // Joias não batiam com o Total).
    quantidadeClientes: new Set([
      ...dados.vendas.map(v => obterClienteIdRelacionado(v)).filter(Boolean)
    ]).size
  };

  $('totalFaturamento').textContent = dinheiro(total.faturamento);
  $('totalCustos').textContent = dinheiro(total.custos);
  $('totalTaxas').textContent = dinheiro(total.taxas);
  $('totalLucro').textContent = dinheiro(total.lucro);
  $('totalRecebido').textContent = dinheiro(total.recebido);
  $('totalAReceber').textContent = dinheiro(total.aReceber);
  $('quantidadeVendas').textContent = total.quantidadeVendas;
  $('quantidadeClientes').textContent = total.quantidadeClientes;
}


/* =========================================
   v37 — PAINEL COM BOTÕES, PESQUISA POR
   MÊS E PDF DO MÊS
   A aba Painel mostra só quatro botões
   (Roupas, Joias, Consolidado e Ranking);
   tocar abre o conteúdo, tocar de novo
   fecha. A pesquisa por mês soma as
   parcelas que vencem naquele mês (mesma
   regra do resumo do Histórico): valor
   vendido, custo, taxa só de venda não
   pendente e lucro real = vendido - custo
   - taxas. O PDF usa a impressão do
   aparelho (Salvar em PDF) e leva só o
   crédito curto no fim. Nada aqui grava
   dados: é só leitura do que já existe.
========================================= */

function alternarPainel(chave, forcarAbrir) {
  const conteudo = $('conteudoPainel-' + chave);
  const botao = $('botaoPainel-' + chave);
  if (!conteudo || !botao) return;
  const abrir = forcarAbrir === true ? true : !conteudo.classList.contains('aberto');
  ['roupas', 'joias', 'consolidado', 'ranking'].forEach(outra => {
    const c = $('conteudoPainel-' + outra);
    const b = $('botaoPainel-' + outra);
    if (c) c.classList.toggle('aberto', outra === chave && abrir);
    if (b) {
      b.classList.toggle('ativo', outra === chave && abrir);
      b.setAttribute('aria-expanded', outra === chave && abrir ? 'true' : 'false');
    }
  });
  if (abrir && chave !== 'ranking') pesquisarMesPainel(chave);
}

function irParaPainel(chave) {
  abrirSecao('geral', document.querySelectorAll('nav button')[1]);
  alternarPainel(chave, true);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function tituloEscopoMes(escopo) {
  if (escopo === 'roupas') return 'Loja de Roupas';
  if (escopo === 'joias') return 'Loja de Joias';
  return 'Painel consolidado — as duas lojas';
}

function nomeMesAno(mes) {
  const nomes = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
  const partes = String(mes || '').split('-');
  if (partes.length !== 2) return mes || '';
  return (nomes[Number(partes[1]) - 1] || partes[1]) + ' de ' + partes[0];
}

function resumoMesEscopo(escopo, mes) {
  const lojas = escopo === 'consolidado' ? ['roupas', 'joias'] : [escopo];
  const porLoja = {};
  const lancamentos = [];
  lojas.forEach(loja => {
    let vendidoCent = 0, custoCent = 0, taxaCent = 0;
    dados.vendas
      .filter(v => v.loja === loja)
      .forEach(v => {
        const parc = parcelasNoMes(v, mes);
        if (!parc.quantidade) return;
        const taxa = vendaPendente(v) ? 0 : parc.taxaCent;
        vendidoCent += parc.valorCent;
        custoCent += parc.custoCent;
        taxaCent += taxa;
        const cliente = dados.clientes.find(c => String(c.id) === obterClienteIdRelacionado(v));
        lancamentos.push({
          data: v.data || '',
          loja,
          cliente: cliente ? cliente.nome : '',
          descricao: v.descricao || 'Venda sem descrição',
          parcelas: parc.quantidade,
          vendidoCent: parc.valorCent,
          lucroCent: parc.valorCent - parc.custoCent - taxa
        });
      });
    porLoja[loja] = {
      vendidoCent, custoCent, taxaCent,
      lucroCent: vendidoCent - custoCent - taxaCent
    };
  });
  lancamentos.sort((a, b) => (a.data || '').localeCompare(b.data || ''));
  const total = { vendidoCent: 0, custoCent: 0, taxaCent: 0, lucroCent: 0 };
  Object.values(porLoja).forEach(r => {
    total.vendidoCent += r.vendidoCent;
    total.custoCent += r.custoCent;
    total.taxaCent += r.taxaCent;
    total.lucroCent += r.lucroCent;
  });
  return { porLoja, total, lancamentos };
}

function mesSelecionadoPainel(escopo) {
  const campo = $('mesPesquisa-' + escopo);
  if (campo && !campo.value) campo.value = dataHoje().slice(0, 7);
  return campo ? campo.value : dataHoje().slice(0, 7);
}

function pesquisarMesPainel(escopo) {
  const destino = $('resultadoMes-' + escopo);
  if (!destino) return;
  const mes = mesSelecionadoPainel(escopo);
  const r = resumoMesEscopo(escopo, mes);
  const linhas = r.lancamentos.map(l => `
    <tr>
      <td>${escapar(formatarData(l.data))}</td>
      ${escopo === 'consolidado' ? `<td>${escapar(nomeLoja(l.loja))}</td>` : ''}
      <td>${escapar(l.descricao)}${l.cliente ? '<br><small>' + escapar(l.cliente) + '</small>' : ''}</td>
      <td>${dinheiro(reaisDeCentavos(l.vendidoCent))}</td>
      <td>${dinheiro(reaisDeCentavos(l.lucroCent))}</td>
    </tr>`).join('');
  const separado = escopo === 'consolidado' ? `
    <div class="linha"><span>Roupas — vendido / lucro real</span><strong>${dinheiro(reaisDeCentavos(r.porLoja.roupas.vendidoCent))} / ${dinheiro(reaisDeCentavos(r.porLoja.roupas.lucroCent))}</strong></div>
    <div class="linha"><span>Joias — vendido / lucro real</span><strong>${dinheiro(reaisDeCentavos(r.porLoja.joias.vendidoCent))} / ${dinheiro(reaisDeCentavos(r.porLoja.joias.lucroCent))}</strong></div>` : '';
  destino.innerHTML = `
    <div class="resultado">
      <div class="linha"><strong>Valor vendido em ${escapar(nomeMesAno(mes))}</strong><strong>${dinheiro(reaisDeCentavos(r.total.vendidoCent))}</strong></div>
      <div class="linha"><strong>Lucro real do mês</strong><strong>${dinheiro(reaisDeCentavos(r.total.lucroCent))}</strong></div>
      ${separado}
      <div class="linha"><span>Lançamentos no mês</span><strong>${r.lancamentos.length}</strong></div>
    </div>
    <div class="listas"><table>
      <thead><tr><th>Data</th>${escopo === 'consolidado' ? '<th>Loja</th>' : ''}<th>Lançamento</th><th>Vendido</th><th>Lucro real</th></tr></thead>
      <tbody>${linhas || `<tr><td colspan="${escopo === 'consolidado' ? 5 : 4}" class="vazio">Nenhum lançamento neste mês.</td></tr>`}</tbody>
    </table></div>`;
}

function exportarPdfMes(escopo) {
  const mes = mesSelecionadoPainel(escopo);
  pesquisarMesPainel(escopo);
  const r = resumoMesEscopo(escopo, mes);
  const area = $('areaPdfMes');
  if (!area) return;
  const linhas = r.lancamentos.map(l => `
    <tr>
      <td>${escapar(formatarData(l.data))}</td>
      ${escopo === 'consolidado' ? `<td>${escapar(nomeLoja(l.loja))}</td>` : ''}
      <td>${escapar(l.descricao)}${l.cliente ? '<br><small>' + escapar(l.cliente) + '</small>' : ''}</td>
      <td>${dinheiro(reaisDeCentavos(l.vendidoCent))}</td>
      <td>${dinheiro(reaisDeCentavos(l.lucroCent))}</td>
    </tr>`).join('');
  const separado = escopo === 'consolidado' ? `
    <h2>Separado por loja</h2>
    <table><thead><tr><th>Loja</th><th>Valor vendido</th><th>Lucro real</th></tr></thead>
    <tbody>
      <tr><td>Loja de Roupas</td><td>${dinheiro(reaisDeCentavos(r.porLoja.roupas.vendidoCent))}</td><td>${dinheiro(reaisDeCentavos(r.porLoja.roupas.lucroCent))}</td></tr>
      <tr><td>Loja de Joias</td><td>${dinheiro(reaisDeCentavos(r.porLoja.joias.vendidoCent))}</td><td>${dinheiro(reaisDeCentavos(r.porLoja.joias.lucroCent))}</td></tr>
    </tbody></table>` : '';
  area.innerHTML = `
    <h1>DS Fashion — ${escapar(tituloEscopoMes(escopo))}</h1>
    <p>Resumo de ${escapar(nomeMesAno(mes))}</p>
    <h2>Totais do mês</h2>
    <table><tbody>
      <tr><td><strong>Valor vendido no mês</strong></td><td><strong>${dinheiro(reaisDeCentavos(r.total.vendidoCent))}</strong></td></tr>
      <tr><td><strong>Lucro real do mês</strong></td><td><strong>${dinheiro(reaisDeCentavos(r.total.lucroCent))}</strong></td></tr>
      <tr><td>Lançamentos no mês</td><td>${r.lancamentos.length}</td></tr>
    </tbody></table>
    ${separado}
    <h2>Lançamentos do mês</h2>
    <table>
      <thead><tr><th>Data</th>${escopo === 'consolidado' ? '<th>Loja</th>' : ''}<th>Lançamento</th><th>Vendido</th><th>Lucro real</th></tr></thead>
      <tbody>${linhas || `<tr><td colspan="${escopo === 'consolidado' ? 5 : 4}">Nenhum lançamento neste mês.</td></tr>`}</tbody>
    </table>
    <p class="credito-pdf">Desenvolvido e mantido por Wandré Verdelho dos Santos</p>`;
  document.body.classList.add('imprimindo-pdf');
  const limpar = () => document.body.classList.remove('imprimindo-pdf');
  window.addEventListener('afterprint', limpar, { once: true });
  setTimeout(() => { window.print(); setTimeout(limpar, 1000); }, 50);
}

/* =========================================
   INICIALIZAÇÃO
========================================= */

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && aplicativoAberto) {
    // Apenas garante a cópia local; não cria uma alteração de nuvem fictícia.
    salvarLocalSemNuvem().catch(console.error);
  }
});

window.addEventListener('pagehide', () => {
  if (aplicativoAberto) {
    // A sincronização é feita após cada operação real, não no fechamento da página.
    salvarLocalSemNuvem().catch(console.error);
  }
});

document.addEventListener('DOMContentLoaded', async () => {
  $('botaoEntrarNuvem').addEventListener('click', entrarNuvem);
  $('botaoCriarContaNuvem').addEventListener('click', criarContaNuvem);
  $('botaoEsqueciSenha').addEventListener('click', esqueciMinhaSenha);
  $('botaoSairNuvem').addEventListener('click', sairNuvem);
  if ($('formNomeUsuario')) $('formNomeUsuario').addEventListener('submit', salvarNomeUsuario);
  if ($('botaoMigrar')) $('botaoMigrar').addEventListener('click', executarMigracao);
  if ($('botaoContinuarConectado')) {
    $('botaoContinuarConectado').addEventListener('click', () => aposLoginNuvem());
  }
  if ($('senhaNuvem')) {
    $('senhaNuvem').addEventListener('keydown', evento => {
      if (evento.key === 'Enter') entrarNuvem();
    });
  }
  if ($('senhaAntiga')) {
    $('senhaAntiga').addEventListener('keydown', evento => {
      if (evento.key === 'Enter') executarMigracao();
    });
  }

  iniciarSupabase();
  atualizarTelaAcesso();

  try {
    const ultimoEmail = localStorage.getItem('ds-fashion-last-email');
    if (ultimoEmail && $('emailNuvem') && !$('emailNuvem').value) {
      $('emailNuvem').value = ultimoEmail;
    }
  } catch (e) {}

  // Sessão já conectada: entra direto (ou pede a migração única).
  if (supabaseClient) {
    try {
      const { data } = await supabaseClient.auth.getSession();
      if (data.session) await aposLoginNuvem();
    } catch (erro) {
      console.error('Falha ao verificar sessão:', erro);
      mostrarStatusNuvem('Entre com seu e-mail e sua senha para acessar o aplicativo.');
    }
  }
});

/* Exportação só para teste automatizado (Node); no navegador não faz nada. */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    criarRegistroSimples,
    lerRegistroSimples,
    registroEhSimples,
    registroEhCriptografado,
    metaEhSimples,
    metaEhCriptografada,
    normalizarObjetoDados,
    descriptografarRegistroAntigo,
    derivarChave,
    limparNomeUsuario,
    nomeDoPerfilSupabase,
    chaveNomeUsuario,
    META_SIMPLES
  };
}
