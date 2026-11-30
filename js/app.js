/* ============================================================
   app.js — 화면 조립: 탭 이동, 필터, 공고 렌더링, 점수 표시
   데이터: JOBFIT_FIELDS / JOBFIT_JOBS / JOBFIT_LEVELS
   점수: JobFitScorer (키워드 겹침 v1, 교체 가능)
   ============================================================ */
(function () {
  "use strict";

  var S = window.JobFitStore;
  var FIELDS = window.JOBFIT_FIELDS || [];
  var JOBS = window.JOBFIT_JOBS || [];
  var LEVELS = window.JOBFIT_LEVELS || [];

  var state = {
    fields: [],          // 비어 있으면 전체
    levels: [],          // 비어 있으면 전체
    view: "grouped",
    profile: null,
    results: []
  };

  function $(sel) { return document.querySelector(sel); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function fieldOf(key) {
    return FIELDS.filter(function (f) { return f.key === key; })[0] || null;
  }
  function levelCls(level) {
    var l = LEVELS.filter(function (x) { return x.key === level; })[0];
    return l ? l.cls : "";
  }
  function won(n) { return n.toLocaleString("ko-KR"); }

  /* 공고 salary 없으면 분야 기본값 사용 */
  function salaryOf(job) {
    if (job.salary) return { s: job.salary, fromField: false };
    var f = fieldOf(job.field);
    return { s: f ? f.defaultSalary : null, fromField: true };
  }

  /* ---------- 탭 ---------- */
  function initTabs() {
    var tabs = document.querySelectorAll(".tab");
    tabs.forEach(function (t) {
      t.addEventListener("click", function () {
        tabs.forEach(function (x) {
          var on = x === t;
          x.classList.toggle("is-active", on);
          x.setAttribute("aria-selected", on ? "true" : "false");
        });
        document.querySelectorAll(".panel").forEach(function (p) {
          p.classList.toggle("is-active", p.id === "panel-" + t.dataset.tab);
        });
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });
  }

  /* ---------- 상단 상태 ---------- */
  function renderStatus() {
    var strip = $("#statusStrip");
    strip.textContent = "";
    var p = state.profile || {};
    var items = [
      { label: p.hasResume ? "이력서 입력됨" : "이력서 미입력", on: !!p.hasResume },
      { label: "공개 repo " + (p.repoCount || 0) + "개", on: (p.repoCount || 0) > 0 },
      { label: "대표 repo " + (p.pinnedCount || 0) + "개", on: (p.pinnedCount || 0) > 0 },
      { label: "공고 " + JOBS.length + "개", on: false }
    ];
    items.forEach(function (i) {
      strip.appendChild(el("span", "status-pill" + (i.on ? " on" : ""), i.label));
    });
  }

  /* ---------- 필터 ---------- */
  function buildFilters() {
    var fieldBox = $("#fieldFilters");
    fieldBox.textContent = "";
    var all = el("button", "chip-btn is-on", "전체");
    all.addEventListener("click", function () { state.fields = []; refresh(); });
    fieldBox.appendChild(all);
    FIELDS.forEach(function (f) {
      var b = el("button", "chip-btn", "[" + f.no + "] " + f.label);
      b.addEventListener("click", function () {
        var i = state.fields.indexOf(f.key);
        if (i === -1) state.fields.push(f.key); else state.fields.splice(i, 1);
        refresh();
      });
      b.dataset.field = f.key;
      fieldBox.appendChild(b);
    });

    var lvBox = $("#levelFilters");
    lvBox.textContent = "";
    var allLv = el("button", "chip-btn is-on", "전체");
    allLv.addEventListener("click", function () { state.levels = []; refresh(); });
    lvBox.appendChild(allLv);
    LEVELS.forEach(function (l) {
      var b = el("button", "chip-btn", l.key);
      b.title = l.desc;
      b.dataset.level = l.key;
      b.addEventListener("click", function () {
        var i = state.levels.indexOf(l.key);
        if (i === -1) state.levels.push(l.key); else state.levels.splice(i, 1);
        refresh();
      });
      lvBox.appendChild(b);
    });

    document.querySelectorAll("#viewFilters .chip-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        state.view = b.dataset.view;
        refresh();
      });
    });
  }

  function syncFilterChips() {
    var fieldBox = $("#fieldFilters");
    fieldBox.children[0].classList.toggle("is-on", state.fields.length === 0);
    Array.prototype.forEach.call(fieldBox.children, function (b) {
      if (b.dataset.field) b.classList.toggle("is-on", state.fields.indexOf(b.dataset.field) !== -1);
    });
    var lvBox = $("#levelFilters");
    lvBox.children[0].classList.toggle("is-on", state.levels.length === 0);
    Array.prototype.forEach.call(lvBox.children, function (b) {
      if (b.dataset.level) b.classList.toggle("is-on", state.levels.indexOf(b.dataset.level) !== -1);
    });
    document.querySelectorAll("#viewFilters .chip-btn").forEach(function (b) {
      b.classList.toggle("is-on", b.dataset.view === state.view);
    });
  }

  function passFilter(job) {
    if (state.fields.length && state.fields.indexOf(job.field) === -1) return false;
    if (state.levels.length && state.levels.indexOf(job.level) === -1) return false;
    return true;
  }

  /* ---------- 공고 카드 ---------- */
  function kwLine(label, terms, cls) {
    if (!terms || !terms.length) return null;
    var line = el("div", "kw-line");
    line.appendChild(el("span", "kw-label", label));
    var tags = el("div", "kw-tags");
    terms.forEach(function (t) { tags.appendChild(el("span", "kw " + cls, t)); });
    line.appendChild(tags);
    return line;
  }

  function jobCard(res) {
    var job = res.job;
    var f = fieldOf(job.field);
    var card = el("article", "job");

    /* 상단: 제목 + 점수 */
    var top = el("div", "job-top");
    var left = el("div");
    var h = el("h3", "job-title");
    var a = el("a", null, job.title);
    a.href = job.url; a.target = "_blank"; a.rel = "noopener";
    h.appendChild(a);
    left.appendChild(h);
    left.appendChild(el("p", "job-company", job.company + (job.source ? " · " + job.source : "")));
    top.appendChild(left);

    var scoreWrap = el("div", "score-wrap");
    var num = el("div", "score-num", String(res.score));
    num.appendChild(el("small", null, "점"));
    scoreWrap.appendChild(num);
    var bar = el("div", "score-bar");
    var fill = el("i");
    fill.style.width = Math.max(2, res.score) + "%";
    bar.appendChild(fill);
    scoreWrap.appendChild(bar);
    top.appendChild(scoreWrap);
    card.appendChild(top);

    /* 배지 */
    var badges = el("div", "job-badges");
    if (f) badges.appendChild(el("span", "badge", "[" + f.no + "] " + f.label));
    badges.appendChild(el("span", "badge " + levelCls(job.level), job.level));
    var sal = salaryOf(job);
    if (sal.s) {
      var txt = "추정 연봉 " + won(sal.s.min) + "~" + won(sal.s.max) + "만원";
      var b = el("span", "badge salary", txt + (sal.fromField ? " (분야 기본값)" : ""));
      b.title = sal.s.basis;
      badges.appendChild(b);
    }
    if (res.bonus > 0) badges.appendChild(el("span", "badge", "대표 repo 가산 +" + res.bonus));
    card.appendChild(badges);

    /* 메타 */
    var meta = el("div", "job-meta");
    [job.location, job.experience, sal.s ? sal.s.basis : ""].filter(Boolean)
      .forEach(function (t) { meta.appendChild(el("span", null, t)); });
    card.appendChild(meta);
    card.appendChild(el("p", "salary-tail", "연봉은 시장 추정치, 협의·회사별 상이." +
      (job.companyAvg ? " 회사 평균 " + won(job.companyAvg.value) + "만원 — " +
        job.companyAvg.source + ", " + job.companyAvg.caveat + "." : "")));

    /* 키워드 매칭 */
    var kwBlock = el("div", "kw-block");
    var okTerms = res.matchedRequired.concat(res.matchedKeywords);
    var lines = [
      kwLine("겹치는 스킬", okTerms, "ok"),
      kwLine("부족 · 필수", res.missingRequired, "bad"),
      kwLine("부족 · 우대", res.missingPreferred, ""),
      kwLine("대표 repo 근거", res.onlyPinnedTerms, "ok")
    ].filter(Boolean);
    if (!lines.length) {
      kwBlock.appendChild(el("p", "muted small", "이력서를 입력하면 겹치는 스킬과 부족한 키워드가 표시됨."));
    }
    lines.forEach(function (l) { kwBlock.appendChild(l); });

    if (res.suggestions.length) {
      var sug = el("div", "suggest");
      sug.appendChild(document.createTextNode("이거 채우면 점수↑ "));
      res.suggestions.forEach(function (s, i) {
        var b = el("b", null, s.term + "(" + s.kind + " +" + s.gain + ")");
        sug.appendChild(b);
        if (i < res.suggestions.length - 1) sug.appendChild(document.createTextNode(" · "));
      });
      kwBlock.appendChild(sug);
    }
    card.appendChild(kwBlock);

    if (job.note) card.appendChild(el("p", "job-note", job.note));
    return card;
  }

  /* ---------- 렌더 ---------- */
  function renderJobs() {
    var area = $("#jobsArea");
    area.textContent = "";
    var visible = state.results.filter(function (r) { return passFilter(r.job); });

    if (!visible.length) {
      area.appendChild(el("p", "empty", "선택한 필터에 해당하는 공고 없음."));
      return;
    }

    if (state.view === "flat") {
      var list = el("div", "job-list");
      visible.forEach(function (r) { list.appendChild(jobCard(r)); });
      area.appendChild(list);
      return;
    }

    FIELDS.forEach(function (f) {
      var rows = visible.filter(function (r) { return r.job.field === f.key; });
      if (!rows.length) return;
      var sec = el("section", "field-section");
      var head = el("div", "field-head");
      head.appendChild(el("span", "field-no", "[" + f.no + "]"));
      head.appendChild(el("h2", null, f.label));
      head.appendChild(el("span", "field-salary", f.roles + " · 기본 추정 " +
        won(f.defaultSalary.min) + "~" + won(f.defaultSalary.max) + "만원"));
      sec.appendChild(head);
      var list2 = el("div", "job-list");
      rows.forEach(function (r) { list2.appendChild(jobCard(r)); });
      sec.appendChild(list2);
      area.appendChild(sec);
    });
  }

  function renderSummary() {
    var p = state.profile;
    var avg = state.results.length
      ? Math.round(state.results.reduce(function (s, r) { return s + r.score; }, 0) / state.results.length)
      : 0;
    var best = state.results[0];
    var txt = [];
    if (!p.hasResume && !p.repoCount) {
      txt.push("이력서 입력 또는 깃허브 레포 로드 전. 1단계·2단계를 먼저 진행.");
    } else {
      txt.push("평균 " + avg + "점");
      if (best) txt.push("최고 " + best.score + "점 · " + best.job.company + " " + best.job.title);
      txt.push("매칭 방식 " + window.JobFitScorer.strategy);
    }
    $("#matchSummary").textContent = txt.join(" · ");

    var gapRow = $("#globalGaps");
    gapRow.textContent = "";
    var gaps = window.JobFitScorer.topGaps(state.profile, JOBS, 10);
    if (!gaps.length) {
      gapRow.appendChild(el("span", "muted small", "부족한 핵심 키워드 없음."));
      return;
    }
    gapRow.appendChild(el("span", "kw-label", "자주 빠지는 역량"));
    gaps.forEach(function (g) {
      gapRow.appendChild(el("span", "kw bad", g.term));
    });
  }

  /* ---------- 갱신 ---------- */
  function rebuildProfile() {
    var repos = window.JobFitGithub ? window.JobFitGithub.getRepos() : [];
    state.profile = window.JobFitScorer.buildProfile({
      resumeText: S.getResumeText(),
      form: S.getForm(),
      repos: repos,
      pinned: S.getPinned()
    });
    state.results = window.JobFitScorer.scoreAll(state.profile, JOBS);
  }

  function refresh() {
    syncFilterChips();
    renderStatus();
    renderSummary();
    renderJobs();
  }

  function init() {
    initTabs();
    buildFilters();
    window.JobFitResume.init();
    window.JobFitGithub.init();
    rebuildProfile();
    refresh();

    document.addEventListener("jobfit:profile-changed", function () {
      rebuildProfile();
      refresh();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
