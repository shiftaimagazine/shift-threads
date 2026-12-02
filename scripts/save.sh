#!/usr/bin/env bash
# 기록 저장 공통 (12/3 새로) — 쓰는 법: bash scripts/save.sh "커밋 메시지" 경로...
#   Claude 가 queue·replies 를 한 번에 push 하면 '카드 이미지'와 '댓글함'이 같이 깨어나는데,
#   push 로 깬 작업은 그 push 시점 커밋을 받아 돌기 때문에, 먼저 끝난 쪽이 status.json 을 올리면
#   뒤쪽의 'git pull --rebase' 가 status.json 충돌로 멈춤 → 기록이 안 남음.
#   11/30·12/2 댓글함: 답글은 올라갔는데 replies/done.json 이 안 남아 같은 답글이 다음 실행에 또 올라감.
# 그래서 충돌하면: 최신 main 으로 맞춘 뒤 이번 실행이 바꾼 파일만 다시 얹고,
#   요약 파일(status.json · drive-index.json)은 새로 만들고, 기록 JSON(replies/done.json · posted.json)은
#   통째로 덮지 않고 이번에 바뀐 항목만 얹어서 저장 (최대 3번).
set -u
MSG="$1"; shift
GENERATED=" status.json drive-index.json "
MERGE=" replies/done.json posted.json "
git config user.name "shift-threads-bot"; git config user.email "actions@users.noreply.github.com"
add() { for p in "$@"; do git add -A -- "$p" 2>/dev/null || true; done; }
gen() {
  node scripts/status.mjs || true
  case " $* " in *" drive-index.json "*) node scripts/drive-index.mjs || true ;; esac
}
gen "$@"; add "$@"
git diff --cached --quiet && { echo "저장할 변경 없음"; exit 0; }
git commit -q -m "$MSG"
C=$(git rev-parse HEAD)
if git pull -q --rebase && git push -q; then echo "저장함"; exit 0; fi

git rebase --abort 2>/dev/null || true
echo "기록 저장 충돌 → 최신 main 위에 이번 변경만 다시 얹음"
git -c core.quotePath=false diff --name-only "$C~1" "$C" > /tmp/save-changed.txt
for i in 1 2 3; do
  git fetch -q origin main && git reset -q --hard origin/main
  while IFS= read -r f; do
    [ -z "$f" ] && continue
    case "$GENERATED" in *" $f "*) continue ;; esac
    if [[ "$MERGE" == *" $f "* ]]; then
      git show "$C~1:$f" > /tmp/save-orig.json 2>/dev/null || echo '{}' > /tmp/save-orig.json
      git show "$C:$f" > /tmp/save-mine.json
      node -e "
        const fs=require('fs'),f=process.argv[1],r=p=>{try{return JSON.parse(fs.readFileSync(p,'utf8'))}catch{return {}}};
        const o=r('/tmp/save-orig.json'),m=r('/tmp/save-mine.json'),b=r(f);
        for(const k of Object.keys(m)) if(JSON.stringify(m[k])!==JSON.stringify(o[k])) b[k]=m[k];
        for(const k of Object.keys(o)) if(!(k in m)) delete b[k];
        fs.writeFileSync(f,JSON.stringify(b,null,1)+'\n');" "$f"
    elif git cat-file -e "$C:$f" 2>/dev/null; then
      mkdir -p "$(dirname "$f")"; git show "$C:$f" > "$f"
    else
      git rm -q --ignore-unmatch -- "$f"
    fi
  done < /tmp/save-changed.txt
  gen "$@"; add "$@"
  git diff --cached --quiet && { echo "최신 main 에 이미 들어 있음"; exit 0; }
  git commit -q -m "$MSG" && git push -q origin HEAD:main && { echo "다시 얹어 저장함 ($i번째)"; exit 0; }
  sleep 7
done
echo "3번 모두 실패"; exit 1
