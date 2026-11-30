/* ============================================================
   store.js — localStorage 저장소 + 지원자 기본값
   저장 위치는 브라우저 한 곳. 네트워크 전송 코드 없음.
   ============================================================ */
(function () {
  "use strict";

  var PREFIX = "jobfit.v1.";
  var KEYS = {
    form: PREFIX + "form",
    resumeText: PREFIX + "resumeText",
    resumeMeta: PREFIX + "resumeMeta",
    pinned: PREFIX + "pinned",
    ghUser: PREFIX + "ghUser",
    repoCache: PREFIX + "repoCache",
    mode: PREFIX + "mode"
  };

  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }

  function clearAll() {
    try {
      Object.keys(KEYS).forEach(function (k) { localStorage.removeItem(KEYS[k]); });
      return true;
    } catch (e) {
      return false;
    }
  }

  function usedBytes() {
    var total = 0;
    try {
      Object.keys(KEYS).forEach(function (k) {
        var v = localStorage.getItem(KEYS[k]);
        if (v) total += v.length;
      });
    } catch (e) { /* 접근 차단 환경 */ }
    return total;
  }

  /* ---------- 폼 초기값 ----------
     개인정보는 레포·배포본에 포함하지 않음.
     js/data/profile.local.js (.gitignore / .vercelignore 대상)가 있으면
     그 값으로 초기값을 채우고, 없으면 빈 양식으로 시작. */
  var EMPTY_FORM = {
    name: "",
    github: "",
    email: "",
    targetRole: "",
    school: "",
    major: "",
    degree: "",
    gradStatus: "",
    experiences: [{ org: "", role: "", period: "", detail: "" }],
    projects: [{ name: "", desc: "", tech: "" }],
    skills: "",
    certs: "",
    language: "",
    intro: ""
  };

  var LOCAL = window.JOBFIT_PROFILE || {};
  var DEFAULT_FORM = Object.assign({}, EMPTY_FORM, LOCAL);
  delete DEFAULT_FORM.githubUser;

  window.JobFitStore = {
    KEYS: KEYS,
    DEFAULT_FORM: DEFAULT_FORM,
    read: read,
    write: write,
    clearAll: clearAll,
    usedBytes: usedBytes,

    getForm: function () {
      var saved = read(KEYS.form, null);
      if (!saved) return JSON.parse(JSON.stringify(DEFAULT_FORM));
      return Object.assign(JSON.parse(JSON.stringify(DEFAULT_FORM)), saved);
    },
    setForm: function (form) { return write(KEYS.form, form); },

    getResumeText: function () { return read(KEYS.resumeText, ""); },
    setResumeText: function (text) { return write(KEYS.resumeText, text); },

    getResumeMeta: function () { return read(KEYS.resumeMeta, null); },
    setResumeMeta: function (meta) { return write(KEYS.resumeMeta, meta); },

    getPinned: function () { return read(KEYS.pinned, []); },
    setPinned: function (list) { return write(KEYS.pinned, list); },

    getGhUser: function () { return read(KEYS.ghUser, LOCAL.githubUser || ""); },
    setGhUser: function (u) { return write(KEYS.ghUser, u); },

    getRepoCache: function () { return read(KEYS.repoCache, null); },
    setRepoCache: function (payload) { return write(KEYS.repoCache, payload); },

    getMode: function () { return read(KEYS.mode, "file"); },
    setMode: function (m) { return write(KEYS.mode, m); }
  };
})();
