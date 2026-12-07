// 이미 올린 쇼츠의 제목·설명·해시태그·태그를 새 검색어 세팅(scripts/yt-seo.mjs)으로 고치기 — 2026-12-01 새로
//   사용자 12/1: "유튜브 키워드·세팅 위주로 자동 업로드 시스템 전체를 고쳐 줘" — 새로 올리는 편은 youtube.mjs·youtube-play.mjs 가 하고,
//   이 파일은 이미 올라간 편을 같은 규칙으로 맞춤.
//   CHANNEL=ai|play · DAYS=최근 며칠(기본 30) · MODE=preview(기본, 바꾸지 않고 youtube/meta-preview-<채널>.md 만 씀)
//        | apply(실제로 바꿈 — 바꾸기 전 값은 youtube/meta-done-<채널>.json 에 남김) | rollback(그 파일의 옛 값으로 되돌림)
//   ONLY=영상ID,영상ID 로 몇 편만 · MAX=한 번에 할 최대 건수(기본 40 — 고치기·재생목록 넣기 합쳐서, 유튜브 할당량: 한 건 50)
//   주의: SHIFT AI 키(YT_REFRESH_TOKEN)는 업로드·읽기 권한만 있어서 apply 가 '권한 부족'으로 멈출 수 있음 → 그때는 키를 다시 발급(scripts/youtube-auth.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { build, CHANNELS, seriesFor, playlistIndex } from './yt-seo.mjs';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CH = process.env.CHANNEL || 'ai';
const C = CHANNELS[CH];
if (!C) { console.error(`CHANNEL 은 ai 또는 play`); process.exit(1); }
const MODE = process.env.MODE || 'preview';
const DAYS = +(process.env.DAYS || 30);
const MAX = +(process.env.MAX || 40);
const ONLY = new Set(String(process.env.ONLY || '').split(',').map(s => s.trim()).filter(Boolean));
const dir = path.join(ROOT, 'youtube');
const doneFile = path.join(dir, `meta-done-${CH}.json`), previewFile = path.join(dir, `meta-preview-${CH}.md`);
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const done = readJson(doneFile, {});
const kstIso = (d = new Date()) => new Date(d.getTime() + 9 * 3600e3).toISOString().replace(/\.\d{3}Z$/, '+09:00');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const tokenEnv = C.tokenEnv;
for (const k of ['YT_CLIENT_ID', 'YT_CLIENT_SECRET', tokenEnv]) if (!process.env[k]) { console.error(`${k} 비밀값이 없습니다.`); process.exit(1); }
const tr = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: process.env.YT_CLIENT_ID, client_secret: process.env.YT_CLIENT_SECRET, refresh_token: process.env[tokenEnv], grant_type: 'refresh_token' }) });
const tj = await tr.json().catch(() => ({}));
if (!tj.access_token) { console.error(`키 갱신 실패: ${tj.error_description || tj.error || tr.status}`); process.exit(1); }
const token = tj.access_token;
// 2026-12-02: 예약 실행(youtube/meta-pending.json)에서는 키에 '수정' 권한이 생겼을 때만 적용하고, 끝나면 대기 목록에서 뺌
const PENDING = /^(1|true)$/.test(process.env.PENDING || '');
const pendingFile = path.join(dir, 'meta-pending.json');
if (MODE === 'apply') {
  const ti = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${token}`).then(r => r.json()).catch(() => ({}));
  const canEdit = /auth\/youtube(\s|$)|youtube\.force-ssl|youtubepartner/.test(ti.scope || '');
  console.log(`키 권한: ${canEdit ? '수정 가능' : '업로드·읽기만'}`);
  if (!canEdit && PENDING) { console.log('아직 수정 권한이 없는 키라 기다림 (새 키를 GitHub 비밀값에 넣으면 다음 예약 실행에서 적용)'); process.exit(0); }
}
const yt = (p, opt = {}) => fetch(`https://www.googleapis.com/youtube/v3/${p}`, { ...opt, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8', ...(opt.headers || {}) } })
  .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(`${p.split('?')[0]} ${r.status}: ${j.error?.message || ''}`); e.status = r.status; e.reason = j.error?.errors?.[0]?.reason; throw e; } return j; });

const ch = (await yt('channels?part=id,snippet,contentDetails&mine=true')).items?.[0];
if (ch?.id !== C.id) { console.error(`키의 채널이 '${C.name}'(${C.id})가 아님: ${ch?.snippet?.title || '없음'} ${ch?.id || ''} — 아무것도 하지 않음`); process.exit(1); }
console.log(`유튜브 채널: ${ch.snippet.title} · 모드 ${MODE}`);
const lines = [`# ${C.name} 쇼츠 검색어 세팅 ${MODE === 'preview' ? '미리보기' : MODE === 'apply' ? '적용' : '되돌리기'} (${kstIso().slice(0, 16)})`, ''];

