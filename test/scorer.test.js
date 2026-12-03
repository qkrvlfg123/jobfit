/* ============================================================
   scorer.test.js — 매칭 점수 모듈 유닛 테스트
   ------------------------------------------------------------
   실행: node test/scorer.test.js
   의존성·빌드 단계 없음. node 표준 모듈(fs·path·vm)만 사용.

   scorer.js 와 synonyms.js 는 브라우저용 파일이라 window 전역에
   붙는다. 소스를 고치지 않고 돌리기 위해 vm 모듈로 window 를 갖춘
   컨텍스트를 만들어 두 파일을 그 안에서 평가한다.
   (index.html 과 같은 순서로 synonyms.js 를 먼저 로드)
   ============================================================ */
"use strict";

var fs = require("fs");
var path = require("path");
var vm = require("vm");

var ROOT = path.join(__dirname, "..");

function loadScorer() {
  var sandbox = { console: console };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  ["js/data/synonyms.js", "js/scorer.js"].forEach(function (rel) {
    var code = fs.readFileSync(path.join(ROOT, rel), "utf8");
    vm.runInContext(code, sandbox, { filename: rel });
  });
  if (!sandbox.window.JobFitScorer) {
    throw new Error("JobFitScorer 가 로드되지 않음");
  }
  return sandbox.window.JobFitScorer;
}

var S = loadScorer();

/* ---------- 최소 테스트 러너 ---------- */

var passed = 0;
var failed = [];
var currentGroup = "";

function group(name) {
  currentGroup = name;
  console.log("\n" + name);
}

function check(label, actual, expected) {
  var ok = actual === expected;
  if (ok) {
    passed++;
    console.log("  ok    " + label);
  } else {
    failed.push(currentGroup + " / " + label);
    console.log("  FAIL  " + label);
    console.log("        기대: " + JSON.stringify(expected));
    console.log("        실제: " + JSON.stringify(actual));
  }
}

function checkAtLeast(label, actual, min) {
  var ok = typeof actual === "number" && actual >= min;
  if (ok) {
    passed++;
    console.log("  ok    " + label + " (" + actual + ")");
  } else {
    failed.push(currentGroup + " / " + label);
    console.log("  FAIL  " + label);
    console.log("        기대: " + min + " 이상");
    console.log("        실제: " + JSON.stringify(actual));
  }
}

/* ---------- (a) 함의 규칙 ---------- */

group("(a) 함의 규칙 — pytorch 입력이 상위 역량으로 확장되는지");

var pytorchProfile = S.buildProfile({ form: { skills: "PyTorch" } });

check("pytorch 자체 보유", S.hasTerm(pytorchProfile.text, "pytorch"), true);
check("deep learning 보유 처리", S.hasTerm(pytorchProfile.text, "deep learning"), true);
check("machine learning 보유 처리", S.hasTerm(pytorchProfile.text, "machine learning"), true);
check("한글 표기 딥러닝으로도 조회", S.hasTerm(pytorchProfile.text, "딥러닝"), true);
check("확장되지 않은 역량은 미보유", S.hasTerm(pytorchProfile.text, "airflow"), false);

/* 함의를 적용하지 않는 경로(가산 판정용)에서는 확장되지 않아야 함 */
var pinnedOnlyPytorch = S.buildProfile({
  repos: [{ name: "torch-study", description: "pytorch 실습", language: "Python", topics: [] }],
  pinned: ["torch-study"]
});
check("pinnedDirect 는 함의 확장 없음", S.hasTerm(pinnedOnlyPytorch.pinnedDirect, "deep learning"), false);
check("pinnedDirect 는 직접 언급만 인정", S.hasTerm(pinnedOnlyPytorch.pinnedDirect, "pytorch"), true);

/* ---------- (b) 동의어 ---------- */

group("(b) 동의어 — 파이썬과 python 동일 처리");

check("한글 본문에서 python 조회", S.hasTerm(S.normalize("파이썬 3년 사용"), "python"), true);
check("영문 본문에서 파이썬 조회", S.hasTerm(S.normalize("python developer"), "파이썬"), true);
check("python3 표기도 같은 묶음", S.hasTerm(S.normalize("python3 스크립트"), "python"), true);
check("expand 가 파이썬을 포함", S.expand("파이썬").indexOf("python") !== -1, true);
check("expand 가 python 을 포함", S.expand("python").indexOf("파이썬") !== -1, true);
check("무관한 용어는 분리", S.hasTerm(S.normalize("파이썬"), "r"), false);

/* ---------- (c) scoreJob ---------- */

group("(c) scoreJob — 충족률에 따른 점수");

var fullJob = {
  id: "full",
  required: ["python", "sql"],
  preferred: ["docker"],
  keywords: ["git"]
};

/* 영문 용어 뒤에 한글 조사를 붙이지 않은 표기로 구성.
   조사가 붙는 경우는 아래 (e) 그룹에서 별도로 다룸. */
var fullProfile = S.buildProfile({
  resumeText: "데이터 분석 경력 정리: python, sql, docker 컨테이너, git 버전관리 사용 경험"
});

