// 유튜브 쇼츠 검색어 세팅 (제목·설명·해시태그·태그) — 두 채널 공용. 2026-12-01 새로.
//   사용자 12/1: "유튜브 쇼츠는 인스타 릴스를 그대로 받아오는 거니까 영상 말고 유튜브 키워드·세팅 위주로, 자동 업로드 시스템 전체를 고쳐 줘."
//   근거(Studio 11/3~11/30): SHIFT AI 조회의 37%가 유튜브 검색(평균 시청률 99%) — 검색어가 제목에 있는 편(제미나이 태스크 등)만 검색으로 들어옴.
//     SHIFT PLAY 검색어는 '롤 스킨·마크·arctic drive' 처럼 게임 이름. 설명 첫 줄이 인스타용('팔로우하고 댓글 남기면 DM')이었고,
//     태그는 SHIFT AI 가 'AI·SHIFT AI·Shorts' 셋뿐, 해시태그는 #Shorts #AI 같은 너무 넓은 말이 섞여 있었음.
//   하는 일 (LLM·크레딧 없음):
//     1) 검색어 찾기 — youtube/keywords.json 사전(게임·AI 도구 이름) + 'Mixamo(믹사모)' 같은 괄호 표기 + 제목 끝 영어 게임 이름
//     2) 제목 — 대표 검색어가 이미 제목에 있으면 그대로(바꾸지 않음). 없으면 제목 끝(이모지 앞)에 ' | 믹사모(Mixamo)' 를 붙임
//     3) 설명 — 첫 줄 = 검색어가 들어간 제목 문장, 인스타 전용 줄(DM·프로필 링크·팔로우) 빼기, 유튜브용 끝 줄, 해시태그 한 줄(5개 이하, 구체적인 말)
//     4) 태그 — 대표 검색어와 다른 표기(영어·줄임말) + 유튜브 자동완성에서 영상 내용과 겹치는 실제 검색어 몇 개
//   끄기: 업로드 실행 환경에 SEO=0 이면 예전처럼(캡션 그대로) 올림.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
// 2026-12-07 구독 늘리기 스위치: youtube/sub-boost.json {"on":true} 이거나 실행 환경 SUB_BOOST=1 일 때만 새 줄(구독 한 줄·시리즈 링크)과 새 재생목록을 씀.
//   꺼져 있으면 예전 끝 줄 그대로. 사용자 확인 전에 공개 문구가 바뀌지 않게 하려고 둠.
export const BOOST = /^(1|true|on)$/i.test(process.env.SUB_BOOST || '') || (() => { try { return !!JSON.parse(fs.readFileSync(path.join(ROOT, 'youtube', 'sub-boost.json'), 'utf8')).on; } catch { return false; } })();

