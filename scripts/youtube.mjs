// SHIFT AI 유튜브 쇼츠 예약 업로드 (GitHub Actions, PC·크롬·Claude 불필요)
//   드라이브 SHIFT-autopilot/<날짜>/ 폴더의 youtube.json(없으면 manifest.json)과 영상을 읽어
//   YouTube Data API 로 '예약 공개'(비공개 → publishAt 에 공개) 업로드합니다.
//   비밀값: YT_CLIENT_ID · YT_CLIENT_SECRET · YT_REFRESH_TOKEN (유튜브 OAuth, scripts/youtube-auth.mjs 로 한 번 발급)
//           DRIVE_API_KEY (드라이브 공개 폴더 읽기용 API 키)
//   MODE=check : 채널·드라이브 연결 확인만 / DRY_RUN=1 : 올리지 않고 미리보기
//   기록: youtube/posted.json (올린 것), youtube/status.json (관제실용 현황)
//   2026-12-01: 제목·설명·해시태그·태그를 scripts/yt-seo.mjs 로 다시 만듦 — 도구·서비스 이름(검색어)이 제목에 없으면 제목 끝에 붙이고
//     (예: '… | 믹사모(Mixamo)'), 설명의 인스타 전용 줄(DM·팔로우)을 빼고, #Shorts #AI 대신 도구 이름 해시태그, 태그에 다른 표기·자동완성 검색어.
import fs from 'node:fs';
import path from 'node:path';
import { build as seoBuild, enabled as seoOn, seriesFor, playlistIndex, BOOST } from './yt-seo.mjs';   // 2026-12-01 검색어 세팅 (끄기: SEO=0)

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const MODE = process.env.MODE || 'post';
const DRY = /^(1|true)$/.test(process.env.DRY_RUN || '');
const FOLDER = process.env.DRIVE_FOLDER || '1WnuEK-eqTYdfi5BItoWKRqlO81oMxVaQ';   // SHIFT-autopilot
const KEY = process.env.DRIVE_API_KEY;
const MAX_PER_RUN = +(process.env.MAX_PER_RUN || 4);
// 2026-11-10 사용자: 유튜브 설명은 릴스 캡션을 그대로 씀(따로 만든 끝 문구 없음)
const FOOTER = '\n\n#Shorts #AI #SHIFTAI';
const postedFile = path.join(ROOT, 'youtube', 'posted.json');
const statusFile = path.join(ROOT, 'youtube', 'status.json');
fs.mkdirSync(path.join(ROOT, 'youtube'), { recursive: true });
const posted = fs.existsSync(postedFile) ? JSON.parse(fs.readFileSync(postedFile, 'utf8')) : {};
const kstDate = (d = new Date()) => new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10);
const kstIso = (d = new Date()) => new Date(d.getTime() + 9 * 3600e3).toISOString().replace(/\.\d{3}Z$/, '+09:00');
const sleep = ms => new Promise(r => setTimeout(r, ms));

for (const k of ['YT_CLIENT_ID', 'YT_CLIENT_SECRET', 'YT_REFRESH_TOKEN', 'DRIVE_API_KEY']) if (!process.env[k]) { console.error(`${k} 비밀값이 없습니다.`); process.exit(1); }

// ── 드라이브 (공개 폴더는 API 키만으로 읽힘) ──
async function driveList(parent) {
  const q = encodeURIComponent(`'${parent}' in parents and trashed=false`);
  const r = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,mimeType,size,modifiedTime)&pageSize=200&key=${KEY}`);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`드라이브 목록 실패 ${r.status}: ${j.error?.message || ''}`);
  return j.files || [];
}
async function driveGet(id, asJson) {
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media&key=${KEY}`);
  if (!r.ok) throw new Error(`드라이브 내려받기 실패 ${r.status}`);
  return asJson ? r.json() : Buffer.from(await r.arrayBuffer());
}