var fullResult = S.scoreJob(fullProfile, fullJob);

check("이력서 텍스트 인식", fullProfile.hasResume, true);
check("필수 2건 모두 충족", fullResult.matchedRequired.length, 2);
check("부족한 필수 없음", fullResult.missingRequired.length, 0);
checkAtLeast("required 전부 충족 시 높은 점수", fullResult.score, 90);

var noMatchJob = {
  id: "none",
  required: ["kubernetes", "spark"],
  preferred: ["airflow"],
  keywords: ["tableau"]
};

var unrelatedProfile = S.buildProfile({
  resumeText: "문학을 전공하며 소설을 읽고 독후감을 작성한 경험이 있음"
});

var noMatchResult = S.scoreJob(unrelatedProfile, noMatchJob);

/* 데이터가 없어서 0 이 되는 경로와 구분하기 위해 hasResume 를 먼저 확인 */
check("이력서는 있는 상태", unrelatedProfile.hasResume, true);
check("겹치는 항목 없음", noMatchResult.matched.length, 0);
check("하나도 충족하지 않으면 0점", noMatchResult.score, 0);

var emptyProfile = S.buildProfile({});
check("입력이 아예 없으면 0점", S.scoreJob(emptyProfile, fullJob).score, 0);

/* ---------- (d) 대표 repo 가산 ---------- */

group("(d) 대표 repo 가산 — 2건 이상 조건과 +6 상한");

var bonusJob = {
  id: "bonus",
  required: ["python", "sql", "docker", "airflow"],
  preferred: [],
  keywords: []
};

function pinnedProfile(description) {
  return S.buildProfile({
    resumeText: "데이터 분석 직무를 지원하며 python sql docker airflow 를 사용한 경험을 정리함",
    repos: [{ name: "pinned-proj", description: description, language: "Python", topics: [] }],
    pinned: ["pinned-proj"]
  });
}

/* language 가 Python 이라 repo 텍스트에는 python 이 항상 포함됨 */
var one = S.scoreJob(pinnedProfile("단일 역량만 언급"), bonusJob);
check("뒷받침 1건", one.pinnedTerms.length, 1);
check("1건이면 가산 없음", one.bonus, 0);

var two = S.scoreJob(pinnedProfile("sql 쿼리 작성"), bonusJob);
check("뒷받침 2건", two.pinnedTerms.length, 2);
check("2건이면 +4", two.bonus, 4);

var three = S.scoreJob(pinnedProfile("sql docker 사용"), bonusJob);
check("뒷받침 3건", three.pinnedTerms.length, 3);
check("3건이면 +6", three.bonus, 6);

var four = S.scoreJob(pinnedProfile("sql docker airflow 사용"), bonusJob);
check("뒷받침 4건", four.pinnedTerms.length, 4);
check("4건이어도 상한 +6", four.bonus, 6);

check("합계는 100 상한", S.scoreJob(pinnedProfile("sql docker airflow 사용"), bonusJob).score <= 100, true);

/* ---------- (e) 알려진 결함: 영문 용어 + 한글 조사 ---------- */

group("(e) 알려진 결함 — 영문 용어에 한글 조사가 붙으면 미인식");

/* containsForm 의 경계 검사가 라틴 용어 뒤에 공백 또는 문장 끝만 허용하므로
   "SQL로" "Python을" 같은 표기가 걸러진다. 한글 이력서에서 흔한 형태이고
   점수를 실제보다 낮게 만든다.
   아래 단정은 "고쳐야 할 목표"가 아니라 "현재 이렇게 동작함"을 고정한 기록.
   수정하면 전체 공고 점수가 바뀌므로 별도 판단이 필요하다.
   고칠 때의 수정 지점: scorer.js 의 containsForm 경계 패턴
   (공백 대신 "라틴·숫자·+#. 가 아닌 문자"를 경계로 인정). */

check("SQL(조사 없음) 인식", S.hasTerm(S.normalize("SQL"), "sql"), true);
check("SQL로 미인식 (현재 동작)", S.hasTerm(S.normalize("SQL로 집계"), "sql"), false);
check("Python을 미인식 (현재 동작)", S.hasTerm(S.normalize("Python을 사용"), "python"), false);
check("Docker를 미인식 (현재 동작)", S.hasTerm(S.normalize("Docker를 사용"), "docker"), false);
check("git으로 미인식 (현재 동작)", S.hasTerm(S.normalize("git으로 관리"), "git"), false);

/* 한글 표기는 부분 문자열로 비교하므로 조사가 붙어도 인식됨 */
check("한글 표기는 조사 영향 없음", S.hasTerm(S.normalize("파이썬과 함께"), "python"), true);

/* ---------- 결과 ---------- */

console.log("\n" + "-".repeat(52));
if (failed.length === 0) {
  console.log("통과 " + passed + "건 / 실패 0건");
} else {
  console.log("통과 " + passed + "건 / 실패 " + failed.length + "건");
  failed.forEach(function (f) { console.log("  - " + f); });
  process.exitCode = 1;
}
