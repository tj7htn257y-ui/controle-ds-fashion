# Controle DS Fashion — v38

Controle de loja virtual (Roupas e Joias): clientes, produtos, vendas,
dívidas, pagamentos, ranking anual e painéis por loja, em PWA instalável
no celular.

## Novidade da v38 — pesquisa por mês e PDF no Histórico

A **Pesquisa por mês** e o **Exportar PDF do mês** saíram da aba
**Painel** e foram para o **Histórico**. O Painel mantém só os
quatro botões — **Loja de Roupas**, **Loja de Joias**, **Painel
Consolidado** e **Ranking de Clientes** — com as informações atuais
de cada um. No Histórico, escolhendo o mês (e mantendo os filtros
de loja, situação e pesquisa de venda), o resumo mostra **valor
vendido, recebido, a receber, lucro real, taxas e quantidade de
vendas** do mês, com a lista dos lançamentos — em venda parcelada
conta a parcela que vence no mês; Recebido + A receber = Valor
vendido. O PDF do mês leva esses totais, os lançamentos e só o
crédito curto "Desenvolvido e mantido por Wandré Verdelho dos
Santos" no fim.

## Novidade da v37 — Painel só com botões, pesquisa por mês e PDF

A aba **Painel** ficou limpa: mostra só quatro botões — **Loja de
Roupas**, **Loja de Joias**, **Painel Consolidado** e **Ranking de
Clientes**. Tocar em um botão abre o conteúdo dele; tocar de novo
fecha. Dentro de cada loja (e no consolidado, somando as duas) há
**Pesquisa por mês**: escolhendo o mês, aparecem o valor vendido e
o lucro real daquele mês e a lista dos lançamentos — em venda
parcelada conta a parcela que vence no mês, mesma regra do resumo
do Histórico. O botão **Exportar PDF do mês** gera o PDF pela
impressão do aparelho (Salvar em PDF), com loja, mês, valor
vendido, lucro real, lançamentos e só o crédito curto
"Desenvolvido e mantido por Wandré Verdelho dos Santos" no fim.

## Novidade da v36 — tela inicial mais limpa

A tela inicial mantém somente o botão **Sair e sincronizar com a
nuvem**. Saíram os botões "Enviar dados deste aparelho para a nuvem"
e "Carregar versão atual da nuvem". Se der erro ou conflito de
sincronização, as mensagens orientam a não sair do aplicativo:
deixar aberto em segundo plano e aguardar até sincronizar, verificar
a internet e se o Supabase está no ar, e não forçar a saída sem
salvar.

## Novidade da v35 — "Bem-vindo, [nome]" no topo

Quando a pessoa está logada, o topo do aplicativo mostra
"Bem-vindo, [nome]" (em todas as telas internas; sem login, nada
aparece). Nenhum nome fica fixo no código:

- se a conta Supabase tiver nome salvo no perfil
  (`user_metadata`/identidade: `full_name`, `name`, `display_name`,
  `nome`, `nome_completo` ou `first_name`), é esse nome que aparece;
- se não tiver, aparece uma única vez um campo simples
  "Como podemos te chamar?"; o nome digitado fica salvo **só neste
  aparelho**, numa chave vinculada ao uid da conta
  (`ds-fashion-nome-usuario:<uid>`), então outra conta no mesmo
  aparelho não vê nem mistura esse nome.

Nada é gravado no Supabase por essa novidade: nenhuma tabela é lida
ou alterada (a tabela do Registro PM, no mesmo projeto, fica
intacta), e dados, login, sincronização, rodapé completo em todas as
páginas e exclusão de conta continuam como na v34 — a exclusão apaga
também o nome salvo neste aparelho, junto com os dados locais.

## Novidade da v34 — rodapé em todas as telas

O rodapé completo "Desenvolvido e mantido por Wandré Verdelho dos
Santos · Dados criptografados · Privacidade · Excluir conta" agora
fica no final de todas as telas do aplicativo: tela de acesso e,
dentro do app, Início, Painel, Clientes, Produtos, Vendas e
Histórico (rodapé único após o card "Sair do aplicativo", que aparece
em todas as telas internas). **Privacidade** e **Excluir conta**
continuam clicáveis, e a exclusão de conta ativa da v33 foi
preservada sem alteração. As páginas `privacidade.html` e
`excluir-conta.html` mantêm o mesmo rodapé completo.