if (MODE === 'rollback') {
  let n = 0;
  for (const [id, d] of Object.entries(done)) {
    if (ONLY.size && !ONLY.has(id)) continue;
    if (!d.old || d.rolledBack) continue;
    const v = (await yt(`videos?part=snippet&id=${id}`)).items?.[0];
    if (!v) continue;
    const sn = { ...v.snippet, title: d.old.title, description: d.old.description, tags: d.old.tags || [] };
    await yt('videos?part=snippet', { method: 'PUT', body: JSON.stringify({ id, snippet: { title: sn.title, description: sn.description, tags: sn.tags, categoryId: sn.categoryId, defaultLanguage: sn.defaultLanguage || 'ko', defaultAudioLanguage: sn.defaultAudioLanguage || 'ko' } }) });
    done[id] = { ...d, rolledBack: kstIso() }; n++; lines.push(`- 되돌림 ${id} → ${d.old.title}`); await sleep(800);
  }
  fs.writeFileSync(doneFile, JSON.stringify(done, null, 1) + '\n');
  fs.writeFileSync(previewFile, lines.join('\n') + `\n\n되돌린 편: ${n}\n`);
  console.log(`되돌림 ${n}편`); process.exit(0);
}

// 최근 업로드 목록 (공개 + 예약)
const up = ch.contentDetails.relatedPlaylists.uploads;
const ids = [];
let pageToken = '';
for (let i = 0; i < 3; i++) {
  const j = await yt(`playlistItems?part=contentDetails&maxResults=50&playlistId=${up}${pageToken ? `&pageToken=${pageToken}` : ''}`);
  ids.push(...(j.items || []).map(x => x.contentDetails.videoId));
  if (!j.nextPageToken) break; pageToken = j.nextPageToken;
}
const uniqIds = [...new Set(ids)]; ids.length = 0; ids.push(...uniqIds);
const vids = [];
for (let i = 0; i < ids.length; i += 50) vids.push(...((await yt(`videos?part=snippet,status&id=${ids.slice(i, i + 50).join(',')}`)).items || []));
const since = Date.now() - DAYS * 864e5;
const targets = vids.filter(v => (ONLY.size ? ONLY.has(v.id) : true) && Date.parse(v.status.publishAt || v.snippet.publishedAt) >= since && (v.status.privacyStatus === 'public' || v.status.publishAt))
  .sort((a, b) => Date.parse(b.status.publishAt || b.snippet.publishedAt) - Date.parse(a.status.publishAt || a.snippet.publishedAt));
console.log(`최근 ${DAYS}일 대상 ${targets.length}편`);

