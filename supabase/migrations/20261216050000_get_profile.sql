-- O site precisa saber se a pessoa logada já escolheu apelido e se pode postar.
create function public.get_profile(p_user uuid)
returns table (nickname text, can_post boolean)
language sql stable
set search_path = ''
as $$
  select nickname, can_post from public.profiles where id = p_user
$$;

revoke execute on function public.get_profile(uuid) from public, anon, authenticated;
grant  execute on function public.get_profile(uuid) to service_role;