// ── 유튜브 ──
async function accessToken() {
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({
    client_id: process.env.YT_CLIENT_ID, client_secret: process.env.YT_CLIENT_SECRET, refresh_token: process.env.YT_REFRESH_TOKEN, grant_type: 'refresh_token' }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`유튜브 키 갱신 실패: ${j.error_description || j.error || r.status} (refresh token 이 만료됐으면 scripts/youtube-auth.mjs 로 다시 발급)`);
  return j.access_token;
}
async function existingTitles(token) {   // 채널의 최근 업로드 제목 → 같은 제목은 올리지 않음 (2026-10-26 중복 사고 뒤 추가)
  const h = { Authorization: `Bearer ${token}` };
  const ch = await fetch('https://www.googleapis.com/youtube/v3/channels?part=contentDetails&mine=true', { headers: h }).then(r => r.json()).catch(() => ({}));
  const pl = ch.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!pl) return new Map();
  const it = await fetch(`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=50&playlistId=${pl}`, { headers: h }).then(r => r.json()).catch(() => ({}));
  return new Map((it.items || []).map(x => [String(x.snippet?.title || '').trim(), x.snippet?.resourceId?.videoId]));
}
async function setThumbnail(token, videoId, buf) {
  const r = await fetch(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${videoId}`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'image/jpeg', 'Content-Length': String(buf.length) }, body: buf });
  if (!r.ok) throw new Error(`썸네일 실패 ${r.status}: ${(await r.text()).slice(0, 200)}`);
}
async function upload(token, buf, meta) {
  const init = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Length': String(buf.length), 'X-Upload-Content-Type': 'video/mp4' },
    body: JSON.stringify(meta) });
  if (!init.ok) throw new Error(`업로드 시작 실패 ${init.status}: ${(await init.text()).slice(0, 300)}`);
  const loc = init.headers.get('location');
  const put = await fetch(loc, { method: 'PUT', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'video/mp4', 'Content-Length': String(buf.length) }, body: buf });
  const j = await put.json().catch(() => ({}));
  if (!put.ok || !j.id) throw new Error(`업로드 실패 ${put.status}: ${JSON.stringify(j).slice(0, 300)}`);
  return j;
}

// ── 올릴 항목 모으기: 오늘 날짜 폴더만 ──
//   2026-11-03 사용자 요청: 실행을 새벽 04:47·07:35 로 옮기고 오늘 폴더만 봄. 내일 폴더를 미리 올려 버리면
//   그 뒤에 다시 만든 영상이 반영되지 않아서(posted.json 키가 같음), 영상은 공개 당일 새벽에만 확정됩니다.
//   DAYS=2 로 실행하면 예전처럼 내일 폴더까지 봅니다(손으로 미리 올릴 때).
const today = kstDate(), tomorrow = kstDate(new Date(Date.now() + 864e5)), yesterday = kstDate(new Date(Date.now() - 864e5));
const days = process.env.DAYS === '2' ? [today, tomorrow] : [today];
// 2026-11-24: PC 에서 --today 로 늦게 만든 편은 youtube.json 이 '만든 날' 폴더에 생기고 공개 시각은 다음 날(07:30)이라
//   공개 날짜 폴더만 보면 못 찾았음(11/21 pixelfx · 11/24 shotcraft). 전날 폴더도 열어 보되, 공개 시각(publishAt)의
//   날짜가 위 days 에 드는 항목만 올림 — 전날 폴더의 원래 전날 공개분은 그대로 건너뜀.
const scanDays = [yesterday, ...days];
const pubDay = it => { const t = Date.parse(it.publishAt); return Number.isFinite(t) ? kstDate(new Date(t)) : ''; };
const rootFiles = await driveList(FOLDER);
// 2026-11-25 완성본 폴더 정리: SHIFT AI 날짜 폴더는 SHIFT-autopilot/SHIFT AI/<날짜>/ 로 옮김. 새 자리를 먼저 보고, 예전 자리(맨 위)도 계속 봄
const aiDir = rootFiles.find(f => f.name === 'SHIFT AI' && f.mimeType === 'application/vnd.google-apps.folder');
const dayFolders = [...(aiDir ? await driveList(aiDir.id) : []), ...rootFiles];
const items = [];
// 보류(2026-11-11): 품질 때문에 올리지 않을 날은 자동 업로드를 건너뜀. 둘 중 하나면 보류 —
//   ① 그 날짜 폴더(E:\\SHIFT-autopilot\\SHIFT AI\\<날짜>, 예전엔 맨 위)에 이름이 '보류'나 'hold'로 시작하는 파일(빈 메모장 파일이면 됨)  ② youtube/hold.json 의 dates 에 그 날짜
//   표시를 지우면 다음 실행(04:47·07:35 또는 손으로 실행) 때 올라가고, 공개 시각이 지났으면 1시간 뒤로 다시 잡힘.
const holdFile = path.join(ROOT, 'youtube', 'hold.json');
const hold = fs.existsSync(holdFile) ? JSON.parse(fs.readFileSync(holdFile, 'utf8')) : {};
const held = [];
for (const d of scanDays) {
  const dir = dayFolders.find(f => f.name === d && f.mimeType === 'application/vnd.google-apps.folder');
  if (!dir) continue;
  const files = await driveList(dir.id);
  const heldBy = (hold.dates || []).includes(d) ? 'youtube/hold.json' : (files.find(f => /^(보류|hold)/i.test(f.name))?.name || null);
  if (heldBy) { console.log(`보류: ${d} (${heldBy}) — 올리지 않음`); held.push({ date: d, by: heldBy }); continue; }
  const byName = Object.fromEntries(files.map(f => [f.name, f]));
  let list = [];
  if (byName['youtube.json']) {
    // PC 오토파일럿이 쓰는 형식: [{slot, publishAt, file:"1-yt.mp4", title, description, aiContent}]
    list = (await driveGet(byName['youtube.json'].id, true)).map(x => ({ ...x, date: d, key: `${d}/${x.file}`, fileId: byName[x.file]?.id, coverId: x.cover ? byName[x.cover]?.id : null, kind: 'new' }));
  } else if (byName['manifest.json']) {
    // 예비: manifest.json 만 있을 때 (손으로 옮긴 폴더 등). 유튜브 사본이 없으면 원본 mp4 를 올림
    const m = await driveGet(byName['manifest.json'].id, true);
    list = (m.items || []).filter(it => /^\d{2}:\d{2}$/.test(it.slot)).map((it, i) => {
      const yt = byName[`${i + 1}-yt.mp4`] || byName[it.video];
      return { slot: it.slot, publishAt: `${d}T${it.slot}:00+09:00`, file: yt?.name, fileId: yt?.id, coverId: byName[it.cover]?.id || null, title: it.ytTitle || it.title,
        description: `${String(it.caption || '').replace(/[<>]/g, '').trim()}${FOOTER}`.slice(0, 4900), aiContent: /화제작|퀴즈|대결/.test(it.format || ''), date: d, key: `${d}/${yt?.name}`, kind: 'new' };
    });
  }
  for (const it of list) if (it.fileId && (d !== yesterday || days.includes(pubDay(it)))) items.push(it);
}
items.sort((a, b) => Date.parse(a.publishAt) - Date.parse(b.publishAt));
const todo = items.filter(it => !posted[it.key]?.videoId);
console.log(`날짜 폴더 ${days.join('·')} · 항목 ${items.length}개 · 올릴 것 ${todo.length}개`);

function writeStatus(message, extra = {}) {
  const all = items.map(it => { const p = posted[it.key] || {}; return { date: it.date, at: p.publishAt || it.publishAt, slot: it.slot, kind: it.kind, title: it.title,
    status: p.videoId ? 'scheduled' : p.error ? 'failed' : 'pending', videoId: p.videoId || null, note: p.error || null }; });
  fs.writeFileSync(statusFile, JSON.stringify({ updated: kstIso(), message, limit: { hit: false, at: null, note: '' }, backlogLeft: 0, via: 'youtube-api', items: all, ...extra }, null, 1) + '\n');
}

if (MODE === 'check') {
  const token = await accessToken();
  const r = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', { headers: { Authorization: `Bearer ${token}` } });
  const j = await r.json().catch(() => ({}));
  console.log(`유튜브 채널: ${j.items?.[0]?.snippet?.title || JSON.stringify(j).slice(0, 200)}`);
  writeStatus(`연결 확인 ${kstIso()}`); process.exit(0);
}
if (!todo.length) { writeStatus(held.length ? `보류 ${held.map(h => h.date).join('·')} — 올리지 않음` : '올릴 쇼츠 없음', held.length ? { held } : {}); console.log('올릴 쇼츠 없음 · 유튜브 API 호출 생략'); process.exit(0); }

// 밀린 예약 시각 다시 잡기: 40분 안이거나 지났으면, 지금+60분 이후 가장 가까운 :00/:30 중 다른 항목과 1시간 이상 떨어진 시각
const taken = items.map(it => Date.parse(posted[it.key]?.publishAt || it.publishAt));
function slotFor(it) {
  let t = Date.parse(it.publishAt);
  if (t - Date.now() >= 40 * 60e3) return t;
  if (Date.now() - t > 48 * 3600e3) return null;   // 이틀 넘게 밀린 건 올리지 않음
  t = Math.ceil((Date.now() + 60 * 60e3) / (30 * 60e3)) * 30 * 60e3;
  while (taken.some(x => Math.abs(x - t) < 3600e3)) t += 30 * 60e3;
  taken.push(t); return t;
}

const token = await accessToken();
const have = await existingTitles(token);
// 2026-12-07 시리즈 재생목록: 설명에 '▶ 시리즈 이어서 보기' 링크, 올린 뒤 재생목록에 넣음(없으면 만듦). 실패해도 업로드는 계속
const ytCall = (p, opt = {}) => fetch(`https://www.googleapis.com/youtube/v3/${p}`, { ...opt, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8' } })
  .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`${p.split('?')[0]} ${r.status}: ${j.error?.message || ''}`); return j; });