// 2026-12-07: 시리즈 재생목록 — 설명에 '▶ 시리즈 이어서 보기' 링크를 넣고, apply 때 재생목록에 없으면 넣음(SHIFT AI 는 재생목록이 없으면 만듦)
const PL = await playlistIndex(yt, CH);
const hash = t => crypto.createHash('sha1').update(String(t || '')).digest('hex').slice(0, 12);
let changed = 0, applied = 0, added = 0, stopped = '';
for (const v of targets) {
  const sn = v.snippet;
  // 이미 시리즈 재생목록 하나에 들어 있으면 그걸 씀(두 곳에 넣지 않음). 없으면 제목·설명으로 고름
  let ser = null, pid = null;
  for (const p of C.series || []) { const id = await PL.id(p, { create: false }); if (id && await PL.has(id, v.id)) { ser = p; pid = id; break; } }
  if (!ser) { ser = seriesFor(CH, sn.title, sn.description || ''); pid = ser ? await PL.id(ser, { create: MODE === 'apply' && C.createSeries }) : null; }
  const s = await build({ channel: CH, title: sn.title, text: sn.description || '', seriesName: ser?.name, seriesUrl: PL.url(pid) });
  if (MODE === 'apply' && pid && !stopped) {
    if (applied + added >= MAX) { stopped = `한 번에 ${MAX}건까지 — 나머지는 다음 실행`; break; }
    try { if (!(await PL.has(pid, v.id))) { await PL.add(pid, v.id); added++; console.log(`재생목록 넣음: ${v.id} → ${ser.name}`); await sleep(500); } }
    catch (e) { console.error(`재생목록 실패: ${v.id} — ${e.message}`); if (/quota/i.test(e.message)) { stopped = '오늘 유튜브 할당량 다 씀'; } }
  }
  // 태그는 지금 붙어 있는 것 중 넓은 말(Shorts·AI·게임)만 빼고 남겨서 합침 — 두 번 돌려도 같은 결과
  const generic = new Set(['shorts', 'ai', '게임', '쇼츠']);
  const lc = new Set(s.tags.map(t => t.toLowerCase()));
  for (const t of sn.tags || []) if (!generic.has(t.toLowerCase()) && !lc.has(t.toLowerCase())) { s.tags.push(t); lc.add(t.toLowerCase()); }
  while (s.tags.join(',').length > 450) s.tags.pop();
  const have = new Set((sn.tags || []).map(t => t.toLowerCase()));
  const same = s.title === sn.title && s.description === (sn.description || '') && s.tags.every(t => have.has(t.toLowerCase())) && !(sn.tags || []).some(t => generic.has(t.toLowerCase()));
  const when = (v.status.publishAt || sn.publishedAt || '').slice(0, 10);
  if (same) { lines.push(`- ${when} ${sn.title} — 이미 맞음`); continue; }
  changed++;
  lines.push(`## ${when} · https://youtube.com/shorts/${v.id}`,
    s.titleChanged ? `- 제목: ${sn.title}\n- **새 제목: ${s.title}**` : `- 제목 그대로: ${sn.title}`,
    `- 검색어: ${s.keyword || '못 찾음'}${s.keywordFrom ? ` (${s.keywordFrom})` : ''}`,
    `- 해시태그: ${s.hashtags.join(' ')}`,
    `- 태그(${s.tags.length}): ${s.tags.join(', ')}${s.suggested.length ? `  · 자동완성에서 고른 것: ${s.suggested.join(', ')}` : ''}`,
    `- 설명 첫 두 줄: ${s.description.split('\n').slice(0, 2).join(' / ')}`,
    `- 시리즈: ${ser ? `${ser.name}${pid ? '' : ' (재생목록 아직 없음 — apply 때 만듦)'}` : '없음'}`,
    `- 옛 태그: ${(sn.tags || []).join(', ') || '없음'}`, '');
  if (MODE !== 'apply') continue;
  if (done[v.id]?.at && !done[v.id]?.rolledBack && done[v.id]?.new?.title === s.title && done[v.id]?.new?.descHash === hash(s.description)) continue;   // 12/7: 설명이 바뀌면 다시 씀
  if (applied + added >= MAX) { stopped = `한 번에 ${MAX}건까지(고치기+재생목록 넣기, 할당량 아끼려고) — 나머지는 다음 실행`; break; }
  try {
    await yt('videos?part=snippet', { method: 'PUT', body: JSON.stringify({ id: v.id, snippet: { title: s.title, description: s.description, tags: s.tags, categoryId: sn.categoryId || C.category, defaultLanguage: sn.defaultLanguage || 'ko', defaultAudioLanguage: sn.defaultAudioLanguage || 'ko' } }) });
    const keepOld = done[v.id]?.old && !done[v.id]?.rolledBack ? done[v.id].old : { title: sn.title, description: sn.description || '', tags: sn.tags || [] };   // 되돌리기는 맨 처음 값으로
    done[v.id] = { at: kstIso(), old: keepOld, new: { title: s.title, keyword: s.keyword, descHash: hash(s.description), series: ser?.name || null } };
    applied++; console.log(`바꿈: ${v.id} ${s.title}`); await sleep(800);
  } catch (e) {
    console.error(`실패: ${v.id} — ${e.message}`);
    if (e.status === 403) { stopped = e.reason === 'insufficientPermissions' || /insufficient|scope/i.test(e.message) ? '권한 부족 — 이 채널 키는 업로드·읽기 권한만 있음. 키를 다시 발급해야 함(scripts/youtube-auth.mjs, 범위에 youtube 추가)' : `403: ${e.message}`; break; }
    if (/quota/i.test(e.message)) { stopped = '오늘 유튜브 할당량 다 씀'; break; }
  }
}
if (MODE === 'apply') fs.writeFileSync(doneFile, JSON.stringify(done, null, 1) + '\n');
if (MODE === 'apply' && PENDING && !stopped) {   // 다 됐으면 대기 목록에서 이 채널을 뺌
  const p = readJson(pendingFile, {});
  p.channels = (p.channels || []).filter(c => c !== CH);
  if (p.channels.length) fs.writeFileSync(pendingFile, JSON.stringify(p, null, 1) + '\n'); else fs.rmSync(pendingFile, { force: true });
  console.log(`대기 목록에서 ${CH} 뺌`);
}
lines.splice(2, 0, `바꿀 편 ${changed} / 대상 ${targets.length}${MODE === 'apply' ? ` · 실제로 바꾼 편 ${applied} · 재생목록에 넣은 편 ${added}` : ''}${stopped ? ` · 멈춤: ${stopped}` : ''}`, '');
fs.writeFileSync(previewFile, lines.join('\n') + '\n');
console.log(`바꿀 편 ${changed} · 바꾼 편 ${applied} · 재생목록 넣음 ${added}${stopped ? ` · ${stopped}` : ''}`);
if (stopped && !applied && MODE === 'apply') process.exitCode = 0;
