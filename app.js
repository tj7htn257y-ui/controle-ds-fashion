<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#24152f">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="DS Fashion">
<title>Controle DS Fashion</title>
<link rel="manifest" href="./manifest.json">

<style>
*{box-sizing:border-box}
body{margin:0;font-family:Arial,sans-serif;background:#f6f3f7;color:#29212e}
header{background:#24152f;color:white;padding:22px 15px;text-align:center}
header h1{margin:0 0 6px;font-size:25px}
header p{margin:0;color:#e3d5eb}
main{max-width:1050px;margin:auto;padding:14px}
.card{background:white;padding:17px;border-radius:14px;margin-bottom:14px;box-shadow:0 2px 9px #0000000c}
h2{color:#492d59;margin-top:0;font-size:21px}
h3{color:#492d59}
label{display:block;font-size:14px;font-weight:bold;margin-top:9px}
input,select,textarea{width:100%;padding:12px;border:1px solid #d9cedf;border-radius:9px;font-size:16px;margin:6px 0 10px;background:white;color:#29212e}
button{border:0;border-radius:9px;padding:12px 15px;background:#492d59;color:white;font-weight:bold;font-size:14px;cursor:pointer}
button.secundario{background:#e9e0ed;color:#392344}
button.perigo{background:#a83245}
button:disabled{opacity:.5}
.acesso{max-width:420px;margin:35px auto}
.acesso button{width:100%}
.oculto{display:none!important}
nav{display:flex;overflow-x:auto;gap:7px;padding:8px 0 15px}
nav button{white-space:nowrap;background:#e9e0ed;color:#392344}
nav button.ativo{background:#492d59;color:white}
.secao{display:none}
.secao.ativa{display:block}
.grid,.filtros{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.metricas{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.metrica{background:#f7f3f9;border-radius:11px;padding:13px}
.metrica small{display:block;color:#716779;margin-bottom:7px}
.metrica strong{font-size:19px;color:#392344;overflow-wrap:anywhere}
.lucro strong{color:#16834b}
.listas{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:13px;min-width:560px}
th,td{text-align:left;padding:10px 7px;border-bottom:1px solid #eee6f1}
th{color:#492d59;background:#faf8fb}
.acoes{display:flex;gap:6px;flex-wrap:wrap}
.acoes button{padding:8px 10px;font-size:12px}
.aviso{font-size:12px;color:#716779;line-height:1.5}
#mensagem{font-size:14px;color:#a83245;margin:10px 0}
.resultado{background:#f4eef7;border-radius:10px;padding:12px;margin:10px 0}
.linha{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid #eee}
.vazio{padding:15px;text-align:center;color:#716779}
.seletor-loja{display:flex;gap:8px;flex-wrap:wrap}
.painel-loja{border:1px solid #e7dfea;border-radius:12px;padding:14px;margin:14px 0}
.painel-loja h3{margin-top:0}
.detalhe-cliente{background:#faf8fb;border:1px solid #e7dfea;border-radius:12px;padding:14px;margin-top:16px}
.painel-nuvem{border:1px solid #e7dfea;border-radius:12px;padding:14px;margin-top:18px}
.painel-nuvem h3{margin-top:0}
#statusNuvem{font-size:13px;line-height:1.5;margin:10px 0;color:#716779}
#painelComprasCliente{background:white;border-radius:10px;padding:12px;margin:14px 0}
#painelComprasCliente h3{margin-top:0}
#painelBackup{margin:12px;padding:14px;border-radius:12px;background:#f1edf5;color:#24152f}
@media(min-width:650px){
 .grid{grid-template-columns:repeat(3,minmax(0,1fr))}
 .metricas{grid-template-columns:repeat(4,minmax(0,1fr))}
}
@media(max-width:520px){
 .filtros{grid-template-columns:1fr}
}
</style>
</head>

<body>
<header>
<h1>Controle DS Fashion</h1>
<p>Gestão inteligente das suas lojas</p>
</header>

<main>
<section id="telaAcesso" class="card acesso">
<h2 id="tituloAcesso">Bem-vindo!</h2>
<p id="descricaoAcesso">Prepare seu acesso pessoal.</p>

<label for="senha">Sua senha do aplicativo</label>
<input id="senha" type="password" autocomplete="current-password" placeholder="Digite sua senha">

<div id="campoConfirmacao" class="oculto">
<label for="confirmacao">Confirme sua senha</label>
<input id="confirmacao" type="password" autocomplete="new-password" placeholder="Digite novamente">
</div>

<button id="botaoAcesso" type="button">Continuar</button>
<p id="mensagem"></p>

<div class="painel-nuvem">
<h3>☁️ Conta e sincronização</h3>
<p class="aviso">Entre ou crie sua conta para permitir que os dados criptografados sejam sincronizados com o Supabase e acessados em outros aparelhos.</p>

<label for="emailNuvem">E-mail da conta</label>
<input id="emailNuvem" type="email" autocomplete="username" value="seriodanuzza@gmail.com" placeholder="Seu e-mail">

<label for="senhaNuvem">Senha da conta Supabase</label>
<input id="senhaNuvem" type="password" autocomplete="current-password" placeholder="Crie ou digite sua senha da nuvem">

<button id="botaoCriarContaNuvem" type="button">Criar conta na nuvem</button>
<button id="botaoEntrarNuvem" type="button" style="margin-top:8px">Entrar na nuvem</button>
<button id="botaoSairNuvem" type="button" class="secundario oculto" style="margin-top:8px">Sair da conta da nuvem</button>
<p id="statusNuvem">Aguardando conexão com a nuvem.</p>
</div>

<p class="aviso">A senha do aplicativo protege seus dados por criptografia local. A senha da conta Supabase é usada somente para autenticar sua conta na nuvem. São senhas diferentes.</p>
</section>

<div id="aplicativo" class="oculto">
<nav>
<button class="ativo" onclick="abrirSecao('geral',this)">Painel geral</button>
<button onclick="abrirSecao('clientes',this)">Clientes</button>
<button onclick="abrirSecao('produtos',this)">Produtos</button>
<button onclick="abrirSecao('vendas',this)">Lançar vendas</button>
<button onclick="abrirSecao('historico',this)">Histórico</button>
</nav>

<section id="geral" class="card secao ativa">
<h2>Painéis gerais</h2>
<p class="aviso">Acompanhe cada loja separadamente e também o resultado consolidado.</p>

<div class="painel-loja">
<h3>Ranking anual de clientes</h3>
<div class="filtros">
<div>
<label for="anoRanking">Ano</label>
<select id="anoRanking"></select>
</div>
<div>
<label for="lojaRanking">Loja</label>
<select id="lojaRanking">
<option value="todas">Consolidado — duas lojas</option>
<option value="roupas">Loja de Roupas</option>
<option value="joias">Loja de Joias</option>
</select>
</div>
</div>
<div class="listas">
<table>
<thead><tr><th>Posição</th><th>Cliente</th><th>Total comprado</th></tr></thead>
<tbody id="listaRanking"><tr><td colspan="3" class="vazio">O ranking será exibido aqui.</td></tr></tbody>
</table>
</div>
</div>

<div class="painel-loja">
<h3>Loja de Roupas</h3>
<div class="metricas">
<div class="metrica"><small>Faturamento</small><strong id="roupasFaturamento">R$ 0,00</strong></div>
<div class="metrica"><small>Custo dos produtos</small><strong id="roupasCustos">R$ 0,00</strong></div>
<div class="metrica"><small>Taxas de cartão</small><strong id="roupasTaxas">R$ 0,00</strong></div>
<div class="metrica lucro"><small>Lucro real</small><strong id="roupasLucro">R$ 0,00</strong></div>
<div class="metrica"><small>Já recebido</small><strong id="roupasRecebido">R$ 0,00</strong></div>
<div class="metrica"><small>A receber</small><strong id="roupasAReceber">R$ 0,00</strong></div>
<div class="metrica"><small>Total de vendas</small><strong id="roupasVendas">0</strong></div>
<div class="metrica"><small>Clientes cadastrados</small><strong id="roupasClientes">0</strong></div>
</div>
</div>

<div class="painel-loja">
<h3>Loja de Joias</h3>
<div class="metricas">
<div class="metrica"><small>Faturamento</small><strong id="joiasFaturamento">R$ 0,00</strong></div>
<div class="metrica"><small>Custo dos produtos</small><strong id="joiasCustos">R$ 0,00</strong></div>
<div class="metrica"><small>Taxas de cartão</small><strong id="joiasTaxas">R$ 0,00</strong></div>
<div class="metrica lucro"><small>Lucro real</small><strong id="joiasLucro">R$ 0,00</strong></div>
<div class="metrica"><small>Já recebido</small><strong id="joiasRecebido">R$ 0,00</strong></div>
<div class="metrica"><small>A receber</small><strong id="joiasAReceber">R$ 0,00</strong></div>
<div class="metrica"><small>Total de vendas</small><strong id="joiasVendas">0</strong></div>
<div class="metrica"><small>Clientes cadastrados</small><strong id="joiasClientes">0</strong></div>
</div>
</div>

<div class="painel-loja">
<h3>Painel consolidado — as duas lojas</h3>
<div class="metricas">
<div class="metrica"><small>Faturamento</small><strong id="totalFaturamento">R$ 0,00</strong></div>
<div class="metrica"><small>Custo dos produtos</small><strong id="totalCustos">R$ 0,00</strong></div>
<div class="metrica"><small>Taxas de cartão</small><strong id="totalTaxas">R$ 0,00</strong></div>
<div class="metrica lucro"><small>Lucro real</small><strong id="totalLucro">R$ 0,00</strong></div>
<div class="metrica"><small>Já recebido</small><strong id="totalRecebido">R$ 0,00</strong></div>
<div class="metrica"><small>A receber</small><strong id="totalAReceber">R$ 0,00</strong></div>
<div class="metrica"><small>Total de vendas</small><strong id="quantidadeVendas">0</strong></div>
<div class="metrica"><small>Clientes cadastrados</small><strong id="quantidadeClientes">0</strong></div>
</div>
</div>

<p class="aviso">O lucro real considera o preço de venda menos o custo do produto e as taxas de cartão. Pagamentos de dívidas serão registrados sem duplicar o faturamento das vendas.</p>
</section>

<section id="clientes" class="card secao">
<h2>Cadastro de clientes</h2>
<form id="formCliente">
<input type="hidden" id="clienteId">
<label for="clienteNome">Nome do cliente</label>
<input id="clienteNome" required placeholder="Nome completo">
<label for="clienteTelefone">Telefone</label>
<input id="clienteTelefone" placeholder="Telefone ou WhatsApp">
<label for="clienteObservacao">Observações</label>
<textarea id="clienteObservacao" rows="2" placeholder="Informações adicionais"></textarea>
<button type="submit" id="botaoCliente">Cadastrar cliente</button>
<button type="button" class="secundario" onclick="limparCliente()">Limpar</button>
</form>

<label for="pesquisaCliente">Pesquisar cliente</label>
<input id="pesquisaCliente" placeholder="Digite o nome ou telefone">

<div class="listas">
<table>
<thead><tr><th>Cliente</th><th>Telefone</th><th>Ações</th></tr></thead>
<tbody id="listaClientes"></tbody>
</table>
</div>

<div id="detalheCliente" class="detalhe-cliente oculto">
<h3 id="tituloDetalheCliente">Dívidas e pagamentos do cliente</h3>
<div class="resultado">
<div class="linha"><strong>Total de dívidas</strong><strong id="clienteTotalDivida">R$ 0,00</strong></div>
<div class="linha"><strong>Total já pago</strong><strong id="clienteTotalPago">R$ 0,00</strong></div>
<div class="linha"><strong>Saldo devedor</strong><strong id="clienteSaldoDevedor">R$ 0,00</strong></div>
</div>

<h3>Registrar pagamento</h3>
<form id="formPagamento">
<input type="hidden" id="pagamentoId">
<label for="pagamentoData">Data do pagamento</label>
<input id="pagamentoData" type="date" required>
<label for="pagamentoValor">Valor pago (R$)</label>
<input id="pagamentoValor" type="number" min="0.01" step="0.01" required placeholder="0,00">
<label for="pagamentoMetodo">Forma de pagamento</label>
<select id="pagamentoMetodo" required>
<option value="Dinheiro">Dinheiro</option>
<option value="Pix">Pix</option>
<option value="Débito">Cartão de débito</option>
<option value="Crédito à vista">Crédito à vista</option>
<option value="Crédito parcelado">Crédito parcelado</option>
</select>

<div id="camposTaxaPagamento" class="oculto">
<label for="pagamentoTaxa">Taxa da maquininha (%)</label>
<input id="pagamentoTaxa" type="number" min="0" max="100" step="0.01" value="0">
<div class="resultado">
<div class="linha"><span>Taxa descontada</span><strong id="pagamentoTaxaValor">R$ 0,00</strong></div>
<div class="linha"><span>Valor líquido recebido</span><strong id="pagamentoLiquido">R$ 0,00</strong></div>
</div>
</div>

<label for="pagamentoObservacao">Observações</label>
<textarea id="pagamentoObservacao" rows="2" placeholder="Observações opcionais"></textarea>
<button type="submit" id="botaoPagamento">Registrar pagamento</button>
<button type="button" class="secundario" onclick="limparPagamento()">Limpar</button>
</form>

<h3>Histórico de pagamentos</h3>
<div class="listas">
<table>
<thead><tr><th>Data</th><th>Valor</th><th>Forma</th><th>Taxa</th><th>Líquido</th><th>Ações</th></tr></thead>
<tbody id="listaPagamentos"></tbody>
</table>
</div>

<button type="button" class="secundario" onclick="fecharDetalheCliente()">Fechar detalhes</button>
</div>
</section>

<section id="produtos" class="card secao">
<h2>Cadastro de produtos</h2>
<form id="formProduto">
<input type="hidden" id="produtoId">

<label for="produtoLoja">Loja</label>
<select id="produtoLoja" required>
<option value="roupas">Loja de Roupas</option>
<option value="joias">Loja de Joias</option>
</select>

<label for="produtoNome">Nome do produto</label>
<input id="produtoNome" required placeholder="Descrição do produto">

<div class="grid">
<div>
<label for="produtoCusto">Custo do produto (R$)</label>
<input id="produtoCusto" type="number" min="0" step="0.01" required placeholder="0,00">
</div>
<div>
<label for="produtoVenda">Preço de venda (R$)</label>
<input id="produtoVenda" type="number" min="0" step="0.01" required placeholder="0,00">
</div>
</div>

<div class="resultado">
<div class="linha"><span>Lucro bruto previsto</span><strong id="produtoLucro">R$ 0,00</strong></div>
<div class="linha"><span>Margem sobre a venda</span><strong id="produtoMargem">0,00%</strong></div>
</div>

<button type="submit" id="botaoProduto">Cadastrar produto</button>
<button type="button" class="secundario" onclick="limparProduto()">Limpar</button>
</form>

<div class="listas">
<table>
<thead><tr><th>Loja</th><th>Produto</th><th>Custo</th><th>Venda</th><th>Ações</th></tr></thead>
<tbody id="listaProdutos"></tbody>
</table>
</div>
</section>

<section id="vendas" class="card secao">
<h2>Lançamento de vendas</h2>
<form id="formVenda">
<input type="hidden" id="vendaId">

<label for="vendaLoja">Loja da venda</label>
<select id="vendaLoja" required>
<option value="roupas">Loja de Roupas</option>
<option value="joias">Loja de Joias</option>
</select>

<label for="vendaData">Data da venda</label>
<input id="vendaData" type="date" required>

<label for="vendaCliente">Cliente</label>
<select id="vendaCliente"><option value="">Venda sem cliente cadastrado</option></select>

<button type="button" class="secundario" onclick="alternarCadastroRapido('cadastroRapidoCliente')">+ Cadastrar cliente nesta venda</button>

<div id="cadastroRapidoCliente" class="resultado oculto">
<h3>Novo cliente</h3>
<label for="novoClienteNome">Nome do cliente</label>
<input id="novoClienteNome" placeholder="Nome completo">
<label for="novoClienteTelefone">Telefone</label>
<input id="novoClienteTelefone" placeholder="Telefone ou WhatsApp">
<label for="novoClienteObservacao">Observações</label>
<textarea id="novoClienteObservacao" rows="2" placeholder="Observações adicionais"></textarea>
<button type="button" onclick="salvarClienteRapido()">Salvar e selecionar cliente</button>
<button type="button" class="secundario" onclick="alternarCadastroRapido('cadastroRapidoCliente')">Cancelar</button>
</div>

<label for="vendaProduto">Selecionar produto cadastrado</label>
<select id="vendaProduto"><option value="">Venda sem produto cadastrado</option></select>
<p class="aviso">Ao selecionar um produto, a descrição, o custo e o preço de venda serão preenchidos. Você poderá ajustar os valores nesta venda sem alterar o cadastro.</p>

<label for="vendaDescricao">Descrição do produto</label>
<input id="vendaDescricao" placeholder="Digite o nome ou descrição do produto">

<div class="grid">
<div>
<label for="vendaCusto">Valor de custo (R$)</label>
<input id="vendaCusto" type="number" min="0" step="0.01" required placeholder="0,00">
</div>
<div>
<label for="vendaValor">Valor de venda (R$)</label>
<input id="vendaValor" type="number" min="0" step="0.01" required placeholder="0,00">
</div>
</div>

<div class="resultado">
<div class="linha"><span>Lucro bruto</span><strong id="vendaLucroBruto">R$ 0,00</strong></div>
<div class="linha"><span>Margem sobre a venda</span><strong id="vendaMargem">0,00%</strong></div>
</div>

<label for="vendaPagamento">Forma de pagamento</label>
<select id="vendaPagamento">
<option value="Dinheiro">Dinheiro</option>
<option value="Pix">Pix</option>
<option value="Débito">Cartão de débito</option>
<option value="Crédito à vista">Crédito à vista</option>
<option value="Crédito parcelado">Crédito parcelado</option>
<option value="Fiado">Fiado</option>
</select>

<div class="grid">
<div>
<label for="vendaTaxa">Taxa da maquininha (%)</label>
<input id="vendaTaxa" type="number" min="0" max="100" step="0.01" value="0">
</div>
<div>
<label for="vendaParcelas">Número de parcelas</label>
<select id="vendaParcelas">
<option value="1">1 vez</option><option value="2">2 vezes</option>
<option value="3">3 vezes</option><option value="4">4 vezes</option>
<option value="5">5 vezes</option><option value="6">6 vezes</option>
<option value="7">7 vezes</option><option value="8">8 vezes</option>
<option value="9">9 vezes</option><option value="10">10 vezes</option>
<option value="11">11 vezes</option><option value="12">12 vezes</option>
</select>
</div>
</div>

<label for="vendaStatus">Situação do pagamento</label>
<select id="vendaStatus">
<option value="recebido">Recebido</option>
<option value="pendente">A receber</option>
</select>

<div class="resultado">
<div class="linha"><span>Taxa descontada</span><strong id="vendaTaxaValor">R$ 0,00</strong></div>
<div class="linha"><span>Valor líquido após taxa</span><strong id="vendaLiquido">R$ 0,00</strong></div>
<div class="linha"><span>Lucro real</span><strong id="vendaLucroReal">R$ 0,00</strong></div>
</div>

<label for="vendaObservacao">Observações</label>
<textarea id="vendaObservacao" rows="2" placeholder="Observações sobre a venda"></textarea>

<button type="submit" id="botaoVenda">Registrar venda</button>
<button type="button" class="secundario" onclick="limparVenda()">Limpar</button>
</form>
</section>

<section id="historico" class="card secao">
<h2>Histórico de vendas</h2>

<div class="filtros">
<div>
<label for="filtroHistorico">Filtrar por loja</label>
<select id="filtroHistorico">
<option value="todas">Todas as lojas</option>
<option value="roupas">Loja de Roupas</option>
<option value="joias">Loja de Joias</option>
</select>
</div>
<div>
<label for="filtroMesHistorico">Filtrar por mês</label>
<input id="filtroMesHistorico" type="month">
</div>
</div>

<div class="listas">
<table>
<thead>
<tr><th>Data</th><th>Loja</th><th>Produto</th><th>Venda</th><th>Taxa</th><th>Lucro real</th><th>Situação</th><th>Ações</th></tr>
</thead>
<tbody id="listaVendas"></tbody>
</table>
</div>
</section>

<section class="card">
<button class="secundario" onclick="bloquearAplicativo()">Bloquear aplicativo</button>
<p class="aviso">Os dados serão armazenados neste aparelho e, quando conectado à conta, sincronizados com segurança com a nuvem. Mantenha também seus backups periódicos.</p>
</section>
</div>
</main>

<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
<script src="./app.js?v=9"></script>

<script>
if ('serviceWorker' in navigator) {
 window.addEventListener('load', () => {
  navigator.serviceWorker.register('./sw.js').catch(console.error);
 });
}
</script>
</body>
</html>
