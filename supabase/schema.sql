-- =====================================================================
--  끼리톡(Kkiri Talk) v1.25 — Supabase 데이터베이스 설정 스크립트
--  Supabase 대시보드 > SQL Editor 에 이 파일 전체를 붙여넣고 [Run] 하세요.
--  여러 번 실행해도 안전합니다. 이전 버전을 이미 설치했다면 이 파일을
--  다시 실행하면 기존 회원·대화는 그대로 두고 새 기능만 추가됩니다.
--
--  ★ 맨 아래 [관리자 지정] 의 'YOUR_ADMIN_ID' 를 내 아이디로 바꾸고 실행하세요.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- 1. 테이블
-- ---------------------------------------------------------------------

-- 회원 프로필 (가입하면 자동으로 생성됨)
create table if not exists public.profiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  username       text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name   text not null check (char_length(display_name) between 1 and 20),
  status_message text not null default '' check (char_length(status_message) <= 60),
  avatar_url     text,
  created_at     timestamptz not null default now()
);
-- v1.2 추가: 관리자 여부, 회원 상태(active=사용 중, pending=승인 대기, suspended=정지), 최근 접속
alter table public.profiles add column if not exists is_admin boolean not null default false;
alter table public.profiles add column if not exists status text not null default 'active';
alter table public.profiles add column if not exists last_seen_at timestamptz;
do $$ begin
  alter table public.profiles add constraint profiles_status_check check (status in ('active', 'pending', 'suspended'));
exception when duplicate_object then null;
end $$;

-- 친구 목록 (내가 추가한 친구 — 카카오톡처럼 상대 승인 없이 추가)
create table if not exists public.friends (
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  friend_id  uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);

-- 채팅방 (1:1 방은 dm_key 로 중복 생성을 막음)
create table if not exists public.rooms (
  id              uuid primary key default gen_random_uuid(),
  is_group        boolean not null default false,
  title           text check (title is null or char_length(title) <= 30),
  dm_key          text unique,
  created_by      uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now(),
  last_message    text,
  last_message_at timestamptz not null default now()
);
-- v1.2 추가: 공지사항 방 (관리자만 글쓰기, 하나만 존재)
alter table public.rooms add column if not exists is_notice boolean not null default false;
create unique index if not exists rooms_single_notice on public.rooms (is_notice) where is_notice;