Na impressão do resumo do mês (relatório/PDF), o rodapé sai somente
como "Desenvolvido e mantido por Wandré Verdelho dos Santos", sem
"Dados criptografados", "Privacidade" nem "Excluir conta".

Dados, login e sincronização não mudaram; nenhuma tabela do Supabase
foi tocada (a tabela do Registro PM, no mesmo projeto, fica intacta).

## Novidade da v33 — rodapé, privacidade e excluir conta

No final da primeira página (Início) ficou o rodapé: "Desenvolvido e
mantido por Wandré Verdelho dos Santos · Dados criptografados ·
Privacidade · Excluir conta", com **Privacidade** e **Excluir conta**
clicáveis.

- `privacidade.html` — página de privacidade: quais dados o app guarda,
  onde ficam (aparelho + nuvem Supabase, tabela `ds_fashion_cloud`),
  com quem são compartilhados e como excluir. Texto direto: desde a
  v32 o acesso é só e-mail e senha da conta, sem senha separada do
  aplicativo — quem tiver e-mail e senha vê os dados.
- `excluir-conta.html` — exclusão de conta ativa, com confirmação
  forte: senha da conta (revalidada no servidor) + digitar **EXCLUIR**
  + confirmação final. Apaga o registro da conta na tabela
  `ds_fashion_cloud`, os dados locais deste aparelho e encerra a
  sessão. Senha errada ou falha: nada é apagado. Nenhuma outra tabela
  é tocada (a tabela do Registro PM, no mesmo projeto Supabase, fica
  intacta).
- Apagar também o **login** depende da função
  `delete_my_ds_fashion_account` no Supabase: rode uma vez o arquivo
  `sql-exclusao-conta-ds-fashion.sql` no SQL Editor do projeto do DS
  Fashion (ele também cria a política que permite apagar o próprio
  registro). Sem a função, os dados são apagados e a página avisa que
  o login continua existindo (a conta abre vazia se entrar de novo).
  **Atenção:** a função apaga o login de quem excluir; se a mesma
  conta for usada no Registro PM, confira o aviso no topo do arquivo
  SQL antes de instalar.
- Trava de segurança no `app.js`: depois da exclusão, uma aba do app
  ainda aberta neste aparelho não salva nem reenvia os dados apagados;
  um login posterior começa limpo. Quem não excluir nada não percebe
  mudança: dados, login e sincronização continuam iguais.

Cópias em outros aparelhos e backups exportados não são apagados pela
exclusão — apague-os naqueles lugares e saia da conta nos outros
aparelhos.

## Novidade da v32 — acesso só com e-mail e senha

A senha separada do aplicativo acabou. Agora o acesso é só com
**e-mail e senha da conta** (a mesma da nuvem), com botões Entrar,
Criar conta e **Esqueci minha senha** (link de recuperação por e-mail;
ao abrir o link, o app pede a nova senha). Conta nova começa vazia,
sem criar senha do aplicativo.

### Migração (uma única vez, no aparelho com os dados verdadeiros)

1. Publique a v32 no GitHub Pages (index.html, app.js e sw.js juntos).
2. **Primeiro no telefone dela** (onde estão os dados verdadeiros):
   abra o aplicativo e entre com e-mail e senha da conta.
3. Se os dados ainda estiverem no formato antigo, aparece a
   "Última etapa da atualização": digite a **senha antiga do
   aplicativo uma última vez** e toque em "Concluir migração e entrar".
   Senha errada só mostra erro — nada é apagado, é só tentar de novo.
4. Se perguntar se envia os dados deste aparelho substituindo a versão
   antiga da nuvem, confirme **somente no aparelho com os dados
   verdadeiros**.
5. Depois disso, o acesso é só e-mail e senha, em qualquer aparelho
   com a mesma conta. Nos outros aparelhos, se aparecer conflito,
   carregue a versão atual da nuvem (não envie os dados daquele
   aparelho por cima).

Os dados passam a ficar em formato simples (sem criptografia por senha
do aplicativo), protegidos pelo login da conta e pelas regras da
tabela `ds_fashion_cloud` no Supabase. Quem tiver e-mail e senha da
conta consegue ver os dados — guarde bem essa senha. A tabela e as
colunas são as mesmas: `password_metadata` vira `{plain:true,
versao:31}` e `encrypted_data` guarda o JSON dos dados.

