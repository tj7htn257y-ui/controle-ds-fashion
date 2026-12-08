Controle DS Fashion — v24

Controle de loja virtual (Roupas e Joias): clientes, produtos, vendas,
dívidas, pagamentos, ranking anual e painéis por loja, em PWA instalável
no celular. Os dados ficam criptografados neste aparelho (AES-GCM 256,
PBKDF2/SHA-256, 250.000 iterações) e, quando conectado, sincronizam com
a nuvem (Supabase, tabela ds_fashion_cloud).

O que mudou na v24 (correções da auditoria)

1.	Resumo mensal coerente — no Histórico, a taxa só soma vendas não
pendentes, então Faturamento − Custos − Taxas = Lucro fecha nos dois
painéis. Ex.: recebida R$ 1.000/custo R$ 400/taxa R$ 50 + pendente
R$ 500/custo R$ 200/taxa R$ 25 → Taxas R$ 50, Lucro R$ 850.
2.	Excluir venda sem órfãos — se houver pagamentos vinculados, o app
pergunta e exclui a venda e os pagamentos juntos, ou cancela tudo.
3.	Importar backup — no painel “Segurança dos seus dados” há
“Importar backup”: lê um backup-ds-fashion.json, valida o formato,
pede a senha do aplicativo e restaura após confirmar.
4.	Parcelas de verdade — o campo Parcelas (1–12) gera um cronograma
mensal em parcelasDetalhe: 1ª parcela na data da venda, demais no
mesmo dia dos meses seguintes (dia ajustado ao fim do mês, ex.
31/01 → 28/02). Valor, custo e taxa são rateados em centavos, com o
resto na última parcela. Modelo de resumo: no mês, conta só a
parcela que vence naquele mês, não o total cheio no mês da venda.
Vendas antigas, sem cronograma, valem como 1 parcela no mês da venda.
5.	Pagamento vinculado a uma venda — no formulário de pagamento há
“Pagamento referente a”. Com só uma dívida em aberto, ela já vem
selecionada; o pagamento vai para essa venda e para a loja dela.
Sem vínculo, continua a alocação pela dívida mais antiga (FIFO).
6.	Quantidade e estoque — a venda tem Quantidade (total = preço
unitário × quantidade) e o produto tem Estoque. A venda baixa o
estoque; se ficar negativo, o app avisa sem travar. Produto sem
estoque cadastrado não é controlado.
7.	Taxa só para cartão na venda — Dinheiro, Pix e Fiado zeram e
escondem o campo Taxa, igual ao pagamento de dívida.
8.	Ranking e contagens — a coluna do ranking é “Total comprado
(bruto, inclui fiado)” e “Clientes com vendas” usa a mesma definição
em todos os painéis: clientes com pelo menos uma venda.
9.	Ícones do PWA — icon-192.png e icon-512.png (“DS” roxo),
declarados no manifest.json.
10.	Privacidade — o e-mail da conta não fica mais fixo no código;
o app preenche o e-mail usado por último, guardado neste aparelho.
11.	Usabilidade — botão “Marcar como pago” na linha da venda no
Histórico; busca em produtos e em vendas + filtro por situação no
Histórico; botão “Imprimir resumo do mês” (no iPhone: Compartilhar
→ Imprimir → salvar como PDF).
12.	Arredondamento — os resumos novos usam centavos inteiros.

Arquivos

Na raiz do repositório publicado, mantenha:

•	index.html
•	app.js
•	sw.js
•	manifest.json
•	icon-192.png
•	icon-512.png

Publicar pelo GitHub Pages

1.	Envie os 6 arquivos acima, individualmente, para a raiz do
repositório.
2.	No GitHub, abra Settings → Pages.
3.	Em Build and deployment, selecione Deploy from a branch.
4.	Escolha a branch main e a pasta /(root) e salve.
5.	Aguarde o endereço HTTPS aparecer na página Pages.
6.	Abra o endereço HTTPS no Safari do iPhone.
7.	Toque em Compartilhar e escolha Adicionar à Tela de Início.

Não apague os dados do site nem limpe o armazenamento do app antes
de atualizar — os dados locais e a nuvem continuam os mesmos.

Depois de atualizar (recuperar da nuvem)

1.	Abra o app atualizado com internet.
2.	Entre na conta da nuvem com o mesmo e-mail de antes.
3.	Digite a mesma senha do aplicativo de antes.
4.	O app baixa o registro criptografado da nuvem, confere a senha e
carrega clientes, produtos, vendas e pagamentos.
5.	Confira os totais do Painel geral antes de lançar qualquer coisa
nova. Se algo parecer diferente, exporte um backup antes de mexer.

A senha do aplicativo não pode ser recuperada se for esquecida:
os dados são criptografados com ela. Guarde-a em local seguro.

Backup

•	Exportar: painel “Segurança dos seus dados” → “Exportar backup
para iCloud / Arquivos”. Gera backup-ds-fashion.json (criptografado;
trate o arquivo como sensível).
•	Importar: no mesmo painel, escolha o arquivo em “Importar
backup”. O app valida o formato, pede a senha do aplicativo e pede
confirmação antes de substituir os dados atuais.
•	Faça backup antes de trocar de aparelho ou de publicar uma versão
nova.

Em um aparelho novo

1.	Instale o app pelo GitHub Pages.
2.	Entre na conta da nuvem com o mesmo e-mail.
3.	Digite a senha original do aplicativo (a mesma do aparelho antigo).
4.	Os dados da nuvem são carregados e descriptografados neste aparelho.

Senhas

São duas senhas diferentes:

•	Senha do aplicativo (mín. 8 caracteres): protege os dados por
criptografia local. É ela que desbloqueia o app.
•	Senha da conta Supabase (mín. 6 caracteres): só autentica a
conta na nuvem.

Versão

v24 — correções da auditoria de 07/12/2026. Cálculos de investimento
não se aplicam a este app. Criptografia, derivação de senha, Supabase,
tabela da nuvem e formato do backup não foram alterados em relação à
v23, para a recuperação da nuvem continuar funcionando.
