// 끼리톡 — 서버(Supabase) 통신 모듈
import { createClient } from './vendor/supabase.js';   // v1.28: supabase-js 2.117.3 을 앱에 포함 (외부 CDN 없이 — 개인정보·속도·오프라인)
import { CONFIG } from './config.js';

const PAGE = 50;

function isConfigured() {
  return /^https:\/\/.+/.test(CONFIG.SUPABASE_URL) && !CONFIG.SUPABASE_ANON_KEY.startsWith('YOUR_');
}

// Supabase 오류를 사용자용 한국어 문구로 변환
function friendly(error) {
  const msg = (error && (error.message || error.error_description)) || String(error);
  const map = [
    [/Invalid login credentials/i, '아이디 또는 비밀번호가 맞지 않아요'],
    [/captcha/i, '로봇이 아닌지 확인하지 못했어요. 잠시 후 다시 시도해 주세요'],   // v1.28
    [/너무 빨리 보내고/, '메시지를 너무 빨리 보내고 있어요. 잠시 후 다시 보내 주세요'],
    [/banned/i, '이용이 정지된 계정이에요. 관리자에게 문의해 주세요'],
    [/Could not find the function public\.(admin_|touch_last_seen|get_my_phone|set_my_phone|set_phone_findable|claim_phone|edit_message|my_suspension|match_contacts|my_suggestions|dismiss_suggestion|my_friend_requests|dismiss_request|kick_from_room|delete_message|react_message|admin_orphan_media|admin_connect_friends|admin_user_friends|admin_remove_friends|my_invite_code|reset_invite_code|invite_preview|accept_invite|set_room_muted|admin_save_ad|admin_delete_ad|admin_move_ad|block_user|unblock_user|my_blocks|report_content|agree_terms|my_media_files|delete_my_account|refresh_my_status|create_inquiry|my_inquiries|inquiry_thread|reply_inquiry|close_inquiry|app_info|expired_media|admin_expired_media|admin_usage|admin_set_usage_settings|admin_purge_messages|admin_add_sticker|admin_set_sticker|admin_delete_sticker|admin_move_sticker|admin_log_action|send_test_push|test_push_result|admin_push_info|save_app_push_token|set_push_prefs|save_push_device|save_app_device|admin_edit_notice|admin_delete_notice|create_recovery_code|my_security|clear_temp_password|reset_password_with_code|request_password_help|admin_pw_requests|admin_resolve_pw_request|pw_request_status|reset_password_with_ticket|note_device|cancel_pw_request|rename_room|note_login|my_login_alerts|ack_login_alerts|logout_other_devices)/i, '데이터베이스 업데이트가 필요해요 (schema.sql 다시 실행)'],
    [/messages_kind_check|messages_sticker_check|messages_file_check|Bucket not found|'reply_to' column|relation "public\.ads"|table 'public\.ads'|public\.ads|custom_stickers/i, '데이터베이스 업데이트가 필요해요 (schema.sql 다시 실행)'],
    [/already registered|already exists/i, '이미 사용 중인 아이디예요'],
    [/Database error saving new user/i, '가입할 수 없는 아이디예요. 영문 소문자·숫자·밑줄(_) 3~20자로 입력해 주세요'],
    [/Password should be at least/i, '비밀번호는 6자 이상이어야 해요'],
    [/weak/i, '비밀번호가 너무 쉬워요. 다른 비밀번호를 써 주세요'],
    [/rate limit|too many/i, '요청이 너무 많아요. 잠시 후 다시 시도해 주세요'],
    [/Email not confirmed/i, '관리자 설정이 필요해요: Supabase에서 "Confirm email"을 꺼 주세요'],
    [/Signups not allowed|signup is disabled/i, '지금은 신규 가입이 막혀 있어요. 관리자에게 문의해 주세요'],
    [/Failed to fetch|NetworkError|Load failed/i, '인터넷 연결을 확인해 주세요'],
    [/JWT expired/i, '로그인이 만료됐어요. 다시 로그인해 주세요'],
    [/Payload too large|exceeded the maximum allowed size/i, '파일이 너무 커요 (사진 5MB, 파일 20MB까지)'],
    [/row-level security/i, '권한이 없어요'],
    [/(save|delete)_push_subscription/i, '알림 서버 설정(push-setup.sql)이 아직 안 되어 있어요. 관리자에게 문의해 주세요'],
  ];
  for (const [re, ko] of map) if (re.test(msg)) return new Error(ko);
  return new Error(msg);
}
const must = ({ data, error }) => { if (error) throw friendly(error); return data; };

