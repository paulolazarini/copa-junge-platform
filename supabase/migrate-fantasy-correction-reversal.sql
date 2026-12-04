begin;
alter table fantasy_private.ledger add column reverses_id bigint references fantasy_private.ledger(id);
alter table fantasy_private.ledger drop constraint ledger_kind_check;
alter table fantasy_private.ledger add constraint ledger_kind_check check(kind in ('buy','sell','eliminate','buy_reversal','sale_reversal'));
alter table fantasy_private.ledger add constraint ledger_reversal_reference_check
  check ((kind in('buy_reversal','sale_reversal'))=(reverses_id is not null));
create unique index fantasy_once_transaction_reversal on fantasy_private.ledger(reverses_id) where kind in('buy_reversal','sale_reversal');

create function fantasy_private.reconcile_balance(p_round integer) returns void language plpgsql security definer set search_path='' as $$
declare t record; reversal record; target numeric;
begin
  for t in select ft.id,ft.initial_balance+coalesce(sum(l.delta),0) balance from public.fantasy_teams ft
    left join fantasy_private.ledger l on l.team_id=ft.id group by ft.id order by ft.id loop
    target:=t.balance;
    while target<0 loop
      select l.id purchase_id,l.player_key,l.delta purchase_delta,s.id sale_id,s.delta sale_delta,
        -l.delta-coalesce(s.delta,0) refund into reversal
      from fantasy_private.ledger l
      left join lateral (
        select x.id,x.delta from fantasy_private.ledger x
        where x.team_id=l.team_id and x.player_key=l.player_key and x.kind in('sell','eliminate') and x.id>l.id
          and not exists(select 1 from fantasy_private.ledger next_buy where next_buy.team_id=l.team_id and next_buy.player_key=l.player_key
            and next_buy.kind='buy' and next_buy.id>l.id and next_buy.id<x.id)
          and not exists(select 1 from fantasy_private.ledger rv where rv.kind='sale_reversal' and rv.reverses_id=x.id)
        order by x.id limit 1
      ) s on true
      where l.team_id=t.id and l.kind='buy' and l.round_id>p_round
        and not exists(select 1 from fantasy_private.ledger rv where rv.kind='buy_reversal' and rv.reverses_id=l.id)
        and not exists(select 1 from fantasy_private.ledger next_buy where next_buy.team_id=l.team_id and next_buy.player_key=l.player_key
          and next_buy.kind='buy' and next_buy.id>l.id
          and not exists(select 1 from fantasy_private.ledger rv where rv.kind='buy_reversal' and rv.reverses_id=next_buy.id))
        and -l.delta-coalesce(s.delta,0)>0
      order by l.id desc limit 1;
      exit when not found;
      delete from public.fantasy_rosters where team_id=t.id and player_key=reversal.player_key;
      if reversal.sale_id is not null then
        insert into fantasy_private.ledger(team_id,round_id,player_key,kind,delta,reverses_id)
          values(t.id,p_round,reversal.player_key,'sale_reversal',-reversal.sale_delta,reversal.sale_id);
      end if;
      insert into fantasy_private.ledger(team_id,round_id,player_key,kind,delta,reverses_id)
        values(t.id,p_round,reversal.player_key,'buy_reversal',-reversal.purchase_delta,reversal.purchase_id);
      target:=target+reversal.refund;
      insert into public.fantasy_audit_log(actor,action,round_id,reason,detail)
        values(auth.uid(),'purchase_reversal',p_round,'Later purchase cycle reversed after result correction',
          jsonb_build_object('username',(select username from public.fantasy_teams where id=t.id),
            'player_key',reversal.player_key,'purchase_id',reversal.purchase_id,'sale_id',reversal.sale_id,'refund',reversal.refund));
    end loop;
    if target<0 then raise exception 'Correction cannot be completed: later purchase cycles do not cover the recalculated balance'; end if;
    update public.fantasy_teams set balance=target where id=t.id;
  end loop;
end$$;

create function fantasy_private.reconcile_score_patrimony(p_round integer) returns void language plpgsql security definer set search_path='' as $$
declare r record; s record; value numeric;
begin
  for r in select id,number,locked_at,version from public.fantasy_rounds where number>=p_round and status='FINALIZADA' order by number loop
    for s in select team_id from public.fantasy_user_round_scores where round_id=r.id and version=r.version loop
      select ft.initial_balance+coalesce(sum(l.delta),0) into value from public.fantasy_teams ft
      left join fantasy_private.ledger l on l.team_id=ft.id
        and (l.created_at<=r.locked_at or (l.kind in('buy_reversal','sale_reversal') and exists(
          select 1 from fantasy_private.ledger original where original.id=l.reverses_id and original.round_id<=r.number)))
      where ft.id=s.team_id group by ft.initial_balance;
      select value+coalesce(sum(fantasy_private.price(held.player_key,r.id+1)),0) into value from (
        select distinct on(l.player_key) l.player_key,l.kind from fantasy_private.ledger l
        where l.team_id=s.team_id and (l.created_at<=r.locked_at or (l.kind in('buy_reversal','sale_reversal') and exists(
          select 1 from fantasy_private.ledger original where original.id=l.reverses_id and original.round_id<=r.number)))
        order by l.player_key,l.id desc
      ) held where held.kind='buy';
      update public.fantasy_user_round_scores set patrimony=value where round_id=r.id and version=r.version and team_id=s.team_id;
    end loop;
  end loop;
end$$;

create or replace function fantasy_private.reconcile_sales(p_round integer) returns void language plpgsql security definer set search_path='' as $$
declare sale record; correction_round integer;
begin
  for sale in select l.* from fantasy_private.ledger l where kind='eliminate' and round_id=p_round order by team_id,id loop
    update fantasy_private.ledger set delta=fantasy_private.price(sale.player_key,p_round+1) where id=sale.id;
  end loop;
  if not exists(select 1 from public.fantasy_rounds where number>p_round and status='FINALIZADA') then
    select round_id into correction_round from public.fantasy_audit_log where action='before_correction' order by id desc limit 1;
    if correction_round is not null then
      perform fantasy_private.reconcile_balance(correction_round);
      perform fantasy_private.reconcile_score_patrimony(correction_round);
    end if;
  end if;
end$$;

revoke all on function fantasy_private.reconcile_balance(integer) from public,anon,authenticated;
revoke all on function fantasy_private.reconcile_score_patrimony(integer) from public,anon,authenticated;
revoke all on function fantasy_private.reconcile_sales(integer) from public,anon,authenticated;
commit;
notify pgrst,'reload schema';