// 채널별 끝 줄·기본 태그 (업로드 두 프로그램과 이미 올린 편 고치기(youtube-meta.mjs)가 같이 씀)
export const CHANNELS = {
  ai: {
    id: 'UCWzwTQoe0q2IdwZV6BuopVw', name: '시프트 AI', tokenEnv: 'YT_REFRESH_TOKEN', category: '28', brand: '#SHIFTAI',
    // 2026-12-07 구독 늘리기: 구독할 이유를 설명 둘째 줄에(쇼츠 설명 창에서 제목 바로 아래 보임), 같은 시리즈 재생목록 링크를 끝에
    subLine: BOOST ? '🔔 구독해 두면 직장인·대학생이 바로 쓰는 AI 활용법과 무료 자료를 계속 받아 봐요' : null,
    footer: BOOST ? ['🛠 무료 도구·튜토리얼 shiftaimagazine.com'] : ['🔔 써 보고 고른 무료 AI 도구·자료, 결과부터 보여 드려요. 검색 말고 SHIFT, 구독해 두세요!', '🛠 무료 도구·튜토리얼 shiftaimagazine.com'],
    strip: [/^🔔 /, /^(📰 기사 전문|🛠 무료 도구·튜토리얼) shiftaimagazine\.com\s*$/, /^▶ .*(이어서 보기|더 보기)/],
    baseTags: ['SHIFT AI', '시프트 AI', 'AI 활용', '무료 AI'],
    // 시리즈 재생목록 (없으면 만듦 — 공개). 위에서부터 먼저 맞는 것 하나
    series: [
      { name: '대학생·취준생 AI 활용', desc: '시험·과제·이력서·면접 준비에 AI를 바로 쓰는 법. SHIFT AI 매거진 shiftaimagazine.com', re: /(대학생|기말|중간고사|시험공부|과제|이력서|자소서|자기소개서|취준|면접|대외활동|공부법)/ },
      { name: '공짜 AI 자료·무료 대안', desc: '돈 내던 도구 대신 쓰는 무료 도구, 상업용으로 써도 되는 무료 자료 모음. SHIFT AI 매거진 shiftaimagazine.com', re: /(공짜|무료|대신 쓰는|대안|구독료|돈 내|0원|오픈소스)/ },
      { name: '직장인 AI 업무 꿀팁', desc: '엑셀·보고서·회의·메일·평가처럼 매주 하는 일을 AI로 빨리 끝내는 법. SHIFT AI 매거진 shiftaimagazine.com', re: /(직장인|엑셀|보고서|회의|메일|자기평가|평가서|업무|슬라이드|프롬프트|PDF|문서|개인정보|고객)/ },
    ],
    seriesTitleOnly: true,   // SHIFT AI 는 제목으로만 고름 (설명 본문의 '시험'·'무료' 같은 말에 뉴스 편이 걸려서)
    seriesSkip: /(해킹|딥페이크|발언|예고|사장의|유출|엔딩|점 차|점수|출시|사라져요)/,   // 뉴스 편은 시리즈 없음
    createSeries: BOOST,
  },
  play: {
    id: 'UCjZ398yiclS8zPeJ-kbEWYg', name: '시프트 플레이', tokenEnv: 'YT_PLAY_REFRESH_TOKEN', category: '20', brand: '#SHIFTPLAY',
    // 2026-12-07: '매일 저녁 6시'는 지금 편성과 안 맞아 뺌. 구독할 이유는 둘째 줄로
    subLine: BOOST ? '🔔 구독해 두면 게임 속 숫자를 진짜 현실로 계산한 다음 편을 바로 받아 봐요' : null,
    footer: BOOST ? ['🕹 설치 없이 바로 한 판 play.shiftaimagazine.com', '📸 인스타그램 @shift_play_magazine'] : ['🔔 게임 속 숫자를 현실로 계산하는 SHIFT PLAY — 매일 저녁 6시에 올라와요. 구독해 두면 다음 계산도 받아 봐요', '🕹 설치 없이 바로 한 판 play.shiftaimagazine.com', '📸 인스타그램 @shift_play_magazine'],
    strip: [/^🔔 /, /SHIFT PLAY — 매일/, /^📸 인스타그램 @shift_play_magazine/, /^🕹 설치 없이 바로 한 판/, /^▶ .*(이어서 보기|더 보기)/],
    baseTags: ['SHIFT PLAY', '시프트 플레이', '게임 계산'],
    // 이미 있는 재생목록(이름 앞부분으로 찾음, 새로 만들지 않음) — youtube-play.mjs 의 PLAYLISTS 와 같은 규칙
    series: [
      { name: '게임 가계부', re: /(만 ?원|억|월급|알바|가격|요금|가스비|전기료|월세|집값|아파트|공사비|상금|대출|벨|원어치|\d원)/ },
      { name: '게임 물리 검증', re: /(속도|km\/h|높이|힘|kW|볼트|충전|칼로리|kcal|하중|무게|톤|에너지|온도|℃|난방|MJ|낮잠|바닥)/ },
      { name: '현실에 나타난다면', re: /(현실에 (오|나타)|나타나면|출근하면|에 앉으면|에 오면)/ },
      { name: '희한한 신작', re: null },   // 12:00 신작 소개 — 올릴 때 youtube-play.mjs 가 넣음. 여기선 이미 들어 있는지만 봄
    ],
    createSeries: false,
  },
};