O botão verde "Sair e sincronizar com a nuvem" sincroniza e sai da
conta, voltando para a tela de login. Continuam o botão "Enviar dados
deste aparelho para a nuvem", o novo "Carregar versão atual da nuvem",
os cards Recebido/Ganho real do mês e todas as funções e cálculos.

## Novidade da v30

Tela inicial ganhou "Recebido no mês" e "Ganho real do mês": só a parcela
que vence no mês atual conta (valor, custo e taxa rateados); fiado conta
pelo pagamento recebido no mês, com lucro proporcional. Venda parcelada
não entra inteira num mês só.

## Novidade da v29

Botão "Enviar dados deste aparelho para a nuvem" abaixo do botão verde:
substitui os dados da nuvem pelos deste aparelho, para resolver conflito
de versão. Usar somente no aparelho com os dados verdadeiros.

## Novidade da v28

O botão verde "Sair e sincronizar com a nuvem" foi para logo abaixo do
banner roxo "DS Fashion", na tela inicial.

## Novidade da v27

Removido o painel "Segurança dos seus dados" (exportar/importar backup) da
tela. Ficou apenas o botão verde "Sair e sincronizar com a nuvem". O backup
automático no aparelho e a sincronização com a nuvem continuam funcionando
por trás; só os botões de exportar/importar arquivo saíram da tela.

## Novidade da v26 (visual)

Tela inicial nova, no estilo da referência enviada: banner roxo em degradê
"DS Fashion", três cards coloridos (Faturamento, A receber e Lucro real,
valores do painel consolidado) e grade "Acesso Rápido" com ícones para
Roupas, Joias, Clientes, Produtos, Lançar vendas e Histórico. Menu inferior
ganhou a aba Início. Nenhuma função ou cálculo foi alterado.

## Novidade da v25 (visual)

Layout novo, limpo, estilo aplicativo de App Store (iOS): fundo cinza claro,
cards brancos arredondados, fonte do sistema, botões em formato de pílula,
campos preenchidos sem borda e menu de navegação fixo na parte de baixo da
tela (barra de abas), com área segura do iPhone. Nenhuma função, cálculo,
criptografia, sincronização ou dado foi alterado: o `app.js` é o mesmo da v24.
 Os dados ficam criptografados neste aparelho (AES-GCM 256,
PBKDF2/SHA-256, 250.000 iterações) e, quando conectado, sincronizam com
a nuvem (Supabase, tabela `ds_fashion_cloud`).

## O que mudou na v24 (correções da auditoria)

1. **Resumo mensal coerente** — no Histórico, a taxa só soma vendas não
   pendentes, então Faturamento − Custos − Taxas = Lucro fecha nos dois
   painéis. Ex.: recebida R$ 1.000/custo R$ 400/taxa R$ 50 + pendente
   R$ 500/custo R$ 200/taxa R$ 25 → Taxas R$ 50, Lucro R$ 850.
2. **Excluir venda sem órfãos** — se houver pagamentos vinculados, o app
   pergunta e exclui a venda e os pagamentos juntos, ou cancela tudo.
3. **Importar backup** — no painel “Segurança dos seus dados” há
   “Importar backup”: lê um `backup-ds-fashion.json`, valida o formato,
   pede a senha do aplicativo e restaura após confirmar.
4. **Parcelas de verdade** — o campo Parcelas (1–12) gera um cronograma
   mensal em `parcelasDetalhe`: 1ª parcela na data da venda, demais no
   mesmo dia dos meses seguintes (dia ajustado ao fim do mês, ex.
   31/01 → 28/02). Valor, custo e taxa são rateados em centavos, com o
   resto na última parcela. **Modelo de resumo:** no mês, conta só a
   parcela que vence naquele mês, não o total cheio no mês da venda.
   Vendas antigas, sem cronograma, valem como 1 parcela no mês da venda.
5. **Pagamento vinculado a uma venda** — no formulário de pagamento há
   “Pagamento referente a”. Com só uma dívida em aberto, ela já vem
   selecionada; o pagamento vai para essa venda e para a loja dela.
   Sem vínculo, continua a alocação pela dívida mais antiga (FIFO).
