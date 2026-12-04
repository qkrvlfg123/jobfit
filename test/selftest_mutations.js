/* ============================================================
   selftest_mutations.js — scorer.test.js 의 역방향 시험
   ------------------------------------------------------------
   실행: node test/selftest_mutations.js
   의존성·빌드 단계 없음. node 표준 모듈(fs·path·os·child_process)만 사용.

   유닛 테스트가 "통과 43건 / 실패 0건" 을 낸다는 사실만으로는 그 테스트가 무엇을
   막고 있는지 알 수 없다. 이 스크립트는 저장소 파일을 임시 폴더로 복사해 한 곳씩
   일부러 바꾸고 `test/scorer.test.js` 를 그대로 돌려, 실패가 나오는지 확인한다.

   잡히지 않는 변경은 테스트가 덮지 못하는 범위이므로 근거와 함께 아래에 남긴다.
   원본 파일은 바꾸지 않는다.
   ============================================================ */
"use strict";

var fs = require("fs");
var os = require("os");
var path = require("path");
var cp = require("child_process");

var ROOT = path.join(__dirname, "..");
var COPY = ["js", "test"];                 // 테스트에 필요한 폴더만 복사

var SCORER = "js/scorer.js";
var SYNONYMS = "js/data/synonyms.js";

function patch(tmp, rel, oldText, newText) {
  var file = path.join(tmp, rel);
  var src = fs.readFileSync(file, "utf8");
  var n = src.split(oldText).length - 1;
  if (n !== 1) throw new Error(rel + ": 바꿀 대상이 1개가 아니다 (" + n + "개)");
  fs.writeFileSync(file, src.split(oldText).join(newText), "utf8");
}

/* ---------- 바꾸는 사례 ---------- */

var CASES = [
  {
    id: "J01",
    desc: "필수 항목 가중치 0.6 → 0.4",
    expect: "잡힘",
    apply: function (tmp) {
      patch(tmp, SCORER, "required: 0.6, preferred: 0.3", "required: 0.4, preferred: 0.3");
    }
  },
  {
    id: "J02",
    desc: "우대 가중치와 키워드 가중치 맞바꿈",
    expect: "잡힘",
    apply: function (tmp) {
      patch(tmp, SCORER, "preferred: 0.3, keywords: 0.1", "preferred: 0.1, keywords: 0.3");
    }
  },
  {
    id: "J03",
    desc: "대표 repo 가산 상한 6 → 20",
    expect: "잡힘",
    apply: function (tmp) {
      patch(tmp, SCORER, "PINNED_BONUS_MAX = 6", "PINNED_BONUS_MAX = 20");
    }
  },
  {
    id: "J04",
    desc: "가산 조건 2건 이상 → 1건 이상",
    expect: "잡힘",
    apply: function (tmp) {
      patch(tmp, SCORER, "pinnedTerms.length >= 2", "pinnedTerms.length >= 1");
    }
  },
  {
    id: "J05",
    desc: "라틴 표기를 단어 경계 없이 부분 일치로",
    expect: "잡힘",
    apply: function (tmp) {
      patch(tmp, SCORER,
        "    if (LATIN_FORM_RE.test(form)) {",
        "    if (false) {");
    }
  },
  {
    id: "J06",
    desc: "점수 상한 100 제거",
    expect: "잡힘",
    apply: function (tmp) {
      patch(tmp, SCORER, "Math.min(100, Math.round(base * 100 + bonus))",
        "Math.round(base * 100 + bonus) + 5");
    }
  },
  {
    id: "J07",
    desc: "이력서·repo 없을 때 0점 처리 제거",
    expect: "잡힘",
    apply: function (tmp) {
      patch(tmp, SCORER, "var score = profile.hasResume || profile.repoCount",
        "var score = true");
    }
  },
  {
    id: "J08",
    desc: "동의어 사전에서 sql 묶음 삭제",
    expect: "잡힘",
    apply: function (tmp) {
      patch(tmp, SYNONYMS,
        '"sql": ["에스큐엘", "쿼리", "query", "mysql", "postgresql", "bigquery", "query 작성"],',
        "");
    }
  },
  {
    id: "J09",
    desc: "동의어 사전에 잘못된 표기 추가(sql 에 aid)",
    expect: "잡힘",
    apply: function (tmp) {
      patch(tmp, SYNONYMS, '"에스큐엘", "쿼리"', '"에스큐엘", "aid", "쿼리"');
    }
  },
  {
    id: "J10",
    desc: "충족 비율 계산의 분모를 고정값으로",
    expect: "잡힘",
    apply: function (tmp) {
      patch(tmp, SCORER, "return res.matched.length / total;",
        "return res.matched.length / 10;");
    }
  },
  {
    id: "J11",
    desc: "항목이 없을 때 충족 비율 1 → 0",
    expect: "잡힘",
    apply: function (tmp) {
      patch(tmp, SCORER, "    if (!total) return 1;", "    if (!total) return 0;");
    }
  },
  {
    id: "J12",
    desc: "정규화에서 소문자 변환 제거",
    expect: "잡힘",
    apply: function (tmp) {
      patch(tmp, SCORER, ".toLowerCase()", "");
    }
  },
  {
    id: "J13",
    desc: "역량 함의(IMPLIES) 확장 끔",
    expect: "잡힘",
    apply: function (tmp) {
      patch(tmp, SCORER, "  function augment(text) {", "  function augment(text) {\n    return text;");
    }
  },
  {
    id: "J14",
    desc: "부족 항목의 기대 상승폭 계산",
    expect: "잡힘",
    apply: function (tmp) {
      patch(tmp, SCORER, "gain: Math.round((WEIGHTS.required / reqTotal) * 100)",
        "gain: Math.round((WEIGHTS.required / reqTotal) * 50)");
    }
  },
  {
    id: "J15",
    desc: "화면 표시 문구(공고 카드 라벨)",
    expect: "덮이지 않음",
    apply: function (tmp) {
      var file = path.join(tmp, "js/app.js");
      if (!fs.existsSync(file)) throw new Error("js/app.js 가 없다");
      var src = fs.readFileSync(file, "utf8");
      fs.writeFileSync(file, src.replace("필수", "꼭필요"), "utf8");
    }
  },
  {
    id: "J16",
    desc: "공고 데이터의 필수 역량 한 건",
    expect: "덮이지 않음",
    apply: function (tmp) {
      var dir = path.join(tmp, "js/data");
      var jobs = fs.readdirSync(dir).filter(function (f) { return /job/i.test(f); });
      if (!jobs.length) throw new Error("공고 데이터 파일을 찾지 못했다");
      var file = path.join(dir, jobs[0]);
      var src = fs.readFileSync(file, "utf8");
      fs.writeFileSync(file, src.replace('"python"', '"cobol"'), "utf8");
    }
  }
];

