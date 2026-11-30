/* ============================================================
   github.js — 2단계: 깃허브 공개 레포 포트폴리오
   인증 없이 public API 호출, 결과는 localStorage 캐시(6시간).
   대표 프로젝트로 선택한 repo 는 상단 고정 + 매칭 가중치 가산.
   ============================================================ */
(function () {
  "use strict";

  var S = window.JobFitStore;
  var CACHE_TTL = 6 * 60 * 60 * 1000;
  var repos = [];

  function $(sel) { return document.querySelector(sel); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function notify() {
    document.dispatchEvent(new CustomEvent("jobfit:profile-changed"));
  }

  function apiUrl(user) {
    return "https://api.github.com/users/" + encodeURIComponent(user) +
      "/repos?sort=updated&per_page=100";
  }

  function slim(r) {
    return {
      name: r.name,
      description: r.description || "",
      language: r.language || "",
      stars: r.stargazers_count || 0,
      updated: r.updated_at || "",
      url: r.html_url,
      topics: r.topics || [],
      fork: !!r.fork
    };
  }

  function daysAgo(iso) {
    if (!iso) return "";
    var d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
    if (d <= 0) return "오늘 업데이트";
    if (d < 30) return d + "일 전 업데이트";
    if (d < 365) return Math.floor(d / 30) + "개월 전 업데이트";
    return Math.floor(d / 365) + "년 전 업데이트";
  }

  function setMeta(text) { $("#ghMeta").textContent = text; }

  function sortRepos(list) {
    var pinned = S.getPinned();
    return list.slice().sort(function (a, b) {
      var pa = pinned.indexOf(a.name) !== -1 ? 1 : 0;
      var pb = pinned.indexOf(b.name) !== -1 ? 1 : 0;
      if (pa !== pb) return pb - pa;
      return new Date(b.updated) - new Date(a.updated);
    });
  }

  function render() {
    var grid = $("#repoGrid");
    grid.textContent = "";
    if (!repos.length) {
      grid.appendChild(el("p", "empty", "표시할 공개 레포 없음."));
      return;
    }
    var pinned = S.getPinned();
    sortRepos(repos).forEach(function (r) {
      var isPinned = pinned.indexOf(r.name) !== -1;
      var card = el("article", "repo" + (isPinned ? " is-pinned" : ""));

      var top = el("div", "repo-top");
      var nameWrap = el("div", "repo-name");
      var link = el("a", null, r.name);
      link.href = r.url;
      link.target = "_blank";
      link.rel = "noopener";
      nameWrap.appendChild(link);
      top.appendChild(nameWrap);

      var pin = el("button", "pin-btn" + (isPinned ? " is-on" : ""), isPinned ? "대표 ✓" : "대표 선택");
      pin.type = "button";
      pin.addEventListener("click", function () {
        var list = S.getPinned();
        var i = list.indexOf(r.name);
        if (i === -1) list.push(r.name); else list.splice(i, 1);
        S.setPinned(list);
        render();
        if (window.JobFitResume) window.JobFitResume.updateStorageInfo();
        notify();
      });
      top.appendChild(pin);
      card.appendChild(top);

      card.appendChild(el("p", "repo-desc", r.description || "설명 미작성."));

      var meta = el("div", "repo-meta");
      if (r.language) meta.appendChild(el("span", null, r.language));
      meta.appendChild(el("span", null, "★ " + r.stars));
      if (r.updated) meta.appendChild(el("span", null, daysAgo(r.updated)));
      if (r.fork) meta.appendChild(el("span", null, "fork"));
      card.appendChild(meta);

      grid.appendChild(card);
    });
  }

  function load(user, force) {
    var cache = S.getRepoCache();
    if (!force && cache && cache.user === user && (Date.now() - cache.at) < CACHE_TTL) {
      repos = cache.repos;
      setMeta(repos.length + "개 공개 레포 · 캐시 사용(" + new Date(cache.at).toLocaleString("ko-KR") + ")");
      render();
      notify();
      return;
    }
    setMeta("불러오는 중…");
    fetch(apiUrl(user), { headers: { Accept: "application/vnd.github+json" } })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (list) {
        repos = list.map(slim);
        S.setRepoCache({ user: user, at: Date.now(), repos: repos });
        setMeta(repos.length + "개 공개 레포 · " + user);
        render();
        notify();
      })
      .catch(function (err) {
        if (cache && cache.repos) {
          repos = cache.repos;
          setMeta("API 호출 실패(" + err.message + ") · 저장된 캐시 표시");
          render();
          notify();
        } else {
          repos = [];
          setMeta("API 호출 실패(" + err.message + "). 비인증 호출은 시간당 60회 제한이 있어 잠시 후 재시도 필요.");
          render();
        }
      });
  }

  window.JobFitGithub = {
    init: function () {
      var user = S.getGhUser();
      $("#ghUser").value = user;
      $("#ghUser").placeholder = "깃허브 사용자명";
      $("#ghReload").addEventListener("click", function () {
        var u = $("#ghUser").value.trim();
        if (!u) {
          setMeta("깃허브 사용자명 입력 필요.");
          return;
        }
        S.setGhUser(u);
        load(u, true);
      });
      if (!user) {
        setMeta("깃허브 사용자명을 입력하고 불러오기 버튼 클릭. 입력값은 이 브라우저에만 저장됨.");
        render();
        return;
      }
      load(user, false);
    },
    getRepos: function () { return repos; },
    getPinned: function () { return S.getPinned(); }
  };
})();