6. **Quantidade e estoque** — a venda tem Quantidade (total = preço
   unitário × quantidade) e o produto tem Estoque. A venda baixa o
   estoque; se ficar negativo, o app avisa sem travar. Produto sem
   estoque cadastrado não é controlado.
7. **Taxa só para cartão na venda** — Dinheiro, Pix e Fiado zeram e
   escondem o campo Taxa, igual ao pagamento de dívida.
8. **Ranking e contagens** — a coluna do ranking é “Total comprado
   (bruto, inclui fiado)” e “Clientes com vendas” usa a mesma definição
   em todos os painéis: clientes com pelo menos uma venda.
9. **Ícones do PWA** — `icon-192.png` e `icon-512.png` (“DS” roxo),
   declarados no `manifest.json`.
10. **Privacidade** — o e-mail da conta não fica mais fixo no código;
    o app preenche o e-mail usado por último, guardado neste aparelho.
11. **Usabilidade** — botão “Marcar como pago” na linha da venda no
    Histórico; busca em produtos e em vendas + filtro por situação no
    Histórico; botão “Exportar PDF do mês” (no iPhone: Compartilhar
    → Imprimir → salvar como PDF).
12. **Arredondamento** — os resumos novos usam centavos inteiros.

## Arquivos

Na raiz do repositório publicado, mantenha:

- `index.html`
- `app.js`
- `sw.js`
- `privacidade.html`
- `excluir-conta.html`
- `manifest.json`
- `icon-192.png`
- `icon-512.png`
- `sql-exclusao-conta-ds-fashion.sql` (referência: rodar uma vez no
  SQL Editor do Supabase; não é usado pelo aplicativo)

## Publicar pelo GitHub Pages

1. Envie os arquivos acima, individualmente, para a raiz do
   repositório.
2. No GitHub, abra Settings → Pages.
3. Em Build and deployment, selecione Deploy from a branch.
4. Escolha a branch main e a pasta /(root) e salve.
5. Aguarde o endereço HTTPS aparecer na página Pages.
6. Abra o endereço HTTPS no Safari do iPhone.
7. Toque em Compartilhar e escolha Adicionar à Tela de Início.

**Não apague os dados do site nem limpe o armazenamento do app antes
de atualizar** — os dados locais e a nuvem continuam os mesmos.

## Depois de atualizar (recuperar da nuvem)

1. Abra o app atualizado com internet.
2. Entre na conta da nuvem com o mesmo e-mail de antes.
3. Digite a **mesma senha do aplicativo** de antes.
4. O app baixa o registro criptografado da nuvem, confere a senha e
   carrega clientes, produtos, vendas e pagamentos.
5. Confira os totais do Painel geral antes de lançar qualquer coisa
   nova. Se algo parecer diferente, exporte um backup antes de mexer.

A senha do aplicativo **não** pode ser recuperada se for esquecida:
os dados são criptografados com ela. Guarde-a em local seguro.

## Backup

- **Exportar:** painel “Segurança dos seus dados” → “Exportar backup
  para iCloud / Arquivos”. Gera `backup-ds-fashion.json` (criptografado;
  trate o arquivo como sensível).
- **Importar:** no mesmo painel, escolha o arquivo em “Importar
  backup”. O app valida o formato, pede a senha do aplicativo e pede
  confirmação antes de substituir os dados atuais.
- Faça backup antes de trocar de aparelho ou de publicar uma versão
  nova.

## Em um aparelho novo

1. Instale o app pelo GitHub Pages.
2. Entre na conta da nuvem com o mesmo e-mail.
3. Digite a senha original do aplicativo (a mesma do aparelho antigo).
4. Os dados da nuvem são carregados e descriptografados neste aparelho.

## Senhas

São duas senhas diferentes:

- **Senha do aplicativo** (mín. 8 caracteres): protege os dados por
  criptografia local. É ela que desbloqueia o app.
- **Senha da conta Supabase** (mín. 6 caracteres): só autentica a
  conta na nuvem.

## Versão

v24 — correções da auditoria de 07/12/2026. Cálculos de investimento
não se aplicam a este app. Criptografia, derivação de senha, Supabase,
tabela da nuvem e formato do backup não foram alterados em relação à
v23, para a recuperação da nuvem continuar funcionando.
