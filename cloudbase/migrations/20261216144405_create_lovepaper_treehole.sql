-- LovePaper · 树洞（匿名评分 + 先发后审留言）
-- 环境：wyfnew1-d4gbbnjm857cdc658（ap-shanghai）。本迁移已在该环境应用。
-- 说明：表不对 anon / authenticated 开放；对外只暴露 SECURITY DEFINER RPC（见文件末尾 GRANT）。

begin;

-- 同一浏览器（本地匿名设备标识的哈希）同一时间只保有一条评分，可改分
create table if not exists public.lp_ratings (
  device_hash text primary key check (device_hash ~ '^[a-f0-9]{16,128}$'),
  score smallint not null check (score between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 留言：先发后审，默认 visible；被 3 个不同设备举报后转 pending
create table if not exists public.lp_messages (
  id bigint generated always as identity primary key,
  nickname text not null default '' check (char_length(nickname) <= 20),
  content text not null check (char_length(content) between 1 and 300),
  email text not null default '' check (char_length(email) <= 120),
  status text not null default 'visible' check (status in ('visible', 'pending', 'hidden')),
  like_count integer not null default 0 check (like_count >= 0),
  report_count integer not null default 0 check (report_count >= 0),
  device_hash text not null,
  ip_hash text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists lp_messages_visible_created_idx on public.lp_messages (status, created_at desc, id desc);
create index if not exists lp_messages_device_created_idx on public.lp_messages (device_hash, created_at desc);
create index if not exists lp_messages_ip_created_idx on public.lp_messages (ip_hash, created_at desc);

-- 点赞：同一设备对同一留言只计一次
create table if not exists public.lp_message_likes (
  message_id bigint not null references public.lp_messages(id) on delete cascade,
  device_hash text not null,
  created_at timestamptz not null default now(),
  primary key (message_id, device_hash)
);

-- 举报：同一设备对同一留言只计一次；满 3 个不同设备转 pending
create table if not exists public.lp_message_reports (
  message_id bigint not null references public.lp_messages(id) on delete cascade,
  device_hash text not null,
  reason text not null default '' check (char_length(reason) <= 200),
  created_at timestamptz not null default now(),
  primary key (message_id, device_hash)
);

-- 网关请求头里的 IP 做不可逆摘要，不保存原始 IP；仅内部函数可调用
create or replace function public._lp_ip_hash(p_ip text)
returns text
language sql
immutable
set search_path = public, pg_catalog
as $$
  select case when coalesce(p_ip, '') = '' then '' else md5('lp-ip:' || p_ip) end
$$;

create or replace function public.lp_summary()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select jsonb_build_object(
    'ok', true,
    'ratingCount', (select count(*) from public.lp_ratings),
    'averageScore', coalesce((select round(avg(score)::numeric, 2) from public.lp_ratings), 0),
    'messageCount', (select count(*) from public.lp_messages where status = 'visible')
  )
$$;

create or replace function public.lp_list_messages(
  p_limit integer default 20,
  p_offset integer default 0,
  p_device text default ''
)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  with params as (
    select greatest(1, least(coalesce(p_limit, 20), 50)) as lim,
           greatest(0, coalesce(p_offset, 0)) as off,
           nullif(coalesce(p_device, ''), '') as dev
  ),
  total as (
    select count(*)::integer as n from public.lp_messages where status = 'visible'
  )
  select jsonb_build_object(
    'ok', true,
    'total', (select n from total),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id,
        'nickname', m.nickname,
        'content', m.content,
        'likeCount', m.like_count,
        'createdAt', to_char(m.created_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS'
                                     || '.000"Z"'),
        'liked', exists (
          select 1 from public.lp_message_likes l
           where l.message_id = m.id and l.device_hash = (select dev from params)
        )
      ) order by m.created_at desc, m.id desc)
      from (
        select * from public.lp_messages
         where status = 'visible'
         order by created_at desc, id desc
         limit (select lim from params) offset (select off from params)
      ) m
    ), '[]'::jsonb)
  )