/* 기대를 "덮이지 않음" 으로 둔 두 사례의 근거.

   J15 (화면 표시 문구) — 테스트 범위 밖.
     scorer.test.js 는 점수 계산 모듈(js/scorer.js, js/data/synonyms.js)만 vm 으로
     불러 검사한다. 화면을 그리는 js/app.js 는 DOM 이 있어야 돌아가므로, 라벨 문구가
     바뀌어도 이 테스트는 알지 못한다. 문구는 브라우저에서 눈으로 확인하는 쪽이다.

   J16 (공고 데이터) — 테스트가 쓰는 입력이 아니다.
     테스트는 공고를 파일에서 읽지 않고 각 케이스 안에서 직접 만든다. 그래야 데이터가
     늘거나 바뀔 때 점수 규칙 테스트가 깨지지 않는다. 바꿔 말해 공고 데이터의 내용
     자체는 검사 대상이 아니고, 이 사이트에서는 사람이 공고를 보고 적는 값이다.
*/

/* ---------- 실행 ---------- */

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  fs.readdirSync(src, { withFileTypes: true }).forEach(function (e) {
    var s = path.join(src, e.name), d = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(s, d);
    else if (e.isFile()) fs.copyFileSync(s, d);
  });
}

function makeCopy() {
  var tmp = fs.mkdtempSync(path.join(os.tmpdir(), "jobfit_selftest_"));
  COPY.forEach(function (rel) {
    var src = path.join(ROOT, rel);
    if (fs.existsSync(src)) copyDir(src, path.join(tmp, rel));
  });
  return tmp;
}

function rmrf(p) {
  try { fs.rmSync(p, { recursive: true, force: true }); } catch (e) { /* 무시 */ }
}

function runTests(tmp) {
  var r = cp.spawnSync(process.execPath, [path.join(tmp, "test", "scorer.test.js")],
    { cwd: tmp, encoding: "utf8", timeout: 600000 });
  return { code: r.status === 0 ? 0 : 1, out: (r.stdout || "") + (r.stderr || "") };
}

function firstFailure(out) {
  var lines = out.split(/\r?\n/);
  for (var i = 0; i < lines.length; i++) {
    if (/^\s*(FAIL|실패)/.test(lines[i]) || /실패\s+[1-9]/.test(lines[i])) {
      return lines[i].trim().slice(0, 46);
    }
  }
  return "-";
}

function pad(s, n) {
  s = String(s);
  /* 한글은 폭이 2 로 보이므로 대략 맞춘다 */
  var w = 0;
  for (var i = 0; i < s.length; i++) w += s.charCodeAt(i) > 0x2000 ? 2 : 1;
  return s + new Array(Math.max(1, n - w + 1)).join(" ");
}

function main() {
  var base = makeCopy();
  try {
    var r0 = runTests(base);
    if (r0.code !== 0) {
      console.log("바꾸지 않은 상태에서 이미 실패가 나온다:");
      console.log(r0.out.slice(-1200));
      return 1;
    }
  } finally {
    rmrf(base);
  }

  var rows = CASES.map(function (c) {
    var tmp = makeCopy();
    var res;
    try {
      c.apply(tmp);
      res = runTests(tmp);
    } finally {
      rmrf(tmp);
    }
    return {
      id: c.id, desc: c.desc, expect: c.expect,
      got: res.code ? "잡힘" : "덮이지 않음",
      first: res.code ? firstFailure(res.out) : "-"
    };
  });

  var width = rows.reduce(function (m, r) {
    var w = 0;
    for (var i = 0; i < r.desc.length; i++) w += r.desc.charCodeAt(i) > 0x2000 ? 2 : 1;
    return Math.max(m, w);
  }, 0);

  console.log("유닛 테스트 역방향 시험: 일부러 바꿨을 때의 결과\n");
  console.log(pad("ID", 5) + pad("바꾼 내용", width + 2) + pad("기대", 12) + pad("관측", 12) + "첫 실패");
  rows.forEach(function (r) {
    console.log(pad(r.id, 5) + pad(r.desc, width + 2) + pad(r.expect, 12) + pad(r.got, 12) + r.first);
  });

  var wrong = rows.filter(function (r) { return r.expect !== r.got; });
  var caught = rows.filter(function (r) { return r.got === "잡힘"; }).length;
  console.log("\n" + rows.length + "개 중 " + caught + "개를 테스트가 잡아냈다. 기대와 다른 사례 "
    + wrong.length + "개.");
  wrong.forEach(function (r) {
    console.log("  - " + r.id + " " + r.desc + ": 기대 " + r.expect + ", 관측 " + r.got);
  });
  return wrong.length ? 1 : 0;
}

process.exit(main());