-- 채팅방 참여자 (last_read_id = 마지막으로 읽은 메시지 번호 → 읽음 표시·안 읽은 수 계산)
create table if not exists public.room_members (
  room_id      uuid not null references public.rooms(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  joined_at    timestamptz not null default now(),
  last_read_id bigint not null default 0,
  primary key (room_id, user_id)
);
create index if not exists room_members_user_idx on public.room_members(user_id);
-- v1.12: 이 번호보다 큰 메시지만 보임 (나갔다가 다시 들어오거나 나중에 초대된 사람은 들어온 뒤의 대화만)
--        -1 = 처음부터 전부 (기존 참여자·공지방)
alter table public.room_members add column if not exists history_from bigint not null default -1;

-- 메시지 (kind: text=글, image=사진, sticker=이모티콘, file=파일, contact=연락처, system=입장·퇴장 안내)
create table if not exists public.messages (
  id         bigint generated always as identity primary key,
  room_id    uuid not null references public.rooms(id) on delete cascade,
  sender_id  uuid default auth.uid() references public.profiles(id) on delete set null,
  kind       text not null default 'text' check (kind in ('text', 'image', 'sticker', 'file', 'contact', 'system', 'deleted')),
  content    text not null check (char_length(content) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists messages_room_idx on public.messages(room_id, id desc);
-- v1.6: 회원 삭제·정리 때 빠르게 찾도록 (연결된 데이터 인덱스)
create index if not exists messages_sender_idx on public.messages(sender_id);
create index if not exists friends_friend_idx on public.friends(friend_id);
create index if not exists rooms_created_by_idx on public.rooms(created_by);
-- v1.5 추가: 이모티콘 메시지 (content = 이모티콘 이름)
alter table public.messages drop constraint if exists messages_kind_check;
-- v1.22: NOT VALID — 다시 실행할 때 전체 메시지를 다시 검사하느라 메시지 전송이 멈추지 않게 (새로 쓰는 메시지는 검사함)
alter table public.messages add constraint messages_kind_check check (kind in ('text', 'image', 'sticker', 'file', 'contact', 'system', 'deleted')) not valid;
-- v1.8: 삭제한 메시지 (kind = 'deleted' 로 바뀌고 내용은 지워짐)
alter table public.messages add column if not exists deleted_at timestamptz;
-- v1.24: 수정한 메시지 (마지막으로 수정한 시각 — 화면에 '수정됨' 표시)
alter table public.messages add column if not exists edited_at timestamptz;
alter table public.messages drop constraint if exists messages_sticker_check;
alter table public.messages add constraint messages_sticker_check check (kind <> 'sticker' or content ~ '^[a-z0-9_]{1,30}$') not valid;

-- v1.10: 파일·연락처 메시지 (content = JSON)
--   파일   {"path":"<방ID>/<내ID>-…","name":"원래 파일 이름","size":바이트,"type":"형식"}
--   연락처 {"name":"이름","phones":["01012345678"]}
create or replace function public.valid_file_msg(p_content text, p_room uuid, p_sender uuid)
returns boolean language plpgsql immutable as $$
declare
  j jsonb;
begin
  j := p_content::jsonb;
  return jsonb_typeof(j) = 'object'
     and coalesce(j->>'path', '') ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}-[A-Za-z0-9._-]{1,80}$'
     and split_part(j->>'path', '/', 1) = p_room::text
     and (p_sender is null or split_part(j->>'path', '/', 2) like p_sender::text || '-%')
     and char_length(coalesce(j->>'name', '')) between 1 and 200
     and jsonb_typeof(j->'size') = 'number';
exception when others then
  return false;
end;
$$;

create or replace function public.valid_contact_msg(p_content text)
returns boolean language plpgsql immutable as $$
declare
  j jsonb;
begin
  j := p_content::jsonb;
  return jsonb_typeof(j) = 'object'
     and char_length(trim(coalesce(j->>'name', ''))) between 1 and 60
     and jsonb_typeof(j->'phones') = 'array'
     and jsonb_array_length(j->'phones') between 1 and 5
     and not exists (select 1 from jsonb_array_elements(j->'phones') e
                      where jsonb_typeof(e) <> 'string' or (e #>> '{}') !~ '^\+?[0-9]{3,20}$');
exception when others then
  return false;
end;
$$;

-- v1.19: 사진·파일이 보관 기간이 지나 저장 공간에서 지워진 때 (메시지 자체는 남고 '보관 기간 지남' 으로 보임)
alter table public.messages add column if not exists media_gone_at timestamptz;

-- v1.11: 답장 (어느 메시지에 대한 답장인지)
alter table public.messages add column if not exists reply_to bigint references public.messages(id) on delete set null;

-- v1.21: 오래된 글을 지울 때 이 글에 단 답장을 빨리 찾기 (없으면 지울 때마다 전체를 훑어 느려짐)
create index if not exists messages_reply_to_idx on public.messages(reply_to) where reply_to is not null;

-- v1.11: 공감 (메시지마다 한 사람당 하나: 하트·좋아요·웃음·놀람·슬픔·체크)
create table if not exists public.message_reactions (
  message_id bigint not null references public.messages(id) on delete cascade,
  room_id    uuid not null references public.rooms(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  emoji      text not null check (emoji in ('heart', 'like', 'laugh', 'wow', 'sad', 'check')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
create index if not exists message_reactions_room_idx on public.message_reactions(room_id, message_id);
create index if not exists message_reactions_user_idx on public.message_reactions(user_id);

alter table public.messages drop constraint if exists messages_file_check;
alter table public.messages add constraint messages_file_check check (
  case when kind = 'file' then public.valid_file_msg(content, room_id, sender_id)
       when kind = 'contact' then public.valid_contact_msg(content)
       else true end) not valid;
-- v1.19: 사진 메시지는 그 방에 내가 올린 사진 경로만 (다른 방·다른 사람 사진을 가리키는 메시지 막기. 기존 메시지는 그대로)
create or replace function public.valid_image_msg(p_content text, p_room uuid, p_sender uuid)
returns boolean language sql immutable as $$
  select coalesce(p_content, '') ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}-[A-Za-z0-9._-]{1,80}$'
     and split_part(p_content, '/', 1) = p_room::text
     and (p_sender is null or split_part(p_content, '/', 2) like p_sender::text || '-%');
$$;
alter table public.messages drop constraint if exists messages_image_check;
-- 새로 넣을 때만 확인 (예전 메시지를 고칠 때 — 보관 기간 표시, 탈퇴 처리 등 — 는 막지 않게 트리거로)
create or replace function public.check_image_msg()
returns trigger language plpgsql as $$
begin
  if new.kind = 'image' and not public.valid_image_msg(new.content, new.room_id, new.sender_id) then
    raise exception '사진 정보가 올바르지 않아요' using errcode = '23514';
  end if;
  return new;
end;
$$;
drop trigger if exists messages_image_guard on public.messages;
create trigger messages_image_guard before insert on public.messages
  for each row execute function public.check_image_msg();
-- v1.12: 사진·파일 권한 확인을 빠르게 (메시지에 담긴 파일 경로로 찾기)
create index if not exists messages_media_idx on public.messages
  (room_id, (case when kind = 'file' then content::jsonb ->> 'path' else content end))
  where kind in ('image', 'file');

-- v1.5 추가: 휴대폰 번호 (본인과 관리자만 볼 수 있음. findable = 번호로 나를 찾을 수 있게 허용)
create table if not exists public.user_phones (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  phone      text not null unique check (phone ~ '^01[016789][0-9]{7,8}$'),
  findable   boolean not null default true,
  updated_at timestamptz not null default now()
);

-- v1.5 추가: 추천 친구 (내 연락처와 번호가 일치한 회원. contact_name = 내 연락처에 저장된 이름)
create table if not exists public.friend_suggestions (
  user_id      uuid not null references public.profiles(id) on delete cascade,
  suggested_id uuid not null references public.profiles(id) on delete cascade,
  contact_name text check (contact_name is null or char_length(contact_name) <= 40),
  dismissed    boolean not null default false,
  created_at   timestamptz not null default now(),
  primary key (user_id, suggested_id),
  check (user_id <> suggested_id)
);
create index if not exists friend_suggestions_suggested_idx on public.friend_suggestions(suggested_id);

-- 앱 운영 설정 (사용자에게는 보이지 않는 별도 공간)
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.app_settings (
  id               int primary key default 1 check (id = 1),
  require_approval boolean not null default false   -- true: 새로 가입하면 관리자 승인 후 사용
);
insert into private.app_settings (id) values (1) on conflict (id) do nothing;
revoke all on private.app_settings from public, anon, authenticated;
-- v1.19: 채팅 사진·파일 보관 기간(일, 0 = 계속 보관) · 현황판 사용량 막대의 기준 요금제
alter table private.app_settings add column if not exists media_keep_days integer not null default 7;
alter table private.app_settings add column if not exists plan text not null default 'free';
-- 보관 기간을 적용하기 시작한 때 (업데이트 전에 올린 파일도 이때부터 보관 기간만큼은 남겨 둠 → 회원에게 알릴 시간)
alter table private.app_settings add column if not exists media_keep_from timestamptz not null default now();
-- v1.21: 대화(글) 보관 기간(일, 0 = 계속 보관) · 적용 시작 시각 · 마지막 정리 시각
alter table private.app_settings add column if not exists msg_keep_days integer not null default 90;
alter table private.app_settings add column if not exists msg_keep_from timestamptz not null default now();
alter table private.app_settings add column if not exists msg_purged_at timestamptz;
alter table private.app_settings drop constraint if exists app_settings_msg_keep_check;
alter table private.app_settings add constraint app_settings_msg_keep_check check (msg_keep_days between 0 and 3650);
alter table private.app_settings drop constraint if exists app_settings_keep_check;
alter table private.app_settings add constraint app_settings_keep_check check (media_keep_days between 0 and 365);
alter table private.app_settings drop constraint if exists app_settings_plan_check;
alter table private.app_settings add constraint app_settings_plan_check check (plan in ('free', 'pro'));

-- 번호 조회 하루 사용량 (다른 사람 번호를 마구 대입해 보는 것을 막음)
create table if not exists private.lookup_quota (
  user_id uuid not null,
  day     date not null default current_date,
  used    integer not null default 0,
  primary key (user_id, day)
);
revoke all on private.lookup_quota from public, anon, authenticated;
create index if not exists lookup_quota_day_idx on private.lookup_quota(day);   -- v1.22: 지난 기록 지울 때 전체를 훑지 않게

-- v1.7: 친구 요청 알림 기록 (같은 사람에게 하루 한 번만 알림 — 친구 추가·삭제 반복으로 알림 도배 방지)
create table if not exists private.friend_request_log (
  from_id uuid not null,
  to_id   uuid not null,
  sent_at timestamptz not null default now(),
  primary key (from_id, to_id)
);
revoke all on private.friend_request_log from public, anon, authenticated;

-- v1.12: 마지막 사람이 나가 없어진 방의 사진·파일을 그 사람이 지울 수 있게 잠깐(10분) 허락
create table if not exists private.room_cleanup (
  room_id uuid not null,
  user_id uuid not null,
  at      timestamptz not null default now(),
  primary key (room_id, user_id)
);
revoke all on private.room_cleanup from public, anon, authenticated;

-- v1.15: 채팅방별 알림 끄기 (여기 있으면 그 방 새 메시지 알림을 보내지 않음, 방을 나가면 자동으로 지워짐)
create schema if not exists private;
create table if not exists private.room_mutes (
  room_id    uuid not null,
  user_id    uuid not null,
  created_at timestamptz not null default now(),
  primary key (room_id, user_id),
  foreign key (room_id, user_id) references public.room_members(room_id, user_id) on delete cascade
);
revoke all on private.room_mutes from public, anon, authenticated;

-- v1.16: 광고 (관리자가 이미지·링크 등록 → 광고 탭에 표시, 누르면 링크로 이동)
create table if not exists public.ads (
  id          bigint generated always as identity primary key,
  title       text check (title is null or char_length(title) <= 60),
  link_url    text not null check (link_url ~* '^https?://[^[:space:]]+$' and char_length(link_url) <= 2000),
  image_path  text not null check (image_path ~ '^[a-z0-9-]{1,80}\.(jpg|jpeg|png|webp|gif)$'),
  active      boolean not null default true,
  sort        integer not null default 0,
  clicks      bigint not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- v1.23: 관리자가 올리는 추가 이모티콘 (메시지에는 'c_번호' 로 저장 — 기본 이모티콘 이름 규칙과 같음)
create table if not exists public.custom_stickers (
  id          bigint generated always as identity primary key,
  title       text check (title is null or char_length(title) <= 30),
  image_path  text not null check (image_path ~ '^[a-z0-9-]{1,80}\.(png|webp|gif|jpg|jpeg)$'),
  active      boolean not null default true,
  sort        integer not null default 0,
  created_at  timestamptz not null default now()
);

-- v1.14: 친구 초대 링크·QR 코드 (회원마다 하나, 새로 만들면 예전 링크는 더 이상 안 됨)
create table if not exists private.invite_codes (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  code       text not null unique check (code ~ '^[a-z0-9]{10,20}$'),
  created_at timestamptz not null default now()
);
revoke all on private.invite_codes from public, anon, authenticated;

-- v1.17: 스토어 등록 준비 — 이용약관 동의, 차단, 신고, 금칙어
alter table public.profiles add column if not exists terms_agreed_at timestamptz;   -- 이용약관·개인정보처리방침 동의 시각

-- 차단 (차단한 사람과는 1:1 대화·친구 요청·알림이 막히고, 단체방에서는 그 사람 메시지가 내 화면에서 가려짐)
create table if not exists private.blocks (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, blocked_id),
  check (user_id <> blocked_id)
);
create index if not exists blocks_blocked_idx on private.blocks(blocked_id);
revoke all on private.blocks from public, anon, authenticated;

-- 신고 (관리자만 봄. snapshot = 신고 당시 메시지 내용)
create table if not exists private.reports (
  id          bigint generated always as identity primary key,
  reporter_id uuid references public.profiles(id) on delete set null,
  target_id   uuid references public.profiles(id) on delete set null,
  room_id     uuid,
  message_id  bigint,
  reason      text not null check (reason in ('spam', 'abuse', 'sexual', 'illegal', 'other')),
  detail      text not null default '' check (char_length(detail) <= 300),
  snapshot    text not null default '' check (char_length(snapshot) <= 2000),
  status      text not null default 'open' check (status in ('open', 'done')),
  action      text,
  created_at  timestamptz not null default now(),
  handled_at  timestamptz,
  handled_by  uuid references public.profiles(id) on delete set null
);
create index if not exists reports_status_idx on private.reports(status, id desc);
create index if not exists reports_reporter_idx on private.reports(reporter_id, created_at);
create index if not exists reports_target_idx on private.reports(target_id);
create index if not exists reports_handled_idx on private.reports(handled_at) where status = 'done';
create unique index if not exists reports_once on private.reports(reporter_id, message_id) where message_id is not null;
revoke all on private.reports from public, anon, authenticated;

-- 금칙어 (메시지·이름·상태메시지·방 이름에서 * 로 가려짐. 관리자 화면에서 고칠 수 있음)
create table if not exists private.banned_words (
  word text primary key check (char_length(word) between 1 and 30 and position('*' in word) = 0 and word = btrim(word))
);
revoke all on private.banned_words from public, anon, authenticated;

-- 관리자가 강제 탈퇴 직전 그 회원의 사진·파일을 지울 수 있게 잠깐(10분) 허락
create table if not exists private.purge_grants (
  user_id  uuid not null,
  admin_id uuid not null,
  at       timestamptz not null default now(),
  primary key (user_id, admin_id)
);
revoke all on private.purge_grants from public, anon, authenticated;

-- v1.18: 관리자 개편 — 기간 정지, 회원 메모·제재 이력, 하루 접속 기록(현황판), 1:1 문의
alter table public.profiles add column if not exists suspended_until timestamptz;   -- 정지 끝나는 때 (null = 영구 정지)

create table if not exists private.member_notes (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  note       text not null default '' check (char_length(note) <= 2000),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);
revoke all on private.member_notes from public, anon, authenticated;

create table if not exists private.sanctions (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  admin_id   uuid references public.profiles(id) on delete set null,
  action     text not null check (action in ('suspend', 'unsuspend', 'auto_unsuspend', 'delete_message', 'approve')),
  days       integer,
  until      timestamptz,
  reason     text not null default '' check (char_length(reason) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists sanctions_user_idx on private.sanctions(user_id, id desc);
-- v1.20: 관리자의 친구 삭제도 이력에 남김
alter table private.sanctions drop constraint if exists sanctions_action_check;
alter table private.sanctions add constraint sanctions_action_check
  check (action in ('suspend', 'unsuspend', 'auto_unsuspend', 'delete_message', 'approve', 'unfriend'));
revoke all on private.sanctions from public, anon, authenticated;

-- 하루에 한 번 이상 앱을 연 회원 (현황판의 접속자 수·추이용, 400일 보관)
create table if not exists private.daily_active (
  day     date not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (day, user_id)
);
create index if not exists daily_active_user_idx on private.daily_active(user_id);
revoke all on private.daily_active from public, anon, authenticated;
create index if not exists messages_created_idx on public.messages(created_at);
create index if not exists reports_open_msg_idx on private.reports(message_id) where status = 'open';   -- v1.19
-- v1.19: 아직 지우지 않은 사진·파일만 따로 (보관 기간이 지난 것을 빨리 찾기 — 지우고 나면 목록에서 빠져 작게 유지됨)
create index if not exists messages_media_pending_idx on public.messages(room_id, created_at)
  where kind in ('image', 'file') and media_gone_at is null;
create index if not exists profiles_created_idx on public.profiles(created_at);

-- 1:1 문의 (회원 ↔ 관리자)
create table if not exists private.inquiries (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  category     text not null check (category in ('use', 'bug', 'account', 'suggest', 'other')),
  title        text not null check (char_length(title) between 1 and 60),
  status       text not null default 'open' check (status in ('open', 'answered', 'closed')),
  user_unread  boolean not null default false,
  admin_unread boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists inquiries_user_idx on private.inquiries(user_id, id desc);
create index if not exists inquiries_status_idx on private.inquiries(status, updated_at desc);
revoke all on private.inquiries from public, anon, authenticated;

create table if not exists private.inquiry_messages (
  id         bigint generated always as identity primary key,
  inquiry_id bigint not null references private.inquiries(id) on delete cascade,
  sender_id  uuid references public.profiles(id) on delete set null,
  from_admin boolean not null default false,
  body       text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists inquiry_messages_inq_idx on private.inquiry_messages(inquiry_id, id);
revoke all on private.inquiry_messages from public, anon, authenticated;
alter table private.app_settings add column if not exists words_seeded boolean not null default false;
do $$
begin
  if not coalesce((select words_seeded from private.app_settings where id = 1), true) then
    insert into private.banned_words (word)
    select unnest(array['씨발', '시발', '씨바', '씨팔', 'ㅅㅂ', 'ㅆㅂ', '병신', 'ㅄ', '븅신', '개새끼', '개새기', '개색기', '개세끼',
                        '좆', '존나', '지랄', 'ㅈㄹ', '염병', '썅', '느금마', '니애미', '니미럴', '미친놈', '미친년', '창녀', '걸레년',
                        'fuck', 'shit', 'bitch', 'asshole'])
    on conflict do nothing;
    update private.app_settings set words_seeded = true where id = 1;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 2. 보조 함수 (보안 정책에서 사용)
-- ---------------------------------------------------------------------

-- 내 계정이 사용 가능한 상태인가? (승인 대기·정지면 false)
create or replace function public.is_active()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and status = 'active');
$$;

-- 이 회원이 사용 중인 상태인가?
create or replace function public.is_active_user(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = p_user and status = 'active');
$$;

-- 내가 관리자인가?
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and is_admin and status = 'active');
$$;

-- 내가 이 방의 참여자인가? (사용 가능한 계정일 때만)
create or replace function public.is_room_member(p_room uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from room_members m join profiles p on p.id = m.user_id
     where m.room_id = p_room and m.user_id = auth.uid() and p.status = 'active'
  );
$$;

-- 저장소 경로(첫 폴더 = 방 ID) 용: 문자열로 받아 안전하게 비교
create or replace function public.is_room_member_text(p_room text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from room_members m join profiles p on p.id = m.user_id
     where m.room_id::text = p_room and m.user_id = auth.uid() and p.status = 'active'
  );
$$;

-- v1.12: 이 메시지를 볼 수 있나? (참여자이고, 내가 들어온 뒤의 메시지)
create or replace function public.can_see_message(p_room uuid, p_id bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from room_members m join profiles p on p.id = m.user_id
     where m.room_id = p_room and m.user_id = auth.uid() and p.status = 'active' and p_id > m.history_from
  );
$$;

-- v1.12: 채팅 사진·파일을 볼 수 있나? (내가 볼 수 있는 메시지에 담긴 파일이거나, 내가 올린 파일)
create or replace function public.can_read_chat_object(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from room_members m
      join profiles p on p.id = m.user_id and p.status = 'active'
      join messages g on g.room_id = m.room_id
     where m.user_id = auth.uid()
       and m.room_id::text = split_part(p_name, '/', 1)
       and g.kind in ('image', 'file')
       and (case when g.kind = 'file' then g.content::jsonb ->> 'path' else g.content end) = p_name
       and g.id > m.history_from
  ) or (
    split_part(p_name, '/', 2) like auth.uid()::text || '-%'
    and public.is_room_member_text(split_part(p_name, '/', 1))
  );
$$;

-- v1.12: 내가 방금 비운 방의 파일인가? (마지막으로 나간 사람이 10분 안에 정리)
create or replace function public.can_cleanup_folder(p_folder text)
returns boolean language sql stable security definer set search_path = public, private as $$
  select exists (
    select 1 from private.room_cleanup c
     where c.room_id::text = p_folder and c.user_id = auth.uid() and c.at > now() - interval '10 minutes'
  ) and not exists (select 1 from rooms r where r.id::text = p_folder);
$$;

-- v1.12: 없어진 방에 남은 파일인가? (관리자 정리용)
create or replace function public.is_orphan_folder(p_folder text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() and not exists (select 1 from rooms r where r.id::text = p_folder);
$$;

-- 이 사람과 같은 방에 있는가?
create or replace function public.shares_room_with(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_active() and exists (
    select 1 from room_members a
    join room_members b on a.room_id = b.room_id
    join rooms r on r.id = a.room_id and not r.is_notice   -- v1.22: 공지 방(모든 회원이 들어 있음)은 빼기 → 모르는 회원 정보가 보이지 않게
    where a.user_id = auth.uid() and b.user_id = p_user
  );
$$;

-- 공지 방인가?
create or replace function public.is_notice_room(p_room uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_notice from rooms where id = p_room), false);
$$;

-- 서로 친구인가? (둘 다 상대를 친구로 추가한 상태)
create or replace function public.is_mutual_friend(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from friends where user_id = p_a and friend_id = p_b)
     and exists (select 1 from friends where user_id = p_b and friend_id = p_a);
$$;

-- 이 방에 글을 쓸 수 있는가? (참여자여야 하고, 1:1 방은 서로 친구일 때만, 공지 방은 불가)
create or replace function public.can_post(p_room uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_room_member(p_room) and coalesce((
    select case
             when r.is_notice then false
             when r.dm_key is null then true
             else public.is_mutual_friend(auth.uid(), (
                    select x::uuid from unnest(string_to_array(r.dm_key, ':')) as x
                     where x <> auth.uid()::text limit 1))
           end
      from rooms r where r.id = p_room), false);
$$;

-- 저장소 경로용: 문자열을 안전하게 확인
create or replace function public.can_post_text(p_room text)
returns boolean language sql stable security definer set search_path = public as $$
  select case when p_room ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then public.can_post(p_room::uuid) else false end;
$$;

-- 휴대폰 번호 정리: 숫자만 남기고 +82 를 0 으로 (휴대폰 번호가 아니면 null)
create or replace function public.norm_phone(p text)
returns text language sql immutable set search_path = public as $$
  select case when d ~ '^01[016789][0-9]{7,8}$' then d end
    from (select case when x like '8201%' then substr(x, 3)
                      when x like '821%'  then '0' || substr(x, 3)
                      else x end as d
            from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as x) a) b;
$$;

-- 번호 조회 사용량 차감 (하루 3000건까지)
create or replace function public.use_lookup_quota(p_n integer)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_used integer;
begin
  insert into private.lookup_quota (user_id, day, used) values (auth.uid(), current_date, greatest(p_n, 0))
  on conflict (user_id, day) do update set used = private.lookup_quota.used + excluded.used
  returning used into v_used;
  if v_used > 3000 then
    raise exception '오늘은 더 이상 번호를 확인할 수 없어요. 내일 다시 시도해 주세요';
  end if;
  delete from private.lookup_quota where day < current_date - 1;
end;
$$;

-- 공지 방에 회원 추가 (공지 방이 있을 때만, 지난 공지는 읽은 것으로 처리)
create or replace function public.join_notice_room(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_room uuid;
begin
  select id into v_room from rooms where is_notice;
  if v_room is null then return; end if;
  insert into room_members (room_id, user_id, last_read_id)
  values (v_room, p_user, (select coalesce(max(id), 0) from messages where room_id = v_room))
  on conflict (room_id, user_id) do nothing;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. 가입 시 프로필 자동 생성 (승인제가 켜져 있으면 '승인 대기'로)
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_username text := lower(coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)));
  v_name     text := coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''), v_username);
  v_status   text := case when coalesce((select require_approval from private.app_settings where id = 1), false)
                          then 'pending' else 'active' end;
begin
  insert into public.profiles (id, username, display_name, status, terms_agreed_at)
  values (new.id, v_username, left(v_name, 20), v_status,
          case when new.raw_user_meta_data->>'agree_terms' = 'yes' then now() end);   -- v1.17: 가입 때 약관 동의
  if v_status = 'active' then perform public.join_notice_room(new.id); end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- 4. 메시지가 올라오면: 방 미리보기 갱신 + 보낸 사람은 읽음 처리
--    + 1:1 방에서 나갔던 상대가 있으면 다시 방에 넣어 줌
-- ---------------------------------------------------------------------
create or replace function public.on_message_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_dm_key text;
begin
  update rooms
     set last_message = case new.kind when 'image' then '사진' when 'sticker' then '이모티콘'
                                      when 'file' then '파일' when 'contact' then '연락처' else left(new.content, 100) end,
         last_message_at = new.created_at
   where id = new.room_id
  returning dm_key into v_dm_key;

  if new.sender_id is not null then
    update room_members
       set last_read_id = greatest(last_read_id, new.id)
     where room_id = new.room_id and user_id = new.sender_id;
  end if;

  if v_dm_key is not null then
    insert into room_members (room_id, user_id, last_read_id, history_from)
    select new.room_id, x::uuid, new.id - 1, new.id - 1   -- 다시 들어온 사람은 이 메시지부터 보임
      from unnest(string_to_array(v_dm_key, ':')) as x
     where exists (select 1 from profiles p where p.id::text = x)
    on conflict (room_id, user_id) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists messages_after_insert on public.messages;
create trigger messages_after_insert
  after insert on public.messages
  for each row execute function public.on_message_insert();

-- 친구로 추가하면 추천 목록에서 정리
-- v1.7: 상대가 아직 나를 추가하지 않았으면 → 상대에게 "친구 요청" 알림 (앱 안 + 앱을 닫아도 오는 알림)
create or replace function public.on_friend_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from friend_suggestions where user_id = new.user_id and suggested_id = new.friend_id;
  if not exists (select 1 from friends where user_id = new.friend_id and friend_id = new.user_id)
     and not exists (select 1 from private.blocks b where b.user_id = new.friend_id and b.blocked_id = new.user_id) then   -- v1.17: 나를 차단한 사람에겐 요청 알림 없음
    perform public.notify_friend_request(new.user_id, new.friend_id);
  end if;
  return new;
end;
$$;

create or replace function public.notify_friend_request(p_from uuid, p_to uuid)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  v_name    text;
  v_user    text;
  v_url     text;
  v_secret  text;
  v_preview boolean;
  v_subs    jsonb;
begin
  -- 하루에 한 번만
  if exists (select 1 from private.friend_request_log
              where from_id = p_from and to_id = p_to and sent_at > now() - interval '1 day') then
    return;
  end if;
  -- v1.22: 한 사람이 보내는 친구 요청 알림은 하루 50건까지 (친구 추가는 되지만 알림은 안 감)
  if (select count(*) from private.friend_request_log where from_id = p_from and sent_at > now() - interval '1 day') >= 50 then
    return;
  end if;
  insert into private.friend_request_log (from_id, to_id, sent_at) values (p_from, p_to, now())
  on conflict (from_id, to_id) do update set sent_at = excluded.sent_at;

  select display_name, username into v_name, v_user from profiles where id = p_from;

  -- 앱이 열려 있으면 바로 표시 (실시간)
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    begin
      perform realtime.send(jsonb_build_object('from_id', p_from, 'display_name', v_name, 'username', v_user),
                            'friend', 'user:' || p_to::text, true);
    exception when others then null;
    end;
  end if;

  -- 앱을 닫아도 오는 알림 (push-setup.sql 설정을 마친 경우)
  if to_regclass('private.push_config') is null then return; end if;
  select function_url, secret, show_preview into v_url, v_secret, v_preview from private.push_config where id = 1;
  if v_url is null or v_url like '%YOUR_PROJECT_REF%' then return; end if;
  select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'preview', to_jsonb(s)->>'preview', 'popup', to_jsonb(s)->'popup'))
    into v_subs
    from push_subscriptions s join profiles p on p.id = s.user_id and p.status = 'active'
   where s.user_id = p_to;
  if v_subs is null then return; end if;
  perform net.http_post(
    url := v_url,
    body := jsonb_build_object('subs', v_subs, 'title', '친구 요청',
              'body', case when coalesce(v_preview, true)
                           then coalesce(v_name, '누군가') || '님이 나를 친구로 추가했어요. 나도 추가하면 대화할 수 있어요.'
                           else '새 친구 요청이 있어요.' end,
              'none_body', '새 친구 요청이 있어요.'),   -- v1.39: 이 기기는 '알림 내용 표시 안 함'
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    timeout_milliseconds := 8000
  );
exception when others then
  raise warning 'notify_friend_request 실패: %', sqlerrm;   -- 알림 문제로 친구 추가가 막히면 안 됨
end;
$$;
drop trigger if exists friends_after_insert on public.friends;
create trigger friends_after_insert
  after insert on public.friends
  for each row execute function public.on_friend_insert();

-- 새 메시지 알림 (앱을 닫아도 오는 알림) — push-setup.sql 로 알림 설정을 마친 경우에만 동작
--   알림 설정 전에는 이 함수가 쓰이지 않아요.
create or replace function public.notify_push()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare
  v_url     text;
  v_secret  text;
  v_preview boolean;
  v_subs    jsonb;
  v_name    text;
  v_room    rooms%rowtype;
  v_title   text;
  v_body    text;
begin
  if new.kind = 'system' or new.sender_id is null then return new; end if;
  if to_regclass('private.push_config') is null then return new; end if;

  select function_url, secret, show_preview into v_url, v_secret, v_preview from private.push_config where id = 1;
  if v_url is null or v_url like '%YOUR_PROJECT_REF%' then return new; end if;

  select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'preview', to_jsonb(s)->>'preview', 'popup', to_jsonb(s)->'popup'))
    into v_subs
    from push_subscriptions s
    join room_members m on m.user_id = s.user_id and m.room_id = new.room_id
    join profiles p on p.id = s.user_id and p.status = 'active'
   where s.user_id <> new.sender_id
     -- v1.15: 이 방 알림을 꺼 둔 사람은 빼기
     and not exists (select 1 from private.room_mutes x where x.room_id = new.room_id and x.user_id = s.user_id)
     -- v1.17: 보낸 사람을 차단한 사람은 빼기
     and not exists (select 1 from private.blocks b where b.user_id = s.user_id and b.blocked_id = new.sender_id);
  if v_subs is null then return new; end if;

  select display_name into v_name from profiles where id = new.sender_id;
  select * into v_room from rooms where id = new.room_id;

  v_title := coalesce(v_name, '새 메시지');
  if v_room.is_notice then v_title := '끼리톡 공지사항';
  elsif v_room.is_group then v_title := v_title || ' · ' || coalesce(v_room.title, '단체방'); end if;

  if not coalesce(v_preview, true) then
    v_title := '끼리톡';
    v_body  := '새 메시지가 도착했어요.';
  elsif new.kind = 'image' then
    v_body := '사진을 보냈어요.';
  elsif new.kind = 'sticker' then
    v_body := '이모티콘을 보냈어요.';
  elsif new.kind = 'file' then
    v_body := '파일을 보냈어요.';
  elsif new.kind = 'contact' then
    v_body := '연락처를 보냈어요.';
  else
    v_body := left(new.content, 120);
  end if;

  perform net.http_post(
    url := v_url,
    body := jsonb_build_object(
      'subs', v_subs, 'title', v_title, 'body', v_body,
      'name_body', '새 메시지가 도착했어요.', 'none_body', '새 메시지가 도착했어요.',   -- v1.39: 기기마다 '이름만'·'표시 안 함'
      'room_id', new.room_id, 'message_id', new.id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    timeout_milliseconds := 8000
  );
  return new;
exception when others then
  -- 알림 발송 문제로 메시지 전송이 막히면 안 되므로 오류는 무시
  raise warning 'notify_push 실패: %', sqlerrm;
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. 앱에서 호출하는 기능(RPC)
-- ---------------------------------------------------------------------

-- 내 친구 목록 (사용 중인 회원만, mutual = 상대도 나를 친구로 추가했는지)
drop function if exists public.my_friends();
create function public.my_friends()
returns table (id uuid, username text, display_name text, status_message text, avatar_url text, mutual boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.display_name, p.status_message, p.avatar_url,
         exists (select 1 from friends b where b.user_id = p.id and b.friend_id = auth.uid())
    from friends f join profiles p on p.id = f.friend_id
   where f.user_id = auth.uid() and public.is_active() and p.status = 'active'
   order by p.display_name;
$$;

-- 아이디 또는 휴대폰 번호로 사용자 찾기 (정확히 일치하는 1명, 사용 중인 회원만)
--   번호는 '번호로 나를 찾을 수 있게' 를 켜 둔 회원만 찾을 수 있어요.
--   v1.22: 가입 시각도 돌려줌 (번호로 찾은 계정이 갓 만든 계정이면 앱이 주의 안내)
drop function if exists public.find_user(text);
create function public.find_user(p_username text)
returns table (id uuid, username text, display_name text, status_message text, avatar_url text, created_at timestamptz)
language plpgsql volatile security definer set search_path = public as $$
declare
  v_phone text := public.norm_phone(p_username);
begin
  if not public.is_active() then return; end if;
  if v_phone is not null then
    perform public.use_lookup_quota(1);
    return query
      select p.id, p.username, p.display_name, p.status_message, p.avatar_url, p.created_at
        from user_phones up join profiles p on p.id = up.user_id
       where up.phone = v_phone and (up.findable or up.user_id = auth.uid()) and p.status = 'active'
       limit 1;
  else
    return query
      select p.id, p.username, p.display_name, p.status_message, p.avatar_url, p.created_at
        from profiles p
       where p.status = 'active' and p.username = lower(trim(both '@ ' from p_username))
       limit 1;
  end if;
end;
$$;

-- 내 휴대폰 번호 보기
create or replace function public.get_my_phone()
returns table (phone text, findable boolean)
language sql stable security definer set search_path = public as $$
  select phone, findable from user_phones where user_id = auth.uid();
$$;

-- 내 휴대폰 번호 등록·변경 (빈 값이면 삭제). 승인 대기 중에도 등록 가능
create or replace function public.set_my_phone(p_phone text, p_findable boolean default true)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_me    uuid := auth.uid();
  v_phone text := public.norm_phone(p_phone);
begin
  if v_me is null then raise exception '로그인이 필요해요'; end if;
  if not exists (select 1 from profiles where id = v_me and status <> 'suspended') then
    raise exception '사용할 수 없는 계정이에요';
  end if;
  if coalesce(trim(p_phone), '') = '' then
    delete from user_phones where user_id = v_me;
    return null;
  end if;
  if v_phone is null then raise exception '휴대폰 번호를 정확히 입력해 주세요 (예: 010-1234-5678)'; end if;
  perform public.use_lookup_quota(20);
  -- v1.22: 오류로 끝내면 위의 횟수 기록까지 취소되므로, 표시('!dup')를 돌려줘서 앱이 안내 (번호 확인을 무제한으로 못 하게)
  if exists (select 1 from user_phones where phone = v_phone and user_id <> v_me) then
    return '!dup';
  end if;
  -- 이 번호에 '내 번호예요' 확인 요청이 14일 안에 들어와 있으면 검색 허용을 켤 수 없음
  if exists (select 1 from private.phone_claims c where c.phone = v_phone and c.holder = v_me and c.inquiry_id is not null
              and c.created_at > now() - interval '14 days') then
    p_findable := false;
  end if;
  insert into user_phones (user_id, phone, findable) values (v_me, v_phone, coalesce(p_findable, true))
  on conflict (user_id) do update set phone = excluded.phone, findable = excluded.findable, updated_at = now();
  return v_phone;
end;
$$;

-- '번호로 나를 찾을 수 있게' 켜기·끄기
create or replace function public.set_phone_findable(p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  -- v1.22: '내 번호예요' 확인 요청이 들어온 번호는 14일 동안 검색 허용을 켤 수 없음 (관리자 확인 전까지)
  if coalesce(p_on, true) and exists (
      select 1 from user_phones up join private.phone_claims c on c.phone = up.phone and c.holder = up.user_id
       where up.user_id = auth.uid() and c.inquiry_id is not null and c.created_at > now() - interval '14 days') then
    raise exception '이 번호는 다른 회원이 본인 번호라고 확인을 요청해서, 관리자가 확인할 때까지 검색 허용을 켤 수 없어요. 내 번호가 맞다면 1:1 문의로 알려 주세요';
  end if;
  update user_phones set findable = coalesce(p_on, true), updated_at = now() where user_id = auth.uid();
end;
$$;

-- v1.22: 내 번호를 다른 사람이 먼저 등록했을 때 '내 번호예요' 확인 요청
--   · 그 번호는 바로 번호 검색에서 숨김 (다른 사람이 내 번호로 검색해서 엉뚱한 사람을 찾지 않게)
--   · 관리자에게 1:1 문의로 접수 → 관리자가 확인 후 도용이면 그 회원의 번호를 삭제(회원 관리 → 번호 삭제)
--   · 남용 막기: 한 사람이 하루 3번까지, 같은 번호는 7일에 한 번
create table if not exists private.phone_claims (
  id          bigint generated always as identity primary key,
  phone       text not null,
  claimant    uuid not null references public.profiles(id) on delete cascade,
  holder      uuid references public.profiles(id) on delete set null,
  inquiry_id  bigint references private.inquiries(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists phone_claims_claimant_idx on private.phone_claims(claimant, created_at desc);
create index if not exists phone_claims_phone_idx on private.phone_claims(phone);
revoke all on private.phone_claims from public, anon, authenticated;

drop function if exists public.claim_phone(text);
create function public.claim_phone(p_phone text)
returns text language plpgsql security definer set search_path = public as $$
-- 결과: sent(요청함) / none(등록된 번호 아님) / self(내 번호) / already(이미 요청) / limit(오늘 횟수 다 씀)
--   오류로 끝내지 않고 결과를 돌려줘서 횟수 기록이 취소되지 않게 함 (번호 확인을 무제한으로 못 하게)
declare
  v_me     uuid := auth.uid();
  v_phone  text := public.norm_phone(p_phone);
  v_holder uuid;
  v_inq    bigint;
begin
  if v_me is null or not public.is_active() then raise exception '요청할 수 없는 계정이에요'; end if;
  if v_phone is null then raise exception '휴대폰 번호를 정확히 입력해 주세요 (예: 010-1234-5678)'; end if;
  perform public.use_lookup_quota(50);
  if (select count(*) from private.phone_claims where claimant = v_me and created_at > now() - interval '1 day') >= 5 then
    return 'limit';
  end if;
  select user_id into v_holder from user_phones where phone = v_phone;
  if v_holder = v_me then return 'self'; end if;
  if v_holder is not null and exists (select 1 from private.phone_claims where claimant = v_me and phone = v_phone
                                       and inquiry_id is not null and created_at > now() - interval '7 days') then
    return 'already';
  end if;
  if v_holder is null then
    insert into private.phone_claims (phone, claimant) values (v_phone, v_me);   -- 시도도 하루 횟수에 셈
    return 'none';
  end if;
  update user_phones set findable = false, updated_at = now() where user_id = v_holder;
  delete from friend_suggestions where suggested_id = v_holder;
  insert into private.inquiries (user_id, category, title) values (v_me, 'account', '휴대폰 번호 확인 요청')
  returning id into v_inq;
  insert into private.inquiry_messages (inquiry_id, sender_id, from_admin, body)
  values (v_inq, v_me, false,
    '내 휴대폰 번호(' || regexp_replace(v_phone, '^([0-9]{3})([0-9]{3,4})([0-9]{4})$', '\1-\2-\3') || ')가 다른 계정에 등록돼 있어요. 확인해 주세요.'
    || E'\n\n[자동 접수] 그 번호는 지금부터 번호 검색에서 숨겨졌어요(14일 동안 그 회원이 다시 켤 수 없음). 관리자: 회원 관리에서 이 번호로 검색해 확인하고, 도용이면 그 회원의 번호를 삭제해 주세요.');
  insert into private.phone_claims (phone, claimant, holder, inquiry_id) values (v_phone, v_me, v_holder, v_inq);
  perform public.notify_admins_inquiry();
  return 'sent';
end;
$$;

-- 내 연락처 번호와 일치하는 회원을 추천 친구에 추가 → 일치한 사람 수
--   연락처 번호 자체는 저장하지 않아요 (일치한 회원만 기록)
create or replace function public.match_contacts(p_phones text[], p_names text[] default null)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_n  integer;
begin
  if not public.is_active() then raise exception '사용할 수 없는 계정이에요'; end if;
  if coalesce(cardinality(p_phones), 0) = 0 then return 0; end if;
  if cardinality(p_phones) > 1000 then raise exception '연락처는 한 번에 1000개까지 확인할 수 있어요'; end if;
  perform public.use_lookup_quota(cardinality(p_phones));

  with c as (
    select distinct on (public.norm_phone(ph)) public.norm_phone(ph) as phone,
           nullif(left(trim(p_names[i]), 40), '') as nm
      from unnest(p_phones) with ordinality as t(ph, i)
     where public.norm_phone(ph) is not null
     order by public.norm_phone(ph), i
  ), hit as (
    insert into friend_suggestions (user_id, suggested_id, contact_name)
    select v_me, up.user_id, c.nm
      from c join user_phones up on up.phone = c.phone and up.findable
      join profiles p on p.id = up.user_id and p.status = 'active'
     where up.user_id <> v_me
    on conflict (user_id, suggested_id) do update
      set contact_name = coalesce(excluded.contact_name, friend_suggestions.contact_name)
    returning suggested_id
  )
  select count(*)::int into v_n from hit
   where not exists (select 1 from friends f where f.user_id = v_me and f.friend_id = hit.suggested_id);
  return v_n;
end;
$$;

-- v1.9: 연락처 확인 — 고른 번호마다 결과(가입한 회원·이미 친구 여부)를 돌려줌
--        번호를 등록하고 검색을 허용한 활동 중인 회원만 나오고, 나머지 번호는 결과에 없음
create or replace function public.match_contacts_detail(p_phones text[], p_names text[] default null)
returns table (phone text, id uuid, username text, display_name text, status_message text,
               avatar_url text, is_friend boolean, added_me boolean)
language plpgsql volatile security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_me uuid := auth.uid();
begin
  if not public.is_active() then raise exception '사용할 수 없는 계정이에요'; end if;
  if coalesce(cardinality(p_phones), 0) = 0 then return; end if;
  if cardinality(p_phones) > 1000 then raise exception '연락처는 한 번에 1000개까지 확인할 수 있어요'; end if;
  perform public.use_lookup_quota(cardinality(p_phones));

  -- 아직 친구가 아닌 사람은 추천 친구에도 넣어 둠
  insert into friend_suggestions (user_id, suggested_id, contact_name)
  select distinct on (up.user_id) v_me, up.user_id, nullif(left(trim(p_names[t.i]), 40), '')
    from unnest(p_phones) with ordinality as t(ph, i)
    join user_phones up on up.phone = public.norm_phone(t.ph) and up.findable
    join profiles p on p.id = up.user_id and p.status = 'active'
   where up.user_id <> v_me
     and not exists (select 1 from friends f where f.user_id = v_me and f.friend_id = up.user_id)
   order by up.user_id, t.i
  on conflict (user_id, suggested_id) do update
    set contact_name = coalesce(excluded.contact_name, friend_suggestions.contact_name);

  return query
    select distinct on (up.phone) up.phone, p.id, p.username, p.display_name, p.status_message, p.avatar_url,
           exists (select 1 from friends f where f.user_id = v_me and f.friend_id = p.id),
           exists (select 1 from friends b where b.user_id = p.id and b.friend_id = v_me)
      from unnest(p_phones) as t(ph)
      join user_phones up on up.phone = public.norm_phone(t.ph) and up.findable
      join profiles p on p.id = up.user_id and p.status = 'active'
     where up.user_id <> v_me
     order by up.phone;
end;
$$;

-- 추천 친구 목록 (아직 친구가 아니고, 숨기지 않은 사람. added_me = 상대가 이미 나를 친구로 추가함)
create or replace function public.my_suggestions()
returns table (id uuid, username text, display_name text, status_message text, avatar_url text,
               contact_name text, added_me boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.display_name, p.status_message, p.avatar_url, s.contact_name,
         exists (select 1 from friends b where b.user_id = p.id and b.friend_id = auth.uid())
    from friend_suggestions s join profiles p on p.id = s.suggested_id
   where s.user_id = auth.uid() and not s.dismissed and public.is_active() and p.status = 'active'
     and not exists (select 1 from friends f where f.user_id = auth.uid() and f.friend_id = p.id)
     -- 그 사이 상대가 번호 검색을 막았으면 추천에서도 빠짐
     and exists (select 1 from user_phones up where up.user_id = p.id and up.findable)
   order by s.created_at desc, p.display_name;
$$;

-- 추천 친구 숨기기
create or replace function public.dismiss_suggestion(p_user uuid)
returns void language sql security definer set search_path = public as $$
  update friend_suggestions set dismissed = true where user_id = auth.uid() and suggested_id = p_user;
$$;

-- v1.7: 받은 친구 요청 (나를 친구로 추가했지만 나는 아직 추가하지 않은 사람, 숨긴 요청 제외)
create or replace function public.my_friend_requests()
returns table (id uuid, username text, display_name text, status_message text, avatar_url text, requested_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.display_name, p.status_message, p.avatar_url, f.created_at
    from friends f join profiles p on p.id = f.user_id
   where f.friend_id = auth.uid() and (select public.is_active()) and p.status = 'active'
     and not exists (select 1 from friends m where m.user_id = auth.uid() and m.friend_id = p.id)
     and not exists (select 1 from friend_suggestions s
                      where s.user_id = auth.uid() and s.suggested_id = p.id and s.dismissed)
     and not exists (select 1 from private.blocks b where b.user_id = auth.uid() and b.blocked_id = p.id)   -- v1.17
   order by f.created_at desc
   limit 200;
$$;

-- 친구 요청 숨기기 (상대에게는 알리지 않음)
create or replace function public.dismiss_request(p_user uuid)
returns void language sql security definer set search_path = public as $$
  insert into friend_suggestions (user_id, suggested_id, dismissed)
  select auth.uid(), p_user, true
   where auth.uid() is not null and auth.uid() <> p_user and exists (select 1 from profiles where id = p_user)
  on conflict (user_id, suggested_id) do update set dismissed = true;
$$;

-- 내 채팅방 목록 (안 읽은 수, 참여자 미리보기 4명까지)
--   안 읽은 수는 300까지만 셈 (화면에는 99+ 로 보이므로 그 이상 셀 필요 없음)
drop function if exists public.my_rooms();
create function public.my_rooms()
returns table (
  room_id uuid, is_group boolean, is_notice boolean, title text, last_message text,
  last_message_at timestamptz, unread integer, member_count integer, members jsonb, muted boolean
)
language sql stable security definer set search_path = public as $$
  select r.id, r.is_group, r.is_notice, r.title,
         -- 다시 들어오기 전의 마지막 대화는 미리보기에도 안 보임
         case when me.history_from >= 0 and r.last_message_at < me.joined_at then null else r.last_message end,
         r.last_message_at,
         (select count(*)::int from (
            select 1 from messages m
             where m.room_id = r.id and m.id > me.last_read_id
               and m.kind not in ('system', 'deleted') and m.sender_id is distinct from (select auth.uid())
               and not exists (select 1 from private.blocks b where b.user_id = me.user_id and b.blocked_id = m.sender_id)   -- v1.17
             limit 300) u),
         case when r.is_notice then 0 else (select count(*)::int from room_members x where x.room_id = r.id) end,   -- v1.22: 공지 방은 세지 않음 (회원 수만큼 느려짐)
         case when r.is_notice then '[]'::jsonb else
         coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'display_name', q.display_name, 'avatar_url', q.avatar_url)
                                    order by q.display_name)
                     from (select p.id, p.display_name, p.avatar_url
                             from room_members x join profiles p on p.id = x.user_id
                            where x.room_id = r.id and x.user_id <> (select auth.uid())
                            order by p.display_name limit 4) q), '[]'::jsonb) end,
         exists (select 1 from private.room_mutes x where x.room_id = r.id and x.user_id = me.user_id)
    from room_members me
    join rooms r on r.id = me.room_id
   where me.user_id = (select auth.uid()) and (select public.is_active())
     and (r.is_group or r.last_message is not null)
     -- 1:1 방은 내가 친구로 추가한 사람과의 방만 보임 (모르는 사람의 방은 숨김)
     and (r.dm_key is null or exists (
           select 1 from friends f
            where f.user_id = (select auth.uid()) and f.friend_id::text = any (string_to_array(r.dm_key, ':'))))
   order by r.last_message_at desc;
$$;

-- 1:1 채팅방 열기 (없으면 만들기)
create or replace function public.get_or_create_dm(p_other uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_me   uuid := auth.uid();
  v_key  text;
  v_room uuid;
  v_last bigint;
begin
  if v_me is null then raise exception '로그인이 필요해요'; end if;
  if not public.is_active() then raise exception '사용할 수 없는 계정이에요'; end if;
  if p_other = v_me then raise exception '나와의 1:1 대화는 만들 수 없어요'; end if;
  if not exists (select 1 from profiles where id = p_other and status = 'active') then
    raise exception '대화할 수 없는 사용자예요';
  end if;
  if not public.is_mutual_friend(v_me, p_other) then
    raise exception '서로 친구가 되어야 대화할 수 있어요. 상대방도 나를 친구로 추가해야 해요';
  end if;

  v_key := least(v_me::text, p_other::text) || ':' || greatest(v_me::text, p_other::text);

  insert into rooms (is_group, dm_key, created_by) values (false, v_key, v_me)
  on conflict (dm_key) do nothing
  returning id into v_room;

  if v_room is not null then
    insert into room_members (room_id, user_id) values (v_room, v_me), (v_room, p_other);
  else
    select id into v_room from rooms where dm_key = v_key;
    select coalesce(max(id), 0) into v_last from messages where room_id = v_room;
    insert into room_members (room_id, user_id, last_read_id) values (v_room, v_me, v_last)
    on conflict (room_id, user_id) do nothing;
  end if;

  return v_room;
end;
$$;

-- 단체방 만들기
create or replace function public.create_group(p_title text, p_members uuid[])
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_me    uuid := auth.uid();
  v_room  uuid;
  v_names text;
  v_mine  text;
begin
  if v_me is null then raise exception '로그인이 필요해요'; end if;
  if not public.is_active() then raise exception '사용할 수 없는 계정이에요'; end if;

  insert into rooms (is_group, title, created_by)
  values (true, nullif(left(trim(coalesce(p_title, '')), 30), ''), v_me)
  returning id into v_room;

  insert into room_members (room_id, user_id) values (v_room, v_me);
  insert into room_members (room_id, user_id)
  select v_room, p.id from profiles p
   where p.id = any(p_members) and p.id <> v_me and p.status = 'active'
     and public.is_mutual_friend(v_me, p.id)
  on conflict do nothing;

  if (select count(*) from room_members where room_id = v_room) < 2 then
    raise exception '서로 친구인 사람만 초대할 수 있어요';
  end if;

  select display_name into v_mine from profiles where id = v_me;
  select string_agg(p.display_name, ', ' order by p.display_name) into v_names
    from room_members m join profiles p on p.id = m.user_id
   where m.room_id = v_room and m.user_id <> v_me;

  insert into messages (room_id, sender_id, kind, content)
  values (v_room, null, 'system', left(v_mine || '님이 ' || v_names || '님을 초대했어요.', 2000));

  return v_room;
end;
$$;

-- 단체방에 초대하기
create or replace function public.invite_to_room(p_room uuid, p_members uuid[])
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me    uuid := auth.uid();
  v_last  bigint;
  v_names text;
  v_mine  text;
begin
  if not public.is_room_member(p_room) then
    raise exception '이 방의 참여자가 아니에요';
  end if;
  if public.is_notice_room(p_room) then
    raise exception '공지사항 방에는 초대할 수 없어요';
  end if;
  if not (select is_group from rooms where id = p_room) then
    raise exception '1:1 대화방에는 초대할 수 없어요. 새 단체방을 만들어 주세요';
  end if;

  select coalesce(max(id), 0) into v_last from messages where room_id = p_room;

  with added as (
    insert into room_members (room_id, user_id, last_read_id)
    select p_room, p.id, v_last from profiles p
     where p.id = any(p_members) and p.status = 'active' and public.is_mutual_friend(v_me, p.id)
    on conflict do nothing
    returning user_id
  )
  select string_agg(p.display_name, ', ' order by p.display_name) into v_names
    from added a join profiles p on p.id = a.user_id;

  if v_names is not null then
    select display_name into v_mine from profiles where id = v_me;
    insert into messages (room_id, sender_id, kind, content)
    values (p_room, null, 'system', left(v_mine || '님이 ' || v_names || '님을 초대했어요.', 2000));
  elsif coalesce(cardinality(p_members), 0) > 0 then
    raise exception '서로 친구인 사람만 초대할 수 있어요';
  end if;
end;
$$;

-- 채팅방 나가기
drop function if exists public.leave_room(uuid);
create function public.leave_room(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_me    uuid := auth.uid();
  v_group boolean;
  v_mine  text;
  v_files jsonb := '[]'::jsonb;
begin
  if public.is_notice_room(p_room) then raise exception '공지사항 방은 나갈 수 없어요'; end if;

  delete from room_members where room_id = p_room and user_id = v_me;
  if not found then return jsonb_build_object('left', false); end if;

  if not exists (select 1 from room_members where room_id = p_room) then
    -- 아무도 없으면 방과 메시지·공감 삭제 + 사진·파일 목록을 돌려줘서 앱이 저장 공간에서도 지움
    begin
      select coalesce(jsonb_agg(jsonb_build_object('b', o.bucket_id, 'n', o.name)), '[]'::jsonb) into v_files
        from storage.objects o
       where o.bucket_id in ('chat-images', 'chat-files') and o.name like p_room::text || '/%';
      if jsonb_array_length(v_files) > 0 then
        insert into private.room_cleanup (room_id, user_id, at) values (p_room, v_me, now())
        on conflict (room_id, user_id) do update set at = excluded.at;
      end if;
      delete from private.room_cleanup where at < now() - interval '1 day';
    exception when others then v_files := '[]'::jsonb;
    end;
    delete from rooms where id = p_room;
    return jsonb_build_object('left', true, 'room_deleted', true, 'files', v_files);
  end if;

  select is_group into v_group from rooms where id = p_room;
  if v_group then
    -- 방장이 나가면 가장 먼저 들어온 사람이 방장이 됨
    update rooms set created_by = (select user_id from room_members where room_id = p_room
                                    order by joined_at, user_id limit 1)
     where id = p_room and (created_by = v_me or created_by is null);
    select display_name into v_mine from profiles where id = v_me;
    insert into messages (room_id, sender_id, kind, content)
    values (p_room, null, 'system', v_mine || '님이 나갔어요.');
  end if;
  return jsonb_build_object('left', true, 'room_deleted', false);
end;
$$;

-- v1.7: 단체방에서 내보내기 (방장 또는 관리자만)
create or replace function public.kick_from_room(p_room uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me    uuid := auth.uid();
  v_room  rooms%rowtype;
  v_mine  text;
  v_name  text;
begin
  if not public.is_room_member(p_room) then raise exception '이 방의 참여자가 아니에요'; end if;
  select * into v_room from rooms where id = p_room;
  if v_room.is_notice then raise exception '공지사항 방에서는 내보낼 수 없어요'; end if;
  if not v_room.is_group then raise exception '1:1 대화방에서는 내보낼 수 없어요'; end if;
  if v_room.created_by is distinct from v_me and not public.is_admin() then
    raise exception '방장만 내보낼 수 있어요';
  end if;
  if p_user = v_me then raise exception '나 자신은 내보낼 수 없어요. 채팅방 나가기를 이용해 주세요'; end if;

  delete from room_members where room_id = p_room and user_id = p_user;
  if not found then raise exception '이미 이 방에 없는 사람이에요'; end if;

  select display_name into v_mine from profiles where id = v_me;
  select display_name into v_name from profiles where id = p_user;
  insert into messages (room_id, sender_id, kind, content)
  values (p_room, null, 'system', left(coalesce(v_mine, '방장') || '님이 ' || coalesce(v_name, '(알 수 없음)') || '님을 내보냈어요.', 2000));

  -- 내보낸 사람의 앱에 바로 알림 (열려 있으면 그 방을 닫음)
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    begin
      perform realtime.send(jsonb_build_object('room_id', p_room, 'title', v_room.title), 'kicked', 'user:' || p_user::text, true);
    exception when others then null;
    end;
  end if;
end;
$$;

-- v1.47: 단체방 이름 바꾸기 (방장 또는 관리자) — 모든 참여자 화면에 바로 반영 + 대화방에 안내 한 줄
--   빈칸으로 저장하면 이름을 지움 → 참여자 이름으로 보임. 금칙어는 rooms_mask_words 트리거가 가림
create or replace function public.rename_room(p_room uuid, p_title text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_me    uuid := auth.uid();
  v_room  rooms%rowtype;
  v_title text := nullif(btrim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g')), '');
  v_new   text;
  v_mine  text;
  m       record;
begin
  if v_me is null then raise exception '로그인이 필요해요'; end if;
  if not public.is_room_member(p_room) then raise exception '이 방의 참여자가 아니에요'; end if;
  select * into v_room from rooms where id = p_room;
  if not found then raise exception '채팅방을 찾을 수 없어요'; end if;
  if v_room.is_notice then raise exception '공지사항 방의 이름은 바꿀 수 없어요'; end if;
  if not v_room.is_group then raise exception '1:1 대화방의 이름은 바꿀 수 없어요'; end if;
  if v_room.created_by is distinct from v_me and not public.is_admin() then
    raise exception '방장만 채팅방 이름을 바꿀 수 있어요';
  end if;
  if v_title is not null and char_length(v_title) > 30 then raise exception '채팅방 이름은 30자까지 쓸 수 있어요'; end if;
  if v_title is not distinct from v_room.title then
    return jsonb_build_object('ok', true, 'title', v_room.title, 'changed', false);
  end if;

  update rooms set title = v_title where id = p_room returning title into v_new;

  select display_name into v_mine from profiles where id = v_me;
  insert into messages (room_id, sender_id, kind, content)
  values (p_room, null, 'system', left(case when v_new is null
      then coalesce(v_mine, '방장') || '님이 채팅방 이름을 지웠어요. 참여자 이름으로 보여요.'
      else coalesce(v_mine, '방장') || '님이 채팅방 이름을 ''' || v_new || '''(으)로 바꿨어요.' end, 2000));

  -- 참여자들의 앱에 바로 알림 (목록·대화방 제목을 바꿈)
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    for m in select user_id from room_members where room_id = p_room loop
      begin
        perform realtime.send(jsonb_build_object('room_id', p_room, 'title', v_new), 'room_title', 'user:' || m.user_id::text, true);
      exception when others then null;
      end;
    end loop;
  end if;
  return jsonb_build_object('ok', true, 'title', v_new, 'changed', true);
end;
$$;

-- 읽음 처리 (방에 들어와 있을 때 호출)
--   이미 다 읽었으면 아무것도 쓰지 않음 (불필요한 쓰기·실시간 전송 방지)
create or replace function public.mark_read(p_room uuid)
returns void language sql security definer set search_path = public as $$
  update room_members m
     set last_read_id = v.mx
    from (select coalesce(max(id), 0) as mx from messages where room_id = p_room) v
   where m.room_id = p_room and m.user_id = auth.uid() and m.last_read_id < v.mx;
$$;

-- v1.8: 내가 보낸 메시지 삭제 → 모든 사람 화면에 "삭제된 메시지예요" 로 남음
-- v1.12: 이미 대화가 있는 방에 들어오면(다시 들어오기·나중에 초대) 그 뒤의 대화만 보이게
--        공지방은 지난 공지도 모두 보임. 값을 직접 넣은 경우(1:1 방 자동 복귀)는 그대로 둠
create or replace function public.set_history_from()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.history_from < 0 and not public.is_notice_room(new.room_id) then
    select coalesce(max(id), 0) into new.history_from from messages where room_id = new.room_id;
  end if;
  return new;
end;
$$;
drop trigger if exists room_members_history on public.room_members;
create trigger room_members_history before insert on public.room_members
  for each row execute function public.set_history_from();

-- v1.11: 답장은 같은 방의 글에만 (다른 방 메시지를 가리키면 답장 표시 없이 저장)
create or replace function public.check_reply_to()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.reply_to is not null and (new.kind <> 'text' or not exists (
       select 1 from messages g join room_members m on m.room_id = g.room_id and m.user_id = new.sender_id
        where g.id = new.reply_to and g.room_id = new.room_id and g.kind <> 'system' and g.id > m.history_from)) then
    new.reply_to := null;
  end if;
  return new;
end;
$$;
drop trigger if exists messages_reply_check on public.messages;
create trigger messages_reply_check before insert on public.messages
  for each row execute function public.check_reply_to();

-- v1.11: 공감 누르기 (같은 걸 다시 누르거나 p_emoji 가 null 이면 취소, 다른 걸 누르면 바꿈)
create or replace function public.react_message(p_id bigint, p_emoji text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_m   messages%rowtype;
  v_cur text;
  v_new text;
begin
  if not public.is_active() then raise exception '사용할 수 없는 계정이에요'; end if;
  if p_emoji is not null and p_emoji not in ('heart', 'like', 'laugh', 'wow', 'sad', 'check') then
    raise exception '지원하지 않는 공감이에요';
  end if;
  select * into v_m from messages where id = p_id;
  if not found or not public.can_see_message(v_m.room_id, p_id) then raise exception '메시지를 찾을 수 없어요'; end if;
  if v_m.kind in ('system', 'deleted') then raise exception '공감할 수 없는 메시지예요'; end if;
  if not public.is_notice_room(v_m.room_id) and not public.can_post(v_m.room_id) then
    raise exception '서로 친구여야 공감할 수 있어요';
  end if;

  select emoji into v_cur from message_reactions where message_id = p_id and user_id = auth.uid();
  if p_emoji is null or p_emoji = v_cur then
    delete from message_reactions where message_id = p_id and user_id = auth.uid();
    v_new := null;
  else
    insert into message_reactions (message_id, room_id, user_id, emoji)
    values (p_id, v_m.room_id, auth.uid(), p_emoji)
    on conflict (message_id, user_id) do update set emoji = excluded.emoji, created_at = now();
    v_new := p_emoji;
  end if;

  -- 참여자 화면에 바로 반영 (회원이 아주 많은 공지방은 화면을 열 때 불러옴)
  if v_new is distinct from v_cur and to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null
     and not (public.is_notice_room(v_m.room_id)
              and (select count(*) from (select 1 from room_members where room_id = v_m.room_id limit 101) x) > 100) then
    begin
      perform realtime.send(jsonb_build_object('message_id', p_id, 'room_id', v_m.room_id, 'user_id', auth.uid(), 'emoji', v_new),
                            'reaction', 'user:' || m.user_id::text, true)
         from room_members m where m.room_id = v_m.room_id and m.user_id <> auth.uid();   -- v1.19: 누른 사람은 화면에 이미 반영됨
    exception when others then null;
    end;
  end if;
  return v_new;
end;
$$;

create or replace function public.delete_message(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_m messages%rowtype;
begin
  select * into v_m from messages where id = p_id;
  if not found then raise exception '메시지를 찾을 수 없어요'; end if;
  if v_m.sender_id is distinct from auth.uid() then raise exception '내가 보낸 메시지만 삭제할 수 있어요'; end if;
  if not public.is_room_member(v_m.room_id) then raise exception '이 방의 참여자가 아니에요'; end if;
  if not public.can_see_message(v_m.room_id, p_id) then raise exception '메시지를 찾을 수 없어요'; end if;
  perform public.erase_message(p_id);   -- v1.17: 삭제 처리는 관리자 신고 처리와 같은 함수로
end;
$$;

-- v1.24: 내가 보낸 글 수정 (보낸 지 24시간 안, 한 메시지에 10번까지, 글 메시지만)
--   수정 전 내용은 신고 처리(수정으로 증거를 없애는 것 막기)를 위해 메시지가 남아 있는 동안만 따로 보관
create table if not exists private.message_edits (
  id          bigint generated always as identity primary key,
  message_id  bigint not null references public.messages(id) on delete cascade,
  old_content text not null,
  edited_at   timestamptz not null default now()
);
create index if not exists message_edits_msg_idx on private.message_edits(message_id);
revoke all on private.message_edits from public, anon, authenticated;

drop function if exists public.edit_message(bigint, text);
create function public.edit_message(p_id bigint, p_content text)
returns table (content text, edited_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  v_m    messages%rowtype;
  v_new  text := btrim(coalesce(p_content, ''));
  v_last bigint;
  v_at   timestamptz := now();
begin
  select * into v_m from messages m where m.id = p_id;
  if not found or not public.can_see_message(v_m.room_id, p_id) then raise exception '메시지를 찾을 수 없어요'; end if;
  if v_m.sender_id is distinct from auth.uid() then raise exception '내가 보낸 메시지만 수정할 수 있어요'; end if;
  if v_m.kind <> 'text' then raise exception '글 메시지만 수정할 수 있어요'; end if;
  if v_m.created_at < now() - interval '24 hours' then raise exception '보낸 지 24시간이 지난 메시지는 수정할 수 없어요'; end if;
  if not public.can_post(v_m.room_id) then raise exception '이 대화방에는 글을 쓸 수 없어요'; end if;
  if v_new = '' then raise exception '내용을 입력해 주세요'; end if;
  if char_length(v_new) > 2000 then raise exception '2000자까지 쓸 수 있어요'; end if;
  v_new := public.mask_banned(v_new);
  if v_new = v_m.content then return query select v_m.content, v_m.edited_at; return; end if;
  if (select count(*) from private.message_edits e where e.message_id = p_id) >= 10 then
    raise exception '한 메시지는 10번까지 수정할 수 있어요';
  end if;
  insert into private.message_edits (message_id, old_content) values (p_id, v_m.content);
  update messages m set content = v_new, edited_at = v_at where m.id = p_id;
  -- 방의 마지막 메시지였다면 목록 미리보기도 바꿈
  select max(x.id) into v_last from messages x where x.room_id = v_m.room_id and x.kind <> 'system';
  if v_last = p_id then update rooms r set last_message = left(v_new, 100) where r.id = v_m.room_id; end if;
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    begin
      perform realtime.send(jsonb_build_object('id', p_id, 'room_id', v_m.room_id, 'content', v_new, 'edited_at', v_at, 'last', v_last = p_id),
                            'edited', 'user:' || rm.user_id::text, true)
         from room_members rm where rm.room_id = v_m.room_id and rm.user_id is distinct from auth.uid();
    exception when others then null;
    end;
  end if;
  return query select v_new, v_at;
end;
$$;

-- 최근 접속 시각 기록 (앱을 열 때 호출)
drop function if exists public.touch_last_seen();
create function public.touch_last_seen()
returns void language plpgsql security definer set search_path = public as $$
begin
  update profiles set last_seen_at = now() where id = auth.uid();
  -- v1.18: 오늘 접속한 회원 기록 (현황판) + 400일 지난 기록 정리
  if to_regclass('private.daily_active') is not null and auth.uid() is not null
     and exists (select 1 from profiles where id = auth.uid() and status = 'active') then
    execute 'insert into private.daily_active (day, user_id) values (public.kst_today(), $1) on conflict do nothing' using auth.uid();
    execute 'delete from private.daily_active where day < public.kst_today() - 400';
  end if;
  -- v1.17: 처리한 지 1년 지난 신고 기록 삭제 (앱을 여는 김에 정리 — 따로 예약 작업이 필요 없게)
  if to_regclass('private.reports') is not null then
    execute 'delete from private.reports where status = ''done'' and handled_at < now() - interval ''1 year''';
  end if;
  -- v1.41: 비밀번호 찾기 기록 정리 (시도 2일 · 요청 30일)
  if to_regprocedure('public.cleanup_recovery()') is not null then
    begin perform public.cleanup_recovery(); exception when others then null; end;
  end if;
  -- v1.21: 보관 기간이 지난 글 지우기 (2분에 한 번, 조금씩 — 따로 예약 작업이 필요 없게)
  --        정리가 늦어지거나 실패해도 앱 열기(접속 기록)는 그대로 되게 따로 감쌈
  if to_regprocedure('public.purge_old_messages(integer, boolean)') is not null then
    begin
      perform public.purge_old_messages(1000, false);
    exception when query_canceled or others then null;
    end;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 6. 관리자 전용 기능 (관리자가 아니면 모두 거부)
-- ---------------------------------------------------------------------
create or replace function public.admin_guard()
returns uuid language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '관리자만 사용할 수 있어요'; end if;
  return auth.uid();
end;
$$;

-- 회원 목록 (검색: 아이디·이름·휴대폰 번호 일부)
drop function if exists public.admin_list_users(text);
create function public.admin_list_users(p_query text default null)
returns table (
  id uuid, username text, display_name text, avatar_url text, status text, is_admin boolean,
  created_at timestamptz, last_seen_at timestamptz, friend_count integer, room_count integer, phone text
)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return query
  select p.id, p.username, p.display_name, p.avatar_url, p.status, p.is_admin,
         p.created_at, p.last_seen_at,
         (select count(*)::int from friends f where f.user_id = p.id),
         (select count(*)::int from room_members m join rooms r on r.id = m.room_id
           where m.user_id = p.id and not r.is_notice),
         up.phone
    from profiles p left join user_phones up on up.user_id = p.id
   where p_query is null or p_query = ''
      or p.username ilike '%' || p_query || '%' or p.display_name ilike '%' || p_query || '%'
      or (regexp_replace(p_query, '[^0-9]', '', 'g') <> '' and up.phone like '%' || regexp_replace(p_query, '[^0-9]', '', 'g') || '%')
   order by (p.status = 'pending') desc, p.created_at desc;
end;
$$;

-- 회원 상태 변경: active(승인·정지 해제) / suspended(정지)
create or replace function public.admin_set_status(p_user uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me  uuid := public.admin_guard();
  v_old text;
begin
  if p_status not in ('active', 'suspended') then raise exception '잘못된 상태예요'; end if;
  if p_user = v_me then raise exception '내 계정의 상태는 바꿀 수 없어요'; end if;
  if p_status = 'suspended' and to_regprocedure('public.admin_suspend(uuid,integer,text)') is not null then
    perform public.admin_suspend(p_user, null, '');   -- v1.18: 정지는 제재 이력이 남는 한 곳에서 (영구 정지)
    return;
  end if;
  select status into v_old from profiles where id = p_user;
  update profiles set status = p_status, suspended_until = null where id = p_user;   -- v1.18: 여기서 정지하면 영구 정지
  if not found then raise exception '회원을 찾을 수 없어요'; end if;
  -- v1.18: 제재 이력 남기기
  if to_regclass('private.sanctions') is not null and v_old is distinct from p_status then
    insert into private.sanctions (user_id, admin_id, action)
    values (p_user, v_me, case when p_status = 'suspended' then 'suspend' when v_old = 'pending' then 'approve' else 'unsuspend' end);
  end if;

  if p_status = 'suspended' then
    update auth.users set banned_until = 'infinity'::timestamptz where id = p_user;  -- 로그인 차단
    if to_regclass('public.push_subscriptions') is not null then
      execute 'delete from public.push_subscriptions where user_id = $1' using p_user;
    end if;
  else
    update auth.users set banned_until = null where id = p_user;
    perform public.join_notice_room(p_user);
  end if;
end;
$$;

-- 회원의 휴대폰 번호 지우기 (남의 번호를 잘못 등록한 경우 등)
create or replace function public.admin_clear_phone(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.admin_guard();
  delete from user_phones where user_id = p_user;
  delete from friend_suggestions where suggested_id = p_user;
end;
$$;

-- 관리자 지정 / 해제
create or replace function public.admin_set_admin(p_user uuid, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.admin_guard();
begin
  if p_user = v_me and not p_on then raise exception '내 관리자 권한은 해제할 수 없어요'; end if;
  update profiles set is_admin = p_on where id = p_user and status = 'active';
  if not found then raise exception '사용 중인 회원만 관리자로 지정할 수 있어요'; end if;
end;
$$;

-- 비밀번호 초기화 → 임시 비밀번호를 돌려줌 (관리자가 회원에게 전달)
create or replace function public.admin_reset_password(p_user uuid)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  v_chars text := 'abcdefghjkmnpqrstuvwxyz23456789';
  v_pw    text := '';
  v_bytes bytea := extensions.gen_random_bytes(8);
begin
  perform public.admin_guard();
  perform pg_advisory_xact_lock(hashtext('pwreset:' || p_user::text));   -- 같은 회원을 동시에 처리하지 않게
  for i in 0..7 loop
    v_pw := v_pw || substr(v_chars, 1 + (get_byte(v_bytes, i) % length(v_chars)), 1);
  end loop;
  update auth.users
     set encrypted_password = extensions.crypt(v_pw, extensions.gen_salt('bf')), updated_at = now()
   where id = p_user;
  if not found then raise exception '회원을 찾을 수 없어요'; end if;
  -- v1.41: 임시 비밀번호로 로그인하면 새 비밀번호로 바꾸라고 안내 + 이 회원의 '비밀번호 찾기 요청'은 처리됨으로
  insert into private.temp_passwords (user_id) values (p_user) on conflict (user_id) do update set at = now();
  update private.pw_requests set status = 'done', handled_at = now(), handled_by = auth.uid(), device = null where user_id = p_user and status in ('open', 'approved');
  delete from private.known_devices where user_id = p_user;
  if to_regclass('auth.sessions') is not null then execute 'delete from auth.sessions where user_id = $1' using p_user; end if;   -- 로그인된 기기는 모두 로그아웃
  perform public.admin_log_action('reset_password', p_user::text);
  begin
    perform public.push_to_users(array[p_user], '비밀번호가 바뀌었어요', '운영팀이 임시 비밀번호로 바꿨어요. 직접 요청하지 않았다면 1:1 문의로 알려 주세요.');
  exception when others then null;
  end;
  return v_pw;
end;
$$;

-- ---------------------------------------------------------------------
-- v1.41: 비밀번호를 잊었을 때
--   ① 복구 코드: 회원이 미리 만들어 둔 코드(12자리)로 혼자 바로 새 비밀번호 — 서버에는 코드를 알 수 없게 바꾼 값만 저장
--   ② 코드가 없으면 '비밀번호 찾기 요청' (아이디 + 휴대폰 번호) → 관리자가 확인하고 임시 비밀번호를 알려 줌
--   둘 다 로그인 전에 쓰므로 여러 번 시도하지 못하게 횟수를 제한하고, 아이디가 있는지 없는지 알 수 없게 같은 답을 줌
-- ---------------------------------------------------------------------
create table if not exists private.recovery_codes (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  code_hash  text not null,
  created_at timestamptz not null default now()
);
create table if not exists private.recovery_attempts (
  id       bigint generated always as identity primary key,
  kind     text not null,          -- code: 복구 코드로 바꾸기 · help: 비밀번호 찾기 요청
  username text not null,
  ok       boolean not null default false,
  at       timestamptz not null default now()
);
alter table private.recovery_attempts add column if not exists ip text;   -- 같은 곳에서 여러 번 하는 것 막기 (2일 뒤 지움)
create index if not exists recovery_attempts_user_idx on private.recovery_attempts(username, at);
create index if not exists recovery_attempts_ip_idx on private.recovery_attempts(ip, at);
create index if not exists recovery_attempts_at_idx on private.recovery_attempts(at);
create table if not exists private.pw_requests (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  phone       text,                -- 요청할 때 입력한 번호 (처리 뒤 30일 지나면 지움)
  phone_match boolean not null default false,   -- 가입할 때 등록한 번호와 같은지
  note        text,
  status      text not null default 'open' check (status in ('open', 'done', 'dismissed')),
  created_at  timestamptz not null default now(),
  handled_at  timestamptz,
  handled_by  uuid
);
create index if not exists pw_requests_open_idx on private.pw_requests(status, created_at);
create table if not exists private.temp_passwords (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  at      timestamptz not null default now()
);
-- v1.42: 요청한 기기로 결과 알림 + 승인되면 그 기기에서 바로 새 비밀번호 (임시 비밀번호 문자 없이)
alter table private.pw_requests add column if not exists ticket_hash text;      -- 요청한 기기만 아는 표(번호)의 해시
alter table private.pw_requests add column if not exists device jsonb;          -- 요청한 기기의 알림 주소 (승인·거절 알림용, 처리하면 지움)
alter table private.pw_requests add column if not exists dev_known boolean not null default false;   -- 전에 이 계정으로 로그인했던 기기인지
alter table private.pw_requests add column if not exists dev_kind text;         -- 앱 / 휴대폰 브라우저 / 컴퓨터
alter table private.pw_requests add column if not exists approved_at timestamptz;
alter table private.pw_requests add column if not exists dev_hash text;         -- 요청한 기기 표시의 해시 (같은 기기에서 다시 보낸 요청 정리용)
alter table private.pw_requests add column if not exists confirm_code text;     -- 고객 화면에 보이는 확인 번호 6자리 (관리자가 전화로 물어봄)
alter table private.pw_requests drop constraint if exists pw_requests_status_check;
alter table private.pw_requests add constraint pw_requests_status_check check (status in ('open', 'approved', 'done', 'dismissed'));
create index if not exists pw_requests_ticket_idx on private.pw_requests(ticket_hash);
create table if not exists private.known_devices (
  user_id  uuid not null references public.profiles(id) on delete cascade,
  dev_hash text not null,                  -- 기기마다 만든 무작위 값의 해시 (값 자체는 휴대폰에만)
  last_at  timestamptz not null default now(),
  primary key (user_id, dev_hash)
);
revoke all on private.recovery_codes, private.recovery_attempts, private.pw_requests, private.temp_passwords, private.known_devices from public, anon, authenticated;

-- 복구 코드 새로 만들기 (예전 코드는 못 쓰게 됨) — 반환: XXXX-XXXX-XXXX (이때 한 번만 보여 줌)
-- v1.42: 이 기기로 로그인했다는 표시 (비밀번호 찾기 요청이 '전에 쓰던 기기'에서 왔는지 관리자에게 알려 주려고)
create or replace function public.note_device(p_dev text)
returns void language plpgsql volatile security definer set search_path = public, extensions as $$
declare v_h text;
begin
  if auth.uid() is null or p_dev is null or char_length(p_dev) not between 16 and 80 then return; end if;
  v_h := encode(extensions.digest(p_dev, 'sha256'), 'hex');
  insert into private.known_devices (user_id, dev_hash) values (auth.uid(), v_h)
  on conflict (user_id, dev_hash) do update set last_at = now();
  delete from private.known_devices where user_id = auth.uid() and dev_hash in (
    select dev_hash from private.known_devices where user_id = auth.uid() order by last_at desc offset 20);
end;
$$;

-- v1.48: PC 로그인 알림 (v1.49: 같은 PC라도 로그인할 때마다) — 다른 기기(휴대폰)에 알림 + '내가 아니에요 → 다른 기기 모두 로그아웃'
create table if not exists private.login_alerts (
  id         bigserial primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  dev_hash   text not null,                 -- 로그인한 기기 (해시)
  label      text,                          -- 예: 윈도우 · 크롬
  created_at timestamptz not null default now(),
  seen_at    timestamptz
);
create index if not exists login_alerts_user_idx on private.login_alerts (user_id, created_at desc);
revoke all on private.login_alerts from public, anon, authenticated;

alter table private.login_alerts add column if not exists kind text not null default 'login';   -- v1.49: login(로그인) · unlock(잠금 풀기)
alter table private.login_alerts add column if not exists is_new boolean not null default false;  -- v1.49: 처음 쓰는 PC였는지

-- v1.49: PC에서 비밀번호로 로그인할 때마다(같은 PC라도) 다른 기기(휴대폰 등)에 알림. 회원이 고르면 PC 잠금을 풀 때도 (p_kind = 'pc-unlock')
--   앱을 껐다 켜기만 하는 것은 로그인이 아니라서 알림 없음. p_skip = 이 PC 자신의 알림 주소(자기에게는 보내지 않음)
drop function if exists public.note_login(text, text, text);
create or replace function public.note_login(p_dev text, p_label text, p_kind text, p_skip text default null)
returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  v_me     uuid := auth.uid();
  v_h      text;
  v_label  text := left(nullif(btrim(regexp_replace(coalesce(p_label, ''), '[^0-9A-Za-z가-힣 ·._()-]', '', 'g')), ''), 40);
  v_unlock boolean := p_kind = 'pc-unlock';
  v_known  boolean;
  v_other  boolean;
  v_url    text;
  v_secret text;
  v_subs   jsonb;
  v_title  text;
  v_body   text;
  v_where  text;
begin
  if v_me is null or p_dev is null or char_length(p_dev) not between 16 and 80 then return jsonb_build_object('ok', false); end if;
  v_h := encode(extensions.digest(p_dev, 'sha256'), 'hex');
  v_known := exists (select 1 from private.known_devices k where k.user_id = v_me and k.dev_hash = v_h and k.last_at > now() - interval '90 days');
  v_other := exists (select 1 from private.known_devices k where k.user_id = v_me and k.dev_hash <> v_h);
  perform public.note_device(p_dev);
  if p_kind is null or p_kind not in ('pc', 'pc-unlock') then return jsonb_build_object('ok', true, 'alerted', false); end if;
  -- 알릴 다른 기기가 없음 (가입 직후 등)
  if not v_other and not exists (select 1 from push_subscriptions s where s.user_id = v_me and s.endpoint is distinct from nullif(p_skip, '')) then
    return jsonb_build_object('ok', true, 'alerted', false);
  end if;
  -- 알림이 너무 많이 가지 않게 (1시간에 10번까지)
  if (select count(*) from private.login_alerts where user_id = v_me and created_at > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('ok', true, 'alerted', false);
  end if;
  insert into private.login_alerts (user_id, dev_hash, label, kind, is_new)
  values (v_me, v_h, v_label, case when v_unlock then 'unlock' else 'login' end, not v_known and not v_unlock);
  delete from private.login_alerts where user_id = v_me and (created_at < now() - interval '30 days' or id in (
    select id from private.login_alerts where user_id = v_me order by created_at desc offset 20));

  -- 다른 기기(휴대폰 등)로 알림 — 알림 설정(push-setup.sql)을 마친 경우만
  if to_regclass('public.push_subscriptions') is null or to_regclass('private.push_config') is null then return jsonb_build_object('ok', true, 'alerted', true); end if;
  execute 'select function_url, secret from private.push_config where id = 1' into v_url, v_secret;
  if v_url is null or v_url like '%YOUR_PROJECT_REF%' then return jsonb_build_object('ok', true, 'alerted', true); end if;
  execute 'select jsonb_agg(jsonb_build_object(''endpoint'', s.endpoint, ''p256dh'', s.p256dh, ''auth'', s.auth, ''preview'', to_jsonb(s)->>''preview'', ''popup'', to_jsonb(s)->''popup''))
             from push_subscriptions s where s.user_id = $1 and s.endpoint is distinct from $2' into v_subs using v_me, nullif(p_skip, '');
  if v_subs is null then return jsonb_build_object('ok', true, 'alerted', true); end if;
  v_where := case when not v_known and not v_unlock then '처음 로그인한 PC' else 'PC' end || coalesce('(' || v_label || ')', '');
  v_title := case when v_unlock then 'PC에서 잠금을 풀었어요' else 'PC에서 로그인했어요' end;
  v_body := v_where || case when v_unlock then '에서 끼리톡 잠금을 풀었어요.' else '에서 끼리톡에 로그인했어요.' end
            || ' 본인이 아니면 눌러서 다른 기기를 로그아웃하세요.';
  begin
    perform net.http_post(
      url := v_url,
      body := jsonb_build_object('subs', v_subs, 'title', v_title, 'body', v_body,
                'name_body', v_body, 'none_title', '끼리톡', 'none_body', 'PC에서 끼리톡을 열었어요. 눌러서 확인해 주세요.'),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
      timeout_milliseconds := 8000);
  exception when others then raise warning 'note_login 알림 실패: %', sqlerrm;
  end;
  return jsonb_build_object('ok', true, 'alerted', true);
end;
$$;

-- 확인하지 않은 로그인 알림 (최근 7일, 그 기기 자신의 알림은 빼고)
create or replace function public.my_login_alerts(p_dev text)
returns jsonb language sql stable security definer set search_path = public, extensions as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'at', a.created_at, 'label', a.label, 'kind', a.kind, 'is_new', a.is_new) order by a.created_at desc), '[]'::jsonb)
    from private.login_alerts a
   where a.user_id = auth.uid() and a.seen_at is null and a.created_at > now() - interval '7 days'
     and a.dev_hash is distinct from case when p_dev is null then null else encode(extensions.digest(p_dev, 'sha256'), 'hex') end;
$$;

-- '네, 저예요' — 확인함
create or replace function public.ack_login_alerts()
returns void language sql security definer set search_path = public as $$
  update private.login_alerts set seen_at = now() where user_id = auth.uid() and seen_at is null;
$$;

-- '아니에요' — 이 기기만 남기고 다른 기기 모두 로그아웃: 다른 기기의 알림 등록·기기 기록을 지우고, 켜져 있는 앱에 바로 알림
--   (로그인 자체는 앱이 supabase signOut({ scope: 'others' }) 로 끊음)
create or replace function public.logout_other_devices(p_dev text, p_keep_endpoint text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_me    uuid := auth.uid();
  v_h     text;
  v_token text := encode(extensions.gen_random_bytes(12), 'hex');
  v_n     integer := 0;
begin
  if v_me is null then raise exception '로그인이 필요해요'; end if;
  v_h := case when p_dev is null then null else encode(extensions.digest(p_dev, 'sha256'), 'hex') end;
  if to_regclass('public.push_subscriptions') is not null then
    execute 'delete from push_subscriptions where user_id = $1 and endpoint is distinct from $2' using v_me, nullif(p_keep_endpoint, '');
    get diagnostics v_n = row_count;
  end if;
  delete from private.known_devices where user_id = v_me and dev_hash is distinct from v_h;
  update private.login_alerts set seen_at = now() where user_id = v_me and seen_at is null;
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    begin
      perform realtime.send(jsonb_build_object('token', v_token, 'keep', v_h), 'force_logout', 'user:' || v_me::text, true);   -- keep: 요청한 기기(그 기기의 창들은 그대로)
    exception when others then null;
    end;
  end if;
  return jsonb_build_object('ok', true, 'token', v_token, 'removed', v_n);
end;
$$;

-- 한 기기로만 보내는 알림 (내부용) — 로그인 전 화면에서 요청한 기기
-- 바로 승인해도 되는 요청인지: 최근 90일 안에 이 계정으로 로그인했던 기기 + 등록한 번호와 같음 + 다른 기기에서 온 요청이 함께 없음
create or replace function public.pw_req_safe(p_id bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select r.dev_known and r.phone_match and r.dev_hash is not null
      and not exists (select 1 from private.pw_requests o where o.user_id = r.user_id and o.status = 'open' and o.id <> r.id and o.dev_hash is distinct from r.dev_hash)
    from private.pw_requests r where r.id = p_id), false);
$$;
revoke execute on function public.pw_req_safe(bigint) from public, anon, authenticated;
create or replace function public.push_to_device(p_dev jsonb, p_title text, p_body text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_url text; v_secret text;
begin
  if p_dev is null or coalesce(p_dev ->> 'endpoint', '') = '' or to_regclass('private.push_config') is null then return; end if;
  execute 'select function_url, secret from private.push_config where id = 1' into v_url, v_secret;
  if v_url is null or v_url like '%YOUR_PROJECT_REF%' then return; end if;
  perform net.http_post(
    url := v_url,
    body := jsonb_build_object('subs', jsonb_build_array(jsonb_build_object('endpoint', p_dev ->> 'endpoint', 'p256dh', p_dev ->> 'p256dh', 'auth', p_dev ->> 'auth', 'preview', 'full', 'popup', true)),
              'title', p_title, 'body', p_body),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    timeout_milliseconds := 8000);
exception when others then
  raise warning 'push_to_device 실패: %', sqlerrm;
end;
$$;
revoke execute on function public.push_to_device(jsonb, text, text) from public, anon, authenticated;
create or replace function public.req_ip()
returns text language plpgsql stable set search_path = public as $$
declare h json; v text;
begin
  begin h := current_setting('request.headers', true)::json; exception when others then return null; end;
  if h is null then return null; end if;
  v := coalesce(nullif(h ->> 'cf-connecting-ip', ''), split_part(coalesce(h ->> 'x-forwarded-for', ''), ',', 1));
  return nullif(left(btrim(v), 60), '');
end;
$$;
revoke execute on function public.req_ip() from public, anon, authenticated;
-- 정리 (앱을 열 때·요청할 때마다 조금씩): 시도 기록 2일, 비밀번호 찾기 요청 30일
create or replace function public.cleanup_recovery()
returns void language sql security definer set search_path = public as $$
  delete from private.recovery_attempts where at < now() - interval '2 days';
  delete from private.pw_requests where coalesce(handled_at, created_at) < now() - interval '30 days';
  update private.pw_requests set device = null where device is not null and (status in ('done', 'dismissed') or created_at < now() - interval '7 days');
$$;
revoke execute on function public.cleanup_recovery() from public, anon, authenticated;
create or replace function public.new_recovery_code(p_user uuid)
returns text language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  v_chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   -- 헷갈리는 0·O·1·I 빼고 32자
  v_b     bytea := extensions.gen_random_bytes(12);
  v_code  text := '';
begin
  for i in 0..11 loop v_code := v_code || substr(v_chars, 1 + (get_byte(v_b, i) % 32), 1); end loop;
  insert into private.recovery_codes (user_id, code_hash, created_at)
  values (p_user, extensions.crypt(v_code, extensions.gen_salt('bf', 8)), now())
  on conflict (user_id) do update set code_hash = excluded.code_hash, created_at = now();
  return substr(v_code, 1, 4) || '-' || substr(v_code, 5, 4) || '-' || substr(v_code, 9, 4);
end;
$$;
revoke execute on function public.new_recovery_code(uuid) from public, anon, authenticated;
drop function if exists public.create_recovery_code();
create or replace function public.create_recovery_code(p_password text)
returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  v_uid uuid := auth.uid();
  v_key text := 'u:' || coalesce(auth.uid()::text, '');
begin
  if v_uid is null or not exists (select 1 from profiles where id = v_uid) then raise exception '로그인이 필요해요'; end if;
  if (select count(*) from private.recovery_attempts where kind = 'make' and username = v_key and not ok and at > now() - interval '1 hour') >= 5 then
    return jsonb_build_object('ok', false, 'error', '비밀번호를 여러 번 틀렸어요. 1시간 뒤에 다시 해 주세요');
  end if;
  if not exists (select 1 from auth.users where id = v_uid and encrypted_password = extensions.crypt(coalesce(p_password, ''), encrypted_password)) then
    insert into private.recovery_attempts (kind, username, ok, ip) values ('make', v_key, false, public.req_ip());
    return jsonb_build_object('ok', false, 'error', '비밀번호가 맞지 않아요');
  end if;
  return jsonb_build_object('ok', true, 'code', public.new_recovery_code(v_uid));
end;
$$;
-- 내 계정 안전 상태: 임시 비밀번호로 로그인했는지, 복구 코드가 있는지
create or replace function public.my_security()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'temp_pw',     exists (select 1 from private.temp_passwords where user_id = auth.uid()),
    'recovery',    exists (select 1 from private.recovery_codes where user_id = auth.uid()),
    'recovery_at', (select created_at from private.recovery_codes where user_id = auth.uid()));
$$;
create or replace function public.clear_temp_password()
returns void language sql security definer set search_path = public as $$
  delete from private.temp_passwords where user_id = auth.uid();
$$;

-- 복구 코드로 새 비밀번호 (로그인 전) — 반환 { ok, code(새 복구 코드) } 또는 { ok:false, error }
--   틀린 기록이 남도록 오류를 던지지 않고 결과로 돌려줌. 아이디마다 1시간에 5번까지 틀릴 수 있음
create or replace function public.reset_password_with_code(p_username text, p_code text, p_password text)
returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  v_user text := left(lower(btrim(coalesce(p_username, ''))), 40);
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_ip   text := public.req_ip();
  v_uid  uuid;
  v_hash text;
  v_new  text;
begin
  if v_user = '' or v_code = '' then return jsonb_build_object('ok', false, 'error', '아이디와 복구 코드를 입력해 주세요'); end if;
  if char_length(coalesce(p_password, '')) < 6 then return jsonb_build_object('ok', false, 'error', '새 비밀번호는 6자 이상 입력해 주세요'); end if;
  if octet_length(p_password) > 72 then return jsonb_build_object('ok', false, 'error', '새 비밀번호가 너무 길어요'); end if;
  perform public.cleanup_recovery();
  -- 횟수 제한: 아이디마다 1시간 5번 틀림 · 같은 곳(IP)에서 1시간 20번 틀림 · 전체 1분 600번(이상한 폭주 막기)
  if (select count(*) from private.recovery_attempts where kind = 'code' and at > now() - interval '1 minute') >= 600 then
    return jsonb_build_object('ok', false, 'error', '지금 요청이 많아요. 잠시 후 다시 해 주세요');
  end if;
  if v_ip is not null and (select count(*) from private.recovery_attempts where kind = 'code' and ip = v_ip and not ok and at > now() - interval '1 hour') >= 20 then
    return jsonb_build_object('ok', false, 'error', '복구 코드를 여러 번 틀렸어요. 1시간 뒤에 다시 해 주세요');
  end if;
  if (select count(*) from private.recovery_attempts where kind = 'code' and username = v_user and not ok and at > now() - interval '1 hour') >= 5 then
    return jsonb_build_object('ok', false, 'error', '복구 코드를 여러 번 틀렸어요. 1시간 뒤에 다시 해 주세요');
  end if;
  if char_length(v_code) <> 12 then   -- 자리 수가 틀리면 아이디를 찾아보기 전에 거절 (누구든 똑같이 빠르게)
    insert into private.recovery_attempts (kind, username, ok, ip) values ('code', v_user, false, v_ip);
    return jsonb_build_object('ok', false, 'error', '아이디 또는 복구 코드가 맞지 않아요');
  end if;
  select p.id into v_uid from profiles p where p.username = v_user;
  if v_uid is not null then
    perform pg_advisory_xact_lock(hashtext('pwreset:' || v_uid::text));   -- 같은 회원을 동시에 처리하지 않게
    select code_hash into v_hash from private.recovery_codes where user_id = v_uid;
  end if;
  -- 코드가 없어도 같은 만큼 계산 (걸리는 시간으로 아이디·코드가 있는지 알 수 없게)
  if v_hash is null then perform extensions.crypt(v_code, extensions.gen_salt('bf', 8)); end if;
  if v_hash is null or extensions.crypt(v_code, v_hash) <> v_hash then
    insert into private.recovery_attempts (kind, username, ok, ip) values ('code', v_user, false, v_ip);
    return jsonb_build_object('ok', false, 'error', '아이디 또는 복구 코드가 맞지 않아요');
  end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = v_uid;
  -- 다른 기기에 로그인된 것은 모두 로그아웃 (누가 몰래 로그인해 있었어도 끊기게)
  if to_regclass('auth.sessions') is not null then execute 'delete from auth.sessions where user_id = $1' using v_uid; end if;
  delete from private.temp_passwords where user_id = v_uid;
  delete from private.known_devices where user_id = v_uid;
  update private.pw_requests set status = 'done', handled_at = now(), device = null where user_id = v_uid and status in ('open', 'approved');
  v_new := public.new_recovery_code(v_uid);   -- 쓴 코드는 다시 못 쓰게 새 코드로
  insert into private.recovery_attempts (kind, username, ok, ip) values ('code', v_user, true, v_ip);
  begin
    perform public.push_to_users(array[v_uid], '비밀번호가 바뀌었어요', '복구 코드로 비밀번호를 바꿨어요. 직접 바꾼 게 아니라면 바로 1:1 문의로 알려 주세요.');
  exception when others then null;
  end;
  return jsonb_build_object('ok', true, 'code', v_new);
end;
$$;

-- 비밀번호 찾기 요청 (로그인 전, 복구 코드가 없을 때) — 아이디가 없거나 번호가 달라도 같은 답 (있는지 알아내지 못하게)
--   아이디가 있으면 관리자 목록에 올라가고(가입 번호와 같은지 표시), 관리자에게 알림
drop function if exists public.request_password_help(text, text, text);
create or replace function public.request_password_help(p_username text, p_phone text, p_note text default '', p_dev text default null, p_device jsonb default null, p_kind text default null)
returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  v_user   text := left(lower(btrim(coalesce(p_username, ''))), 40);
  v_phone  text := public.norm_phone(p_phone);
  v_ip     text := public.req_ip();
  v_ticket text := encode(extensions.gen_random_bytes(18), 'hex');   -- 요청한 기기만 아는 값 (승인되면 이걸로 새 비밀번호)
  v_code   text := lpad(((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0');   -- 확인 번호
  v_dh     text := case when p_dev is not null and char_length(p_dev) between 16 and 80 then encode(extensions.digest(p_dev, 'sha256'), 'hex') end;
  v_new    boolean := p_kind is not null;   -- 1.42 앱에서 온 요청 (예전 앱은 승인 방식을 몰라서 임시 비밀번호로 처리)
  v_dev    jsonb;
  v_ep     text := coalesce(p_device ->> 'endpoint', '');
  v_uid    uuid;
  v_match  boolean;
  v_known  boolean := false;
  v_quiet  boolean;
  v_told   boolean;
begin
  if v_user = '' then return jsonb_build_object('ok', false, 'error', '아이디를 입력해 주세요'); end if;
  if v_phone is null then return jsonb_build_object('ok', false, 'error', '휴대폰 번호를 정확히 입력해 주세요 (예: 010-1234-5678)'); end if;
  perform public.cleanup_recovery();
  -- 횟수 제한: 전체 1시간 300번 · 같은 곳(IP) 1시간 5번 · 같은 아이디+번호 하루 3번 · 같은 아이디 하루 10번
  if (select count(*) from private.recovery_attempts where kind = 'help' and at > now() - interval '1 hour') >= 300 then
    return jsonb_build_object('ok', false, 'error', '지금 요청이 많아요. 잠시 후 다시 해 주세요');
  end if;
  if v_ip is not null and (select count(*) from private.recovery_attempts where kind = 'help' and ip = v_ip and at > now() - interval '1 hour') >= 5 then
    return jsonb_build_object('ok', false, 'error', '요청을 여러 번 보냈어요. 1시간 뒤에 다시 해 주세요');
  end if;
  if (select count(*) from private.recovery_attempts where kind = 'help' and username = v_user || '|' || v_phone and at > now() - interval '1 day') >= 3
     or (select count(*) from private.recovery_attempts where kind = 'help' and split_part(username, '|', 1) = v_user and at > now() - interval '1 day') >= 10 then
    return jsonb_build_object('ok', false, 'error', '오늘은 이미 요청했어요. 운영팀이 확인하고 연락드릴게요');
  end if;
  insert into private.recovery_attempts (kind, username, ok, ip) values ('help', v_user || '|' || v_phone, true, v_ip);
  -- 알림 주소는 알려진 알림 서비스 주소만 받음 (아무 주소로나 보내지 않게)
  if char_length(v_ep) <= 800 and (v_ep ~ '^fcm:[A-Za-z0-9_:.-]{20,}$'
      or (v_ep ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/'
          and coalesce(p_device ->> 'p256dh', '') ~ '^[A-Za-z0-9_-]{20,200}$' and coalesce(p_device ->> 'auth', '') ~ '^[A-Za-z0-9_-]{8,100}$')) then
    v_dev := jsonb_build_object('endpoint', v_ep, 'p256dh', p_device ->> 'p256dh', 'auth', p_device ->> 'auth');
  end if;
  select p.id into v_uid from profiles p where p.username = v_user;
  if v_uid is not null then
    v_match := exists (select 1 from user_phones u where u.user_id = v_uid and u.phone = v_phone);
    if v_dh is not null then
      v_known := exists (select 1 from private.known_devices k where k.user_id = v_uid and k.dev_hash = v_dh and k.last_at > now() - interval '90 days');
    end if;
    v_told := exists (select 1 from private.pw_requests where user_id = v_uid and created_at > now() - interval '1 hour');
    v_quiet := exists (select 1 from private.pw_requests where status = 'open' and created_at > now() - interval '3 minutes');   -- 관리자 알림은 3분에 한 번까지 (아직 처리 안 한 요청이 있을 때만 생략)
    -- 같은 기기에서 다시 보낸 요청이면 예전 것은 닫음 (그 기기는 새 표만 가지고 있으니까)
    if v_dh is not null then
      update private.pw_requests set status = 'dismissed', handled_at = now(), device = null where user_id = v_uid and status = 'open' and dev_hash = v_dh;
    end if;
    -- 요청마다 따로 남김 (다른 사람이 같은 아이디로 요청해도 진짜 주인의 요청을 덮어쓰지 못하게)
    insert into private.pw_requests (user_id, phone, phone_match, note, ticket_hash, device, dev_known, dev_kind, dev_hash, confirm_code)
    values (v_uid, v_phone, v_match, left(btrim(coalesce(p_note, '')), 200), case when v_new then encode(extensions.digest(v_ticket, 'sha256'), 'hex') end, v_dev, v_known,
            case p_kind when 'app' then '끼리톡 앱' when 'mobile' then '휴대폰 브라우저' when 'desktop' then '컴퓨터' else null end, v_dh, case when v_new then v_code end);
    begin
      -- 계정 주인에게도 알림 (1시간에 한 번까지) — 본인이 한 게 아니면 알아챌 수 있게
      if not v_told then
        perform public.push_to_users(array[v_uid], '비밀번호 찾기 요청이 접수됐어요',
          '직접 요청한 게 아니라면 걱정하지 마세요. 운영팀이 본인인지 확인한 뒤에만 처리해요.');
      end if;
      -- 관리자에게 알림 (3분 안에 이미 알렸으면 생략 — 목록에서 모두 보임)
      if not v_quiet then
        perform public.push_to_users(array(select id from profiles where is_admin and status = 'active'),
          '비밀번호 찾기 요청', '@' || v_user || ' 님이 비밀번호 찾기를 요청했어요. 더보기 → 관리자 → 현황에서 승인해 주세요.');
      end if;
    exception when others then null;
    end;
  end if;
  return jsonb_build_object('ok', true, 'ticket', v_ticket, 'code', v_code);   -- 없는 아이디도 똑같이 (아이디가 있는지 알 수 없게)
end;
$$;
-- 요청한 기기: 내 요청이 어떻게 됐는지 (open · approved · dismissed · done · expired)
create or replace function public.pw_request_status(p_ticket text)
returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare v_r private.pw_requests%rowtype;
begin
  if coalesce(p_ticket, '') !~ '^[0-9a-f]{36}$' then return jsonb_build_object('status', 'unknown'); end if;
  select * into v_r from private.pw_requests where ticket_hash = encode(extensions.digest(p_ticket, 'sha256'), 'hex');
  if not found then return jsonb_build_object('status', 'open'); end if;   -- 없는 아이디로 한 요청도 '확인 중' (아이디가 있는지 알 수 없게)
  if v_r.status = 'approved' and v_r.approved_at < now() - interval '24 hours' then return jsonb_build_object('status', 'expired'); end if;
  return jsonb_build_object('status', v_r.status);
end;
$$;
-- 승인된 요청: 요청한 기기에서 새 비밀번호 정하기 (승인 후 24시간 안, 한 번만)
-- 요청한 기기: 요청 취소 (비밀번호가 생각났거나 잘못 보냄)
create or replace function public.cancel_pw_request(p_ticket text)
returns void language plpgsql volatile security definer set search_path = public, extensions as $$
begin
  if coalesce(p_ticket, '') !~ '^[0-9a-f]{36}$' then return; end if;
  update private.pw_requests set status = 'dismissed', handled_at = now(), device = null
   where ticket_hash = encode(extensions.digest(p_ticket, 'sha256'), 'hex') and status in ('open', 'approved');
end;
$$;
create or replace function public.reset_password_with_ticket(p_ticket text, p_password text)
returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  v_ip  text := public.req_ip();
  v_r   private.pw_requests%rowtype;
  v_new text;
  v_user text;
begin
  if char_length(coalesce(p_password, '')) < 6 then return jsonb_build_object('ok', false, 'error', '새 비밀번호는 6자 이상 입력해 주세요'); end if;
  if octet_length(p_password) > 72 then return jsonb_build_object('ok', false, 'error', '새 비밀번호가 너무 길어요'); end if;
  if v_ip is not null and (select count(*) from private.recovery_attempts where kind = 'ticket' and ip = v_ip and not ok and at > now() - interval '1 hour') >= 20 then
    return jsonb_build_object('ok', false, 'error', '잠시 후 다시 해 주세요');
  end if;
  if coalesce(p_ticket, '') ~ '^[0-9a-f]{36}$' then
    select * into v_r from private.pw_requests where ticket_hash = encode(extensions.digest(p_ticket, 'sha256'), 'hex');
  end if;
  if v_r.id is null or v_r.status <> 'approved' then
    insert into private.recovery_attempts (kind, username, ok, ip) values ('ticket', '-', false, v_ip);
    return jsonb_build_object('ok', false, 'error', case when v_r.status in ('done') then '이미 새 비밀번호를 정했어요. 로그인해 주세요' else '아직 승인되지 않았어요' end);
  end if;
  if v_r.approved_at < now() - interval '24 hours' then
    return jsonb_build_object('ok', false, 'error', '승인한 지 24시간이 지났어요. 다시 요청해 주세요');
  end if;
  perform pg_advisory_xact_lock(hashtext('pwreset:' || v_r.user_id::text));
  select * into v_r from private.pw_requests where id = v_r.id for update;
  if v_r.status <> 'approved' then return jsonb_build_object('ok', false, 'error', '이미 새 비밀번호를 정했어요. 로그인해 주세요'); end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = v_r.user_id;
  if to_regclass('auth.sessions') is not null then execute 'delete from auth.sessions where user_id = $1' using v_r.user_id; end if;
  delete from private.temp_passwords where user_id = v_r.user_id;
  delete from private.known_devices where user_id = v_r.user_id;
  update private.pw_requests set status = 'done', handled_at = now(), device = null where user_id = v_r.user_id and status in ('open', 'approved');
  v_new := public.new_recovery_code(v_r.user_id);
  select username into v_user from profiles where id = v_r.user_id;
  begin
    perform public.push_to_users(array[v_r.user_id], '비밀번호가 바뀌었어요', '비밀번호 찾기로 새 비밀번호를 정했어요. 직접 바꾼 게 아니라면 바로 1:1 문의로 알려 주세요.');
  exception when others then null;
  end;
  return jsonb_build_object('ok', true, 'code', v_new, 'username', v_user);
end;
$$;
-- 관리자: 처리할 비밀번호 찾기 요청
drop function if exists public.admin_pw_requests();
create function public.admin_pw_requests()
returns table (id bigint, user_id uuid, username text, display_name text, status text, phone text, reg_phone text,
               phone_match boolean, note text, created_at timestamptz, dev_known boolean, dev_kind text, can_notify boolean, can_approve boolean, safe boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return query
  select r.id, r.user_id, p.username, p.display_name, p.status, r.phone, u.phone, r.phone_match, r.note, r.created_at,
         r.dev_known, r.dev_kind, r.device is not null, r.ticket_hash is not null, public.pw_req_safe(r.id)
    from private.pw_requests r join profiles p on p.id = r.user_id
    left join user_phones u on u.user_id = r.user_id
   where r.status = 'open'
   order by r.created_at;
end;
$$;
-- 관리자: 요청 처리 — reset: 임시 비밀번호를 만들어 돌려줌 / dismiss: 그냥 닫음
drop function if exists public.admin_resolve_pw_request(bigint, text);
create or replace function public.admin_resolve_pw_request(p_id bigint, p_action text, p_code text default null)
returns text language plpgsql volatile security definer set search_path = public as $$
declare
  v_r  private.pw_requests%rowtype;
  v_pw text;
begin
  perform public.admin_guard();
  select * into v_r from private.pw_requests where id = p_id;
  if found then perform pg_advisory_xact_lock(hashtext('pwreset:' || v_r.user_id::text)); end if;
  select * into v_r from private.pw_requests where id = p_id for update;
  if not found or v_r.status <> 'open' then raise exception '이미 처리된 요청이에요'; end if;
  if p_action = 'approve' then   -- v1.42: 승인 → 요청한 기기에서 바로 새 비밀번호 (24시간 안)
    if v_r.ticket_hash is null then raise exception '예전 버전 앱에서 온 요청이라 승인할 수 없어요. 임시 비밀번호로 처리해 주세요'; end if;
    -- 바로 승인해도 되는 요청이 아니면, 고객 화면에 보이는 확인 번호를 전화로 물어 넣어야 함 (요청한 사람이 진짜 주인인지)
    if not public.pw_req_safe(p_id) and coalesce(regexp_replace(p_code, '[^0-9]', '', 'g'), '') <> coalesce(v_r.confirm_code, '-') then
      raise exception '%', case when coalesce(p_code, '') = '' then '확인 번호가 필요해요' else '확인 번호가 맞지 않아요' end;
    end if;
    update private.pw_requests set status = 'approved', approved_at = now(), handled_at = now(), handled_by = auth.uid() where id = p_id;
    -- 같은 회원의 다른 요청은 닫음 (다른 기기에서 온 요청까지 승인되지 않게 — 이미 승인된 것도)
    update private.pw_requests set status = 'dismissed', handled_at = now(), handled_by = auth.uid(), device = null
     where user_id = v_r.user_id and status in ('open', 'approved') and id <> p_id;
    perform public.admin_log_action('approve_pw_request', v_r.user_id::text);
    begin
      perform public.push_to_device(v_r.device, '비밀번호 찾기가 승인됐어요', '끼리톡을 열어 새 비밀번호를 정해 주세요. (24시간 안에)');
      perform public.push_to_users(array[v_r.user_id], '비밀번호 찾기가 승인됐어요', '직접 요청한 게 아니라면 바로 1:1 문의로 알려 주세요.');
    exception when others then null;
    end;
  elsif p_action = 'reset' then
    v_pw := public.admin_reset_password(v_r.user_id);   -- 이 회원의 열린 요청도 함께 '처리됨'
  elsif p_action = 'dismiss' then
    update private.pw_requests set status = 'dismissed', handled_at = now(), handled_by = auth.uid(), device = null where id = p_id;
    perform public.admin_log_action('dismiss_pw_request', v_r.user_id::text);
    begin
      perform public.push_to_device(v_r.device, '비밀번호 찾기 요청', '요청이 처리되지 않았어요. 끼리톡을 열어 확인해 주세요.');
    exception when others then null;
    end;
  else
    raise exception '잘못된 처리예요';
  end if;
  return v_pw;
end;
$$;
-- 강제 탈퇴 (계정·친구·참여 정보 삭제, 보낸 메시지는 "(알 수 없음)"으로 남음)
-- v1.13: 관리자가 연결해 준 친구 알림 (앱 화면 + 앱을 닫아도 오는 알림)
drop function if exists public.notify_connected(uuid, uuid);
create or replace function public.notify_connected(p_to uuid, p_friend uuid, p_via text default 'admin')
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  v_name    text;
  v_user    text;
  v_url     text;
  v_secret  text;
  v_preview boolean;
  v_subs    jsonb;
begin
  select display_name, username into v_name, v_user from profiles where id = p_friend;
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    begin
      perform realtime.send(jsonb_build_object('friend_id', p_friend, 'display_name', v_name, 'username', v_user, 'via', p_via),
                            'connected', 'user:' || p_to::text, true);
    exception when others then null;
    end;
  end if;
  if to_regclass('private.push_config') is null then return; end if;
  select function_url, secret, show_preview into v_url, v_secret, v_preview from private.push_config where id = 1;
  if v_url is null or v_url like '%YOUR_PROJECT_REF%' then return; end if;
  select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'preview', to_jsonb(s)->>'preview', 'popup', to_jsonb(s)->'popup'))
    into v_subs
    from push_subscriptions s join profiles p on p.id = s.user_id and p.status = 'active'
   where s.user_id = p_to;
  if v_subs is null then return; end if;
  perform net.http_post(
    url := v_url,
    body := jsonb_build_object('subs', v_subs, 'title', case when p_via = 'invite' then '새 친구' else '친구 연결' end,
              'body', case when not coalesce(v_preview, true) then '새 친구가 생겼어요.'
                           when p_via = 'invite' then coalesce(v_name, '회원') || '님이 내 초대 링크로 친구가 됐어요. 이제 대화할 수 있어요.'
                           else '관리자가 ' || coalesce(v_name, '회원') || '님과 친구로 연결해 줬어요. 이제 대화할 수 있어요.' end,
              'none_body', '새 친구가 생겼어요.'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    timeout_milliseconds := 8000
  );
exception when others then
  raise warning 'notify_connected 실패: %', sqlerrm;   -- 알림 문제로 연결이 막히면 안 됨
end;
$$;

-- v1.15: 채팅방 알림 켜기·끄기 (p_muted = true 면 끔)
create or replace function public.set_room_muted(p_room uuid, p_muted boolean)
returns boolean language plpgsql security definer set search_path = public, private as $$
begin
  if not public.is_room_member(p_room) then raise exception '이 방의 참여자가 아니에요'; end if;
  if p_muted then
    insert into private.room_mutes (room_id, user_id) values (p_room, auth.uid()) on conflict do nothing;
  else
    delete from private.room_mutes where room_id = p_room and user_id = auth.uid();
  end if;
  return p_muted;
end;
$$;

-- v1.16: 광고 저장 (p_id 가 없으면 새로 추가 — 새 광고는 맨 위에)
create or replace function public.admin_save_ad(p_id bigint, p_title text, p_link text, p_image text, p_active boolean)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_me    uuid := public.admin_guard();
  v_id    bigint;
  v_title text := nullif(left(trim(coalesce(p_title, '')), 60), '');
  v_link  text := trim(coalesce(p_link, ''));
begin
  if v_link !~* '^https?://[^[:space:]]+$' then raise exception '링크 주소는 http:// 또는 https:// 로 시작해야 해요'; end if;
  if p_id is null then
    insert into ads (title, link_url, image_path, active, sort)
    values (v_title, v_link, p_image, coalesce(p_active, true), coalesce((select min(sort) from ads), 1) - 1)
    returning id into v_id;
  else
    update ads set title = v_title, link_url = v_link, image_path = coalesce(p_image, image_path),
                   active = coalesce(p_active, active), updated_at = now()
     where id = p_id returning id into v_id;
    if v_id is null then raise exception '광고를 찾을 수 없어요'; end if;
  end if;
  return v_id;
end;
$$;

-- v1.16: 광고 삭제 (지운 이미지 경로를 돌려줘서 앱이 저장 공간에서도 지움)
create or replace function public.admin_delete_ad(p_id bigint)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_me   uuid := public.admin_guard();
  v_path text;
begin
  delete from ads where id = p_id returning image_path into v_path;
  if v_path is null then raise exception '광고를 찾을 수 없어요'; end if;
  return v_path;
end;
$$;

-- v1.16: 광고 순서 바꾸기 (p_dir = -1 위로, 1 아래로)
create or replace function public.admin_move_ad(p_id bigint, p_dir integer)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me  uuid := public.admin_guard();
  v_ids bigint[];
  v_i   integer;
  v_j   integer;
begin
  select array_agg(id order by sort, id desc) into v_ids from ads;
  v_i := array_position(v_ids, p_id);
  if v_i is null then raise exception '광고를 찾을 수 없어요'; end if;
  v_j := v_i + sign(p_dir)::int;
  if v_j < 1 or v_j > cardinality(v_ids) then return; end if;
  v_ids[v_i] := v_ids[v_j]; v_ids[v_j] := p_id;
  update ads a set sort = x.ord from unnest(v_ids) with ordinality as x(id, ord) where a.id = x.id;
end;
$$;

-- v1.23: 정지된 회원에게 정지 사유·기간 보여 주기 (약관 제7조 — 정지 사유와 기간을 앱 화면으로 알림)
create or replace function public.my_suspension()
returns table (reason text, until timestamptz, at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.reason, p.suspended_until, s.created_at
    from profiles p
    left join lateral (select reason, created_at from private.sanctions x
                        where x.user_id = p.id and x.action = 'suspend' order by x.id desc limit 1) s on true
   where p.id = auth.uid() and p.status = 'suspended';
$$;

-- v1.23: 관리자 작업 기록 (누가·언제·무엇을·어디서) — 1년 보관 후 자동 삭제
--   앱의 관리자 기능을 쓸 때마다 기록돼요. 보기: SQL Editor 에서  select * from private.admin_log order by id desc limit 100;
create table if not exists private.admin_log (
  id        bigint generated always as identity primary key,
  admin_id  uuid,
  action    text not null,
  target    text,
  ip        text,
  at        timestamptz not null default now()
);
create index if not exists admin_log_at_idx on private.admin_log(at);
revoke all on private.admin_log from public, anon, authenticated;
create or replace function public.admin_log_action(p_action text, p_target text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_ip text;
begin
  if not public.is_admin() then return; end if;
  begin
    v_ip := left(split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1), 60);
  exception when others then v_ip := null;
  end;
  insert into private.admin_log (admin_id, action, target, ip)
  values (auth.uid(), left(coalesce(p_action, '?'), 60), left(p_target, 80), nullif(v_ip, ''));
  if random() < 0.02 then delete from private.admin_log where at < now() - interval '1 year'; end if;
end;
$$;

-- v1.23: 추가 이모티콘 관리 (관리자)
create or replace function public.admin_add_sticker(p_path text, p_title text default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.admin_guard();
  v_id bigint;
begin
  if (select count(*) from custom_stickers) >= 500 then raise exception '이모티콘은 500개까지 올릴 수 있어요. 안 쓰는 것을 지워 주세요'; end if;
  insert into custom_stickers (title, image_path, sort)
  values (nullif(left(btrim(coalesce(p_title, '')), 30), ''), p_path, coalesce((select max(sort) from custom_stickers), 0) + 1)
  returning id into v_id;
  return v_id;
end;
$$;
create or replace function public.admin_set_sticker(p_id bigint, p_active boolean, p_title text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.admin_guard();
begin
  update custom_stickers set active = coalesce(p_active, active),
         title = case when p_title is null then title else nullif(left(btrim(p_title), 30), '') end
   where id = p_id;
  if not found then raise exception '이모티콘을 찾을 수 없어요'; end if;
end;
$$;
-- 지우면 그림 경로를 돌려줌 (앱이 저장소에서 파일도 지움). 예전에 보낸 메시지에는 '이모티콘' 빈 그림으로 보여요
create or replace function public.admin_delete_sticker(p_id bigint)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_me   uuid := public.admin_guard();
  v_path text;
begin
  delete from custom_stickers where id = p_id returning image_path into v_path;
  return v_path;
end;
$$;
create or replace function public.admin_move_sticker(p_id bigint, p_dir integer)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me  uuid := public.admin_guard();
  v_ids bigint[];
  v_i   integer;
  v_j   integer;
begin
  select array_agg(id order by sort, id) into v_ids from custom_stickers;
  v_i := array_position(v_ids, p_id);
  if v_i is null then raise exception '이모티콘을 찾을 수 없어요'; end if;
  v_j := v_i + sign(p_dir)::int;
  if v_j < 1 or v_j > cardinality(v_ids) then return; end if;
  v_ids[v_i] := v_ids[v_j]; v_ids[v_j] := p_id;
  update custom_stickers c set sort = x.ord from unnest(v_ids) with ordinality as x(id, ord) where c.id = x.id;
end;
$$;

-- v1.16: 광고를 누른 수 세기
create or replace function public.ad_click(p_id bigint)
returns void language sql security definer set search_path = public as $$
  update ads set clicks = clicks + 1 where id = p_id and active and public.is_active();
$$;

-- v1.14: 내 초대 코드 (없으면 만듦)
create or replace function public.my_invite_code()
returns text language plpgsql security definer set search_path = public, private as $$
declare
  v_code text;
begin
  if not public.is_active() then raise exception '사용할 수 없는 계정이에요'; end if;
  select code into v_code from private.invite_codes where user_id = auth.uid();
  if v_code is null then
    v_code := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
    insert into private.invite_codes (user_id, code) values (auth.uid(), v_code)
    on conflict (user_id) do nothing;
    select code into v_code from private.invite_codes where user_id = auth.uid();
  end if;
  return v_code;
end;
$$;

-- v1.14: 초대 링크 새로 만들기 (예전 링크·QR 은 더 이상 안 됨)
create or replace function public.reset_invite_code()
returns text language plpgsql security definer set search_path = public, private as $$
declare
  v_code text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
begin
  if not public.is_active() then raise exception '사용할 수 없는 계정이에요'; end if;
  insert into private.invite_codes (user_id, code, created_at) values (auth.uid(), v_code, now())
  on conflict (user_id) do update set code = excluded.code, created_at = excluded.created_at;
  return v_code;
end;
$$;

-- v1.14: 초대 링크 주인 보기 (로그인 전에도 "○○님이 초대했어요" 를 보여 주려고)
create or replace function public.invite_preview(p_code text)
returns table (id uuid, username text, display_name text, avatar_url text, status_message text)
language sql stable security definer set search_path = public, private as $$
  select p.id, p.username, p.display_name, p.avatar_url, p.status_message
    from private.invite_codes c join profiles p on p.id = c.user_id
   where c.code = lower(trim(p_code)) and p.status = 'active';
$$;

-- v1.14: 초대 링크로 친구 되기 (바로 서로 친구 + 초대한 사람에게 알림)
create or replace function public.accept_invite(p_code text)
returns table (id uuid, username text, display_name text, avatar_url text, status_message text, already boolean)
language plpgsql security definer set search_path = public, private as $$
#variable_conflict use_column
declare
  v_me    uuid := auth.uid();
  v_owner uuid;
  v_new   boolean;
begin
  if v_me is null then raise exception '로그인이 필요해요'; end if;
  if not public.is_active() then raise exception '가입 승인 후에 친구를 추가할 수 있어요'; end if;
  perform public.use_lookup_quota(1);   -- 코드를 마구 대입해 보는 것을 막음
  select c.user_id into v_owner from private.invite_codes c join profiles p on p.id = c.user_id
   where c.code = lower(trim(p_code)) and p.status = 'active';
  if v_owner is null then raise exception '초대 링크가 바뀌었거나 사용할 수 없어요. 새 링크를 받아 주세요'; end if;
  if v_owner = v_me then raise exception '내 초대 링크예요. 친구에게 보내 주세요'; end if;
  if exists (select 1 from private.blocks b where b.user_id = v_owner and b.blocked_id = v_me) then   -- v1.17
    raise exception '초대 링크가 바뀌었거나 사용할 수 없어요. 새 링크를 받아 주세요';
  end if;
  v_new := not public.is_mutual_friend(v_me, v_owner);
  -- 두 줄을 한 번에 넣어야 '친구 요청' 알림이 따로 가지 않음
  insert into friends (user_id, friend_id) values (v_me, v_owner), (v_owner, v_me) on conflict do nothing;
  if v_new then
    delete from friend_suggestions
     where (user_id = v_me and suggested_id = v_owner) or (user_id = v_owner and suggested_id = v_me);
    perform public.notify_connected(v_owner, v_me, 'invite');
  end if;
  return query select p.id, p.username, p.display_name, p.avatar_url, p.status_message, not v_new
                 from profiles p where p.id = v_owner;
end;
$$;

-- v1.13: 관리자가 한 회원과 여러 회원을 서로 친구로 연결 (새로 연결된 수를 돌려줌)
create or replace function public.admin_connect_friends(p_user uuid, p_others uuid[])
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_me  uuid := public.admin_guard();
  v_o   uuid;
  v_n   integer := 0;
  v_new boolean;
begin
  if not exists (select 1 from profiles where id = p_user and status = 'active') then
    raise exception '이용 중인 회원만 친구로 연결할 수 있어요';
  end if;
  if coalesce(cardinality(p_others), 0) = 0 then return 0; end if;
  if cardinality(p_others) > 200 then raise exception '한 번에 200명까지 연결할 수 있어요'; end if;
  for v_o in select distinct x from unnest(p_others) as x loop
    continue when v_o is null or v_o = p_user
               or not exists (select 1 from profiles where id = v_o and status = 'active')
               or exists (select 1 from private.blocks b                      -- v1.17: 한쪽이 차단했으면 연결 안 함
                           where (b.user_id = p_user and b.blocked_id = v_o) or (b.user_id = v_o and b.blocked_id = p_user));
    v_new := not public.is_mutual_friend(p_user, v_o);
    -- 두 줄을 한 번에 넣어야 '친구 요청' 알림이 따로 가지 않음
    insert into friends (user_id, friend_id) values (p_user, v_o), (v_o, p_user)
    on conflict do nothing;
    if v_new then
      v_n := v_n + 1;
      delete from friend_suggestions
       where (user_id = p_user and suggested_id = v_o) or (user_id = v_o and suggested_id = p_user);
      perform public.notify_connected(p_user, v_o);
      perform public.notify_connected(v_o, p_user);
    end if;
  end loop;
  return v_n;
end;
$$;

-- v1.13: 회원의 친구 관계 (관리자 친구 연결 화면용: 내가 추가함 / 상대가 추가함)
--   v1.20: 이름·아이디·사진도 함께 (관리자 친구 삭제 화면용)
drop function if exists public.admin_user_friends(uuid);
create or replace function public.admin_user_friends(p_user uuid)
returns table (id uuid, added boolean, added_me boolean, username text, display_name text, avatar_url text, status text)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  perform public.admin_guard();
  return query
    select x.id, bool_or(x.a), bool_or(x.b), p.username, p.display_name, p.avatar_url, p.status from (
      select f.friend_id as id, true as a, false as b from friends f where f.user_id = p_user
      union all
      select f.user_id, false, true from friends f where f.friend_id = p_user
    ) x join profiles p on p.id = x.id
    group by x.id, p.username, p.display_name, p.avatar_url, p.status
    order by p.display_name;
end;
$$;

-- v1.20: 관리자: 회원과 고른 사람들의 친구 관계를 양쪽 모두 끊음 (한쪽만 추가한 상태·받은 친구 요청도 함께)
--   대화방과 지난 대화는 그대로 두지만, 1:1 대화는 다시 서로 친구가 되기 전까지 보낼 수 없어요. 회원에게 알림은 가지 않아요.
create or replace function public.admin_remove_friends(p_user uuid, p_others uuid[])
returns integer language plpgsql security definer set search_path = public, private as $$
declare
  v_me   uuid := public.admin_guard();
  v_o    uuid;
  v_n    integer := 0;
  v_cnt  integer;
  v_name text; v_oname text;
begin
  if not exists (select 1 from profiles where id = p_user) then raise exception '회원을 찾을 수 없어요'; end if;
  if coalesce(cardinality(p_others), 0) = 0 then return 0; end if;
  if cardinality(p_others) > 200 then raise exception '한 번에 200명까지 삭제할 수 있어요'; end if;
  select display_name into v_name from profiles where id = p_user;
  for v_o in select distinct x from unnest(p_others) as x loop
    continue when v_o is null or v_o = p_user;
    delete from friends where (user_id = p_user and friend_id = v_o) or (user_id = v_o and friend_id = p_user);
    get diagnostics v_cnt = row_count;
    continue when v_cnt = 0;
    v_n := v_n + 1;
    delete from friend_suggestions
     where (user_id = p_user and suggested_id = v_o) or (user_id = v_o and suggested_id = p_user);
    select display_name into v_oname from profiles where id = v_o;
    insert into private.sanctions (user_id, admin_id, action, reason)
    values (p_user, v_me, 'unfriend', left(coalesce(v_oname, '(알 수 없음)') || '님과 친구 삭제', 300)),
           (v_o,    v_me, 'unfriend', left(coalesce(v_name, '(알 수 없음)') || '님과 친구 삭제', 300));
    -- 두 사람 앱의 친구 목록이 바로 바뀌게 (조용히 — 알림은 없음)
    if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
      begin
        perform realtime.send(jsonb_build_object('friend_id', v_o), 'unfriended', 'user:' || p_user::text, true);
        perform realtime.send(jsonb_build_object('friend_id', p_user), 'unfriended', 'user:' || v_o::text, true);
      exception when others then null;
      end;
    end if;
  end loop;
  return v_n;
end;
$$;

-- v1.12: 없어진 방에 남은 사진·파일 목록 (관리자 화면의 '저장 공간 정리')
create or replace function public.admin_orphan_media()
returns table (bucket text, name text, size bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return query
    select o.bucket_id::text, o.name::text, coalesce((o.metadata ->> 'size')::bigint, 0)
      from storage.objects o
     where o.bucket_id in ('chat-images', 'chat-files')
       and not exists (select 1 from rooms r where r.id::text = split_part(o.name, '/', 1))
     order by o.name
     limit 3000;
end;
$$;

-- v1.17: p_wipe = 그 회원이 보낸 메시지도 모두 '삭제된 메시지' 로 (이메일 탈퇴 요청 처리용)
drop function if exists public.admin_delete_user(uuid);
create or replace function public.admin_delete_user(p_user uuid, p_wipe boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.admin_guard();
begin
  if p_user = v_me then raise exception '내 계정은 삭제할 수 없어요'; end if;
  if not exists (select 1 from profiles where id = p_user) then raise exception '회원을 찾을 수 없어요'; end if;
  if coalesce(p_wipe, false) then
    update rooms r set last_message = '삭제된 메시지예요'
     where exists (select 1 from messages g
                    where g.room_id = r.id and g.sender_id = p_user and g.kind not in ('system', 'deleted')
                      and g.id = (select max(x.id) from messages x where x.room_id = r.id and x.kind <> 'system'));
    update messages set kind = 'deleted', content = '-', deleted_at = now()
     where sender_id = p_user and kind not in ('system', 'deleted');
    -- v1.24: 수정 전 내용도 지움 (처리 중인 신고가 있는 글은 신고 처리 때까지 남김)
    delete from private.message_edits e using messages g
     where g.id = e.message_id and g.sender_id = p_user
       and not exists (select 1 from private.reports r where r.message_id = g.id and r.status = 'open');
  end if;
  delete from private.friend_request_log where from_id = p_user or to_id = p_user;
  delete from private.lookup_quota where user_id = p_user;
  delete from private.room_cleanup where user_id = p_user;
  begin  -- 올린 사진 파일의 소유자 표시 해제 (파일은 앱이 저장 공간에서 지움)
    execute 'update storage.objects set owner = null where owner = $1' using p_user;
  exception when others then null;
  end;
  delete from auth.users where id = p_user;
  if not found then raise exception '회원을 찾을 수 없어요'; end if;
  delete from rooms r where not exists (select 1 from room_members m where m.room_id = r.id) and not r.is_notice;
end;
$$;

-- v1.17: 관리자: 회원이 올린 사진·파일·프로필 사진 목록 (강제 탈퇴 전에 앱이 저장 공간에서 지움)
create or replace function public.admin_user_media(p_user uuid)
returns table (bucket text, name text)
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.admin_guard();
begin
  insert into private.purge_grants (user_id, admin_id, at) values (p_user, v_me, now())
  on conflict (user_id, admin_id) do update set at = excluded.at;
  delete from private.purge_grants where at < now() - interval '1 day';
  return query
  select o.bucket_id::text, o.name::text
    from storage.objects o
   where (o.bucket_id in ('chat-images', 'chat-files') and split_part(o.name, '/', 2) like p_user::text || '-%')
      or (o.bucket_id = 'avatars' and split_part(o.name, '/', 1) = p_user::text)
   limit 5000;
end;
$$;

-- 운영 설정 읽기 / 바꾸기
create or replace function public.admin_get_settings()
returns table (require_approval boolean, total integer, pending integer, suspended integer)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return query
  select s.require_approval,
         (select count(*)::int from profiles),
         (select count(*)::int from profiles where status = 'pending'),
         (select count(*)::int from profiles where status = 'suspended')
    from private.app_settings s where s.id = 1;
end;
$$;

create or replace function public.admin_set_settings(p_require_approval boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.admin_guard();
  update private.app_settings set require_approval = p_require_approval where id = 1;
end;
$$;

-- 전체 공지 보내기 (공지사항 방에 글을 올리고 모든 회원을 참여시킴)
create or replace function public.admin_broadcast(p_text text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_me   uuid := public.admin_guard();
  v_room uuid;
  v_last bigint;
begin
  if coalesce(trim(p_text), '') = '' then raise exception '공지 내용을 입력해 주세요'; end if;
  select id into v_room from rooms where is_notice;
  if v_room is null then
    insert into rooms (is_group, is_notice, title, created_by)
    values (true, true, '공지사항', v_me)
    on conflict do nothing
    returning id into v_room;
    if v_room is null then select id into v_room from rooms where is_notice; end if;
    -- 공지 방을 처음 만들 때만 모든 회원을 넣음 (그 뒤 가입·승인되는 회원은 join_notice_room 으로 들어옴)
    --   v1.22: 공지마다 전체 회원을 다시 넣지 않음 (회원이 많으면 매우 느려짐)
    select coalesce(max(id), 0) into v_last from messages where room_id = v_room;
    insert into room_members (room_id, user_id, last_read_id)
    select v_room, p.id, v_last from profiles p
     where p.status = 'active' and not exists (select 1 from room_members x where x.room_id = v_room and x.user_id = p.id);
  end if;
  insert into messages (room_id, sender_id, kind, content)
  values (v_room, v_me, 'text', left(trim(p_text), 2000));
  return v_room;
end;
$$;

-- v1.40: 공지 고치기·지우기 (관리자 누구나, 기간 제한 없음)
--   회원 화면에는 '수정됨'·'삭제된 메시지예요' 표시 없이 고친 글로 바뀌거나 사라져요
--   회원이 아주 많으면(100명 넘음) 실시간으로 한꺼번에 보내지 않고, 회원이 공지방을 열 때 바뀐 내용을 받아요
drop function if exists public.admin_edit_notice(bigint, text);
create function public.admin_edit_notice(p_id bigint, p_content text)
returns table (content text, edited_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  v_me   uuid := public.admin_guard();
  v_m    messages%rowtype;
  v_new  text := btrim(coalesce(p_content, ''));
  v_last bigint;
  v_at   timestamptz := now();
begin
  select m.* into v_m from messages m join rooms r on r.id = m.room_id and r.is_notice where m.id = p_id;
  if not found or v_m.kind = 'deleted' then raise exception '공지를 찾을 수 없어요'; end if;
  if v_m.kind <> 'text' then raise exception '글로 쓴 공지만 수정할 수 있어요'; end if;
  if v_new = '' then raise exception '내용을 입력해 주세요'; end if;
  if char_length(v_new) > 2000 then raise exception '2000자까지 쓸 수 있어요'; end if;
  if v_new = v_m.content then return query select v_m.content, v_m.edited_at; return; end if;
  update messages m set content = v_new, edited_at = v_at where m.id = p_id;
  select max(x.id) into v_last from messages x where x.room_id = v_m.room_id and x.kind not in ('system', 'deleted');
  if v_last = p_id then update rooms r set last_message = left(v_new, 100) where r.id = v_m.room_id; end if;
  perform public.admin_log_action('edit_notice', p_id::text);
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null
     and (select count(*) from (select 1 from room_members where room_id = v_m.room_id limit 101) x) <= 100 then
    begin
      perform realtime.send(jsonb_build_object('id', p_id, 'room_id', v_m.room_id, 'content', v_new, 'edited_at', v_at, 'last', v_last = p_id),
                            'edited', 'user:' || rm.user_id::text, true)
         from room_members rm where rm.room_id = v_m.room_id and rm.user_id is distinct from v_me;
    exception when others then null;
    end;
  end if;
  return query select v_new, v_at;
end;
$$;

create or replace function public.admin_delete_notice(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me   uuid := public.admin_guard();
  v_m    messages%rowtype;
  v_prev text;
begin
  select m.* into v_m from messages m join rooms r on r.id = m.room_id and r.is_notice where m.id = p_id;
  if not found then raise exception '공지를 찾을 수 없어요'; end if;
  if v_m.kind = 'deleted' then return; end if;
  update messages set kind = 'deleted', content = '-', deleted_at = now() where id = p_id;
  delete from message_reactions where message_id = p_id;
  delete from private.message_edits where message_id = p_id;
  -- 지운 공지가 가장 최근 것이었으면, 채팅 목록 미리보기를 남아 있는 가장 최근 공지로 ('삭제된 메시지예요' 대신)
  if not exists (select 1 from messages y where y.room_id = v_m.room_id and y.id > p_id and y.kind not in ('system', 'deleted')) then
    select left(x.content, 100) into v_prev from messages x
     where x.room_id = v_m.room_id and x.kind = 'text' order by x.id desc limit 1;
    update rooms set last_message = v_prev where id = v_m.room_id;
  end if;
  perform public.admin_log_action('delete_notice', p_id::text);
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null
     and (select count(*) from (select 1 from room_members where room_id = v_m.room_id limit 101) x) <= 100 then
    begin
      perform realtime.send(jsonb_build_object('id', p_id, 'room_id', v_m.room_id), 'deleted', 'user:' || m.user_id::text, true)
         from room_members m where m.room_id = v_m.room_id and m.user_id is distinct from v_me;
    exception when others then null;
    end;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 6-2. v1.17: 스토어 등록 준비 — 금칙어 · 차단 · 신고 · 회원 탈퇴 · 약관 동의
-- ---------------------------------------------------------------------

-- 금칙어를 * 로 가림 (대소문자 구분 없이)
create or replace function public.mask_banned(p text)
returns text language plpgsql stable security definer set search_path = public as $$
declare
  w text;
  v text := p;
  i integer;
  n integer := 0;
begin
  if v is null or v = '' then return v; end if;
  for w in select word from private.banned_words order by char_length(word) desc loop
    loop
      i := position(lower(w) in lower(v));
      exit when i = 0 or n > 500;
      v := overlay(v placing repeat('*', char_length(w)) from i for char_length(w));
      n := n + 1;
    end loop;
  end loop;
  return v;
end;
$$;

create or replace function public.mask_message_words()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'text' then new.content := public.mask_banned(new.content); end if;
  return new;
end;
$$;
drop trigger if exists messages_mask_words on public.messages;
create trigger messages_mask_words before insert on public.messages
  for each row execute function public.mask_message_words();

create or replace function public.mask_profile_words()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.display_name := public.mask_banned(new.display_name);
  new.status_message := public.mask_banned(new.status_message);
  return new;
end;
$$;
drop trigger if exists profiles_mask_words on public.profiles;
create trigger profiles_mask_words before insert or update of display_name, status_message on public.profiles
  for each row execute function public.mask_profile_words();

create or replace function public.mask_room_words()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.title is not null then new.title := public.mask_banned(new.title); end if;
  return new;
end;
$$;
drop trigger if exists rooms_mask_words on public.rooms;
create trigger rooms_mask_words before insert or update of title on public.rooms
  for each row execute function public.mask_room_words();

-- 관리자: 금칙어 목록 보기 / 바꾸기 (통째로 바꿈)
create or replace function public.admin_get_banned_words()
returns text[] language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return coalesce((select array_agg(word order by word) from private.banned_words), '{}');
end;
$$;

create or replace function public.admin_set_banned_words(p_words text[])
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_n integer;
begin
  perform public.admin_guard();
  if coalesce(cardinality(p_words), 0) > 1000 then raise exception '금칙어는 1000개까지 등록할 수 있어요'; end if;
  if exists (select 1 from unnest(coalesce(p_words, '{}')) w
              where btrim(w) <> '' and (char_length(btrim(w)) > 30 or position('*' in w) > 0)) then
    raise exception '금칙어는 한 개에 30자까지, * 없이 입력해 주세요';
  end if;
  delete from private.banned_words;
  insert into private.banned_words (word)
  select distinct btrim(w) from unnest(coalesce(p_words, '{}')) w where btrim(w) <> ''
  on conflict do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- 차단하기 (친구에서도 빠짐 → 1:1 대화가 막힘. 상대에게는 알리지 않음)
create or replace function public.block_user(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null or not public.is_active() then raise exception '사용할 수 없는 계정이에요'; end if;
  if p_user is null or p_user = v_me then raise exception '나 자신은 차단할 수 없어요'; end if;
  if not exists (select 1 from profiles where id = p_user) then raise exception '회원을 찾을 수 없어요'; end if;
  insert into private.blocks (user_id, blocked_id) values (v_me, p_user) on conflict do nothing;
  delete from friends where user_id = v_me and friend_id = p_user;
  delete from friend_suggestions where user_id = v_me and suggested_id = p_user and not dismissed;
end;
$$;

-- 차단 풀기 (친구로 다시 추가하려면 따로 추가)
create or replace function public.unblock_user(p_user uuid)
returns void language sql security definer set search_path = public as $$
  delete from private.blocks where user_id = auth.uid() and blocked_id = p_user;
$$;

-- 내가 차단한 사람
create or replace function public.my_blocks()
returns table (id uuid, username text, display_name text, avatar_url text, blocked_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.display_name, p.avatar_url, b.created_at
    from private.blocks b join profiles p on p.id = b.blocked_id
   where b.user_id = auth.uid()
   order by b.created_at desc;
$$;

-- 친구 추가 전 확인: 차단한 사람을 내가 직접 추가하면 차단이 풀림. 다른 경로(초대 링크·관리자 연결)로는 추가 안 됨
create or replace function public.friend_block_check()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- v1.22: 본인이 직접 추가할 때 하루 200명까지 (친구 추가 알림 도배 막기)
  if auth.uid() = new.user_id and (select count(*) from friends where user_id = new.user_id and created_at > now() - interval '1 day') >= 200 then
    raise exception '오늘은 친구를 더 추가할 수 없어요. 내일 다시 시도해 주세요';
  end if;
  if exists (select 1 from private.blocks where user_id = new.user_id and blocked_id = new.friend_id) then
    if auth.uid() = new.user_id then
      delete from private.blocks where user_id = new.user_id and blocked_id = new.friend_id;
    else
      return null;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists friends_block_check on public.friends;
create trigger friends_block_check before insert on public.friends
  for each row execute function public.friend_block_check();

-- 메시지를 '삭제된 메시지' 로 바꾸고 참여자 화면에 알림 (내부용)
create or replace function public.erase_message(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_m    messages%rowtype;
  v_last bigint;
begin
  select * into v_m from messages where id = p_id;
  if not found or v_m.kind = 'deleted' then return; end if;
  update messages set kind = 'deleted', content = '-', deleted_at = now() where id = p_id;
  delete from message_reactions where message_id = p_id;
  -- v1.24: 수정 전 내용도 지움 (처리 중인 신고가 있으면 신고 처리 때까지 남김)
  if not exists (select 1 from private.reports r where r.message_id = p_id and r.status = 'open') then
    delete from private.message_edits where message_id = p_id;
  end if;
  -- 방의 마지막 메시지였다면 목록 미리보기도 바꿈
  select max(id) into v_last from messages where room_id = v_m.room_id and kind <> 'system';
  if v_last = p_id then
    update rooms set last_message = '삭제된 메시지예요' where id = v_m.room_id;
  end if;
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    begin
      perform realtime.send(jsonb_build_object('id', p_id, 'room_id', v_m.room_id), 'deleted', 'user:' || m.user_id::text, true)
         from room_members m where m.room_id = v_m.room_id and m.user_id is distinct from auth.uid();   -- v1.19: 지운 사람은 화면에 이미 반영됨
    exception when others then null;
    end;
  end if;
end;
$$;

-- 신고하기 (메시지 신고: p_message, 사람 신고: p_target)
create or replace function public.report_content(p_target uuid, p_message bigint, p_reason text, p_detail text default '')
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me     uuid := auth.uid();
  v_m      messages%rowtype;
  v_target uuid := p_target;
  v_room   uuid;
  v_snap   text := '';
begin
  if v_me is null or not public.is_active() then raise exception '사용할 수 없는 계정이에요'; end if;
  if p_reason is null or p_reason not in ('spam', 'abuse', 'sexual', 'illegal', 'other') then raise exception '신고 사유를 골라 주세요'; end if;
  if (select count(*) from private.reports where reporter_id = v_me and created_at > now() - interval '1 day') >= 30 then
    raise exception '오늘은 더 신고할 수 없어요. 내일 다시 시도해 주세요';
  end if;
  if p_message is not null then
    select * into v_m from messages where id = p_message;
    if not found or not public.can_see_message(v_m.room_id, p_message) then raise exception '메시지를 찾을 수 없어요'; end if;
    if v_m.sender_id is null or v_m.kind = 'system' then raise exception '신고할 수 없는 메시지예요'; end if;
    if v_m.sender_id = v_me then raise exception '내 메시지는 신고할 수 없어요'; end if;
    if exists (select 1 from private.reports where reporter_id = v_me and message_id = p_message) then return; end if;
    v_target := v_m.sender_id;
    v_room := v_m.room_id;
    v_snap := case v_m.kind
      when 'text' then v_m.content
      when 'image' then v_m.content
      when 'file' then coalesce(v_m.content::jsonb ->> 'name', '파일')
      when 'sticker' then '이모티콘'
      when 'contact' then '연락처'
      else '삭제된 메시지' end;
  else
    if v_target is null or v_target = v_me or not exists (select 1 from profiles where id = v_target) then
      raise exception '회원을 찾을 수 없어요';
    end if;
  end if;
  -- v1.24: 수정된 글이면 수정 전 내용도 함께 남김
  if p_message is not null and exists (select 1 from private.message_edits where message_id = p_message) then
    v_snap := coalesce(v_snap, '') || E'\n\n[수정 전 내용]\n' ||
      (select string_agg(old_content, E'\n---\n' order by id) from private.message_edits where message_id = p_message);
  end if;
  insert into private.reports (reporter_id, target_id, room_id, message_id, reason, detail, snapshot)
  values (v_me, v_target, v_room, p_message, p_reason, left(btrim(coalesce(p_detail, '')), 300), left(coalesce(v_snap, ''), 2000));
  perform public.notify_admins_report();
end;
$$;

-- 신고가 들어오면 관리자에게 알림 (앱이 열려 있으면 바로, 닫혀 있으면 앱을 닫아도 오는 알림 — 10분에 한 번만)
create or replace function public.notify_admins_report()
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  v_url    text;
  v_secret text;
  v_subs   jsonb;
  v_open   integer;
begin
  if (select count(*) from private.reports where created_at > now() - interval '10 minutes') > 1 then return; end if;
  select count(*) into v_open from private.reports where status = 'open';
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    begin
      perform realtime.send(jsonb_build_object('open', v_open), 'report', 'user:' || p.id::text, true)
         from profiles p where p.is_admin and p.status = 'active';
    exception when others then null;
    end;
  end if;
  if to_regclass('private.push_config') is null then return; end if;
  execute 'select function_url, secret from private.push_config where id = 1' into v_url, v_secret;
  if v_url is null or v_url like '%YOUR_PROJECT_REF%' then return; end if;
  execute 'select jsonb_agg(jsonb_build_object(''endpoint'', s.endpoint, ''p256dh'', s.p256dh, ''auth'', s.auth, ''preview'', to_jsonb(s)->>''preview'', ''popup'', to_jsonb(s)->''popup''))
             from push_subscriptions s join profiles p on p.id = s.user_id and p.is_admin and p.status = ''active'''
     into v_subs;
  if v_subs is null then return; end if;
  perform net.http_post(
    url := v_url,
    body := jsonb_build_object('subs', v_subs, 'title', '새 신고', 'body', '처리할 신고가 ' || v_open || '건 있어요. 더보기 → 관리자 → 신고에서 확인해 주세요.'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    timeout_milliseconds := 8000
  );
exception when others then
  raise warning 'notify_admins_report 실패: %', sqlerrm;   -- 알림 문제로 신고가 막히면 안 됨
end;
$$;

-- 관리자: 처리할 신고 수
create or replace function public.admin_open_reports()
returns integer language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return (select count(*)::int from private.reports where status = 'open');
end;
$$;

-- 관리자: 신고 목록 (p_status: open / done / all)
drop function if exists public.admin_list_reports(text);
create function public.admin_list_reports(p_status text default 'open')
returns table (
  id bigint, created_at timestamptz, reason text, detail text, snapshot text,
  message_id bigint, message_kind text, message_gone boolean, media_path text, room_id uuid,
  reporter_id uuid, reporter_name text, target_id uuid, target_name text, target_username text,
  target_status text, status text, action text, target_reports integer
)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return query
  select r.id, r.created_at, r.reason, r.detail, r.snapshot,
         r.message_id, m.kind, (r.message_id is not null and (m.id is null or m.kind = 'deleted')),
         case m.kind when 'image' then m.content when 'file' then m.content::jsonb ->> 'path' end, r.room_id,
         r.reporter_id, rp.display_name, r.target_id, tp.display_name, tp.username,
         tp.status, r.status, r.action,
         (select count(*)::int from private.reports x where x.target_id = r.target_id)
    from private.reports r
    left join messages m on m.id = r.message_id
    left join profiles rp on rp.id = r.reporter_id
    left join profiles tp on tp.id = r.target_id
   where coalesce(p_status, 'open') = 'all' or r.status = coalesce(p_status, 'open')
   order by r.id desc
   limit 300;
end;
$$;

-- 관리자: 신고 처리 (dismiss=문제 없음, delete=메시지 삭제, suspend=이용 정지, both=삭제+정지)
--   같은 메시지에 들어온 다른 신고도 함께 처리됨
drop function if exists public.admin_resolve_report(bigint, text);
create or replace function public.admin_resolve_report(p_id bigint, p_action text, p_days integer default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.admin_guard();
  v_r  private.reports%rowtype;
begin
  if p_action not in ('dismiss', 'delete', 'suspend', 'both') then raise exception '잘못된 처리 방법이에요'; end if;
  select * into v_r from private.reports where id = p_id;
  if not found then raise exception '신고를 찾을 수 없어요'; end if;
  if p_action in ('delete', 'both') and v_r.message_id is not null then
    perform public.erase_message(v_r.message_id);
    if v_r.target_id is not null then   -- v1.18: 제재 이력
      insert into private.sanctions (user_id, admin_id, action, reason)
      values (v_r.target_id, v_me, 'delete_message', left('신고 처리: ' || coalesce(v_r.snapshot, ''), 300));
    end if;
  end if;
  if p_action in ('suspend', 'both') then
    if v_r.target_id is null then raise exception '이미 탈퇴한 회원이에요'; end if;
    if v_r.target_id = v_me then raise exception '내 계정은 정지할 수 없어요'; end if;
    if exists (select 1 from profiles where id = v_r.target_id and status <> 'suspended') then
      perform public.admin_suspend(v_r.target_id, p_days, '신고 처리');
    end if;
  end if;
  update private.reports
     set status = 'done', action = p_action, handled_at = now(), handled_by = v_me
   where id = p_id or (v_r.message_id is not null and message_id = v_r.message_id and status = 'open');
  -- v1.24: 지워진 메시지의 수정 전 내용은 신고 처리가 끝나면 지움 (신고 기록에는 이미 들어 있음)
  if v_r.message_id is not null and exists (select 1 from messages where id = v_r.message_id and kind = 'deleted') then
    delete from private.message_edits where message_id = v_r.message_id;
  end if;
end;
$$;

-- 관리자가 신고된 사진·파일을 볼 수 있나? (신고 처리 판단·삭제용)
create or replace function public.admin_can_view_reported(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() and exists (
    select 1 from private.reports r join messages g on g.id = r.message_id
     where g.kind in ('image', 'file')
       and (case when g.kind = 'file' then g.content::jsonb ->> 'path' else g.content end) = p_name);
$$;

-- 관리자가 지금 지울 수 있는 탈퇴 회원 파일인가? (admin_user_media 를 부른 뒤 10분 안)
create or replace function public.admin_can_purge(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() and exists (
    select 1 from private.purge_grants g
     where g.admin_id = auth.uid() and g.at > now() - interval '10 minutes'
       and (split_part(p_name, '/', 2) like g.user_id::text || '-%' or split_part(p_name, '/', 1) = g.user_id::text));
$$;

-- 이용약관 동의 (가입할 때 동의하지 않은 기존 회원용)
create or replace function public.agree_terms()
returns void language sql security definer set search_path = public as $$
  update profiles set terms_agreed_at = now() where id = auth.uid() and terms_agreed_at is null;
$$;

-- 회원 탈퇴 전: 내가 올린 사진·파일·프로필 사진 목록 (앱이 저장 공간에서 지움)
create or replace function public.my_media_files()
returns table (bucket text, name text)
language sql stable security definer set search_path = public as $$
  select o.bucket_id::text, o.name::text
    from storage.objects o
   where auth.uid() is not null and (
         (o.bucket_id in ('chat-images', 'chat-files') and split_part(o.name, '/', 2) like auth.uid()::text || '-%')
      or (o.bucket_id = 'avatars' and split_part(o.name, '/', 1) = auth.uid()::text))
   limit 5000;
$$;

-- 회원 탈퇴 (p_wipe = 내가 보낸 메시지도 모두 '삭제된 메시지' 로 바꿈)
create or replace function public.delete_my_account(p_wipe boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then raise exception '로그인이 필요해요'; end if;
  if exists (select 1 from profiles where id = v_me and is_admin)
     and not exists (select 1 from profiles where is_admin and id <> v_me and status = 'active') then
    raise exception '마지막 관리자는 탈퇴할 수 없어요. 다른 회원을 관리자로 지정한 뒤 탈퇴해 주세요';
  end if;
  if coalesce(p_wipe, false) then
    update rooms r set last_message = '삭제된 메시지예요'
     where exists (select 1 from messages g
                    where g.room_id = r.id and g.sender_id = v_me and g.kind not in ('system', 'deleted')
                      and g.id = (select max(x.id) from messages x where x.room_id = r.id and x.kind <> 'system'));
    update messages set kind = 'deleted', content = '-', deleted_at = now()
     where sender_id = v_me and kind not in ('system', 'deleted');
    -- v1.24: 수정 전 내용도 지움 (처리 중인 신고가 있는 글은 신고 처리 때까지 남김)
    delete from private.message_edits e using messages g
     where g.id = e.message_id and g.sender_id = v_me
       and not exists (select 1 from private.reports r where r.message_id = g.id and r.status = 'open');
  end if;
  delete from private.friend_request_log where from_id = v_me or to_id = v_me;
  delete from private.lookup_quota where user_id = v_me;
  delete from private.room_cleanup where user_id = v_me;
  begin  -- 남은 파일의 소유자 표시 해제
    execute 'update storage.objects set owner = null where owner = $1' using v_me;
  exception when others then null;
  end;
  delete from auth.users where id = v_me;
  delete from rooms r where not exists (select 1 from room_members m where m.room_id = r.id) and not r.is_notice;
end;
$$;

-- ---------------------------------------------------------------------
-- 6-3. v1.18: 관리자 개편 — 현황판 · 회원 목록(나눠 불러오기) · 회원 상세 · 기간 정지 · 1:1 문의
-- ---------------------------------------------------------------------

-- 오늘 날짜 (한국 시간 기준)
create or replace function public.kst_today()
returns date language sql stable as $$
  select (now() at time zone 'Asia/Seoul')::date;
$$;

-- 앱을 닫아도 오는 알림을 특정 회원들에게 (내부용 — 알림 설정 전이면 아무것도 안 함)
create or replace function public.push_to_users(p_users uuid[], p_title text, p_body text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  v_url    text;
  v_secret text;
  v_subs   jsonb;
begin
  if coalesce(cardinality(p_users), 0) = 0 or to_regclass('private.push_config') is null then return; end if;
  execute 'select function_url, secret from private.push_config where id = 1' into v_url, v_secret;
  if v_url is null or v_url like '%YOUR_PROJECT_REF%' then return; end if;
  execute 'select jsonb_agg(jsonb_build_object(''endpoint'', s.endpoint, ''p256dh'', s.p256dh, ''auth'', s.auth, ''preview'', to_jsonb(s)->>''preview'', ''popup'', to_jsonb(s)->''popup''))
             from push_subscriptions s join profiles p on p.id = s.user_id and p.status in (''active'', ''pending'')
            where s.user_id = any ($1)' into v_subs using p_users;
  if v_subs is null then return; end if;
  perform net.http_post(
    url := v_url,
    body := jsonb_build_object('subs', v_subs, 'title', p_title, 'body', p_body,
              'name_body', '새 알림이 있어요.', 'none_body', '새 알림이 있어요.'),   -- v1.39: 문의 제목 등은 '이름'·'표시 안 함' 기기에서 숨김
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    timeout_milliseconds := 8000
  );
exception when others then
  raise warning 'push_to_users 실패: %', sqlerrm;
end;
$$;

-- 기간이 끝난 정지를 자동으로 풀기 (내부용)
create or replace function public.lift_expired_suspensions(p_user uuid default null)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_n  integer := 0;
begin
  for v_id in
    update profiles set status = 'active', suspended_until = null
     where status = 'suspended' and suspended_until is not null and suspended_until <= now()
       and (p_user is null or id = p_user)
    returning id
  loop
    update auth.users set banned_until = null where id = v_id;
    perform public.join_notice_room(v_id);
    insert into private.sanctions (user_id, action, reason) values (v_id, 'auto_unsuspend', '정지 기간 끝남');
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

-- 정지 기간이 끝났는지 확인 (정지된 회원이 앱을 다시 열 때) — 지금 상태를 돌려줌
create or replace function public.refresh_my_status()
returns text language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return null; end if;
  perform public.lift_expired_suspensions(auth.uid());
  return (select status from profiles where id = auth.uid());
end;
$$;

-- 관리자: 이용 정지 (p_days = null 이면 영구)
create or replace function public.admin_suspend(p_user uuid, p_days integer, p_reason text default '')
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  v_me    uuid := public.admin_guard();
  v_until timestamptz;
begin
  if p_user = v_me then raise exception '내 계정의 상태는 바꿀 수 없어요'; end if;
  if p_days is not null and (p_days < 1 or p_days > 3650) then raise exception '정지 기간은 1일~3650일로 정해 주세요'; end if;
  if not exists (select 1 from profiles where id = p_user) then raise exception '회원을 찾을 수 없어요'; end if;
  if exists (select 1 from profiles where id = p_user and status = 'pending') then
    raise exception '승인 대기 중인 회원은 정지 대신 가입을 거절해 주세요';
  end if;
  v_until := case when p_days is null then null else now() + make_interval(days => p_days) end;
  update profiles set status = 'suspended', suspended_until = v_until where id = p_user;
  update auth.users set banned_until = coalesce(v_until, 'infinity'::timestamptz) where id = p_user;
  if to_regclass('public.push_subscriptions') is not null then
    execute 'delete from public.push_subscriptions where user_id = $1' using p_user;
  end if;
  insert into private.sanctions (user_id, admin_id, action, days, until, reason)
  values (p_user, v_me, 'suspend', p_days, v_until, left(btrim(coalesce(p_reason, '')), 300));
  return v_until;
end;
$$;

-- 관리자: 회원 메모
create or replace function public.admin_set_note(p_user uuid, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.admin_guard();
begin
  if not exists (select 1 from profiles where id = p_user) then raise exception '회원을 찾을 수 없어요'; end if;
  if char_length(coalesce(p_note, '')) > 2000 then raise exception '메모는 2000자까지 쓸 수 있어요'; end if;
  insert into private.member_notes (user_id, note, updated_at, updated_by)
  values (p_user, coalesce(p_note, ''), now(), v_me)
  on conflict (user_id) do update set note = excluded.note, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
end;
$$;

-- 관리자: 현황판
create or replace function public.admin_dashboard()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_today date := public.kst_today();
  v_from  date := public.kst_today() - 13;
  v_out   jsonb;
begin
  perform public.admin_guard();
  perform public.lift_expired_suspensions();
  select jsonb_build_object(
    'total',         (select count(*) from profiles),
    'active',        (select count(*) from profiles where status = 'active'),
    'pending',       (select count(*) from profiles where status = 'pending'),
    'suspended',     (select count(*) from profiles where status = 'suspended'),
    'admins',        (select count(*) from profiles where is_admin),
    'new7',          (select count(*) from profiles where created_at > now() - interval '7 days'),
    'dormant',       (select count(*) from profiles where status = 'active' and coalesce(last_seen_at, created_at) < now() - interval '30 days'),
    'today_signups', (select count(*) from profiles where (created_at at time zone 'Asia/Seoul')::date = v_today),
    'today_active',  (select count(*) from private.daily_active where day = v_today),
    'active_7d',     (select count(distinct user_id) from private.daily_active where day > v_today - 7),
    'active_30d',    (select count(distinct user_id) from private.daily_active where day > v_today - 30),
    'messages_today',(select count(*) from messages where created_at >= (v_today::timestamp at time zone 'Asia/Seoul') and kind <> 'system'),
    'open_reports',  (select count(*) from private.reports where status = 'open'),
    'open_inquiries',(select count(*) from private.inquiries where status = 'open'),
    'pw_requests',   (select count(distinct user_id) from private.pw_requests where status = 'open'),   -- v1.41
    'require_approval', coalesce((select require_approval from private.app_settings where id = 1), false),
    'series', (
      select jsonb_agg(jsonb_build_object(
               'd', d::text,
               'signups', (select count(*) from profiles p where (p.created_at at time zone 'Asia/Seoul')::date = d),
               'active', (select count(*) from private.daily_active a where a.day = d),
               'messages', (select count(*) from messages g
                             where g.created_at >= (d::timestamp at time zone 'Asia/Seoul')
                               and g.created_at < ((d + 1)::timestamp at time zone 'Asia/Seoul')
                               and g.kind <> 'system')) order by d)
        from generate_series(v_from, v_today, interval '1 day') as gs(d0), lateral (select gs.d0::date as d) x)
  ) into v_out;
  return v_out;
end;
$$;

-- 관리자: 처리할 일 수 (메뉴 배지용)
create or replace function public.admin_badges()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return jsonb_build_object(
    'pending',   (select count(*) from profiles where status = 'pending'),
    'reports',   (select count(*) from private.reports where status = 'open'),
    'inquiries', (select count(*) from private.inquiries where status = 'open'),
    'pw_requests', (select count(distinct user_id) from private.pw_requests where status = 'open'));   -- v1.41
end;
$$;

-- 관리자: 회원 목록 (나눠 불러오기 · 서버에서 검색·정렬)
--   p_filter: all / pending / suspended / admin / new(7일 안 가입) / dormant(30일 넘게 미접속) / reported(처리 안 된 신고)
--   p_sort:   recent(가입 최신) / seen(최근 접속) / name(이름) / reports(신고 많은 순)
drop function if exists public.admin_member_page(text, text, text, integer, integer);
create or replace function public.admin_member_page(p_query text, p_filter text, p_sort text, p_limit integer, p_offset integer)
returns table (
  id uuid, username text, display_name text, avatar_url text, status text, is_admin boolean,
  created_at timestamptz, last_seen_at timestamptz, suspended_until timestamptz, phone text,
  reports integer, open_reports integer, total bigint
)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_q  text := lower(btrim(coalesce(p_query, '')));
  v_d  text := regexp_replace(coalesce(p_query, ''), '[^0-9]', '', 'g');
begin
  perform public.admin_guard();
  perform public.lift_expired_suspensions();
  v_q := ltrim(v_q, '@');
  return query
  with base as (
    select p.*, up.phone as ph,
           (select count(*)::int from private.reports r where r.target_id = p.id) as rc,
           (select count(*)::int from private.reports r where r.target_id = p.id and r.status = 'open') as orc
      from profiles p left join user_phones up on up.user_id = p.id
     where (v_q = '' or p.username like '%' || v_q || '%' or lower(p.display_name) like '%' || v_q || '%'
            or (v_d <> '' and length(v_d) >= 3 and up.phone like '%' || v_d || '%'))
       and case coalesce(p_filter, 'all')
             when 'pending' then p.status = 'pending'
             when 'suspended' then p.status = 'suspended'
             when 'admin' then p.is_admin
             when 'new' then p.created_at > now() - interval '7 days'
             when 'dormant' then p.status = 'active' and coalesce(p.last_seen_at, p.created_at) < now() - interval '30 days'
             when 'reported' then exists (select 1 from private.reports r where r.target_id = p.id and r.status = 'open')
             else true end
  )
  select b.id, b.username, b.display_name, b.avatar_url, b.status, b.is_admin,
         b.created_at, b.last_seen_at, b.suspended_until, b.ph, b.rc, b.orc, count(*) over ()
    from base b
   order by
     case when coalesce(p_sort, 'recent') = 'seen' then b.last_seen_at end desc nulls last,
     case when p_sort = 'name' then b.display_name end asc,
     case when p_sort = 'reports' then b.rc end desc,
     b.created_at desc
   limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

-- 관리자: 회원 상세 (통계·메모·제재 이력·받은 신고)
create or replace function public.admin_member_detail(p_user uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_p profiles%rowtype;
begin
  perform public.admin_guard();
  perform public.lift_expired_suspensions(p_user);
  select * into v_p from profiles where id = p_user;
  if not found then raise exception '회원을 찾을 수 없어요'; end if;
  return jsonb_build_object(
    'id', v_p.id, 'username', v_p.username, 'display_name', v_p.display_name, 'avatar_url', v_p.avatar_url,
    'status_message', v_p.status_message, 'status', v_p.status, 'is_admin', v_p.is_admin,
    'created_at', v_p.created_at, 'last_seen_at', v_p.last_seen_at, 'suspended_until', v_p.suspended_until,
    'terms_agreed_at', v_p.terms_agreed_at,
    'phone', (select phone from user_phones where user_id = p_user),
    'friend_count', (select count(*) from friends where user_id = p_user),
    'room_count', (select count(*) from room_members m join rooms r on r.id = m.room_id where m.user_id = p_user and not r.is_notice),
    'message_count', (select count(*) from messages where sender_id = p_user and kind not in ('system', 'deleted')),
    'active_days_30', (select count(*) from private.daily_active where user_id = p_user and day > public.kst_today() - 30),
    'reports_received', (select count(*) from private.reports where target_id = p_user),
    'reports_made', (select count(*) from private.reports where reporter_id = p_user),
    'inquiries', (select count(*) from private.inquiries where user_id = p_user),
    'note', coalesce((select note from private.member_notes where user_id = p_user), ''),
    'note_updated_at', (select updated_at from private.member_notes where user_id = p_user),
    'sanctions', coalesce((select jsonb_agg(jsonb_build_object('action', s.action, 'days', s.days, 'until', s.until, 'reason', s.reason,
                                                               'created_at', s.created_at, 'admin', a.display_name) order by s.id desc)
                             from (select * from private.sanctions where user_id = p_user order by id desc limit 30) s
                             left join profiles a on a.id = s.admin_id), '[]'::jsonb),
    'reports', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'reason', r.reason, 'snapshot', r.snapshot, 'status', r.status,
                                                             'action', r.action, 'created_at', r.created_at, 'reporter', rp.display_name) order by r.id desc)
                           from (select * from private.reports where target_id = p_user order by id desc limit 10) r
                           left join profiles rp on rp.id = r.reporter_id), '[]'::jsonb));
end;
$$;

-- ---------- v1.25: 알림 테스트 · 관리자 알림 진단 ----------
--   알림이 안 온다는 회원이 있을 때: (1) 서버에 그 회원의 알림 기기가 등록돼 있는지,
--   (2) 서버가 실제로 보냈는지(발송 결과)를 확인할 수 있게 함. 휴대폰에 떴는지는 회원이 확인.
create table if not exists private.push_tests (
  id         bigserial primary key,
  user_id    uuid not null,          -- 받는 회원
  by_admin   uuid,                   -- 관리자가 보낸 경우 그 관리자 (본인이 보낸 경우 null)
  request_id bigint,                 -- 서버 발송 요청 번호 (결과 확인용)
  devices    integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists push_tests_user_idx on private.push_tests(user_id, created_at desc);
revoke all on private.push_tests from public, anon, authenticated;

-- 테스트 알림 보내기: p_user 를 비우면 나에게, 관리자는 다른 회원에게도
create or replace function public.send_test_push(p_user uuid default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_me     uuid := auth.uid();
  v_target uuid := coalesce(p_user, auth.uid());
  v_admin  boolean := public.is_admin();
  v_url    text;
  v_secret text;
  v_subs   jsonb;
  v_n      integer := 0;
  v_req    bigint;
  v_id     bigint;
begin
  if v_me is null or not public.is_active() then raise exception '로그인이 필요해요'; end if;
  if v_target <> v_me and not v_admin then raise exception '다른 회원에게는 보낼 수 없어요'; end if;
  if not exists (select 1 from profiles where id = v_target) then raise exception '회원을 찾을 수 없어요'; end if;
  perform pg_advisory_xact_lock(hashtext('push_test:' || v_me::text));   -- 동시에 여러 번 눌러도 횟수 제한이 지켜지게
  delete from private.push_tests where created_at < now() - interval '1 day';   -- 오래된 테스트 기록 정리
  if (select count(*) from private.push_tests
       where created_at > now() - interval '1 minute'
         and ((by_admin is null and user_id = v_me) or by_admin = v_me)) >= 3 then
    raise exception '테스트 알림은 1분에 3번까지 보낼 수 있어요. 잠시 후 다시 해 주세요';
  end if;
  if to_regclass('public.push_subscriptions') is null or to_regclass('private.push_config') is null then
    return jsonb_build_object('status', 'not_setup', 'devices', 0);
  end if;
  execute 'select function_url, secret from private.push_config where id = 1' into v_url, v_secret;
  if v_url is null or v_url like '%YOUR_PROJECT_REF%' then return jsonb_build_object('status', 'not_setup', 'devices', 0); end if;
  execute 'select count(*)::int, jsonb_agg(jsonb_build_object(''endpoint'', s.endpoint, ''p256dh'', s.p256dh, ''auth'', s.auth, ''popup'', to_jsonb(s)->''popup''))
             from push_subscriptions s where s.user_id = $1' into v_n, v_subs using v_target;
  if coalesce(v_n, 0) = 0 then
    insert into private.push_tests (user_id, by_admin, devices) values (v_target, case when v_target <> v_me then v_me end, 0);
    return jsonb_build_object('status', 'no_device', 'devices', 0);
  end if;
  begin
  v_req := net.http_post(
    url := v_url,
    body := jsonb_build_object('subs', v_subs, 'title', '끼리톡 알림 테스트',
      'body', case when v_target = v_me then '이 알림이 보이면 알림이 잘 오고 있어요 👍'
                   else '운영자가 보낸 테스트 알림이에요. 이 알림이 보이면 알림이 잘 오고 있어요 👍' end,
      'room_id', 'kkiri-test'),   -- 앱이 '테스트 알림'으로 알아보고, 앱을 보고 있어도 띄움
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    timeout_milliseconds := 8000
  );
  exception when others then
    -- 발송 요청 자체가 안 되면 원문 오류 대신 'error' 로 알려 줌 (화면에서 운영자 확인 안내)
    return jsonb_build_object('status', 'error', 'devices', v_n, 'error', left(sqlerrm, 200));
  end;
  insert into private.push_tests (user_id, by_admin, request_id, devices)
  values (v_target, case when v_target <> v_me then v_me end, v_req, v_n) returning id into v_id;
  return jsonb_build_object('status', 'sent', 'devices', v_n, 'test_id', v_id);
end;
$$;

-- 테스트 알림의 서버 발송 결과 (보낸 본인 또는 그 관리자만)
--   state: pending(아직) / done(서버 응답 받음) / unknown(결과를 볼 수 없음)
create or replace function public.test_push_result(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_t    private.push_tests%rowtype;
  v_code integer;
  v_body text;
  v_err  text;
  v_out  jsonb;
begin
  select * into v_t from private.push_tests where id = p_id;
  if not found then raise exception '테스트 기록을 찾을 수 없어요'; end if;
  if not coalesce((v_t.by_admin is null and v_t.user_id = auth.uid())
                  or (v_t.by_admin is not null and v_t.by_admin = auth.uid() and public.is_admin()), false) then
    raise exception '볼 수 없는 기록이에요';
  end if;
  if v_t.request_id is null or to_regclass('net._http_response') is null then
    return jsonb_build_object('state', 'unknown', 'devices', v_t.devices);
  end if;
  begin
    execute 'select status_code, content, error_msg from net._http_response where id = $1' into v_code, v_body, v_err using v_t.request_id;
  exception when others then
    return jsonb_build_object('state', 'unknown', 'devices', v_t.devices);   -- 결과 표를 읽을 수 없으면 '모름'
  end;
  if v_code is null and v_err is null then return jsonb_build_object('state', 'pending', 'devices', v_t.devices); end if;
  begin v_out := v_body::jsonb; exception when others then v_out := null; end;
  return jsonb_build_object('state', 'done', 'devices', v_t.devices, 'http', v_code, 'error', left(v_err, 200),
    'sent', coalesce((v_out->>'sent')::int, 0), 'failed', coalesce((v_out->>'failed')::int, 0), 'removed', coalesce((v_out->>'removed')::int, 0));
end;
$$;

-- 관리자: 회원의 알림 받는 기기 (수, 마지막 등록, 기기 종류 — 브라우저 정보)
create or replace function public.admin_push_info(p_user uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_out jsonb;
begin
  perform public.admin_guard();
  if to_regclass('public.push_subscriptions') is null then
    return jsonb_build_object('setup', false, 'devices', 0, 'list', '[]'::jsonb);
  end if;
  execute 'select jsonb_build_object(''setup'', true, ''devices'', count(*), ''last'', max(created_at),
             ''list'', coalesce(jsonb_agg(jsonb_build_object(''agent'', left(coalesce(user_agent, ''''), 300), ''at'', created_at) order by created_at desc), ''[]''::jsonb))
             from push_subscriptions where user_id = $1' into v_out using p_user;
  return v_out;
end;
$$;

-- ---------- 1:1 문의 ----------
create or replace function public.create_inquiry(p_category text, p_title text, p_body text)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_id bigint;
begin
  if v_me is null or not exists (select 1 from profiles where id = v_me and status in ('active', 'pending')) then
    raise exception '문의할 수 없는 계정이에요';
  end if;
  if p_category is null or p_category not in ('use', 'bug', 'account', 'suggest', 'other') then raise exception '문의 종류를 골라 주세요'; end if;
  if char_length(btrim(coalesce(p_title, ''))) = 0 then raise exception '제목을 입력해 주세요'; end if;
  if char_length(btrim(coalesce(p_body, ''))) = 0 then raise exception '내용을 입력해 주세요'; end if;
  if (select count(*) from private.inquiries where user_id = v_me and created_at > now() - interval '1 day') >= 10 then
    raise exception '오늘은 더 문의할 수 없어요. 내일 다시 시도해 주세요';
  end if;
  if (select count(*) from private.inquiries where user_id = v_me and status = 'open') >= 5 then
    raise exception '답변을 기다리는 문의가 5개 있어요. 답변을 받은 뒤 다시 문의해 주세요';
  end if;
  insert into private.inquiries (user_id, category, title) values (v_me, p_category, left(btrim(p_title), 60))
  returning id into v_id;
  insert into private.inquiry_messages (inquiry_id, sender_id, from_admin, body) values (v_id, v_me, false, left(btrim(p_body), 2000));
  perform public.notify_admins_inquiry();
  return v_id;
end;
$$;

-- 새 문의·추가 문의를 관리자에게 알림 (5분에 한 번만 앱을 닫아도 오는 알림)
create or replace function public.notify_admins_inquiry()
returns void language plpgsql security definer set search_path = public as $$
declare
  v_open   integer;
  v_admins uuid[];
begin
  select count(*) into v_open from private.inquiries where status = 'open';
  select array_agg(id) into v_admins from profiles where is_admin and status = 'active';
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    begin
      perform realtime.send(jsonb_build_object('open', v_open), 'inquiry_admin', 'user:' || x::text, true)
         from unnest(coalesce(v_admins, '{}')) x;
    exception when others then null;
    end;
  end if;
  if (select count(*) from private.inquiry_messages where not from_admin and created_at > now() - interval '5 minutes') > 1 then return; end if;
  perform public.push_to_users(v_admins, '새 문의', '답변을 기다리는 문의가 ' || v_open || '건 있어요. 더보기 → 관리자 → 문의에서 확인해 주세요.');
exception when others then
  raise warning 'notify_admins_inquiry 실패: %', sqlerrm;
end;
$$;

drop function if exists public.my_inquiries();
create or replace function public.my_inquiries()
returns table (id bigint, category text, title text, status text, user_unread boolean, created_at timestamptz, updated_at timestamptz, last_body text, last_from_admin boolean)
language sql stable security definer set search_path = public as $$
  select i.id, i.category, i.title, i.status, i.user_unread, i.created_at, i.updated_at, lm.body, lm.from_admin
    from private.inquiries i
    left join lateral (select body, from_admin from private.inquiry_messages m where m.inquiry_id = i.id order by m.id desc limit 1) lm on true
   where i.user_id = auth.uid()
   order by i.updated_at desc
   limit 100;
$$;

-- 문의 내용 보기 (본인 또는 관리자) — 보면 읽음 처리
create or replace function public.inquiry_thread(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_i     private.inquiries%rowtype;
  v_admin boolean := public.is_admin();
begin
  select * into v_i from private.inquiries where id = p_id;
  if not found or (v_i.user_id is distinct from auth.uid() and not v_admin) then raise exception '문의를 찾을 수 없어요'; end if;
  if v_i.user_id = auth.uid() then update private.inquiries set user_unread = false where id = p_id;
  elsif v_admin then update private.inquiries set admin_unread = false where id = p_id; end if;
  return jsonb_build_object(
    'id', v_i.id, 'category', v_i.category, 'title', v_i.title, 'status', v_i.status, 'created_at', v_i.created_at,
    'user_id', v_i.user_id,
    'user', (select jsonb_build_object('display_name', display_name, 'username', username, 'avatar_url', avatar_url) from profiles where id = v_i.user_id),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'from_admin', m.from_admin, 'body', m.body, 'created_at', m.created_at) order by m.id)
                            from private.inquiry_messages m where m.inquiry_id = p_id), '[]'::jsonb));
end;
$$;

-- 답글 (본인: 추가 문의 / 관리자: 답변 → 회원에게 알림)
create or replace function public.reply_inquiry(p_id bigint, p_body text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me    uuid := auth.uid();
  v_i     private.inquiries%rowtype;
  v_admin boolean := public.is_admin();
  v_mine  boolean;
begin
  select * into v_i from private.inquiries where id = p_id;
  if not found then raise exception '문의를 찾을 수 없어요'; end if;
  v_mine := v_i.user_id = v_me;
  if not v_mine and not v_admin then raise exception '문의를 찾을 수 없어요'; end if;
  if char_length(btrim(coalesce(p_body, ''))) = 0 then raise exception '내용을 입력해 주세요'; end if;
  if v_i.status = 'closed' then raise exception '종료된 문의예요. 새로 문의해 주세요'; end if;
  if not v_admin then
    if not exists (select 1 from profiles where id = v_me and status in ('active', 'pending')) then raise exception '문의할 수 없는 계정이에요'; end if;
    if (select count(*) from private.inquiry_messages m join private.inquiries i on i.id = m.inquiry_id
         where i.user_id = v_me and not m.from_admin and m.created_at > now() - interval '1 day') >= 30 then
      raise exception '오늘은 더 보낼 수 없어요. 내일 다시 시도해 주세요';
    end if;
  end if;
  insert into private.inquiry_messages (inquiry_id, sender_id, from_admin, body)
  values (p_id, v_me, v_admin and not v_mine, left(btrim(p_body), 2000));
  if v_admin and not v_mine then
    update private.inquiries set status = 'answered', user_unread = true, admin_unread = false, updated_at = now() where id = p_id;
    if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
      begin
        perform realtime.send(jsonb_build_object('id', p_id, 'title', v_i.title), 'inquiry', 'user:' || v_i.user_id::text, true);
      exception when others then null;
      end;
    end if;
    perform public.push_to_users(array[v_i.user_id], '문의 답변', '"' || left(v_i.title, 30) || '" 문의에 답변이 왔어요.');
  else
    update private.inquiries set status = 'open', admin_unread = true, updated_at = now() where id = p_id;
    perform public.notify_admins_inquiry();
  end if;
end;
$$;

create or replace function public.close_inquiry(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  update private.inquiries set status = 'closed', updated_at = now(), user_unread = false, admin_unread = false
   where id = p_id and (user_id = auth.uid() or public.is_admin());
  if not found then raise exception '문의를 찾을 수 없어요'; end if;
end;
$$;

-- 관리자: 문의 목록 (p_status: open / answered / closed / all)
drop function if exists public.admin_list_inquiries(text, integer, integer);
create or replace function public.admin_list_inquiries(p_status text, p_limit integer, p_offset integer)
returns table (
  id bigint, user_id uuid, username text, display_name text, avatar_url text, category text, title text, status text,
  admin_unread boolean, created_at timestamptz, updated_at timestamptz, last_body text, last_from_admin boolean, msg_count integer, total bigint
)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  perform public.admin_guard();
  return query
  select i.id, i.user_id, p.username, p.display_name, p.avatar_url, i.category, i.title, i.status,
         i.admin_unread, i.created_at, i.updated_at, lm.body, lm.from_admin,
         (select count(*)::int from private.inquiry_messages m where m.inquiry_id = i.id), count(*) over ()
    from private.inquiries i
    join profiles p on p.id = i.user_id
    left join lateral (select body, from_admin from private.inquiry_messages m where m.inquiry_id = i.id order by m.id desc limit 1) lm on true
   where coalesce(p_status, 'open') = 'all' or i.status = coalesce(p_status, 'open')
   order by (i.status = 'open') desc, i.updated_at desc
   limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

-- ---------------------------------------------------------------------
-- 6-4. v1.19: 사진·파일 보관 기간(기본 7일) · 저장 공간 사용량 · 실시간 전달량 절약
--   · 보관 기간이 지난 채팅 사진·파일은 저장 공간에서 지움 (대화 내용은 남고 '보관 기간 지남' 으로 보임)
--   · 지우는 일은 앱이 나눠서 함: 회원 앱이 열릴 때 내 방의 지난 파일을 조금씩, 관리자 앱이 남은 것을 한꺼번에
--     (Supabase 는 SQL 로 파일을 지우면 실제 파일이 남으므로 반드시 저장소 기능으로 지워야 함)
-- ---------------------------------------------------------------------

-- 사진·파일 보관 기간(일). 0 = 기간 없이 계속 보관
create or replace function public.media_keep_days()
returns integer language sql stable security definer set search_path = public, private as $$
  select coalesce((select media_keep_days from private.app_settings where id = 1), 7);
$$;

-- 이 시각보다 먼저 올린 사진·파일은 보관 기간이 지남 (보관 기간이 없거나 적용 시작 후 아직 기간이 안 지났으면 null)
create or replace function public.media_cutoff()
returns timestamptz language sql stable security definer set search_path = public, private as $$
  select case when s.media_keep_days > 0 and s.media_keep_from < now() - make_interval(days => s.media_keep_days)
              then now() - make_interval(days => s.media_keep_days) end
    from private.app_settings s where s.id = 1;
$$;

-- 이 시각에 올린 파일은 보관 기간이 지났나? (저장소 권한 확인용)
create or replace function public.chat_object_expired(p_created timestamptz)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(p_created < public.media_cutoff(), false);
$$;

-- 처리 전 신고에 걸린 사진·파일인가? (증거로 남김 — 보관 기간이 지나도 지우지 않음)
--   (파일 경로의 방 번호로 그 방의 메시지만 찾아봄 → 신고·파일이 많아도 빠름)
create or replace function public.media_under_report(p_name text)
returns boolean language sql stable security definer set search_path = public, private as $$
  select exists (
    select 1 from messages g join private.reports r on r.message_id = g.id and r.status = 'open'
     where g.room_id = (case when p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/' then split_part(p_name, '/', 1)::uuid end)
       and g.kind in ('image', 'file')
       and (case when g.kind = 'file' then g.content::jsonb ->> 'path' else g.content end) = p_name);
$$;

-- 관리자 정리 목록에 방금(10분 안) 오른 파일인가? (관리자도 그 파일만 지울 수 있게 — 다른 대화 사진은 못 봄)
create table if not exists private.media_purge (
  bucket   text not null,
  name     text not null,
  admin_id uuid,
  at       timestamptz not null default now(),
  primary key (bucket, name)
);
revoke all on private.media_purge from public, anon, authenticated;
create or replace function public.admin_can_purge_media(p_bucket text, p_name text)
returns boolean language sql stable security definer set search_path = public, private as $$
  select public.is_admin()
     and exists (select 1 from private.media_purge q
                  where q.bucket = p_bucket and q.name = p_name and q.at > now() - interval '10 minutes');
$$;

-- v1.21: 대화(글) 보관 기간(일). 0 = 기간 없이 계속 보관
create or replace function public.msg_keep_days()
returns integer language sql stable security definer set search_path = public, private as $$
  select coalesce((select msg_keep_days from private.app_settings where id = 1), 90);
$$;

-- 이 시각보다 먼저 보낸 글은 보관 기간이 지남 (보관 기간이 없거나 적용 시작 후 아직 기간이 안 지났으면 null)
create or replace function public.msg_cutoff()
returns timestamptz language sql stable security definer set search_path = public, private as $$
  select case when s.msg_keep_days > 0 and s.msg_keep_from < now() - make_interval(days => s.msg_keep_days)
              then now() - make_interval(days => s.msg_keep_days) end
    from private.app_settings s where s.id = 1;
$$;

-- 지울 수 있는 글만 따로 (오래된 것부터 빨리 찾기 — 공지사항·파일이 남은 사진 메시지가 많아져도 느려지지 않게)
create index if not exists messages_purge_idx on public.messages(created_at)
  where kind not in ('image', 'file') or media_gone_at is not null;

-- 보관 기간이 지난 글을 서버에서 지움 (한 번에 p_limit 개까지, 오래된 것부터)
--   · 공지사항 방의 글, 처리 전 신고에 걸린 글은 남김
--   · 사진·파일 메시지는 파일이 먼저 지워진 뒤에 지움 (파일이 남은 채 메시지만 없어지지 않게 — 사진·파일 보관 기간을 따름)
--   · p_force = false 면 2분에 한 번만 실제로 지움 (회원 앱이 열릴 때마다 불리므로)
--   · 동시에 한 곳에서만 지움 (다른 곳이 지우는 중이면 기다리지 않고 바로 끝냄)
create or replace function public.purge_old_messages(p_limit integer default 1000, p_force boolean default false)
returns integer language plpgsql security definer set search_path = public, private as $$
declare
  v_cut   timestamptz := public.msg_cutoff();
  v_total integer := 0;
  v_n     integer;
  v_lim   integer := least(greatest(coalesce(p_limit, 1000), 1), 20000);
  v_start timestamptz := clock_timestamp();
begin
  if v_cut is null then return 0; end if;
  if not pg_try_advisory_xact_lock(7270121) then return 0; end if;
  if not coalesce(p_force, false) then
    update private.app_settings set msg_purged_at = now()
     where id = 1 and (msg_purged_at is null or msg_purged_at < now() - interval '2 minutes');
    if not found then return 0; end if;
  end if;
  loop   -- 5천 개씩 나눠 지움 (5초가 넘으면 멈추고 다음에 이어서)
    with d as (
      delete from messages g
       where g.id in (
         select x.id from messages x
          where x.created_at < v_cut
            and (x.kind not in ('image', 'file') or x.media_gone_at is not null)
            and not exists (select 1 from rooms r where r.id = x.room_id and r.is_notice)
            and not exists (select 1 from private.reports p where p.message_id = x.id and p.status = 'open')
          order by x.created_at
          limit least(5000, v_lim - v_total))
      returning g.id
    )
    select count(*) into v_n from d;
    v_total := v_total + v_n;
    exit when v_n = 0 or v_total >= v_lim or clock_timestamp() - v_start > interval '5 seconds';
  end loop;
  -- 채팅 목록 미리보기에 남은 옛 글도 비움 (마지막 글이 지워진 방만)
  if v_total > 0 then
    update rooms r set last_message = ''
     where r.id in (select x.id from rooms x
                     where not x.is_notice and x.last_message_at < v_cut and coalesce(x.last_message, '') <> ''
                       and not exists (select 1 from messages m
                                        where m.room_id = x.id and m.kind <> 'system'
                                          and m.created_at >= x.last_message_at - interval '1 second')
                     limit 5000);
  end if;
  return v_total;
end;
$$;

-- 관리자: 지금 바로 정리 (한 번에 2만 개까지, 5초 안에서)
create or replace function public.admin_purge_messages()
returns integer language plpgsql security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return public.purge_old_messages(20000, true);
end;
$$;

-- 앱이 처음에 받는 설정 (보관 기간 → 지난 사진·파일을 '보관 기간 지남' 으로 표시)
create or replace function public.app_info()
returns jsonb language sql stable security definer set search_path = public, private as $$
  select jsonb_build_object('media_keep_days', public.media_keep_days(),
                            'media_keep_from', (select media_keep_from from private.app_settings where id = 1),
                            'msg_keep_days', public.msg_keep_days(),
                            'msg_keep_from', (select msg_keep_from from private.app_settings where id = 1),
                            'db_version', '1.34');   -- v1.20: 앱이 '데이터베이스 업데이트 필요' 를 알아챌 수 있게 (schema.sql 을 고칠 때 함께 올림)
$$;

-- 회원 앱: 내 방에서 보관 기간이 지난 사진·파일을 몇 개씩 받아 저장 공간에서 지움
--   (받는 순간 '지움' 으로 표시 → 여러 회원이 같은 파일을 겹쳐 지우지 않음. 혹시 못 지운 파일은 관리자 정리에서 지워짐)
create or replace function public.expired_media(p_limit integer default 200)
returns table (bucket text, name text)
language plpgsql security definer set search_path = public, private as $$
#variable_conflict use_column
declare
  v_me  uuid := auth.uid();
  v_cut timestamptz := public.media_cutoff();
begin
  if v_me is null or v_cut is null or not public.is_active() then return; end if;
  return query
  with c as (
    select g.id,
           case when g.kind = 'image' then 'chat-images' else 'chat-files' end as b,
           case when g.kind = 'file' then g.content::jsonb ->> 'path' else g.content end as p
      from room_members m
      join messages g on g.room_id = m.room_id
     where m.user_id = v_me
       and g.kind in ('image', 'file') and g.media_gone_at is null
       and g.created_at < v_cut
       and (g.id > m.history_from or g.sender_id = v_me)   -- 내가 볼 수 있던 것만 (지울 권한과 같게)
       and not public.media_under_report(case when g.kind = 'file' then g.content::jsonb ->> 'path' else g.content end)   -- 처리 전 신고 증거는 남김
     limit least(greatest(coalesce(p_limit, 200), 1), 500)
     for update of g skip locked
  ), u as (
    update messages x set media_gone_at = now() from c where x.id = c.id
    returning c.b, c.p
  )
  select u.b::text, u.p::text from u
   where u.p is not null
     and exists (select 1 from storage.objects o where o.bucket_id = u.b and o.name = u.p);
end;
$$;

-- 관리자 앱: 보관 기간이 지난 채팅 사진·파일 전체 (아무도 열지 않는 방에 남은 것까지)
--   함께 그 메시지를 '지움' 으로 표시하고, 10분 동안 관리자가 그 파일만 지울 수 있게 함
drop function if exists public.admin_expired_media(integer);
create or replace function public.admin_expired_media(p_limit integer default 1000)
returns table (bucket text, name text, size bigint)
language plpgsql security definer set search_path = public, private as $$
#variable_conflict use_column
declare
  v_me  uuid := public.admin_guard();
  v_cut timestamptz := public.media_cutoff();
begin
  if v_cut is null then return; end if;
  delete from private.media_purge where at < now() - interval '1 day';
  return query
    with pick as (
      select o.bucket_id::text as b, o.name::text as n, coalesce((o.metadata ->> 'size')::bigint, 0) as sz
        from storage.objects o
       where o.bucket_id in ('chat-images', 'chat-files')
         and o.created_at < v_cut
         and not public.media_under_report(o.name)
       limit least(greatest(coalesce(p_limit, 1000), 1), 2000)
    ), q as (
      insert into private.media_purge (bucket, name, admin_id, at)
      select k.b, k.n, v_me, now() from pick k
      on conflict (bucket, name) do update set admin_id = excluded.admin_id, at = excluded.at
      returning 1
    ), mark as (
      update messages g set media_gone_at = now()
        from pick k
       where g.room_id = (case when k.n ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/' then split_part(k.n, '/', 1)::uuid end)
         and g.kind in ('image', 'file') and g.media_gone_at is null
         and (case when g.kind = 'file' then g.content::jsonb ->> 'path' else g.content end) = k.n
      returning g.id
    )
    select k.b, k.n, k.sz from pick k;
end;
$$;

-- 관리자: 저장 공간 사용량 (현황판의 '사용량' 카드. 접속자 수는 현황판 숫자를 같이 씀)
--   데이터 전송량·실시간 전달량은 데이터베이스에서 알 수 없어 Supabase 사용량 화면에서 확인
drop function if exists public.admin_usage();
create or replace function public.admin_usage()
returns jsonb language plpgsql stable security definer set search_path = public, private as $$
declare
  v_cut  timestamptz := public.media_cutoff();
  v_mcut timestamptz := public.msg_cutoff();
  v_st   jsonb;
  v_up  bigint; v_exn bigint; v_exb bigint;
begin
  perform public.admin_guard();
  -- 저장소는 한 번만 훑어서 버킷별 합계 · 최근 24시간 · 기간 지난 것을 함께 셈
  select coalesce(jsonb_object_agg(x.b, jsonb_build_object('files', x.n, 'bytes', x.s)), '{}'::jsonb),
         coalesce(sum(x.up), 0), coalesce(sum(x.exn), 0), coalesce(sum(x.exb), 0)
    into v_st, v_up, v_exn, v_exb
    from (
      select o.bucket_id as b, count(*) as n, coalesce(sum((o.metadata ->> 'size')::bigint), 0) as s,
             coalesce(sum((o.metadata ->> 'size')::bigint) filter (
               where o.bucket_id in ('chat-images', 'chat-files') and o.created_at > now() - interval '1 day'), 0) as up,
             count(*) filter (where o.bucket_id in ('chat-images', 'chat-files') and o.created_at < v_cut
                                    and not public.media_under_report(o.name)) as exn,
             coalesce(sum((o.metadata ->> 'size')::bigint) filter (
               where o.bucket_id in ('chat-images', 'chat-files') and o.created_at < v_cut
                 and not public.media_under_report(o.name)), 0) as exb
        from storage.objects o group by o.bucket_id) x;
  return jsonb_build_object(
    'plan',          coalesce((select plan from private.app_settings where id = 1), 'free'),
    'keep_days',     public.media_keep_days(),
    'db_bytes',      pg_database_size(current_database()),
    'users',         (select count(*) from profiles),
    'msgs_24h',      (select count(*) from messages where created_at > now() - interval '1 day' and kind <> 'system'),
    'storage',       v_st,
    'upload_24h',    v_up,
    'expired_files', v_exn,
    'expired_bytes', v_exb,
    'msg_keep_days', public.msg_keep_days(),
    'old_msgs',      case when v_mcut is null then 0
                          else (select count(*) from (select 1 from messages x
                                 where x.created_at < v_mcut
                                   and (x.kind not in ('image', 'file') or x.media_gone_at is not null)
                                   and not exists (select 1 from rooms r where r.id = x.room_id and r.is_notice)
                                   and not exists (select 1 from private.reports p where p.message_id = x.id and p.status = 'open')
                                 limit 100001) z) end);   -- purge_old_messages 가 지울 것과 같은 조건
end;
$$;

-- 관리자: 보관 기간(사진·파일 / 대화 글) · 기준 요금제 바꾸기 (null 이면 그대로)
drop function if exists public.admin_set_usage_settings(integer, text);
create or replace function public.admin_set_usage_settings(p_keep_days integer, p_plan text, p_msg_keep_days integer default null)
returns void language plpgsql security definer set search_path = public, private as $$
begin
  perform public.admin_guard();
  if p_keep_days is not null then
    if p_keep_days not in (0, 3, 7, 14, 30, 90, 180, 365) then raise exception '보관 기간을 다시 골라 주세요'; end if;
    -- 기간을 새로 정하거나 줄이면 지금부터 적용 (이미 있는 파일도 새 기간만큼은 남김 → 회원에게 알릴 시간)
    update private.app_settings
       set media_keep_from = case when p_keep_days > 0 and (media_keep_days = 0 or p_keep_days < media_keep_days) then now() else media_keep_from end,
           media_keep_days = p_keep_days
     where id = 1;
  end if;
  if p_msg_keep_days is not null then
    if p_msg_keep_days not in (0, 7, 14, 30, 90, 180, 365) then raise exception '대화 보관 기간을 다시 골라 주세요'; end if;
    update private.app_settings
       set msg_keep_from = case when p_msg_keep_days > 0 and (msg_keep_days = 0 or p_msg_keep_days < msg_keep_days) then now() else msg_keep_from end,
           msg_keep_days = p_msg_keep_days
     where id = 1;
  end if;
  if p_plan is not null then
    if p_plan not in ('free', 'pro') then raise exception '요금제를 다시 골라 주세요'; end if;
    update private.app_settings set plan = p_plan where id = 1;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 7. 보안 정책 (Row Level Security) — 본인·참여자만 볼 수 있게
-- ---------------------------------------------------------------------
alter table public.profiles     enable row level security;
alter table public.friends      enable row level security;
alter table public.rooms        enable row level security;
alter table public.room_members enable row level security;
alter table public.messages     enable row level security;
alter table public.user_phones  enable row level security;   -- 정책 없음 = 앱에서 직접 접근 불가 (기능 함수로만)
alter table public.friend_suggestions enable row level security;

drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or ((select public.is_active()) and (
          exists (select 1 from public.friends f where f.user_id = (select auth.uid()) and f.friend_id = profiles.id)
          or public.shares_room_with(id)))
  );

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "friends_select_own" on public.friends;
create policy "friends_select_own" on public.friends for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "friends_insert_own" on public.friends;
create policy "friends_insert_own" on public.friends for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_active())
              and public.is_active_user(friend_id));

drop policy if exists "friends_delete_own" on public.friends;
create policy "friends_delete_own" on public.friends for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "rooms_select_member" on public.rooms;
create policy "rooms_select_member" on public.rooms for select to authenticated
  using (public.is_room_member(id));

drop policy if exists "room_members_select" on public.room_members;
create policy "room_members_select" on public.room_members for select to authenticated
  using (public.is_room_member(room_id)
         and (user_id = (select auth.uid()) or not public.is_notice_room(room_id)));   -- v1.22: 공지 방은 내 줄만 (회원 전체 목록이 보이지 않게, 데이터 절약)

drop policy if exists "messages_select_member" on public.messages;
create policy "messages_select_member" on public.messages for select to authenticated
  using (public.can_see_message(room_id, id));

drop policy if exists "messages_insert_member" on public.messages;
create policy "messages_insert_member" on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and kind in ('text', 'image', 'sticker', 'file', 'contact')
    and public.can_post(room_id)
  );

-- 권한 (보안 정책이 실제 접근 범위를 제한함)
grant usage on schema public to anon, authenticated;
revoke insert, update, delete on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, status_message, avatar_url) on public.profiles to authenticated;  -- 관리자·상태 항목은 직접 못 바꿈
grant select, insert, delete on public.friends to authenticated;
grant select on public.rooms to authenticated;
grant select on public.room_members to authenticated;
grant select on public.messages to authenticated;
-- v1.19: 앱이 쓰는 칸만 직접 넣을 수 있게 (보낸 시각·보낸 사람·삭제 표시는 서버가 정함 → 시각을 속여 보관 기간을 앞당길 수 없음)
revoke insert on public.messages from authenticated;
grant insert (room_id, kind, content, reply_to) on public.messages to authenticated;
-- v1.11: 공감은 보기만 직접, 누르기는 react_message() 로만
alter table public.message_reactions enable row level security;
revoke all on public.message_reactions from anon, authenticated;
grant select on public.message_reactions to authenticated;
drop policy if exists "reactions_select_member" on public.message_reactions;
create policy "reactions_select_member" on public.message_reactions for select to authenticated
  using (public.can_see_message(room_id, message_id));
revoke all on public.user_phones, public.friend_suggestions from anon, authenticated;

-- v1.16: 광고는 로그인한 회원이 보기만 (관리자는 숨긴 광고도 봄), 고치기는 관리자 함수로만
-- v1.23: 추가 이모티콘 — 회원은 보기만 (예전 메시지가 숨긴 이모티콘도 보여 줄 수 있게 숨긴 것도 읽음)
alter table public.custom_stickers enable row level security;
revoke all on public.custom_stickers from anon, authenticated;
grant select on public.custom_stickers to authenticated;
drop policy if exists "custom_stickers_select" on public.custom_stickers;
create policy "custom_stickers_select" on public.custom_stickers for select to authenticated using (true);

alter table public.ads enable row level security;
revoke all on public.ads from anon, authenticated;
grant select on public.ads to authenticated;
drop policy if exists "ads_select" on public.ads;
create policy "ads_select" on public.ads for select to authenticated
  using ((active and public.is_active()) or public.is_admin());

do $$
declare
  f text;
  user_fns text[] := array[
    'my_friends()', 'find_user(text)', 'my_rooms()', 'get_or_create_dm(uuid)',
    'create_group(text, uuid[])', 'invite_to_room(uuid, uuid[])', 'leave_room(uuid)',
    'mark_read(uuid)', 'touch_last_seen()',
    'get_my_phone()', 'set_my_phone(text, boolean)', 'set_phone_findable(boolean)', 'claim_phone(text)',
    'match_contacts(text[], text[])', 'match_contacts_detail(text[], text[])', 'my_suggestions()', 'dismiss_suggestion(uuid)', 'admin_clear_phone(uuid)',
    'my_friend_requests()', 'dismiss_request(uuid)', 'kick_from_room(uuid, uuid)', 'rename_room(uuid, text)', 'delete_message(bigint)', 'react_message(bigint, text)',
    'my_invite_code()', 'reset_invite_code()', 'invite_preview(text)', 'accept_invite(text)', 'set_room_muted(uuid, boolean)',
    'admin_list_users(text)', 'admin_set_status(uuid, text)', 'admin_set_admin(uuid, boolean)',
    'admin_reset_password(uuid)', 'admin_delete_user(uuid, boolean)', 'admin_user_media(uuid)', 'admin_get_settings()',
    'admin_set_settings(boolean)', 'admin_broadcast(text)', 'admin_edit_notice(bigint, text)', 'admin_delete_notice(bigint)', 'admin_orphan_media()',
    'admin_connect_friends(uuid, uuid[])', 'admin_user_friends(uuid)', 'admin_remove_friends(uuid, uuid[])',
    'admin_save_ad(bigint, text, text, text, boolean)', 'admin_delete_ad(bigint)', 'admin_move_ad(bigint, integer)', 'ad_click(bigint)',
    'block_user(uuid)', 'unblock_user(uuid)', 'my_blocks()', 'report_content(uuid, bigint, text, text)',
    'admin_open_reports()', 'admin_list_reports(text)', 'admin_resolve_report(bigint, text, integer)',
    'admin_get_banned_words()', 'admin_set_banned_words(text[])',
    'agree_terms()', 'my_media_files()', 'delete_my_account(boolean)',
    'refresh_my_status()', 'create_inquiry(text, text, text)', 'my_inquiries()', 'inquiry_thread(bigint)',
    'reply_inquiry(bigint, text)', 'close_inquiry(bigint)',
    'admin_suspend(uuid, integer, text)', 'admin_set_note(uuid, text)', 'admin_dashboard()', 'admin_badges()',
    'admin_member_page(text, text, text, integer, integer)', 'admin_member_detail(uuid)', 'admin_list_inquiries(text, integer, integer)',
    'app_info()', 'expired_media(integer)', 'admin_expired_media(integer)', 'admin_usage()', 'admin_set_usage_settings(integer, text, integer)', 'admin_purge_messages()', 'admin_log_action(text, text)',
    'my_suspension()', 'edit_message(bigint, text)', 'admin_add_sticker(text, text)', 'admin_set_sticker(bigint, boolean, text)', 'admin_delete_sticker(bigint)', 'admin_move_sticker(bigint, integer)',
    'send_test_push(uuid)', 'test_push_result(bigint)', 'admin_push_info(uuid)',
    'create_recovery_code(text)', 'my_security()', 'clear_temp_password()', 'admin_pw_requests()', 'admin_resolve_pw_request(bigint, text, text)', 'note_device(text)',
    'note_login(text, text, text, text)', 'my_login_alerts(text)', 'ack_login_alerts()', 'logout_other_devices(text, text)'];
  helper_fns text[] := array[
    'is_active()', 'is_active_user(uuid)', 'is_admin()', 'is_room_member(uuid)', 'is_room_member_text(text)',
    'shares_room_with(uuid)', 'is_notice_room(uuid)', 'admin_guard()',
    'can_post(uuid)', 'can_post_text(text)',
    'valid_file_msg(text, uuid, uuid)', 'valid_contact_msg(text)', 'valid_image_msg(text, uuid, uuid)',
    'can_see_message(uuid, bigint)', 'can_read_chat_object(text)', 'can_cleanup_folder(text)', 'is_orphan_folder(text)',
    'admin_can_view_reported(text)', 'admin_can_purge(text)', 'kst_today()', 'media_keep_days()', 'media_cutoff()', 'chat_object_expired(timestamptz)',
    'media_under_report(text)', 'admin_can_purge_media(text, text)', 'msg_keep_days()', 'msg_cutoff()'];
begin
  foreach f in array user_fns || helper_fns loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  -- 내부용 함수는 앱에서 직접 부를 수 없게
  execute 'revoke execute on function public.join_notice_room(uuid) from public, anon, authenticated';
  execute 'revoke execute on function public.use_lookup_quota(integer) from public, anon, authenticated';
  execute 'revoke execute on function public.notify_friend_request(uuid, uuid) from public, anon, authenticated';
  execute 'revoke execute on function public.notify_connected(uuid, uuid, text) from public, anon, authenticated';
  execute 'revoke execute on function public.erase_message(bigint) from public, anon, authenticated';   -- v1.17 내부용
  execute 'revoke execute on function public.is_mutual_friend(uuid, uuid) from public, anon, authenticated';   -- v1.22 내부용 (남의 친구 관계를 알아내지 못하게)
  execute 'revoke execute on function public.mask_banned(text) from public, anon, authenticated';
  execute 'revoke execute on function public.notify_admins_report() from public, anon, authenticated';
  execute 'revoke execute on function public.push_to_users(uuid[], text, text) from public, anon, authenticated';   -- v1.18 내부용
  execute 'revoke execute on function public.lift_expired_suspensions(uuid) from public, anon, authenticated';
  execute 'revoke execute on function public.notify_admins_inquiry() from public, anon, authenticated';
  execute 'grant execute on function public.invite_preview(text) to anon';   -- 로그인 전 초대 화면용
  -- v1.41: 비밀번호를 잊었을 때 (로그인 전) — 횟수 제한은 함수 안에서
  execute 'revoke execute on function public.new_recovery_code(uuid) from public, anon, authenticated';   -- 내부용
  execute 'grant execute on function public.reset_password_with_code(text, text, text) to anon, authenticated';
  execute 'grant execute on function public.request_password_help(text, text, text, text, jsonb, text) to anon, authenticated';
  execute 'grant execute on function public.pw_request_status(text) to anon, authenticated';                 -- v1.42
  execute 'grant execute on function public.reset_password_with_ticket(text, text) to anon, authenticated';  -- v1.42
  execute 'grant execute on function public.cancel_pw_request(text) to anon, authenticated';
  execute 'revoke execute on function public.pw_req_safe(bigint) from public, anon, authenticated';   -- 내부용
  execute 'revoke execute on function public.push_to_device(jsonb, text, text) from public, anon, authenticated';   -- 내부용
  execute 'revoke execute on function public.purge_old_messages(integer, boolean) from public, anon, authenticated';   -- v1.21 내부용
  execute 'grant execute on function public.app_info() to anon';   -- v1.21: 약관 페이지가 보관 기간을 보여 주게 (설정값만 있음)
end;
$$;

-- ---------------------------------------------------------------------
-- 8. 사진 저장소 (프로필 사진: 공개 / 채팅 사진: 방 참여자만 / 광고 이미지: 공개, 관리자만 올림)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-images', 'chat-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

-- v1.10: 채팅 파일 (방 참여자만, 한 파일 20MB까지)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-files', 'chat-files', false, 20971520, null)
on conflict (id) do nothing;

-- v1.16: 광고 이미지 (공개, 한 장 5MB까지)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ads', 'ads', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;
drop policy if exists "minitalk_ads_insert" on storage.objects;
create policy "minitalk_ads_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'ads' and public.is_admin());
drop policy if exists "minitalk_ads_select" on storage.objects;
create policy "minitalk_ads_select" on storage.objects for select to authenticated
  using (bucket_id = 'ads' and public.is_admin());
drop policy if exists "minitalk_ads_delete" on storage.objects;
create policy "minitalk_ads_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'ads' and public.is_admin());

-- v1.23: 관리자가 올리는 추가 이모티콘 그림 (공개, 한 장 1MB까지)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stickers', 'stickers', true, 1048576, array['image/png', 'image/webp', 'image/gif', 'image/jpeg'])
on conflict (id) do nothing;
drop policy if exists "minitalk_stickers_insert" on storage.objects;
create policy "minitalk_stickers_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'stickers' and public.is_admin());
drop policy if exists "minitalk_stickers_select" on storage.objects;
create policy "minitalk_stickers_select" on storage.objects for select to authenticated
  using (bucket_id = 'stickers' and public.is_admin());
drop policy if exists "minitalk_stickers_delete" on storage.objects;
create policy "minitalk_stickers_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'stickers' and public.is_admin());

drop policy if exists "minitalk_avatar_insert" on storage.objects;
create policy "minitalk_avatar_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "minitalk_avatar_delete" on storage.objects;
create policy "minitalk_avatar_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and ((storage.foldername(name))[1] = auth.uid()::text
                                    or public.admin_can_purge(name)));   -- v1.17: 관리자의 탈퇴 처리

-- v1.17: 지우려면 '보기' 권한도 필요 → 내 폴더(와 관리자의 탈퇴 처리)만 (사진 자체는 공개 주소로 보임)
drop policy if exists "minitalk_avatar_select" on storage.objects;
create policy "minitalk_avatar_select" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and ((storage.foldername(name))[1] = auth.uid()::text
                                    or public.admin_can_purge(name)));

drop policy if exists "minitalk_chat_insert" on storage.objects;
create policy "minitalk_chat_insert" on storage.objects for insert to authenticated
  with check (bucket_id in ('chat-images', 'chat-files') and public.is_room_member_text((storage.foldername(name))[1])
              and public.can_post_text((storage.foldername(name))[1])
              and split_part(name, '/', 2) like (select auth.uid())::text || '-%');

-- v1.8: 내가 올린 채팅 사진·파일은 삭제 가능 (파일 이름이 내 회원ID로 시작)
drop policy if exists "minitalk_chat_delete" on storage.objects;
create policy "minitalk_chat_delete" on storage.objects for delete to authenticated
  using (bucket_id in ('chat-images', 'chat-files') and (
    split_part(name, '/', 2) like (select auth.uid())::text || '-%'
    or public.can_cleanup_folder(split_part(name, '/', 1))     -- v1.12: 마지막으로 나간 사람의 정리
    or public.is_orphan_folder(split_part(name, '/', 1))       -- v1.12: 관리자의 남은 파일 정리
    or public.admin_can_view_reported(name)                    -- v1.17: 관리자의 신고된 사진·파일 삭제
    or public.admin_can_purge(name)                            -- v1.17: 관리자의 탈퇴 처리
    or (public.chat_object_expired(created_at)                 -- v1.19: 보관 기간이 지난 파일은 볼 수 있던 참여자·관리자가 정리
        and not public.media_under_report(name)                --        (처리 전 신고 증거는 남김)
        and (public.can_read_chat_object(name) or public.admin_can_purge_media(bucket_id, name)))));

drop policy if exists "minitalk_chat_select" on storage.objects;
create policy "minitalk_chat_select" on storage.objects for select to authenticated
  using (bucket_id in ('chat-images', 'chat-files') and (
    public.can_read_chat_object(name)                          -- v1.12: 내가 볼 수 있는 메시지의 파일만
    or public.can_cleanup_folder(split_part(name, '/', 1))
    or public.is_orphan_folder(split_part(name, '/', 1))
    or public.admin_can_view_reported(name)                    -- v1.17: 관리자가 신고된 사진 확인
    or public.admin_can_purge(name)                            -- v1.17: 관리자의 탈퇴 처리 (지우려면 보기 권한 필요)
    or split_part(name, '/', 2) like (select auth.uid())::text || '-%'     -- v1.17: 내가 올린 파일 (나간 방이어도 탈퇴 때 지울 수 있게)
    or public.admin_can_purge_media(bucket_id, name)));   -- v1.19: 관리자가 방금 정리 목록에 올린 기간 지난 파일만 (지우려면 보기 권한 필요)

-- ---------------------------------------------------------------------
-- 9. 실시간(Realtime) 전달 — v1.6: Broadcast 방식
--    새 메시지를 그 방 참여자 각자의 비공개 채널(user:<회원ID>)로만 보냄.
--    (예전 방식은 메시지 1건마다 접속자 전원의 권한을 하나씩 확인해서, 접속자가 많으면 느려졌음)
-- ---------------------------------------------------------------------
create or replace function public.rt_on_message()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_payload jsonb;
begin
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is null then return new; end if;
  -- 회원이 아주 많은 공지방은 실시간으로 한꺼번에 보내지 않음 (알림 + 앱 화면 갱신으로 전달)
  if public.is_notice_room(new.room_id)
     and (select count(*) from (select 1 from room_members where room_id = new.room_id limit 101) x) > 100 then
    return new;
  end if;
  v_payload := jsonb_build_object('id', new.id, 'room_id', new.room_id, 'sender_id', new.sender_id,
                                  'kind', new.kind, 'content', new.content, 'created_at', new.created_at,
                                  'reply_to', new.reply_to);
  -- v1.19: 보낸 사람에게는 다시 보내지 않음 (보낸 화면에 이미 있음 → 실시간 전달량 절반). 시스템 안내는 모두에게
  perform realtime.send(v_payload, 'message', 'user:' || m.user_id::text, true)
     from room_members m
    where m.room_id = new.room_id
      and (new.kind = 'system' or new.sender_id is null or m.user_id <> new.sender_id);
  return new;
exception when others then
  raise warning 'rt_on_message 실패: %', sqlerrm;   -- 실시간 전달 문제로 메시지 저장이 막히면 안 됨
  return new;
end;
$$;

drop trigger if exists messages_broadcast on public.messages;
create trigger messages_broadcast
  after insert on public.messages
  for each row execute function public.rt_on_message();

-- 읽음 표시: 20명 이하 방만 실시간으로 (다른 참여자의 개인 채널 user:<회원ID> 로)
--   21명 이상 방은 앱이 5초마다 확인 (실시간 전송량이 인원 수의 제곱으로 늘어나는 것을 막음)
create or replace function public.rt_on_read()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is null then return new; end if;
  if public.is_notice_room(new.room_id) then return new; end if;
  if (select count(*) from (select 1 from room_members where room_id = new.room_id limit 21) x) > 20 then
    return new;
  end if;
  -- v1.19: 읽은 사람을 뺀 참여자의 개인 채널로만 보냄 (방 채널로 한 번 더 보내던 것과 읽은 본인에게 보내던 것을 없앰
  --        → 1:1 방에서 읽음 1번에 7건 → 2건). '1' 은 여전히 바로 사라짐
  perform realtime.send(
    jsonb_build_object('room_id', new.room_id, 'user_id', new.user_id, 'last_read_id', new.last_read_id),
    'read', 'user:' || m.user_id::text, true)
     from room_members m where m.room_id = new.room_id and m.user_id <> new.user_id;
  return new;
exception when others then
  raise warning 'rt_on_read 실패: %', sqlerrm;
  return new;
end;
$$;

drop trigger if exists room_members_read on public.room_members;
create trigger room_members_read
  after update of last_read_id on public.room_members
  for each row when (new.last_read_id > old.last_read_id)
  execute function public.rt_on_read();

-- 비공개 채널 권한: 내 채널(user:<내ID>)과 내가 속한 방 채널(room:<방ID>)만 받을 수 있음.
--   앱에서 이 채널로 직접 보내는 것은 허용하지 않음 (서버만 보냄)
do $do$
begin
  if to_regclass('realtime.messages') is null then return; end if;
  execute 'drop policy if exists "minitalk_receive" on realtime.messages';
  execute $p$
    create policy "minitalk_receive" on realtime.messages for select to authenticated
    using (
      realtime.messages.extension = 'broadcast'
      and (
        (select realtime.topic()) = 'user:' || (select auth.uid())::text
        or ((select realtime.topic()) like 'room:%'
            and public.is_room_member_text(substr((select realtime.topic()), 6)))
      )
    )$p$;
exception when others then
  raise notice '실시간 채널 권한을 만들지 못했어요(예전 방식으로 동작): %', sqlerrm;
end
$do$;

-- v1.22: 예전 방식(Postgres Changes)은 더 이상 쓰지 않음 → 등록 해제 (서버가 메시지마다 하던 추가 작업·정보 노출 줄이기)
do $$
begin
  begin
    alter publication supabase_realtime drop table public.messages;
  exception when others then null;
  end;
  begin
    alter publication supabase_realtime drop table public.room_members;
  exception when others then null;
  end;
end;
$$;

-- v1.23: 메시지 도배 막기 — 10초에 15개까지 (사진 10장 묶음 보내기는 괜찮음)
create index if not exists messages_sender_time_idx on public.messages(sender_id, created_at);
create or replace function public.message_rate_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.sender_id is not null and new.kind <> 'system'
     and (select count(*) from (select 1 from messages where sender_id = new.sender_id
                                   and created_at > now() - interval '10 seconds' limit 15) x) >= 15 then
    raise exception '메시지를 너무 빨리 보내고 있어요. 잠시 후 다시 보내 주세요';
  end if;
  return new;
end;
$$;
drop trigger if exists messages_rate_guard on public.messages;
create trigger messages_rate_guard before insert on public.messages
  for each row execute function public.message_rate_guard();
revoke execute on function public.message_rate_guard() from public, anon, authenticated;

-- v1.22: 단체방은 300명까지 (메시지 하나마다 참여자 수만큼 실시간 전달이 생겨서 너무 큰 방은 서버에 부담. 공지 방은 제외)
create or replace function public.room_member_cap()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_notice_room(new.room_id)
     and (select count(*) from (select 1 from room_members where room_id = new.room_id limit 301) x) > 300 then
    raise exception '단체방은 300명까지 들어올 수 있어요';
  end if;
  return null;
end;
$$;
drop trigger if exists room_members_cap on public.room_members;
create trigger room_members_cap after insert on public.room_members   -- 한 번에 여러 명을 넣어도 전부 센 뒤 확인
  for each row execute function public.room_member_cap();
revoke execute on function public.room_member_cap() from public, anon, authenticated;

-- v1.22: 프로필 사진 주소는 우리 저장소의 '내 폴더' 사진만 (남의 서버 주소를 넣어 보는 사람의 접속 기록을 모으는 것 막기)
create or replace function public.check_avatar_url()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.avatar_url is not null and new.avatar_url is distinct from old.avatar_url
     and new.avatar_url !~ ('^https://[A-Za-z0-9.-]+(:[0-9]+)?/storage/v1/object/public/avatars/' || new.id::text || '/[A-Za-z0-9._-]+$') then
    raise exception '프로필 사진 주소가 올바르지 않아요';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_avatar_guard on public.profiles;
create trigger profiles_avatar_guard before update of avatar_url on public.profiles
  for each row execute function public.check_avatar_url();

-- v1.22: 알림 구독 주소는 실제 알림 서버(구글·애플·모질라·마이크로소프트)만 받음
--   (알림을 설정해 둔 경우에만 — push-setup.sql 을 다시 실행하지 않아도 이 파일로 적용)
do $do$
begin
  if to_regclass('public.push_subscriptions') is not null then
    -- v1.39: 기기마다 알림 표시 — preview: 'full'(이름 + 메시지) · 'name'(이름만) · 'none'(표시 안 함), popup: 끼리톡 앱의 알림 팝업
    execute $a$alter table public.push_subscriptions add column if not exists preview text not null default 'full' check (preview in ('full', 'name', 'none'))$a$;
    execute 'alter table public.push_subscriptions add column if not exists popup boolean not null default true';
    execute 'alter table public.push_subscriptions add column if not exists prefs_at bigint not null default 0';   -- 표시 설정을 고른 때(휴대폰 시각, ms) — 늦게 도착한 예전 값이 새 값을 덮지 않게
    execute $f$
create or replace function public.save_push_subscription(
  p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  if not public.is_active() then raise exception '사용할 수 없는 계정이에요'; end if;
  if p_endpoint !~ '^https://(fcm\.googleapis\.com|android\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)/' then
    raise exception '잘못된 알림 주소예요';
  end if;
  if (select count(*) from push_subscriptions where user_id = auth.uid() and endpoint <> p_endpoint) >= 10 then
    delete from push_subscriptions where endpoint in (
      select endpoint from push_subscriptions where user_id = auth.uid() and endpoint <> p_endpoint order by created_at limit 1);
  end if;
  insert into push_subscriptions (endpoint, user_id, p256dh, auth, user_agent)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth, left(p_user_agent, 200))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, created_at = now();
end;
$$;
$f$;
    execute 'revoke execute on function public.save_push_subscription(text, text, text, text) from public, anon';
    execute 'grant execute on function public.save_push_subscription(text, text, text, text) to authenticated';
    -- v1.26: 끼리톡 앱 2.0 의 기기 등록 (구글 알림 서비스 토큰 → endpoint 'fcm:<토큰>', 보내는 곳은 send-push 함수)
    -- v1.27: 알림 소리(p_sound) 추가 — 예전 2칸짜리 함수는 지우고 새로 (같은 이름이 두 개면 헷갈림)
    execute 'drop function if exists public.save_app_push_token(text, text)';
    execute $f$
create or replace function public.save_app_push_token(p_token text, p_user_agent text default null, p_sound text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_ep text;
  v_snd text := case when p_sound ~ '^[a-z0-9]{1,20}$' then p_sound else '-' end;   -- v1.27: 이 휴대폰의 알림 소리 (앱 기기는 p256dh 칸에 저장, '-' = 기본)
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  if not public.is_active() then raise exception '사용할 수 없는 계정이에요'; end if;
  if p_token is null or char_length(p_token) not between 20 and 4096 or p_token !~ '^[A-Za-z0-9_:-]+$' then raise exception '잘못된 알림 등록 정보예요'; end if;
  v_ep := 'fcm:' || p_token;
  -- 예전 플레이 스토어 앱(웹 방식)에서 켠 알림은 새 앱이 대신 받으므로 정리 (같은 알림이 두 번 오지 않게)
  delete from push_subscriptions where user_id = auth.uid() and endpoint <> v_ep and user_agent like 'KkiriEnv/store %';
  if (select count(*) from push_subscriptions where user_id = auth.uid() and endpoint <> v_ep) >= 10 then
    delete from push_subscriptions where endpoint in (
      select endpoint from push_subscriptions where user_id = auth.uid() and endpoint <> v_ep order by created_at limit 1);
  end if;
  insert into push_subscriptions (endpoint, user_id, p256dh, auth, user_agent)
  values (v_ep, auth.uid(), v_snd, '-', left(p_user_agent, 200))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, created_at = now();
end;
$$;
$f$;
    execute 'revoke execute on function public.save_app_push_token(text, text, text) from public, anon';
    execute 'grant execute on function public.save_app_push_token(text, text, text) to authenticated';
  end if;
end
$do$;

-- v1.39: 이 기기의 알림 표시 (알림 내용·팝업) — 다른 사람 기기는 못 바꿈. 알림 설정 전이면 false
--   p_at: 휴대폰에서 고른 때 — 저장된 것보다 예전 값이면 무시 (느린 인터넷에서 순서가 뒤바뀌어도 마지막에 고른 값이 남게)
drop function if exists public.set_push_prefs(text, text, boolean);
create or replace function public.set_push_prefs(p_endpoint text, p_preview text, p_popup boolean default true, p_at bigint default null)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  if p_preview is null or p_preview not in ('full', 'name', 'none') then raise exception '잘못된 알림 표시 설정이에요'; end if;
  if to_regclass('public.push_subscriptions') is null then return false; end if;
  update push_subscriptions set preview = p_preview, popup = coalesce(p_popup, true), prefs_at = coalesce(p_at, prefs_at)
   where endpoint = p_endpoint and user_id = auth.uid() and (p_at is null or p_at >= prefs_at);
  return found;
end;
$$;
revoke execute on function public.set_push_prefs(text, text, boolean, bigint) from public, anon;
grant execute on function public.set_push_prefs(text, text, boolean, bigint) to authenticated;

-- v1.39: 기기 등록 + 표시 설정을 한 번에 (새 기기 정보가 '이름 + 메시지'로 잠깐이라도 생기지 않게 — 같은 처리 안에서 저장)
create or replace function public.save_push_device(
  p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null,
  p_preview text default 'full', p_popup boolean default true, p_at bigint default 0)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.save_push_subscription(p_endpoint, p_p256dh, p_auth, p_user_agent);
  perform public.set_push_prefs(p_endpoint, case when p_preview in ('full', 'name', 'none') then p_preview else 'full' end, p_popup, coalesce(p_at, 0));
end;
$$;
create or replace function public.save_app_device(
  p_token text, p_user_agent text default null, p_sound text default null,
  p_preview text default 'full', p_popup boolean default true, p_at bigint default 0)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.save_app_push_token(p_token, p_user_agent, p_sound);
  perform public.set_push_prefs('fcm:' || p_token, case when p_preview in ('full', 'name', 'none') then p_preview else 'full' end, p_popup, coalesce(p_at, 0));
end;
$$;
revoke execute on function public.save_push_device(text, text, text, text, text, boolean, bigint) from public, anon;
revoke execute on function public.save_app_device(text, text, text, text, boolean, bigint) from public, anon;
grant execute on function public.save_push_device(text, text, text, text, text, boolean, bigint) to authenticated;
grant execute on function public.save_app_device(text, text, text, text, boolean, bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 10. [관리자 지정] 'YOUR_ADMIN_ID' 를 내 아이디(앱에서 가입한 아이디)로 바꾸세요.
--     먼저 앱에서 회원가입을 한 다음 실행해야 합니다. 여러 명이면 이 줄을 복사해 추가.
-- ---------------------------------------------------------------------
--     (v1.22: 'YOUR_ADMIN_ID' 그대로면 아무 일도 하지 않음 — 누군가 그 이름으로 가입해 관리자가 되는 것 막기)
update public.profiles set is_admin = true, status = 'active'
 where username = nullif(lower('YOUR_ADMIN_ID'), 'your_admin_id');

-- 끝. "Success. No rows returned" 가 나오면 정상입니다.