export function createApi() {
  if (!isConfigured()) return { configured: false };

  const sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
  const toEmail = (u) => `${u.trim().toLowerCase()}@${CONFIG.LOGIN_DOMAIN}`;
  let uid = null;
  let rtMode = 'broadcast';

  const api = {
    configured: true,

    // ---------- 로그인 ----------
    // v1.42: 서버에 묻지 않고, 이 기기에 저장된 로그인 정보에서 누구인지만 (켤 때 지난 화면을 바로 보여 주려고 — 데이터는 여전히 서버 확인 뒤)
    peekUid() {
      try {
        const key = `sb-${new URL(CONFIG.SUPABASE_URL).hostname.split('.')[0]}-auth-token`;
        const j = JSON.parse(localStorage.getItem(key) || 'null');
        let id = j && ((j.user && j.user.id) || (j.currentSession && j.currentSession.user && j.currentSession.user.id));
        if (!id && j && j.refresh_token) { const u = JSON.parse(localStorage.getItem(key + '-user') || 'null'); id = u && ((u.user && u.user.id) || u.id); }
        return typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id) && j && j.refresh_token ? id : null;
      } catch { return null; }
    },
    async getSession() {
      const { data } = await sb.auth.getSession();
      uid = data.session?.user?.id || null;
      return uid;
    },
    onAuthChange(cb) {
      sb.auth.onAuthStateChange((_evt, session) => {
        const next = session?.user?.id || null;
        if (next !== uid) { uid = next; cb(uid); }
      });
    },
    async signUp({ username, password, displayName, captchaToken }) {
      const data = must(await sb.auth.signUp({
        email: toEmail(username),
        password,
        options: { data: { username: username.trim().toLowerCase(), display_name: displayName.trim(), agree_terms: 'yes' }, ...(captchaToken ? { captchaToken } : {}) },   // v1.17: 약관 동의 · v1.28: 로봇 확인
      }));
      if (!data.session) {
        throw new Error('관리자 설정이 필요해요: Supabase > Authentication > Email 에서 "Confirm email"을 꺼 주세요');
      }
      uid = data.session.user.id;
      return uid;
    },
    async signIn({ username, password, captchaToken }) {
      const data = must(await sb.auth.signInWithPassword({ email: toEmail(username), password, ...(captchaToken ? { options: { captchaToken } } : {}) }));
      uid = data.session.user.id;
      return uid;
    },
    // v1.48: 이 기기만 로그아웃 (예전에는 모든 기기의 로그인이 함께 끊겼음 — PC에서 로그아웃하면 휴대폰도 풀림)
    async signOut() { await sb.auth.signOut({ scope: 'local' }); uid = null; },
    // v1.41: 비밀번호를 잊었을 때 (로그인 전에도 됨)
    async resetWithCode(username, code, password) {
      const r = must(await sb.rpc('reset_password_with_code', { p_username: username, p_code: code, p_password: password }));
      if (!r || !r.ok) throw new Error((r && r.error) || '비밀번호를 바꾸지 못했어요');
      return r.code;   // 새 복구 코드
    },
    // v1.42: extra = { dev: 이 기기 표시, device: 알림 주소, kind } → 돌려받은 표(ticket)는 이 기기에만 보관
    async requestPasswordHelp(username, phone, note, extra = {}) {
      const r = must(await sb.rpc('request_password_help', { p_username: username, p_phone: phone, p_note: note || '',
        p_dev: extra.dev || null, p_device: extra.device || null, p_kind: extra.kind || null }));
      if (!r || !r.ok) throw new Error((r && r.error) || '요청을 보내지 못했어요');
      return r.ticket ? { ticket: r.ticket, code: r.code || '' } : null;
    },
    async cancelPwRequest(ticket) { must(await sb.rpc('cancel_pw_request', { p_ticket: ticket })); },
    async pwRequestStatus(ticket) { const r = must(await sb.rpc('pw_request_status', { p_ticket: ticket })); return (r && r.status) || 'unknown'; },
    async resetWithTicket(ticket, password) {
      const r = must(await sb.rpc('reset_password_with_ticket', { p_ticket: ticket, p_password: password }));
      if (!r || !r.ok) throw new Error((r && r.error) || '비밀번호를 바꾸지 못했어요');
      return r;   // { code, username }
    },
    async noteDevice(dev) { must(await sb.rpc('note_device', { p_dev: dev })); },
    // v1.48: PC 로그인 알림 (v1.49: 로그인할 때마다 · 잠금 풀기도 선택)
    async noteLogin(dev, label, kind, skip) { return must(await sb.rpc('note_login', { p_dev: dev, p_label: label || '', p_kind: kind || '', p_skip: skip || null })); },
    async myLoginAlerts(dev) { return must(await sb.rpc('my_login_alerts', { p_dev: dev })) || []; },
    async ackLoginAlerts() { must(await sb.rpc('ack_login_alerts')); },
    async logoutOtherDevices(dev, keepEndpoint) {
      const r = must(await sb.rpc('logout_other_devices', { p_dev: dev, p_keep_endpoint: keepEndpoint || '' }));
      try { await sb.auth.signOut({ scope: 'others' }); } catch (e) { console.warn('signOut others', e); }   // 다른 기기의 로그인 정보도 무효로
      return r;
    },
    async createRecoveryCode(password) {   // 지금 비밀번호를 확인한 뒤 만들어 줌
      const r = must(await sb.rpc('create_recovery_code', { p_password: password }));
      if (!r || !r.ok) throw new Error((r && r.error) || '복구 코드를 만들지 못했어요');
      return r.code;
    },
    async mySecurity() { return must(await sb.rpc('my_security')); },
    async clearTempPassword() { must(await sb.rpc('clear_temp_password')); },
    // v1.46: 자동 잠금 풀기 — 지금 로그인한 계정의 비밀번호가 맞는지 (맞으면 true, 틀리면 false)
    async verifyPassword(password, captchaToken) {
      const { data } = await sb.auth.getSession();
      const email = data && data.session && data.session.user && data.session.user.email;
      if (!email) throw new Error('로그인 정보를 찾지 못했어요. 로그아웃한 뒤 다시 로그인해 주세요');
      const r = await sb.auth.signInWithPassword({ email, password, ...(captchaToken ? { options: { captchaToken } } : {}) });
      if (!r.error) return true;
      if (/Invalid login credentials/i.test(r.error.message || '')) return false;
      throw friendly(r.error);
    },
    async changePassword(current, password, captchaToken) {
      const { data } = await sb.auth.getUser();
      const email = data && data.user && data.user.email;
      const check = await sb.auth.signInWithPassword({ email, password: current, ...(captchaToken ? { options: { captchaToken } } : {}) });
      if (check.error) throw (/captcha/i.test(check.error.message || '') ? friendly(check.error) : new Error('현재 비밀번호가 맞지 않아요'));
      must(await sb.auth.updateUser({ password }));
    },

    // ---------- 프로필 ----------
    async getMyProfile() {
      return must(await sb.from('profiles').select('*').eq('id', uid).single());
    },
    async updateProfile(patch) {
      return must(await sb.from('profiles').update(patch).eq('id', uid).select().single());
    },
    // v1.17: 지금 쓰는 사진을 빼고 예전 프로필 사진 파일을 지움 (keepUrl 이 없으면 모두)
    async cleanupAvatars(keepUrl) {
      try {
        const files = must(await sb.rpc('my_media_files')) || [];
        const old = files.filter((f) => f.bucket === 'avatars' && !(keepUrl && String(keepUrl).includes('/' + f.name))).map((f) => f.name);
        if (old.length) await sb.storage.from('avatars').remove(old);
      } catch (e) { console.warn('avatar cleanup', e); }
    },
    async uploadAvatar(blob) {
      const path = `${uid}/${Date.now()}.jpg`;
      must(await sb.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }));
      return sb.storage.from('avatars').getPublicUrl(path).data.publicUrl;
    },

    // ---------- 친구 ----------
    async findUser(query) {   // 아이디 또는 휴대폰 번호
      const rows = must(await sb.rpc('find_user', { p_username: query }));
      return rows[0] || null;
    },
    async mySuspension() { try { return must(await sb.rpc('my_suspension'))[0] || null; } catch { return null; } },   // v1.28: 정지 사유
    async getMyPhone() { return must(await sb.rpc('get_my_phone'))[0] || null; },
    async setMyPhone(phone, findable = true) {
      const r = must(await sb.rpc('set_my_phone', { p_phone: phone || '', p_findable: findable }));
      if (r === '!dup') throw new Error('이미 다른 계정에 등록된 번호예요. 내 번호가 맞다면 확인을 요청해 주세요');   // v1.22: 서버가 오류 대신 표시를 돌려줌
      return r;
    },
    async claimPhone(phone) {   // v1.22: '내 번호예요' 확인 요청 (서버가 결과 코드를 돌려줌)
      const r = must(await sb.rpc('claim_phone', { p_phone: phone }));
      const msg = { none: '이 번호는 다른 계정에 등록돼 있지 않아요. 바로 등록해 보세요', self: '이미 내 계정에 등록된 번호예요',
        already: '이미 확인을 요청했어요. 관리자가 확인하면 1:1 문의로 알려 드려요', limit: '오늘은 더 요청할 수 없어요. 내일 다시 시도해 주세요' }[r];
      if (r && r !== 'sent') throw new Error(msg || '요청하지 못했어요');
    },
    async setPhoneFindable(on) { must(await sb.rpc('set_phone_findable', { p_on: on })); },
    async matchContacts(phones, names) { return must(await sb.rpc('match_contacts', { p_phones: phones, p_names: names })); },
    // v1.9: 번호마다 결과를 받음. 데이터베이스가 아직 예전 버전이면 예전 방식(찾은 수만)으로
    async matchContactsDetail(phones, names) {
      const { data, error } = await sb.rpc('match_contacts_detail', { p_phones: phones, p_names: names });
      if (!error) return { rows: data || [] };
      if (error.code === 'PGRST202' || /Could not find the function public\.match_contacts_detail/i.test(error.message || '')) {
        return { count: must(await sb.rpc('match_contacts', { p_phones: phones, p_names: names })) || 0 };
      }
      throw friendly(error);
    },
    async listSuggestions() { return must(await sb.rpc('my_suggestions')); },
    async dismissSuggestion(id) { must(await sb.rpc('dismiss_suggestion', { p_user: id })); },
    // v1.14: 친구 초대 링크
    async myInviteCode() { return must(await sb.rpc('my_invite_code')); },
    async resetInviteCode() { return must(await sb.rpc('reset_invite_code')); },
    async invitePreview(code) { return (must(await sb.rpc('invite_preview', { p_code: code })) || [])[0] || null; },
    async acceptInvite(code) { return (must(await sb.rpc('accept_invite', { p_code: code })) || [])[0] || null; },
    async listRequests() { return must(await sb.rpc('my_friend_requests')); },
    async dismissRequest(id) { must(await sb.rpc('dismiss_request', { p_user: id })); },
    async listFriends() { return must(await sb.rpc('my_friends')); },
    async addFriend(id) {
      const { error } = await sb.from('friends').insert({ friend_id: id });
      if (error && error.code !== '23505') throw friendly(error); // 23505 = 이미 친구
    },
    async removeFriend(id) {
      must(await sb.from('friends').delete().eq('user_id', uid).eq('friend_id', id));
    },

    // ---------- 채팅방 ----------
    async listRooms() { return must(await sb.rpc('my_rooms')); },
    async setRoomMuted(roomId, muted) { return must(await sb.rpc('set_room_muted', { p_room: roomId, p_muted: !!muted })); },   // v1.15
    async openDM(otherId) { return must(await sb.rpc('get_or_create_dm', { p_other: otherId })); },
    async createGroup(title, ids) { return must(await sb.rpc('create_group', { p_title: title, p_members: ids })); },
    async inviteToRoom(roomId, ids) { must(await sb.rpc('invite_to_room', { p_room: roomId, p_members: ids })); },
    // v1.12: 마지막으로 나가면 서버가 그 방의 사진·파일 목록을 돌려줌 → 저장 공간에서도 지움
    async leaveRoom(roomId) {
      const r = must(await sb.rpc('leave_room', { p_room: roomId })) || {};
      if (Array.isArray(r.files) && r.files.length) r.removed = await api.removeMedia(r.files.map((f) => ({ bucket: f.b, name: f.n })));
      return r;
    },
    async removeMedia(list) {
      let removed = 0;
      for (const b of ['chat-images', 'chat-files']) {
        const names = list.filter((x) => x.bucket === b).map((x) => x.name);
        for (let i = 0; i < names.length; i += 100) {
          try {
            const { data, error } = await sb.storage.from(b).remove(names.slice(i, i + 100));
            if (!error) removed += (data || []).length;
          } catch { /* 남은 파일은 관리자 화면에서 정리 */ }
        }
      }
      return removed;
    },
    // v1.19: 앱 설정 (사진·파일 보관 기간). 데이터베이스가 예전 버전이면 null
    async appInfo() {
      const { data, error } = await sb.rpc('app_info');
      if (error) return null;
      return data || null;
    },
    // v1.19: 내 방에서 보관 기간이 지난 사진·파일을 저장 공간에서 지움 (한 번에 최대 3묶음)
    async sweepExpiredMedia() {
      let removed = 0;
      for (let round = 0; round < 3; round++) {
        const { data, error } = await sb.rpc('expired_media', { p_limit: 200 });
        if (error || !data || !data.length) break;
        removed += await api.removeMedia(data);   // (이미 없는 파일은 빠져서 200개보다 적게 올 수 있어 끝까지 확인)
      }
      return removed;
    },
    async adminExpiredMedia(limit = 1000) { return must(await sb.rpc('admin_expired_media', { p_limit: limit })) || []; },
    async adminUsage() { return must(await sb.rpc('admin_usage')); },
    async adminSetUsageSettings({ keepDays = null, plan = null, msgKeepDays = null }) {
      const args = { p_keep_days: keepDays, p_plan: plan };
      if (msgKeepDays !== null) args.p_msg_keep_days = msgKeepDays;   // v1.21 (예전 데이터베이스와도 맞게 필요할 때만)
      must(await sb.rpc('admin_set_usage_settings', args));
    },
    async adminPurgeMessages() { return must(await sb.rpc('admin_purge_messages')) || 0; },   // v1.21
    async kickFromRoom(roomId, userId) { must(await sb.rpc('kick_from_room', { p_room: roomId, p_user: userId })); },
    // v1.47: 단체방 이름 바꾸기 (방장·관리자) — 빈칸이면 이름을 지움(참여자 이름으로 보임)
    async renameRoom(roomId, title) {
      const r = must(await sb.rpc('rename_room', { p_room: roomId, p_title: title || '' }));
      if (!r || !r.ok) throw new Error((r && r.error) || '채팅방 이름을 바꾸지 못했어요');
      return r;   // { title, changed }
    },
    async markRead(roomId) { must(await sb.rpc('mark_read', { p_room: roomId })); },
    async getRoom(roomId) {
      return must(await sb.from('rooms').select('id,is_group,is_notice,title,created_by,created_at').eq('id', roomId).maybeSingle());
    },
    async getReads(roomId) {   // v1.27: 읽음 위치만 (프로필 없이 — 데이터 절약)
      return must(await sb.from('room_members').select('user_id,last_read_id').eq('room_id', roomId));
    },
    async getMembers(roomId) {
      return must(await sb.from('room_members')
        .select('user_id,last_read_id,profiles(id,username,display_name,status_message,avatar_url)')
        .eq('room_id', roomId));
    },

    // ---------- 메시지 ----------
    // v1.40: live = 지운 메시지는 빼고 (공지방 — 지운 공지는 화면에 안 보이므로 한 번에 받는 50개를 보이는 공지로 채움)
    async getMessages(roomId, beforeId, live) {
      let q = sb.from('messages').select('*').eq('room_id', roomId).order('id', { ascending: false }).limit(PAGE);
      if (beforeId) q = q.lt('id', beforeId);
      if (live) q = q.neq('kind', 'deleted');
      return must(await q).reverse();
    },
    async getMessagesAfter(roomId, afterId, live) {
      let q = sb.from('messages').select('*').eq('room_id', roomId).gt('id', afterId || 0);
      if (live) q = q.neq('kind', 'deleted');
      return must(await q.order('id', { ascending: true }).limit(200));
    },
    // v1.29: 화면을 안 보던 사이 수정·삭제된 메시지 (보이는 범위 안에서만)
    async getChangedSince(roomId, fromId, since) {
      return must(await sb.from('messages').select('*').eq('room_id', roomId).gte('id', fromId || 0)
        .or(`edited_at.gt."${since}",deleted_at.gt."${since}"`).order('id', { ascending: true }).limit(100));
    },
    async sendText(roomId, text, replyTo) {
      const row = { room_id: roomId, kind: 'text', content: text };
      if (replyTo) row.reply_to = replyTo;   // v1.11: 답장
      return must(await sb.from('messages').insert(row).select().single());
    },
    // 답장의 원본처럼 화면에 없는 메시지 몇 개 불러오기
    async getMessagesByIds(roomId, ids) {
      if (!ids.length) return [];
      return must(await sb.from('messages').select('*').eq('room_id', roomId).in('id', ids));
    },
    // v1.11: 공감
    async getReactions(roomId, fromId) {
      let q = sb.from('message_reactions').select('message_id,user_id,emoji').eq('room_id', roomId);
      if (fromId) q = q.gte('message_id', fromId);
      const { data, error } = await q.limit(5000);
      if (error) { console.warn('reactions', error.message); return []; }   // 데이터베이스가 예전 버전이면 공감 없이
      return data || [];
    },
    async react(messageId, emoji) { return must(await sb.rpc('react_message', { p_id: messageId, p_emoji: emoji || null })); },
    // 내 메시지 삭제 (사진이면 파일도 지움)
    async editMessage(id, content) {   // v1.29: 내가 보낸 글 수정 → { content, edited_at }
      const rows = must(await sb.rpc('edit_message', { p_id: id, p_content: content }));
      return rows && rows[0];
    },
    async deleteMessage(m) {
      must(await sb.rpc('delete_message', { p_id: m.id }));
      if (m.kind === 'image' && m.content && m.content !== '-') {
        try { await sb.storage.from('chat-images').remove([m.content]); } catch { /* 파일 삭제 실패는 무시 */ }
      }
      if (m.kind === 'file') {
        try { const f = JSON.parse(m.content); if (f && f.path) await sb.storage.from('chat-files').remove([f.path]); } catch { /* 무시 */ }
      }
    },
    async sendSticker(roomId, id) {
      return must(await sb.from('messages').insert({ room_id: roomId, kind: 'sticker', content: id }).select().single());
    },
    async sendImage(roomId, blob, ext) {
      const path = `${roomId}/${uid}-${Date.now()}.${ext}`;
      must(await sb.storage.from('chat-images').upload(path, blob, { contentType: blob.type, cacheControl: '31536000' }));
      return must(await sb.from('messages').insert({ room_id: roomId, kind: 'image', content: path }).select().single());
    },
    // v1.10: 파일 보내기 (원래 이름은 메시지에, 저장소에는 영문 이름으로)
    async sendFile(roomId, file) {
      const ext = ((String(file.name || '').match(/\.([A-Za-z0-9]{1,8})$/) || [])[1] || '').toLowerCase();
      const path = `${roomId}/${uid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext ? '.' + ext : ''}`;
      must(await sb.storage.from('chat-files').upload(path, file, { contentType: file.type || 'application/octet-stream', cacheControl: '3600' }));
      const content = JSON.stringify({ path, name: String(file.name || '파일').slice(0, 200), size: file.size, type: String(file.type || '').slice(0, 100) });
      const { data, error } = await sb.from('messages').insert({ room_id: roomId, kind: 'file', content }).select().single();
      if (error) { sb.storage.from('chat-files').remove([path]).catch(() => {}); throw friendly(error); }
      return data;
    },
    // 내려받기 주소 (원래 파일 이름으로 저장되게)
    async fileUrl(path, name) {
      return must(await sb.storage.from('chat-files').createSignedUrl(path, 60 * 60 * 6, { download: name || true })).signedUrl;
    },
    async sendContact(roomId, c) {
      const content = JSON.stringify({ name: c.name, phones: c.phones });
      return must(await sb.from('messages').insert({ room_id: roomId, kind: 'contact', content }).select().single());
    },
    async imageUrls(paths) {
      if (!paths.length) return {};
      const rows = must(await sb.storage.from('chat-images').createSignedUrls(paths, 60 * 60 * 6));
      const out = {};
      for (const r of rows) if (r.path && r.signedUrl) out[r.path] = r.signedUrl;
      return out;
    },

    async touchLastSeen() { must(await sb.rpc('touch_last_seen')); },

    // ---------- v1.17: 차단 · 신고 · 약관 동의 · 회원 탈퇴 ----------
    async myBlocks() { return must(await sb.rpc('my_blocks')) || []; },
    async blockUser(id) { must(await sb.rpc('block_user', { p_user: id })); },
    async unblockUser(id) { must(await sb.rpc('unblock_user', { p_user: id })); },
    async report({ target = null, message = null, reason, detail = '' }) {
      must(await sb.rpc('report_content', { p_target: target, p_message: message, p_reason: reason, p_detail: detail }));
    },
    async agreeTerms() { must(await sb.rpc('agree_terms')); },
    // v1.18: 정지 기간이 끝났는지 확인 · 1:1 문의
    async refreshMyStatus() { return must(await sb.rpc('refresh_my_status')); },
    async createInquiry({ category, title, body }) { return must(await sb.rpc('create_inquiry', { p_category: category, p_title: title, p_body: body })); },
    async myInquiries() { return must(await sb.rpc('my_inquiries')) || []; },
    async inquiryThread(id) { return must(await sb.rpc('inquiry_thread', { p_id: id })); },
    async replyInquiry(id, body) { must(await sb.rpc('reply_inquiry', { p_id: id, p_body: body })); },
    async closeInquiry(id) { must(await sb.rpc('close_inquiry', { p_id: id })); },
    // 탈퇴: (wipe 면 내가 올린 사진·파일도) 저장 공간에서 지운 뒤 계정 삭제
    async deleteMyAccount(wipe) {
      try {
        const files = must(await sb.rpc('my_media_files')) || [];
        const pick = files.filter((f) => f.bucket === 'avatars' || wipe);
        const av = pick.filter((f) => f.bucket === 'avatars').map((f) => f.name);
        if (av.length) await sb.storage.from('avatars').remove(av);
        await api.removeMedia(pick.filter((f) => f.bucket !== 'avatars').map((f) => ({ bucket: f.bucket, name: f.name })));
      } catch (e) { console.warn('media cleanup', e); }   // 파일 정리에 실패해도 탈퇴는 진행 (남은 파일은 관리자 정리 대상)
      must(await sb.rpc('delete_my_account', { p_wipe: !!wipe }));
      try { await sb.auth.signOut({ scope: 'local' }); } catch { /* 이미 삭제된 계정 */ }
      uid = null;
    },

    // ---------- 관리자 ----------
    async adminConnectFriends(userId, ids) { return must(await sb.rpc('admin_connect_friends', { p_user: userId, p_others: ids })) || 0; },
    async adminUserFriends(userId) { return must(await sb.rpc('admin_user_friends', { p_user: userId })) || []; },
    async adminRemoveFriends(userId, ids) { return must(await sb.rpc('admin_remove_friends', { p_user: userId, p_others: ids })) || 0; },   // v1.20
    // v1.16: 광고
    async listAds() { return must(await sb.from('ads').select('id,title,link_url,image_path,active,sort,clicks').eq('active', true).order('sort').order('id', { ascending: false })); },
    async adminListAds() { return must(await sb.from('ads').select('id,title,link_url,image_path,active,sort,clicks').order('sort').order('id', { ascending: false })); },
    adImageUrl(path) { return sb.storage.from('ads').getPublicUrl(path).data.publicUrl; },
    async uploadAdImage(blob, ext) {
      const path = `${crypto.randomUUID()}.${ext}`;
      must(await sb.storage.from('ads').upload(path, blob, { contentType: blob.type || 'image/jpeg', cacheControl: '31536000' }));
      return path;
    },
    async removeAdImage(path) { try { await sb.storage.from('ads').remove([path]); } catch { /* 무시 */ } },
    async adminSaveAd(ad) { return must(await sb.rpc('admin_save_ad', { p_id: ad.id, p_title: ad.title || null, p_link: ad.link, p_image: ad.image, p_active: ad.active })); },
    async adminDeleteAd(id) { const path = must(await sb.rpc('admin_delete_ad', { p_id: id })); if (path) await api.removeAdImage(path); },
    async adminMoveAd(id, dir) { must(await sb.rpc('admin_move_ad', { p_id: id, p_dir: dir })); },
    // v1.28: 관리자가 올리는 추가 이모티콘
    async listCustomStickers() { return must(await sb.from('custom_stickers').select('id,title,image_path,active,sort').order('sort').order('id')) || []; },
    stickerUrl(path) { return sb.storage.from('stickers').getPublicUrl(path).data.publicUrl; },
    async uploadSticker(blob, ext) {
      const path = `${crypto.randomUUID()}.${ext}`;
      must(await sb.storage.from('stickers').upload(path, blob, { contentType: blob.type || 'image/png', cacheControl: '31536000' }));
      return path;
    },
    async adminAddSticker(path, title) { return must(await sb.rpc('admin_add_sticker', { p_path: path, p_title: title || null })); },
    async adminSetSticker(id, active, title) { must(await sb.rpc('admin_set_sticker', { p_id: id, p_active: active, p_title: title == null ? null : title })); },
    async adminDeleteSticker(id) { const path = must(await sb.rpc('admin_delete_sticker', { p_id: id })); if (path) { try { await sb.storage.from('stickers').remove([path]); } catch { /* 무시 */ } } },
    async adminMoveSticker(id, dir) { must(await sb.rpc('admin_move_sticker', { p_id: id, p_dir: dir })); },
    async adClick(id) { try { await sb.rpc('ad_click', { p_id: id }); } catch { /* 무시 */ } },
    // v1.17: 신고 · 금칙어
    async adminOpenReports() { return must(await sb.rpc('admin_open_reports')) || 0; },
    async adminListReports(status) { return must(await sb.rpc('admin_list_reports', { p_status: status || 'open' })) || []; },
    async adminResolveReport(id, action, days = null) {
      const args = { p_id: id, p_action: action };
      if (days != null) args.p_days = days;
      must(await sb.rpc('admin_resolve_report', args));
    },
    // v1.18: 관리자 개편
    async adminDashboard() { return must(await sb.rpc('admin_dashboard')); },
    async adminBadges() { return must(await sb.rpc('admin_badges')) || {}; },
    async adminMemberPage({ q = '', filter = 'all', sort = 'recent', limit = 50, offset = 0 } = {}) {
      return must(await sb.rpc('admin_member_page', { p_query: q, p_filter: filter, p_sort: sort, p_limit: limit, p_offset: offset })) || [];
    },
    async adminMemberDetail(id) { return must(await sb.rpc('admin_member_detail', { p_user: id })); },
    async adminSuspend(id, days, reason) { return must(await sb.rpc('admin_suspend', { p_user: id, p_days: days, p_reason: reason || '' })); },
    async adminSetNote(id, note) { must(await sb.rpc('admin_set_note', { p_user: id, p_note: note })); },
    async adminListInquiries(status, limit = 50, offset = 0) { return must(await sb.rpc('admin_list_inquiries', { p_status: status, p_limit: limit, p_offset: offset })) || []; },
    async adminGetWords() { return must(await sb.rpc('admin_get_banned_words')) || []; },
    async adminSetWords(words) { return must(await sb.rpc('admin_set_banned_words', { p_words: words })); },
    async adminOrphanMedia() { return must(await sb.rpc('admin_orphan_media')) || []; },
    async adminSettings() { return must(await sb.rpc('admin_get_settings'))[0]; },
    async adminSetApproval(on) { must(await sb.rpc('admin_set_settings', { p_require_approval: on })); },
    async adminListUsers(q) { return must(await sb.rpc('admin_list_users', { p_query: q || '' })); },
    async adminSetStatus(id, status) { must(await sb.rpc('admin_set_status', { p_user: id, p_status: status })); },
    async adminSetAdmin(id, on) { must(await sb.rpc('admin_set_admin', { p_user: id, p_on: on })); },
    async adminResetPassword(id) { return must(await sb.rpc('admin_reset_password', { p_user: id })); },
    async adminPwRequests() { return must(await sb.rpc('admin_pw_requests')) || []; },   // v1.41
    async adminResolvePwRequest(id, action, code) { return must(await sb.rpc('admin_resolve_pw_request', code ? { p_id: id, p_action: action, p_code: code } : { p_id: id, p_action: action })); },
    // v1.17: 강제 탈퇴 — 프로필 사진(와 wipe 면 보낸 사진·파일)을 저장 공간에서 지운 뒤 계정 삭제
    async adminDeleteUser(id, wipe = false) {
      try {
        const files = must(await sb.rpc('admin_user_media', { p_user: id })) || [];
        const pick = files.filter((f) => f.bucket === 'avatars' || wipe);
        const avs = pick.filter((f) => f.bucket === 'avatars').map((f) => f.name);
        if (avs.length) await sb.storage.from('avatars').remove(avs);
        await api.removeMedia(pick.filter((f) => f.bucket !== 'avatars').map((f) => ({ bucket: f.bucket, name: f.name })));
      } catch (e) { console.warn('media cleanup', e); }   // 데이터베이스가 예전 버전이거나 정리 실패 → 계정 삭제는 진행
      const { error } = await sb.rpc('admin_delete_user', { p_user: id, p_wipe: !!wipe });
      if (error && (error.code === 'PGRST202' || /admin_delete_user/.test(error.message || ''))) must(await sb.rpc('admin_delete_user', { p_user: id }));
      else if (error) throw friendly(error);
    },
    async adminClearPhone(id) { must(await sb.rpc('admin_clear_phone', { p_user: id })); },
    async adminBroadcast(text) { return must(await sb.rpc('admin_broadcast', { p_text: text })); },
    // v1.40: 공지 고치기·지우기 (관리자)
    async adminEditNotice(id, content) { const rows = must(await sb.rpc('admin_edit_notice', { p_id: id, p_content: content })); return rows && rows[0]; },
    async adminDeleteNotice(id) { must(await sb.rpc('admin_delete_notice', { p_id: id })); },

    // ---------- 푸시 알림 구독 ----------
    // v1.35: env='store' — 예전 플레이 스토어 앱(웹 방식)에서 켠 알림이라고 표시 → 새 앱(2.0)으로 업데이트하면 서버가 정리 (같은 알림 두 번 방지)
    async savePush(sub, env, disp) {
      const j = sub.toJSON();
      const base = { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_user_agent: (env === 'store' ? 'KkiriEnv/store ' : '') + navigator.userAgent };
      // v1.39: disp(알림 표시)를 주면 같은 처리 안에서 함께 저장 (데이터베이스 1.28)
      if (disp) { must(await sb.rpc('save_push_device', { ...base, p_preview: disp.preview, p_popup: disp.popup !== false, p_at: disp.at || 0 })); return; }
      must(await sb.rpc('save_push_subscription', base));
    },
    // v1.35: 끼리톡 앱 2.0 — 구글 알림 서비스(FCM) 토큰 저장 (서버에는 'fcm:<토큰>' 으로)
    async saveAppPush(token, sound, disp) {   // v1.38: 이 휴대폰의 알림 소리도 함께 (서버가 그 소리로 보냄)
      // v1.39: disp(알림 표시)를 주면 같은 처리 안에서 함께 저장 (데이터베이스 1.28)
      if (disp) { must(await sb.rpc('save_app_device', { p_token: token, p_user_agent: navigator.userAgent, p_sound: sound || null, p_preview: disp.preview, p_popup: disp.popup !== false, p_at: disp.at || 0 })); return; }
      must(await sb.rpc('save_app_push_token', { p_token: token, p_user_agent: navigator.userAgent, p_sound: sound || null }));
    },
    // v1.39: 이 기기의 알림 표시 (알림 내용 'full'|'name'|'none', 끼리톡 앱의 알림 팝업)
    async setPushPrefs(endpoint, preview, popup, at) {
      return must(await sb.rpc('set_push_prefs', { p_endpoint: endpoint, p_preview: preview, p_popup: popup !== false, p_at: at || 0 }));
    },
    async deletePush(endpoint) {
      must(await sb.rpc('delete_push_subscription', { p_endpoint: endpoint }));
    },
    // v1.33: 알림 테스트 (userId 를 주면 관리자가 그 회원에게) · 발송 결과 · 관리자용 기기 정보
    async sendTestPush(userId) { return must(await sb.rpc('send_test_push', userId ? { p_user: userId } : {})); },
    async testPushResult(id) { return must(await sb.rpc('test_push_result', { p_id: id })); },
    async adminPushInfo(id) { return must(await sb.rpc('admin_push_info', { p_user: id })); },

    // ---------- 실시간 ----------
    // 기본: 내 전용 비공개 채널(user:<내 ID>)로 내가 속한 방의 새 메시지만 받음 (Broadcast).
    //   → 접속자가 많아도 메시지 1건당 그 방 참여자에게만 전달돼 빠름.
    // 데이터베이스가 아직 v1.6 이 아니면(채널 권한 없음) 예전 방식(Postgres Changes)으로 자동 전환.
    subscribe({ onMessage, onMemberUpdate, onStatus, onFriend, onKicked, onDeleted, onReaction, onConnected, onReport, onInquiry, onInquiryAdmin, onUnfriended, onEdited, onRoomTitle, onForceLogout }) {
      let closed = false; let ch = null; let joined = false;
      const legacy = () => {
        rtMode = 'legacy';
        ch = sb.channel('minitalk-' + uid)
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (p) => onMessage(p.new))
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'room_members' }, (p) => onMemberUpdate(p.new))
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, (p) => { if (p.new && p.new.kind === 'deleted' && onDeleted) onDeleted({ id: p.new.id, room_id: p.new.room_id }); })
          .subscribe((status) => onStatus && onStatus(status));
      };
      (async () => {
        try { await sb.realtime.setAuth(); } catch { /* 토큰은 자동으로도 설정됨 */ }
        if (closed) return;
        rtMode = 'broadcast';
        ch = sb.channel('user:' + uid, { config: { private: true } })
          .on('broadcast', { event: 'message' }, ({ payload }) => payload && onMessage(payload))
          .on('broadcast', { event: 'read' }, ({ payload }) => payload && onMemberUpdate(payload))
          .on('broadcast', { event: 'friend' }, ({ payload }) => payload && onFriend && onFriend(payload))
          .on('broadcast', { event: 'kicked' }, ({ payload }) => payload && onKicked && onKicked(payload))
          .on('broadcast', { event: 'deleted' }, ({ payload }) => payload && onDeleted && onDeleted(payload))
          .on('broadcast', { event: 'reaction' }, ({ payload }) => payload && onReaction && onReaction(payload))
          .on('broadcast', { event: 'connected' }, ({ payload }) => payload && onConnected && onConnected(payload))
          .on('broadcast', { event: 'report' }, ({ payload }) => payload && onReport && onReport(payload))   // v1.17: 관리자에게 새 신고
          .on('broadcast', { event: 'inquiry' }, ({ payload }) => payload && onInquiry && onInquiry(payload))   // v1.18: 내 문의에 답변
          .on('broadcast', { event: 'inquiry_admin' }, ({ payload }) => payload && onInquiryAdmin && onInquiryAdmin(payload))   // v1.18: 관리자에게 새 문의
          .on('broadcast', { event: 'unfriended' }, ({ payload }) => payload && onUnfriended && onUnfriended(payload))   // v1.20: 관리자가 친구 관계를 끊음
          .on('broadcast', { event: 'edited' }, ({ payload }) => payload && onEdited && onEdited(payload))   // v1.29: 상대가 글을 수정함
          .on('broadcast', { event: 'room_title' }, ({ payload }) => payload && onRoomTitle && onRoomTitle(payload))   // v1.47: 단체방 이름이 바뀜
          .on('broadcast', { event: 'force_logout' }, ({ payload }) => payload && onForceLogout && onForceLogout(payload))   // v1.48: 다른 기기에서 '모두 로그아웃'
          .subscribe((status) => {
            if (status === 'SUBSCRIBED') joined = true;
            // v1.27: 연결 오류가 나도 예전 방식으로 바꾸지 않음 (라이브러리가 알아서 다시 연결 — 서버 부담·데이터 절약)
            if (onStatus) onStatus(status);
          });
      })();
      return () => { closed = true; if (ch) sb.removeChannel(ch); };
    },
    realtimeMode() { return rtMode; },
    // 보고 있는 방의 읽음 표시 받기 (작은 방만 서버가 보내 줌)
    watchRoom(roomId, onRead) {
      if (rtMode !== 'broadcast') return () => {};
      const ch = sb.channel('room:' + roomId, { config: { private: true } })
        .on('broadcast', { event: 'read' }, ({ payload }) => payload && onRead(payload))
        .subscribe();
      return () => sb.removeChannel(ch);
    },

    get uid() { return uid; },
  };
  // v1.28: 관리자 기능을 쓸 때마다 서버에 기록 (누가·언제·무엇을·어디서 — 1년 보관, 개인정보 접근 기록)
  for (const k of Object.keys(api)) {
    if (!/^admin[A-Z]/.test(k)) continue;
    const fn = api[k];
    if (typeof fn !== 'function') continue;
    api[k] = function (...args) {
      const a0 = args[0];
      const t = typeof a0 === 'string' || typeof a0 === 'number' ? String(a0) : a0 && typeof a0 === 'object' && a0.id ? String(a0.id) : null;
      sb.rpc('admin_log_action', { p_action: k, p_target: t }).then(() => {}, () => {});
      return fn.apply(api, args);
    };
  }
  return api;
}
