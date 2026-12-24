-- ============================================================
-- Controle DS Fashion v33 — exclusão de conta completa
-- Rodar UMA vez no Supabase, no projeto do DS Fashion:
-- painel do projeto > SQL Editor > colar tudo > Run.
-- Rodar este arquivo NÃO apaga dados de ninguém; ele só cria a
-- permissão e a função que a página excluir-conta.html usa.
--
-- O que a função faz, quando a pessoa confirma a exclusão no app:
--   1) apaga o registro DELA na tabela ds_fashion_cloud;
--   2) apaga o login DELA (auth.users).
-- Nenhuma outra tabela é tocada por este arquivo nem pela função.
--
-- ATENÇÃO antes de rodar: este projeto Supabase também guarda a
-- tabela do Registro PM. A função NÃO mexe nessa tabela, mas ela
-- apaga o LOGIN da pessoa que excluir a conta no DS Fashion.
-- Se a mesma conta (mesmo e-mail) for usada no Registro PM,
-- excluir a conta no DS Fashion derruba também o acesso dela ao
-- Registro PM — e, se a tabela do Registro PM tiver chave
-- estrangeira para auth.users com ON DELETE CASCADE, os registros
-- dela lá seriam apagados junto pelo banco. Confira isso antes:
-- só instale se as contas do DS Fashion forem separadas das do
-- Registro PM, ou se essa consequência for aceita.
--
-- Sem este arquivo instalado, a página excluir-conta.html já
-- apaga os dados da nuvem (se a política da parte 1 existir) e os
-- dados do aparelho, encerra a sessão e avisa que o login
-- continua existindo.
-- ============================================================

-- 1) Permitir que cada pessoa apague o próprio registro
--    (só cria a política se ela ainda não existir).
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'ds_fashion_cloud'
      and policyname = 'ds_fashion_usuario_apaga_proprio_registro'
  ) then
    create policy "ds_fashion_usuario_apaga_proprio_registro"
      on public.ds_fashion_cloud
      for delete
      to authenticated
      using (auth.uid() = user_id);
  end if;
end $$;

-- 2) Função que apaga os dados do DS Fashion E o login de quem chamou.
create or replace function public.delete_my_ds_fashion_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Nenhuma conta autenticada.';
  end if;
  delete from public.ds_fashion_cloud where user_id = uid;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_ds_fashion_account() from public;
grant execute on function public.delete_my_ds_fashion_account() to authenticated;