const PL = !BOOST ? null : await playlistIndex(ytCall, 'ai').catch(e => { console.error(`재생목록 목록 실패: ${e.message}`); return null; });
let n = 0, failed = 0;
for (const it of todo) {
  if (n >= MAX_PER_RUN) break;
  const ser = seriesFor('ai', it.title, it.description);
  const pid = PL && ser && !DRY ? await PL.id(ser).catch(e => { console.error(`   재생목록 만들기 실패: ${e.message}`); return null; }) : null;
  const s = seoOn() ? await seoBuild({ channel: 'ai', title: it.title, text: it.description, seriesName: ser?.name, seriesUrl: PL?.url(pid) }) : null;
  if (ser) console.log(`   시리즈: ${ser.name}${pid ? '' : ' (재생목록 없음)'}`);
  const dupId = have.get(String(it.title || '').replace(/[<>]/g, '').slice(0, 100).trim()) || (s && have.get(s.title));
  if (dupId) { posted[it.key] = { videoId: dupId, publishAt: it.publishAt, title: it.title, at: kstIso(), note: '같은 제목이 이미 채널에 있어 올리지 않음' }; console.log(`건너뜀(이미 있음): ${it.key} → ${dupId}`); continue; }
  const at = slotFor(it);
  if (!at) { posted[it.key] = { error: '48시간 넘게 밀려 건너뜀', at: kstIso() }; console.log(`건너뜀(너무 늦음): ${it.key}`); continue; }
  const publishAt = new Date(at).toISOString();
  if (s) console.log(`   검색어: ${s.keyword || '못 찾음'}${s.titleChanged ? ` · 제목 바꿈 (원래: ${it.title})` : ''} · 해시태그 ${s.hashtags.join(' ')} · 태그 ${s.tags.length}개${s.suggested.length ? ` (자동완성 ${s.suggested.join(', ')})` : ''}`);
  const meta = { snippet: { title: s ? s.title : String(it.title || '').replace(/[<>]/g, '').slice(0, 100), description: s ? s.description : String(it.description || '').slice(0, 4900), categoryId: '28', defaultLanguage: 'ko', defaultAudioLanguage: 'ko', tags: s ? s.tags : ['AI', 'SHIFT AI', 'Shorts'] },
    status: { privacyStatus: 'private', publishAt, selfDeclaredMadeForKids: false, containsSyntheticMedia: !!it.aiContent } };
  console.log(`── ${it.key} → ${kstIso(new Date(at))} "${meta.snippet.title}"${it.aiContent ? ' (AI 표시)' : ''}`);
  if (DRY) { n++; continue; }
  try {
    const buf = await driveGet(it.fileId);
    if (buf.length < 50e3) throw new Error(`영상 파일이 너무 작음 (${buf.length} bytes) — 드라이브 동기화 전일 수 있음`);
    const v = await upload(token, buf, meta);
    posted[it.key] = { videoId: v.id, publishAt: kstIso(new Date(at)), title: meta.snippet.title, at: kstIso(), ...(s ? { keyword: s.keyword, sourceTitle: it.title } : {}) };
    have.set(meta.snippet.title, v.id);
    console.log(`   예약됨: https://youtube.com/shorts/${v.id}`); n++;
    if (it.coverId) { try { await setThumbnail(token, v.id, await driveGet(it.coverId)); console.log('   썸네일 설정'); } catch (e) { posted[it.key].note = e.message; console.error(`   ${e.message}`); } }
    if (pid) { try { await PL.add(pid, v.id); posted[it.key].playlist = ser.name; console.log(`   재생목록: ${ser.name}`); } catch (e) { console.error(`   재생목록 실패: ${e.message}`); } }
    await sleep(3000);
  } catch (e) {
    failed++; console.error(`   실패: ${e.message}`);
    const tries = (posted[it.key]?.tries || 0) + 1;
    posted[it.key] = { ...(posted[it.key] || {}), tries, error: tries >= 3 ? e.message : undefined, lastError: e.message, at: kstIso() };
    if (/quota|403/i.test(e.message)) break;
  }
}
if (!DRY) fs.writeFileSync(postedFile, JSON.stringify(posted, null, 1) + '\n');
writeStatus(`${kstIso().slice(5, 16)} 쇼츠 ${n}편 예약${failed ? ` · 실패 ${failed}편` : ''}${DRY ? ' (미리보기)' : ''}`);
console.log(`완료: ${n}편${failed ? ` · 실패 ${failed}편` : ''}`);
