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

// 채널별 끝 줄·기본 태그 (업로드 두 프로그램과 이미 올린 편 고치기(youtube-meta.mjs)가 같이 씀)
export const CHANNELS = {
  ai: {
    id: 'UCWzwTQoe0q2IdwZV6BuopVw', name: '시프트 AI', tokenEnv: 'YT_REFRESH_TOKEN', category: '28', brand: '#SHIFTAI',
    footer: ['🔔 써 보고 고른 무료 AI 도구·자료, 결과부터 보여 드려요. 검색 말고 SHIFT, 구독해 두세요!', '🛠 무료 도구·튜토리얼 shiftaimagazine.com'],
    strip: [/^🔔 .*구독해 두세요/, /^(📰 기사 전문|🛠 무료 도구·튜토리얼) shiftaimagazine\.com\s*$/],
    baseTags: ['SHIFT AI', '시프트 AI', 'AI 활용', '무료 AI'],
  },
  play: {
    id: 'UCjZ398yiclS8zPeJ-kbEWYg', name: '시프트 플레이', tokenEnv: 'YT_PLAY_REFRESH_TOKEN', category: '20', brand: '#SHIFTPLAY',
    footer: ['🔔 게임 속 숫자를 현실로 계산하는 SHIFT PLAY — 매일 저녁 6시에 올라와요. 구독해 두면 다음 계산도 받아 봐요', '🕹 설치 없이 바로 한 판 play.shiftaimagazine.com', '📸 인스타그램 @shift_play_magazine'],
    strip: [/^🔔 /, /SHIFT PLAY — 매일/, /^📸 인스타그램 @shift_play_magazine/, /^🕹 설치 없이 바로 한 판/],
    baseTags: ['SHIFT PLAY', '시프트 플레이', '게임 계산'],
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
const tokens = s => noEmoji(s).toLowerCase().split(/[^0-9a-z가-힣]+/).filter(t => t.length >= 2);

// ── 1) 검색어 찾기 ──
function dictHits(channel, text) {
  const out = [];
  for (const e of dict()[channel] || []) {
    const re = new RegExp(e.re || [e.k, ...(e.v || [])].map(esc).join('|'), 'giu');
    const m = [...text.matchAll(re)];
    if (m.length) out.push({ k: e.k, v: e.v || [], parent: e.parent || null, idx: m[0].index, count: m.length, src: 'dict' });
  }
  return out;
}
function patternHits(text) {   // 'Mixamo(믹사모)' · '믹사모(Mixamo)' 처럼 영어·한글을 나란히 쓴 이름
  const out = new Map();
  const add = (ko, en, idx) => {
    ko = ko.trim(); en = en.trim();
    if (ko.length < 2 || en.length < 2 || /^(확인|포함|팩|예|주의|무료|공식|가정|출처|참고)/.test(ko)) return;
    const key = ko.toLowerCase();
    const o = out.get(key) || { k: ko, v: [en], parent: null, idx, count: 0, src: 'pattern' };
    o.count++; out.set(key, o);
  };
  for (const m of text.matchAll(/([A-Z][A-Za-z0-9.+\-]*(?: [A-Z0-9][A-Za-z0-9.+\-]*){0,3})\(([가-힣][가-힣0-9]*(?: [가-힣0-9]+){0,2})\)/g)) add(m[2], m[1], m.index);
  for (const m of text.matchAll(/([가-힣][가-힣0-9]*(?: [가-힣0-9]+){0,2})\(([A-Z][A-Za-z0-9.+\-]*(?: [A-Za-z0-9.+\-]+){0,3})\)/g)) add(m[1], m[2], m.index);
  return [...out.values()];
}
function titleLatin(title) {   // 제목 끝의 영어 게임 이름 (예: '… 💨 Fart Together')
  const t = noEmoji(title);
  const m = t.match(/([A-Z][A-Za-z0-9'’:&!\-]*(?: [A-Za-z0-9'’:&!\-]+){0,5})\s*$/);
  if (!m || m[1].length < 4 || /^(OK|AI|PC|TOP\d*)$/i.test(m[1])) return null;
  return { k: m[1], v: [], parent: null, idx: t.length - m[1].length, count: 1, src: 'title-en' };
}
export function findKeywords(channel, title, body) {
  const t = clean(title), all = `${t}\n${clean(body)}`;
  const inTitle = [...dictHits(channel, t), ...patternHits(t)];
  const tl = channel === 'play' ? titleLatin(t) : null;
  if (tl && !inTitle.some(e => norm(e.k) === norm(tl.k))) inTitle.push(tl);
  const inAll = [...dictHits(channel, all), ...patternHits(all)];
  // 같은 대상이 사전·괄호 둘 다로 잡히거나('믹사모'), 긴 이름 안에 짧은 이름이 들어 있으면('클로드 코드' ⊃ '클로드') 하나만
  const uniq = arr => {
    const out = [];
    for (const e of [...arr].sort((a, b) => (a.src === 'dict' ? 0 : 1) - (b.src === 'dict' ? 0 : 1))) {
      if (out.some(x => norm(x.k) === norm(e.k) || x.v.some(v => norm(v) === norm(e.k)) || e.v.some(v => norm(v) === norm(x.k)))) continue;
      out.push(e);
    }
    return out;
  };
  let primary = null;
  const titleHits = uniq(inTitle).sort((a, b) => a.idx - b.idx);
  if (titleHits.length) {
    // 제목 안에서는 '망나뇽'(자식)이 '포켓몬'(부모)보다 앞서도록: 자식이 있으면 자식
    primary = titleHits.find(e => e.parent) || titleHits[0];
  } else {
    const bodyHits = uniq(inAll).filter(e => e.src === 'dict' || e.count >= 2).sort((a, b) => b.count - a.count || a.idx - b.idx);
    primary = bodyHits[0] || null;
  }
  const secondary = uniq(inAll).filter(e => primary && norm(e.k) !== norm(primary.k)).sort((a, b) => a.idx - b.idx);
  if (primary?.parent && !secondary.some(e => e.k === primary.parent)) {
    const p = (dict()[channel] || []).find(e => e.k === primary.parent);
    if (p) secondary.unshift({ k: p.k, v: p.v || [], parent: null, idx: 0, count: 0, src: 'dict' });
  }
  return { primary, secondary: secondary.slice(0, 3) };
}
const variantsOf = e => [e.k, ...(e.v || [])];
const displayOf = e => {
  const en = (e.v || []).find(v => !hasHangul(v));
  return hasHangul(e.k) && en && !/\s/.test(e.k + en) && e.k.length + en.length <= 14 ? `${e.k}(${en})` : e.k;
};
const inText = (e, s) => variantsOf(e).some(v => norm(s).includes(norm(v)));

// ── 2) 제목 ──
export function buildTitle(title, primary) {
  const t = clean(title).replace(/\s+/g, ' ').trim();
  if (!primary || inText(primary, t)) return t.slice(0, 100);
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
export async function build({ channel, title, text, footer, brand, baseTags, strip, useSuggest = true }) {
  const C = CHANNELS[channel] || {};
  footer ??= C.footer || []; brand ??= C.brand; baseTags ??= C.baseTags || []; strip ??= C.strip || [];
  const D = dict();
  const igRe = new RegExp(D.ig_only_lines, 'i');
  const lines = clean(text).split('\n');
  const capTags = [];
  const body = [];
  const footerNorm = new Set(footer.map(norm));
  for (const l of lines) {
    const hs = l.match(/#[^\s#]+/g);
    if (hs && l.replace(/#[^\s#]*/g, '').trim() === '') { for (const h of hs) capTags.push(h.replace(/[.,!?)]+$/, '')); continue; }   // 해시태그만 있는 줄
    if (/^#\s*$/.test(l.trim())) continue;
    if (igRe.test(l)) continue;                     // 인스타 전용 줄 (DM·프로필 링크·팔로우)
    if (footerNorm.has(norm(l)) || strip.some(re => re.test(l.trim()))) continue;   // 끝 줄은 아래에서 한 번만
    body.push(l);
  }
  const { primary, secondary } = findKeywords(channel, title, body.join('\n'));
  const newTitle = buildTitle(title, primary);
  // 설명 첫 줄: 원래 첫 줄이 제목과 거의 같으면(인스타 캡션 첫 줄) 바꿈 → 검색어가 들어간 제목 문장
  while (body.length && !body[0].trim()) body.shift();
  const firstLine = noEmoji(newTitle);
  if (body.length) {
    const a = new Set(tokens(body[0])), b = new Set(tokens(title));
    const overlap = [...a].filter(x => b.has(x)).length / Math.max(1, Math.min(a.size, b.size));
    if (overlap >= 0.6 || norm(body[0]) === norm(firstLine)) body.shift();
  }
  const desc = [firstLine, '', ...body.join('\n').replace(/\n{3,}/g, '\n\n').trim().split('\n')];
  // 해시태그 (5개 이하, 넓은 말 빼고 구체적인 말부터)
  const drop = new Set(D.drop_hashtags.map(h => h.toLowerCase()));
  const hashtags = [];
  const addH = h => { if (!h) return; h = '#' + String(h).replace(/^#/, '').replace(/\s+/g, ''); if (h.length < 3 || drop.has(h.toLowerCase())) return; if (!hashtags.some(x => x.toLowerCase() === h.toLowerCase())) hashtags.push(h); };
  if (primary) { addH(primary.k); const en = primary.v.find(v => !hasHangul(v)); if (en && primary.src === 'dict') addH(en); }
  for (const e of secondary.slice(0, 1)) addH(e.k);
  const brandTag = brand || (channel === 'play' ? '#SHIFTPLAY' : '#SHIFTAI');
  const isBrand = h => /^#?(shift ?ai|shift ?play|시프트 ?(ai|플레이))$/i.test(String(h).trim());
  for (const h of capTags) { if (hashtags.length >= 4) break; if (!isBrand(h)) addH(h); }
  while (hashtags.length > 4) hashtags.pop();
  addH(brandTag);
  const description = [...desc, '', ...footer, '', hashtags.join(' ')].join('\n').replace(/\n{3,}/g, '\n\n').replace(/[<>]/g, '').trim().slice(0, 4900);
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
    suggested = sug.filter(s => {
      if (norm(s) === base) return false;
      const rest = tokens(s).filter(x => !tokens(primary.k).includes(x));
      return rest.length && rest.some(x => content.has(x) || [...content].some(c => c.length >= 2 && (c.includes(x) || x.includes(c))));
    }).slice(0, 5);
    suggested.forEach(addT);
  }
  for (const h of capTags) addT(h);
  baseTags.forEach(t => addT(t, true));
  while (tags.join(',').length > 450) tags.pop();
  return { title: newTitle, description, tags, hashtags, keyword: primary ? primary.k : null, keywordFrom: primary?.src || null, suggested, titleChanged: newTitle !== clean(title).replace(/\s+/g, ' ').trim() };
}
