/* ============================================================
   resume.js — 1단계: 이력서 입력
   (A) PDF/DOCX 텍스트 추출  (B) 폼 작성
   저장은 localStorage, 외부 전송 경로 없음.
   ============================================================ */
(function () {
  "use strict";

  var S = window.JobFitStore;
  var PDF_WORKER = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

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

  /* ---------- 입력 방식 전환 ---------- */
  function initModeSwitch() {
    var btns = document.querySelectorAll(".mode-btn");
    function apply(mode) {
      btns.forEach(function (b) { b.classList.toggle("is-active", b.dataset.mode === mode); });
      document.querySelectorAll(".mode-pane").forEach(function (p) {
        p.classList.toggle("is-active", p.id === "mode-" + mode);
      });
      S.setMode(mode);
    }
    btns.forEach(function (b) {
      b.addEventListener("click", function () { apply(b.dataset.mode); });
    });
    document.querySelectorAll("[data-go-mode]").forEach(function (b) {
      b.addEventListener("click", function () { apply(b.dataset.goMode); });
    });
    apply(S.getMode());
  }

  /* ---------- (A) 파일 파싱 ---------- */
  function setStatus(msg, isErr) {
    var box = $("#fileStatus");
    box.hidden = false;
    box.textContent = msg;
    box.classList.toggle("err", !!isErr);
  }

  function showPreview(text) {
    var head = $("#previewHead"), pre = $("#filePreview");
    if (!text) { head.hidden = true; pre.hidden = true; return; }
    head.hidden = false; pre.hidden = false;
    pre.textContent = text.length > 6000 ? text.slice(0, 6000) + "\n…(이하 생략)" : text;
    $("#charCount").textContent = text.replace(/\s/g, "").length.toLocaleString() + "자";
  }

  function readPdf(file) {
    return file.arrayBuffer().then(function (buf) {
      if (!window.pdfjsLib) throw new Error("pdf.js 로드 실패");
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER;
      return window.pdfjsLib.getDocument({ data: buf }).promise;
    }).then(function (pdf) {
      var pages = [];
      for (var i = 1; i <= pdf.numPages; i++) pages.push(i);
      return pages.reduce(function (chain, n) {
        return chain.then(function (acc) {
          return pdf.getPage(n).then(function (page) { return page.getTextContent(); })
            .then(function (content) {
              var line = content.items.map(function (it) { return it.str; }).join(" ");
              return acc + line + "\n";
            });
        });
      }, Promise.resolve(""));
    });
  }

  function readDocx(file) {
    return file.arrayBuffer().then(function (buf) {
      if (!window.mammoth) throw new Error("mammoth.js 로드 실패");
      return window.mammoth.extractRawText({ arrayBuffer: buf });
    }).then(function (res) { return res.value || ""; });
  }

  function handleFile(file) {
    if (!file) return;
    var name = file.name.toLowerCase();
    if (name.endsWith(".hwp") || name.endsWith(".hwpx")) {
      setStatus(".hwp는 브라우저에서 파싱 불가. 폼 작성(B) 또는 PDF 변환 후 재시도.", true);
      return;
    }
    var reader = name.endsWith(".pdf") ? readPdf
      : name.endsWith(".docx") ? readDocx : null;
    if (!reader) {
      setStatus("지원하지 않는 형식. PDF 또는 DOCX 필요.", true);
      return;
    }
    setStatus("텍스트 추출 중…");
    reader(file).then(function (text) {
      var clean = (text || "").replace(/\u0000/g, "").replace(/[ \t]+/g, " ").trim();
      if (!clean) {
        setStatus("텍스트를 찾지 못함. 이미지로 저장된 PDF일 가능성 있음. 폼 작성(B) 사용 권장.", true);
        return;
      }
      S.setResumeText(clean);
      S.setResumeMeta({ fileName: file.name, size: file.size, at: new Date().toISOString() });
      setStatus(file.name + " 파싱 완료 · 브라우저에만 저장됨.");
      showPreview(clean);
      notify();
    }).catch(function (err) {
      setStatus("파싱 실패: " + (err && err.message ? err.message : "원인 미확인"), true);
    });
  }

  function initFileInput() {
    var drop = $("#drop"), input = $("#fileInput");
    drop.addEventListener("click", function () { input.click(); });
    drop.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); }
    });
    input.addEventListener("change", function () { handleFile(input.files[0]); });
    ["dragenter", "dragover"].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("is-over"); });
    });
    ["dragleave", "drop"].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("is-over"); });
    });
    drop.addEventListener("drop", function (e) {
      if (e.dataTransfer && e.dataTransfer.files) handleFile(e.dataTransfer.files[0]);
    });

    var saved = S.getResumeText(), meta = S.getResumeMeta();
    if (saved) {
      showPreview(saved);
      setStatus((meta && meta.fileName ? meta.fileName + " · " : "") + "저장된 이력서 텍스트 복원됨.");
    }
  }

  /* ---------- (B) 폼 ---------- */
  var EXP_FIELDS = [
    { key: "org", label: "기관·회사" },
    { key: "role", label: "역할" },
    { key: "period", label: "기간" },
    { key: "detail", label: "상세", area: true }
  ];
  var PROJ_FIELDS = [
    { key: "name", label: "프로젝트명" },
    { key: "desc", label: "설명", area: true },
    { key: "tech", label: "사용 기술" }
  ];

  function repeatItem(fields, data, onRemove) {
    var wrap = el("div", "repeat-item");
    var rm = el("button", "rm", "×");
    rm.type = "button";
    rm.setAttribute("aria-label", "항목 삭제");
    rm.addEventListener("click", function () { wrap.remove(); onRemove(); });
    wrap.appendChild(rm);

    var grid = el("div", "grid-2");
    fields.forEach(function (f) {
      var lab = el("label", f.area ? "full" : null);
      lab.appendChild(document.createTextNode(f.label));
      var inp = f.area ? document.createElement("textarea") : document.createElement("input");
      if (f.area) inp.rows = 2; else inp.type = "text";
      inp.dataset.key = f.key;
      inp.value = (data && data[f.key]) || "";
      lab.appendChild(inp);
      grid.appendChild(lab);
    });
    wrap.appendChild(grid);
    return wrap;
  }

  function collectRepeat(container, fields) {
    return Array.prototype.map.call(container.children, function (item) {
      var obj = {};
      fields.forEach(function (f) {
        var inp = item.querySelector('[data-key="' + f.key + '"]');
        obj[f.key] = inp ? inp.value.trim() : "";
      });
      return obj;
    }).filter(function (o) {
      return Object.keys(o).some(function (k) { return o[k]; });
    });
  }

  function renderTags(skills) {
    var row = $("#skillTags");
    row.textContent = "";
    (skills || "").split(",").map(function (s) { return s.trim(); })
      .filter(Boolean).forEach(function (s) { row.appendChild(el("span", "tag", s)); });
  }

  function fillForm(form) {
    var f = $("#resumeForm");
    ["name", "github", "email", "targetRole", "school", "major", "degree",
      "gradStatus", "skills", "certs", "language", "intro"].forEach(function (k) {
      if (f.elements[k]) f.elements[k].value = form[k] || "";
    });
    var expList = $("#expList"), projList = $("#projList");
    expList.textContent = ""; projList.textContent = "";
    (form.experiences || []).forEach(function (e) {
      expList.appendChild(repeatItem(EXP_FIELDS, e, saveForm));
    });
    (form.projects || []).forEach(function (p) {
      projList.appendChild(repeatItem(PROJ_FIELDS, p, saveForm));
    });
    renderTags(form.skills);
  }

  function readForm() {
    var f = $("#resumeForm"), out = {};
    ["name", "github", "email", "targetRole", "school", "major", "degree",
      "gradStatus", "skills", "certs", "language", "intro"].forEach(function (k) {
      out[k] = f.elements[k] ? f.elements[k].value.trim() : "";
    });
    out.experiences = collectRepeat($("#expList"), EXP_FIELDS);
    out.projects = collectRepeat($("#projList"), PROJ_FIELDS);
    return out;
  }

  var saveTimer = null;
  function saveForm(showMark) {
    var data = readForm();
    S.setForm(data);
    renderTags(data.skills);
    notify();
    if (showMark) {
      var mark = $("#savedMark");
      mark.hidden = false;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(function () { mark.hidden = true; }, 1800);
    }
    updateStorageInfo();
  }

  function initForm() {
    fillForm(S.getForm());
    var f = $("#resumeForm");
    f.addEventListener("submit", function (e) { e.preventDefault(); saveForm(true); });
    f.addEventListener("input", function () { saveForm(false); });
    $("#addExp").addEventListener("click", function () {
      $("#expList").appendChild(repeatItem(EXP_FIELDS, {}, saveForm));
    });
    $("#addProj").addEventListener("click", function () {
      $("#projList").appendChild(repeatItem(PROJ_FIELDS, {}, saveForm));
    });
  }

  /* ---------- 저장 데이터 관리 ---------- */
  function updateStorageInfo() {
    var bytes = S.usedBytes();
    var meta = S.getResumeMeta();
    var parts = ["브라우저 저장 용량 약 " + Math.max(1, Math.round(bytes / 1024)) + " KB"];
    parts.push(meta && meta.fileName ? "업로드 파일 텍스트: " + meta.fileName : "업로드 파일 없음");
    parts.push("대표 repo " + S.getPinned().length + "개 선택");
    $("#storageInfo").textContent = parts.join(" · ");
  }

  function initClear() {
    $("#clearAll").addEventListener("click", function () {
      S.clearAll();
      fillForm(S.getForm());
      showPreview("");
      $("#fileStatus").hidden = true;
      updateStorageInfo();
      notify();
    });
  }

  /* ---------- 공개 인터페이스 ---------- */
  window.JobFitResume = {
    init: function () {
      initModeSwitch();
      initFileInput();
      initForm();
      initClear();
      updateStorageInfo();
    },
    updateStorageInfo: updateStorageInfo,
    getForm: function () { return S.getForm(); },
    getResumeText: function () { return S.getResumeText(); }
  };
})();