let DICT;
export function dict() { return DICT ||= JSON.parse(fs.readFileSync(path.join(ROOT, 'youtube', 'keywords.json'), 'utf8')); }
export const enabled = () => !/^(0|false|off)$/i.test(process.env.SEO || '');

const EMOJI = /(?:\p{Extended_Pictographic}|\p{Emoji_Presentation}|\p{Regional_Indicator}|️|‍|⃣)+/gu;
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const clean = s => String(s || '').replace(/\r/g, '').replace(/\\([#~*_\-\[\]()>!])/g, '$1').replace(/[<>]/g, '').replace(/[ \t]+$/gm, '');
export const noEmoji = s => String(s || '').replace(EMOJI, '').replace(/\s{2,}/g, ' ').replace(/\s+([,.!?])/g, '$1').trim();
const hasHangul = s => /[가-힣]/.test(s);
const norm = s => noEmoji(s).toLowerCase().replace(/\s+/g, '');
const tokens = s => noEmoji(s).toLowerCase().split(/[^0-9a-z가-힣]+/).filter(t => t.length >= 2 && !/^\d+$/.test(t));

// ── 1) 검색어 찾기 ──
function dictHits(channel, text) {
  const out = [];
  for (const e of dict()[channel] || []) {
    const re = new RegExp(e.re || [e.k, ...(e.v || [])].map(esc).join('|'), 'giu');
    const m = [...text.matchAll(re)].filter(x => !/[\/@.]$/.test(text.slice(Math.max(0, x.index - 1), x.index)));   // r/ChatGPT·주소 속 이름은 빼기
    if (m.length) out.push({ k: e.k, v: e.v || [], parent: e.parent || null, idx: m[0].index, count: m.length, src: 'dict' });
  }
  return out;
}
function patternHits(text) {   // 'Mixamo(믹사모)' · '믹사모(Mixamo)' 처럼 영어 이름과 한글 표기를 나란히 쓴 것 (한 낱말끼리만)
  const out = new Map();
  const add = (ko, en, idx) => {
    if (ko.length < 2 || ko.length > 10 || en.length < 3 || /^[A-Z0-9.+\-]{2,4}$/.test(en) || /^(확인|포함|무료|공식|가정|출처|참고|필터|예시)$/.test(ko)) return;
    const key = ko.toLowerCase();
    const o = out.get(key) || { k: ko, v: [en], parent: null, idx, count: 0, src: 'pattern' };
    o.count++; out.set(key, o);
  };
  for (const m of text.matchAll(/(?:^|[^A-Za-z])([A-Z][A-Za-z0-9.+\-]{2,}(?: [A-Z][A-Za-z0-9.+\-]+){0,2})\(([가-힣][가-힣0-9]+)\)/g)) add(m[2], m[1], m.index);
  for (const m of text.matchAll(/(?:^|[^가-힣])([가-힣][가-힣0-9]+)\(([A-Z][a-z][A-Za-z0-9.+\-]*(?: [A-Za-z0-9.+\-]+){0,2})\)/g)) add(m[1], m[2], m.index);
  return [...out.values()];
}
function latinName(text, fromEnd) {   // 영어 게임 이름 (예: 제목 끝 '… 💨 Fart Together', 캡션 첫 문장 'Arctic Drive는 …')
  const stop = new Set((dict().latin_stop || []).map(x => x.toLowerCase()));
  const t = noEmoji(text);
  const re = /([A-Z][A-Za-z0-9'’:&!\-]*(?: [A-Za-z0-9'’:&!\-]+){0,5})/g;
  const all = [...t.matchAll(re)].map(m => ({ s: m[1].trim(), idx: m.index }))
    .filter(x => x.s.length >= 4 && !stop.has(x.s.toLowerCase()) && !/^[A-Z0-9]{2,5}$/.test(x.s));
  const pick = fromEnd ? all.filter(x => noEmoji(t).trimEnd().endsWith(x.s)).pop() : all[0];
  return pick ? { k: pick.s, v: [], parent: null, idx: pick.idx, count: 1, src: 'latin' } : null;
}
// 대표 검색어 찾기 — 제목, 그다음 본문 첫머리(lead)만 봄 (본문 아래쪽의 '다음 계산 후보'·출처 속 이름은 안 씀)
export function findKeywords(channel, title, lead) {
  const t = clean(title), L = clean(lead);
  const D = dict()[channel] || [];
  const meta = k => D.find(e => e.k === k) || {};
  const uniq = arr => {
    const out = [];
    for (const e of [...arr].sort((a, b) => (a.src === 'dict' ? 0 : 1) - (b.src === 'dict' ? 0 : 1) || a.idx - b.idx)) {
      if (out.some(x => norm(x.k) === norm(e.k) || x.v.some(v => norm(v) === norm(e.k)) || e.v.some(v => norm(v) === norm(x.k)))) continue;
      out.push(e);
    }
    return out.sort((a, b) => a.idx - b.idx);
  };
  // 본문은 첫 문장만 (그 영상이 '무엇'에 대한 건지 말하는 문장) — 아래쪽 출처·'다음 계산 후보'·덧붙인 말 속 이름은 안 씀
  const first = (L.split('\n').find(l => l.trim()) || '').split(/(?<=[.!?])\s|(?<=요\.)/)[0].slice(0, 160);
  const titleHits = uniq([...dictHits(channel, t), ...patternHits(t), ...(channel === 'play' ? [latinName(t, true)].filter(Boolean) : [])]);
  // PLAY: 첫 문장에 없으면 본문 첫머리에 따옴표로 적은 영어 게임 이름 (예: Steam에서 'Arctic Drive' 검색)
  const quoted = channel === 'play' ? (L.match(/['‘"“]([A-Z][A-Za-z0-9'’:&!\- ]{2,40})['’"”]/) || [])[1] : null;
  const leadHits = uniq([...dictHits(channel, first), ...patternHits(first), ...(channel === 'play' ? [latinName(first, false) || (quoted ? { k: quoted.trim(), v: [], parent: null, idx: 0, count: 1, src: 'latin' } : null)].filter(Boolean) : [])]);
  let primary = null, forTitle = true;
  const titleable = titleHits.filter(e => meta(e.k).title !== false);
  if (titleable.length) primary = titleable.find(e => e.parent) || titleable[0];
  else if (titleHits.length) primary = titleHits[0];
  else {
    const cand = leadHits.filter(e => meta(e.k).title !== false);
    const dictCand = cand.filter(e => e.src === 'dict' && !e.parent);
    primary = cand.find(e => e.src === 'latin') && !dictCand.length ? cand.find(e => e.src === 'latin') : (cand[0] || leadHits[0] || null);
    // 제목에 붙이는 건 확실할 때만: 본문 첫 문장 앞부분(40자 안)에 나오는 이름 하나일 때.
    //   서로 다른 도구가 둘 이상('ChatGPT·Claude·Gemini 어디든')이거나, 제목에 이미 다른 영어 이름(GLM-5.3·Hallmark·Archify 등)이 있으면 안 붙임
    const stop = new Set((dict().latin_stop || []).map(x => x.toLowerCase()).concat(['ai', 'pdf', 'ok', 'pc', 'ppt', 'gb', 'mb']));
    const titleHasName = (noEmoji(t).match(/[A-Za-z][A-Za-z0-9.\-]{2,}/g) || []).some(w => !stop.has(w.toLowerCase()));
    if (dictCand.length >= 2 || !primary || meta(primary.k).title === false || primary.idx > 40 || titleHasName) forTitle = false;
  }
  const secondary = [];
  if (primary?.parent) { const p = D.find(e => e.k === primary.parent); if (p) secondary.push({ k: p.k, v: p.v || [], parent: null, idx: 0, count: 0, src: 'dict' }); }
  for (const e of [...titleHits, ...leadHits]) if (primary && e.src === 'dict' && norm(e.k) !== norm(primary.k) && !secondary.some(x => norm(x.k) === norm(e.k)) && !primary.v.some(v => norm(v) === norm(e.k))) secondary.push(e);
  return { primary, secondary: secondary.slice(0, 2), forTitle };
}
const variantsOf = e => [e.k, ...(e.v || [])];
const displayOf = e => {
  const en = (e.v || []).find(v => !hasHangul(v));
  return hasHangul(e.k) && en && !/\s/.test(e.k + en) && e.k.length + en.length <= 14 ? `${e.k}(${en})` : e.k;
};
const inText = (e, s) => variantsOf(e).some(v => norm(s).includes(norm(v)));

// ── 2) 제목 ──
export function buildTitle(title, primary, forTitle = true) {
  const t = clean(title).replace(/\s+/g, ' ').trim();
  if (!primary || !forTitle || inText(primary, t)) return t.slice(0, 100);
  const emo = (t.match(/(\s*(?:\p{Extended_Pictographic}|\p{Emoji_Presentation}|️|‍)+)\s*$/u) || [''])[0];
  let core = t.slice(0, t.length - emo.length).trim();
  const tail = ` | ${displayOf(primary)}`;
  while ((core + tail + emo).length > 70 && / · /.test(core)) core = core.replace(/ · [^·]*$/, '').trim();   // 너무 길면 끝 ' · …' 토막부터 줄임
  const out = `${core}${tail}${emo}`;
  return (out.length <= 100 ? out : t).slice(0, 100);
}

// ── 4) 유튜브 자동완성 (실제로 사람들이 치는 검색어) ──
const sugCache = new Map();
export async function suggest(q) {
  if (sugCache.has(q)) return sugCache.get(q);
  let out = [];
  try {
    const r = await fetch(`https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=ko&gl=kr&ie=utf-8&oe=utf-8&q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(5000) });
    const j = JSON.parse(new TextDecoder('utf-8').decode(await r.arrayBuffer()));
    out = Array.isArray(j?.[1]) ? j[1].map(String) : [];
  } catch { out = []; }
  sugCache.set(q, out);
  return out;
}

// ── 전체 ──
// channel: 'ai' | 'play'   title: 원래 제목   text: 캡션 또는 원래 설명(첫 줄·해시태그·끝 줄 포함 그대로)
// footer: 유튜브용 끝 줄 배열   brand: '#SHIFTAI' 같은 채널 해시태그   baseTags: 채널 기본 태그
export async function build({ channel, title, text, footer, brand, baseTags, strip, useSuggest = true, seriesName = null, seriesUrl = null }) {
  const C = CHANNELS[channel] || {};
  footer ??= C.footer || []; brand ??= C.brand; baseTags ??= C.baseTags || []; strip ??= C.strip || [];
  const D = dict();
  const igRe = new RegExp(D.ig_only_lines, 'i');
  const lines = clean(text).split('\n');
  const capTags = [];
  const body = [];
  const footerNorm = new Set(footer.map(norm));
  for (let l of lines) {
    const hs = l.match(/#[^\s#]+/g);
    if (hs && l.replace(/#[^\s#]*/g, '').trim() === '') { for (const h of hs) capTags.push(h.replace(/[.,!?)]+$/, '')); continue; }   // 해시태그만 있는 줄
    if (/^#\s*$/.test(l.trim())) continue;
    if (igRe.test(l)) continue;                     // 인스타 전용 줄 (DM·프로필 링크·'팔로우…'로 시작하는 줄)
    l = l.replace(/팔로우(하고|하면|해 ?두|해)/g, '구독$1');   // '팔로우하고 댓글로 알려 주세요' → '구독하고 …'
    if (footerNorm.has(norm(l)) || strip.some(re => re.test(l.trim()))) continue;   // 끝 줄은 아래에서 한 번만
    body.push(l);
  }
  // 첫 줄이 제목과 거의 같으면(인스타 캡션 첫 줄) 빼고, 그다음 첫머리 400자로 검색어를 찾음
  while (body.length && !body[0].trim()) body.shift();
  if (body.length) {
    const a = new Set(tokens(body[0])), b = new Set(tokens(title));
    const overlap = [...a].filter(x => b.has(x)).length / Math.max(1, Math.min(a.size, b.size));
    if (overlap >= 0.6 && noEmoji(body[0]).length <= noEmoji(title).length + 15) body.shift();   // 긴 첫 문장(정보가 더 있는 것)은 남김
  }
  const lead = body.filter(l => l.trim() && !/^(출처|※|직접 확인|📌|✅|👉|\d+\.|[①-⑩])/.test(l.trim()) && !/다음 계산|후보/.test(l)).join('\n').slice(0, 400);
  const { primary, secondary, forTitle } = findKeywords(channel, title, lead);
  const newTitle = buildTitle(title, primary, forTitle);
  const firstLine = noEmoji(newTitle);
  if (body.length && norm(body[0]) === norm(firstLine)) body.shift();
  const desc = [firstLine, ...(C.subLine ? [C.subLine] : []), '', ...body.join('\n').replace(/\n{3,}/g, '\n\n').trim().split('\n')];
  const seriesLine = BOOST && seriesUrl ? [`▶ ${seriesName || '같은 시리즈'} 이어서 보기: ${seriesUrl}`] : [];
  // 해시태그 (5개 이하, 넓은 말 빼고 구체적인 말부터)
  const drop = new Set(D.drop_hashtags.map(h => h.toLowerCase()));
  const hashtags = [];
  const addH = h => { if (!h) return; h = '#' + String(h).replace(/^#/, '').replace(/[^0-9A-Za-z가-힣_]/g, ''); if (h.length < 2 || drop.has(h.toLowerCase())) return; if (!hashtags.some(x => x.toLowerCase() === h.toLowerCase())) hashtags.push(h); };
  if (primary) { addH(primary.k); const en = primary.v.find(v => !hasHangul(v)); if (en) addH(en); }
  for (const e of secondary.slice(0, 1)) addH(e.k);
  const brandTag = brand || (channel === 'play' ? '#SHIFTPLAY' : '#SHIFTAI');
  const isBrand = h => /^#?(shift ?ai|shift ?play|시프트 ?(ai|플레이))$/i.test(String(h).trim());
  for (const h of capTags) { if (hashtags.length >= 4) break; if (!isBrand(h)) addH(h); }
  while (hashtags.length > 4) hashtags.pop();
  addH(brandTag);
  const description = [...desc, '', ...seriesLine, ...footer, '', hashtags.join(' ')].join('\n').replace(/\n{3,}/g, '\n\n').replace(/[<>]/g, '').trim().slice(0, 4900);
  // 태그
  const tags = [];
  const addT = (t, force) => { t = noEmoji(String(t || '')).replace(/^#/, '').replace(/[<>,"]/g, '').trim(); if (t.length < 2 || t.length > 40 || (!force && (drop.has('#' + t.toLowerCase()) || isBrand(t)))) return; if (!tags.some(x => x.toLowerCase() === t.toLowerCase())) tags.push(t); };
  if (primary) variantsOf(primary).forEach(addT);
  for (const e of secondary) variantsOf(e).slice(0, 2).forEach(addT);
  let suggested = [];
  if (primary && useSuggest) {
    const content = new Set(tokens(`${title}\n${body.join('\n')}\n${capTags.join(' ')}`));
    const base = norm(primary.k);
    const sug = [...await suggest(primary.k), ...(hasHangul(primary.k) ? [] : await suggest(primary.k.toLowerCase()))];
    suggested = [...new Set(sug.map(x => x.toLowerCase()))].filter(s => {
      if (norm(s) === base || /20\d\d/.test(s)) return false;
      const rest = tokens(s).filter(x => !tokens(primary.k).includes(x));
      return rest.length && rest.some(x => content.has(x) || [...content].some(c => c.length >= 2 && (c.includes(x) || x.includes(c))));
    }).slice(0, 3);
    suggested.forEach(addT);
  }
  for (const h of capTags) addT(h);
  baseTags.forEach(t => addT(t, true));
  while (tags.join(',').length > 450) tags.pop();
  return { title: newTitle, description, tags, hashtags, keyword: primary ? primary.k : null, keywordFrom: primary?.src || null, suggested, titleChanged: newTitle !== clean(title).replace(/\s+/g, ' ').trim() };
}

// ── 2026-12-07 시리즈 재생목록 (구독 늘리기) ──
// 제목·설명에서 그 편의 시리즈를 고름 (없으면 null)
export function seriesFor(channel, title, text = '') {
  const C = CHANNELS[channel] || {};
  // 우리가 붙인 줄(구독 한 줄·시리즈 링크·끝 줄·해시태그)은 빼고 봄 — 안 그러면 '직장인·대학생'·'무료 자료' 같은 말에 걸림
  const body = String(text || '').split('\n').filter(l => { const t = l.trim(); return t && !(C.strip || []).some(re => re.test(t)) && !/^#/.test(t); }).join('\n');
  if (C.seriesSkip && C.seriesSkip.test(String(title || ''))) return null;
  for (const src of C.seriesTitleOnly ? [title] : [title, body]) for (const p of (C.series || [])) if (p.re && p.re.test(String(src || ''))) return p;
  return null;
}
// call(path, opt) = 그 채널 키로 부르는 유튜브 API 함수(경로는 'playlists?...' 처럼 v3 뒤부터)
export async function playlistIndex(call, channel) {
  const C = CHANNELS[channel] || {};
  const lists = (await call('playlists?part=snippet&mine=true&maxResults=50')).items || [];
  const find = name => lists.find(p => String(p.snippet?.title || '').startsWith(name));
  const memberCache = new Map();
  return {
    lists,
    async id(series, { create = C.createSeries } = {}) {
      if (!series) return null;
      let p = find(series.name);
      if (!p && create && series.desc) {
        p = await call('playlists?part=snippet,status', { method: 'POST', body: JSON.stringify({ snippet: { title: series.name, description: series.desc, defaultLanguage: 'ko' }, status: { privacyStatus: 'public' } }) });
        lists.push(p); console.log(`   재생목록 새로 만듦: ${series.name} (${p.id})`);
        memberCache.set(p.id, new Set());
        await new Promise(r => setTimeout(r, 8000));   // 12/7: 막 만든 재생목록에 바로 넣으면 404 — 잠깐 기다림
      }
      return p?.id || null;
    },
    url: id => id ? `https://www.youtube.com/playlist?list=${id}` : null,
    async has(pid, videoId) {
      if (!memberCache.has(pid)) {
        const set = new Set(); let tok = '';
        for (let i = 0; i < 4; i++) { const j = await call(`playlistItems?part=contentDetails&maxResults=50&playlistId=${pid}${tok ? `&pageToken=${tok}` : ''}`); (j.items || []).forEach(x => set.add(x.contentDetails?.videoId)); if (!j.nextPageToken) break; tok = j.nextPageToken; }
        memberCache.set(pid, set);
      }
      return memberCache.get(pid).has(videoId);
    },
    async add(pid, videoId) {
      await call('playlistItems?part=snippet', { method: 'POST', body: JSON.stringify({ snippet: { playlistId: pid, resourceId: { kind: 'youtube#video', videoId } } }) });
      memberCache.get(pid)?.add(videoId);
    },
  };
}