$$;

create or replace function public.lp_rate(p_score integer, p_device text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_dev text := btrim(coalesce(p_device, ''));
  v_count integer;
  v_avg numeric;
begin
  if v_dev !~ '^[a-f0-9]{16,128}$' then
    return jsonb_build_object('ok', false, 'error', 'DEVICE_REQUIRED');
  end if;
  if p_score is null or p_score < 1 or p_score > 5 then
    return jsonb_build_object('ok', false, 'error', 'INVALID_SCORE');
  end if;

  insert into public.lp_ratings(device_hash, score) values (v_dev, p_score)
  on conflict (device_hash) do update set score = excluded.score, updated_at = now();

  select count(*)::integer, coalesce(round(avg(score)::numeric, 2), 0)
    into v_count, v_avg from public.lp_ratings;

  return jsonb_build_object('ok', true, 'ratingCount', v_count, 'averageScore', v_avg);
end
$$;

create or replace function public.lp_post_message(
  p_nickname text,
  p_content text,
  p_email text,
  p_device text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_dev text := btrim(coalesce(p_device, ''));
  v_content text := btrim(coalesce(p_content, ''));
  v_nick text := btrim(coalesce(p_nickname, ''));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_ip text;
  v_ip_hash text;
  v_row public.lp_messages%rowtype;
  v_count integer;
begin
  if v_dev !~ '^[a-f0-9]{16,128}$' then
    return jsonb_build_object('ok', false, 'error', 'DEVICE_REQUIRED');
  end if;
  if v_content = '' then
    return jsonb_build_object('ok', false, 'error', 'EMPTY_CONTENT');
  end if;
  if char_length(v_content) > 300 then
    return jsonb_build_object('ok', false, 'error', 'CONTENT_TOO_LONG');
  end if;
  if char_length(v_nick) > 20 then
    return jsonb_build_object('ok', false, 'error', 'CONTENT_TOO_LONG');
  end if;
  if v_email <> '' and (char_length(v_email) > 120 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    return jsonb_build_object('ok', false, 'error', 'INVALID_EMAIL');
  end if;

  -- 请求头（仅网关与内部函数可见）；本地或无请求头时为空串，不参与限频
  begin
    v_ip := btrim(coalesce(nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-forwarded-for', ''));
    if position(',' in v_ip) > 0 then
      v_ip := btrim(split_part(v_ip, ',', 1));
    end if;
  exception when others then
    v_ip := '';
  end;
  v_ip_hash := public._lp_ip_hash(v_ip);

  -- 同一设备：30 秒内最多 1 条
  if exists (
    select 1 from public.lp_messages
     where device_hash = v_dev and created_at > now() - interval '30 seconds'
  ) then
    return jsonb_build_object('ok', false, 'error', 'RATE_LIMITED');
  end if;

  -- 同一设备：24 小时内最多 5 条
  if (select count(*) from public.lp_messages
       where device_hash = v_dev and created_at > now() - interval '24 hours') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'RATE_LIMITED');
  end if;

  -- 同一 IP（已哈希）：24 小时内最多 12 条
  if v_ip_hash <> '' and (select count(*) from public.lp_messages
       where ip_hash = v_ip_hash and created_at > now() - interval '24 hours') >= 12 then
    return jsonb_build_object('ok', false, 'error', 'RATE_LIMITED');
  end if;

  -- 同一设备 24 小时内不能发重复内容
  if exists (
    select 1 from public.lp_messages
     where device_hash = v_dev and content = v_content and created_at > now() - interval '24 hours'
  ) then
    return jsonb_build_object('ok', false, 'error', 'DUPLICATE_CONTENT');
  end if;

  insert into public.lp_messages(nickname, content, email, device_hash, ip_hash)
  values (v_nick, v_content, v_email, v_dev, v_ip_hash)
  returning * into v_row;

  select count(*)::integer into v_count from public.lp_messages where status = 'visible';

  return jsonb_build_object(
    'ok', true,
    'id', v_row.id,
    'nickname', v_row.nickname,
    'createdAt', to_char(v_row.created_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS' || '.000"Z"'),
    'messageCount', v_count
  );
end
$$;

create or replace function public.lp_like(p_message_id bigint, p_device text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_dev text := btrim(coalesce(p_device, ''));
  v_count integer;
  v_id bigint;
begin
  if v_dev !~ '^[a-f0-9]{16,128}$' then
    return jsonb_build_object('ok', false, 'error', 'DEVICE_REQUIRED');
  end if;

  select id into v_id from public.lp_messages where id = p_message_id and status = 'visible' for update;
  if v_id is null then
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;

  insert into public.lp_message_likes(message_id, device_hash)
  values (v_id, v_dev)
  on conflict (message_id, device_hash) do nothing;

  select count(*)::integer into v_count from public.lp_message_likes where message_id = v_id;
  update public.lp_messages set like_count = v_count, updated_at = now() where id = v_id;

  return jsonb_build_object('ok', true, 'likeCount', v_count);
end
$$;

create or replace function public.lp_report(
  p_message_id bigint,
  p_device text,
  p_reason text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_dev text := btrim(coalesce(p_device, ''));
  v_reason text := left(btrim(coalesce(p_reason, '')), 200);
  v_count integer;
  v_status text;
begin
  if v_dev !~ '^[a-f0-9]{16,128}$' then
    return jsonb_build_object('ok', false, 'error', 'DEVICE_REQUIRED');
  end if;

  select status into v_status from public.lp_messages where id = p_message_id for update;
  if v_status is null then
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;

  insert into public.lp_message_reports(message_id, device_hash, reason)
  values (p_message_id, v_dev, v_reason)
  on conflict (message_id, device_hash) do nothing;

  select count(*)::integer into v_count from public.lp_message_reports where message_id = p_message_id;
  if v_status = 'visible' and v_count >= 3 then
    v_status := 'pending';
  end if;
  update public.lp_messages
     set report_count = v_count,
         status = case when status = 'hidden' then 'hidden' else v_status end,
         updated_at = now()
   where id = p_message_id;

  return jsonb_build_object('ok', true, 'reportCount', v_count, 'status', v_status);
end
$$;

-- ---------- 权限：收回默认的 PUBLIC / anon / authenticated 权限，只放行 6 个 RPC ----------
revoke all on table public.lp_ratings, public.lp_messages, public.lp_message_likes, public.lp_message_reports from public, anon, authenticated;
revoke all on sequence public.lp_messages_id_seq from public, anon, authenticated;

revoke all on function public._lp_ip_hash(text) from public, anon, authenticated;
revoke all on function public.lp_summary() from public, anon, authenticated;
revoke all on function public.lp_list_messages(integer, integer, text) from public, anon, authenticated;
revoke all on function public.lp_rate(integer, text) from public, anon, authenticated;
revoke all on function public.lp_post_message(text, text, text, text) from public, anon, authenticated;
revoke all on function public.lp_like(bigint, text) from public, anon, authenticated;
revoke all on function public.lp_report(bigint, text, text) from public, anon, authenticated;

-- PostgREST 通过 HTTP 暴露的「可调用函数」统一挂到 authenticated 角色（匿名发布密钥也映射到该角色）
grant execute on function public.lp_summary() to authenticated;
grant execute on function public.lp_list_messages(integer, integer, text) to authenticated;
grant execute on function public.lp_rate(integer, text) to authenticated;
grant execute on function public.lp_post_message(text, text, text, text) to authenticated;
grant execute on function public.lp_like(bigint, text) to authenticated;
grant execute on function public.lp_report(bigint, text, text) to authenticated;

commit;
