/* ============================================================
   scorer.js — 매칭 점수 계산 모듈 (v1: 키워드/스킬 겹침)
   ------------------------------------------------------------
   교체 전략: app.js 는 아래 공개 인터페이스만 사용.
     JobFitScorer.buildProfile({ resumeText, form, repos, pinned })
     JobFitScorer.scoreJob(profile, job)
     JobFitScorer.scoreAll(profile, jobs)
     JobFitScorer.topGaps(profile, jobs, n)
   v2에서 임베딩 기반 의미 매칭으로 바꿀 때도 같은 시그니처를
   유지하면 UI 코드를 수정하지 않아도 됨.
   ============================================================ */
(function () {
  "use strict";

  var WEIGHTS = { required: 0.6, preferred: 0.3, keywords: 0.1 };
  var PINNED_BONUS_PER_TERM = 2;   // 대표 repo 가 뒷받침하는 역량 1건당 가산
  var PINNED_BONUS_MAX = 6;

  /* 함의 관계: 왼쪽 역량이 있으면 오른쪽 역량도 보유로 간주
     (딥러닝 경험은 머신러닝 경험을 포함하는 식의 상위 개념 연결) */
  var IMPLIES = {
    "pytorch": ["deep learning", "machine learning", "python"],
    "tensorflow": ["deep learning", "machine learning", "python"],
    "deep learning": ["machine learning"],
    "multimodal": ["deep learning", "machine learning"],
    "nlp": ["machine learning"],
    "computer vision": ["machine learning"],
    "hrv": ["biosignal", "time series"],
    "ppg": ["biosignal"],
    "ecg": ["biosignal"],
    "eeg": ["biosignal"],
    "biosignal": ["signal processing", "time series"],
    "medical imaging": ["computer vision", "healthcare"],
    "digital pathology": ["medical imaging", "healthcare"],
    "clinical data": ["healthcare"],
    "rwd": ["clinical data", "healthcare", "statistics"],
    "omop": ["clinical data"],
    "single cell": ["omics", "bioinformatics"],
    "ngs": ["omics", "bioinformatics"],
    "omics": ["bioinformatics"],
    "feature engineering": ["data preprocessing"],
    "model evaluation": ["statistics"],
    "mlops": ["data pipeline"],
    "airflow": ["data pipeline"],
    "spark": ["data pipeline"],
    "kubernetes": ["docker"],
    "paper implementation": ["research"]
  };

  /* ---------- 정규화 ---------- */
  function normalize(text) {
    if (!text) return "";
    return String(text)
      .toLowerCase()
      .replace(/[_\-/|,()[\]{}<>·•:;!?"'`~]+/g, " ")
      .replace(/[^0-9a-z가-힣+#.]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  /* ---------- 동의어 인덱스 (대표어 ↔ 표기 묶음) ---------- */
  var groups = [];     // [[form, form, ...], ...]
  var formToGroup = {}; // 정규화된 표기 -> group index

  (function buildIndex() {
    var dict = window.JOBFIT_SYNONYMS || {};
    Object.keys(dict).forEach(function (canonical) {
      var forms = [canonical].concat(dict[canonical] || []);
      var norm = [];
      forms.forEach(function (f) {
        var n = normalize(f);
        if (n && norm.indexOf(n) === -1) norm.push(n);
      });
      var gi = groups.push(norm) - 1;
      norm.forEach(function (n) {
        if (formToGroup[n] === undefined) formToGroup[n] = gi;
      });
    });
  })();

  /* 용어 -> 같은 뜻으로 볼 표기 목록 */
  function expand(term) {
    var n = normalize(term);
    if (!n) return [];
    var gi = formToGroup[n];
    if (gi !== undefined) return groups[gi];
    return [n];
  }

  /* 라틴 단어는 경계 검사, 한글은 부분 문자열 허용.

     경계를 공백·문장끝으로만 보면 한글 이력서에서 흔한 "sql로" "python을"
     "docker를" "git으로" 가 전부 미인식된다. 그래서 경계를 "라틴 토큰을
     이룰 수 없는 문자"로 판정한다. normalize() 를 지난 텍스트에는
     [0-9a-z가-힣+#. ] 만 남으므로 뒤에 붙은 조사가 경계로 인정된다.
     한편 "pythonic" 처럼 라틴 문자가 이어지는 경우는 여전히 미인식이고,
     "node.js" 는 . 을 토큰 문자로 두어 한 덩어리로 유지된다. */
  var LATIN_TOKEN = "0-9a-z+#.";
  var LATIN_FORM_RE = new RegExp("^[" + LATIN_TOKEN + " ]+$");

  function containsForm(haystack, form) {
    if (!form) return false;
    if (LATIN_FORM_RE.test(form)) {
      var esc = form.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      var boundary = "[^" + LATIN_TOKEN + "]";
      return new RegExp("(^|" + boundary + ")" + esc + "(" + boundary + "|$)").test(haystack);
    }
    return haystack.indexOf(form) !== -1;
  }

  function hasTerm(haystack, term) {
    var forms = expand(term);
    for (var i = 0; i < forms.length; i++) {
      if (containsForm(haystack, forms[i])) return true;
    }
    return false;
  }

  /* ---------- 프로필 생성 ---------- */
  function repoText(repo) {
    return [
      (repo.name || "").replace(/[-_]/g, " "),
      repo.description || "",
      repo.language || "",
      (repo.topics || []).join(" ")
    ].join(" ");
  }

  function formText(form) {
    if (!form) return "";
    var parts = [
      form.name, form.targetRole, form.school, form.major, form.degree,
      form.gradStatus, form.skills, form.certs, form.language, form.intro
    ];
    (form.experiences || []).forEach(function (e) {
      parts.push(e.org, e.role, e.period, e.detail);
    });
    (form.projects || []).forEach(function (p) {
      parts.push(p.name, p.desc, p.tech);
    });
    return parts.filter(Boolean).join(" ");
  }

  /* 함의 관계를 적용해 상위 개념 역량을 텍스트에 덧붙임 */
  function augment(text) {
    if (!text) return "";
    var extra = [];
    Object.keys(IMPLIES).forEach(function (src) {
      if (hasTerm(text, src)) {
        IMPLIES[src].forEach(function (dst) {
          if (extra.indexOf(dst) === -1) extra.push(dst);
        });
      }
    });
    return extra.length ? text + " " + extra.join(" ") : text;
  }

  function buildProfile(input) {
    input = input || {};
    var repos = input.repos || [];
    var pinned = input.pinned || [];
    var pinnedRepos = repos.filter(function (r) { return pinned.indexOf(r.name) !== -1; });

    var resumePart = [input.resumeText || "", formText(input.form)].join(" ");
    var pinnedPart = pinnedRepos.map(repoText).join(" ");
    var allRepoPart = repos.map(repoText).join(" ");

    return {
      strategy: "keyword-overlap-v1",
      text: augment(normalize(resumePart + " " + allRepoPart)),
      resumeOnly: augment(normalize(resumePart)),
      /* 가산 판정은 함의 확장 없이 대표 repo 가 직접 언급한 역량만 사용 */
      pinnedDirect: normalize(pinnedPart),
      hasResume: normalize(resumePart).length > 30,
      repoCount: repos.length,
      pinnedCount: pinnedRepos.length
    };
  }

  /* ---------- 공고 1건 점수 ---------- */
  function evaluateList(profile, list) {
    var matched = [], missing = [], pinnedBacked = [], onlyPinned = [];
    (list || []).forEach(function (term) {
      if (hasTerm(profile.text, term)) {
        matched.push(term);
        if (profile.pinnedDirect && hasTerm(profile.pinnedDirect, term)) {
          pinnedBacked.push(term);
          if (!hasTerm(profile.resumeOnly, term)) onlyPinned.push(term);
        }
      } else {
        missing.push(term);
      }
    });
    return {
      matched: matched, missing: missing,
      pinnedBacked: pinnedBacked, onlyPinned: onlyPinned
    };
  }

  function coverage(res, list) {
    var total = (list || []).length;
    if (!total) return 1;
    return res.matched.length / total;
  }

  function scoreJob(profile, job) {
    var req = evaluateList(profile, job.required);
    var pref = evaluateList(profile, job.preferred);
    var kw = evaluateList(profile, job.keywords);

    var base =
      WEIGHTS.required * coverage(req, job.required) +
      WEIGHTS.preferred * coverage(pref, job.preferred) +
      WEIGHTS.keywords * coverage(kw, job.keywords);

    var pinnedTerms = req.pinnedBacked.concat(pref.pinnedBacked, kw.pinnedBacked);
    var onlyPinned = req.onlyPinned.concat(pref.onlyPinned, kw.onlyPinned);
    /* 언어 한 가지만 겹치는 수준은 가산 제외: 2건 이상 뒷받침될 때만 반영 */
    var bonus = pinnedTerms.length >= 2
      ? Math.min(PINNED_BONUS_MAX, pinnedTerms.length * PINNED_BONUS_PER_TERM)
      : 0;

    var score = profile.hasResume || profile.repoCount
      ? Math.min(100, Math.round(base * 100 + bonus))
      : 0;

    /* "이거 채우면 점수↑" — 부족 항목의 기대 상승폭 */
    var suggestions = [];
    var reqTotal = (job.required || []).length;
    var prefTotal = (job.preferred || []).length;
    req.missing.forEach(function (t) {
      suggestions.push({ term: t, kind: "필수", gain: Math.round((WEIGHTS.required / reqTotal) * 100) });
    });
    pref.missing.forEach(function (t) {
      suggestions.push({ term: t, kind: "우대", gain: Math.round((WEIGHTS.preferred / prefTotal) * 100) });
    });
    suggestions.sort(function (a, b) { return b.gain - a.gain; });

    return {
      job: job,
      score: score,
      matched: req.matched.concat(pref.matched),
      matchedRequired: req.matched,
      missingRequired: req.missing,
      missingPreferred: pref.missing,
      matchedKeywords: kw.matched,
      pinnedTerms: pinnedTerms,
      onlyPinnedTerms: onlyPinned,
      bonus: bonus,
      suggestions: suggestions.slice(0, 3)
    };
  }

  function scoreAll(profile, jobs) {
    return (jobs || []).map(function (j) { return scoreJob(profile, j); })
      .sort(function (a, b) { return b.score - a.score; });
  }

  /* ---------- 전체 공고에서 가장 자주 빠지는 역량 ---------- */
  function topGaps(profile, jobs, n) {
    var count = {};
    (jobs || []).forEach(function (job) {
      var r = scoreJob(profile, job);
      r.missingRequired.forEach(function (t) {
        count[t] = (count[t] || 0) + 2;   // 필수 가중
      });
      r.missingPreferred.forEach(function (t) {
        count[t] = (count[t] || 0) + 1;
      });
    });
    return Object.keys(count)
      .map(function (t) { return { term: t, weight: count[t] }; })
      .sort(function (a, b) { return b.weight - a.weight; })
      .slice(0, n || 8);
  }

  window.JobFitScorer = {
    version: "1.0.0",
    strategy: "keyword-overlap-v1",
    weights: WEIGHTS,
    normalize: normalize,
    expand: expand,
    hasTerm: hasTerm,
    buildProfile: buildProfile,
    scoreJob: scoreJob,
    scoreAll: scoreAll,
    topGaps: topGaps
  };
})();
