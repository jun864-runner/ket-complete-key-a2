/* ============================================================
   拆书实验室 · 前端应用
   纯静态：Markdown + Mermaid + 站内搜索 + 数据速查
   ============================================================ */
(function () {
  "use strict";

  var app = document.getElementById("app");
  var sidebar = document.getElementById("sidebar");
  var progress = document.getElementById("progress");
  var searchModal = document.getElementById("search-modal");
  var searchInput = document.getElementById("search-input");
  var searchResults = document.getElementById("search-results");
  var detailModal = document.getElementById("detail-modal");
  var detailBody = document.getElementById("detail-body");

  var state = {
    site: null,
    nav: null,
    flat: [],
    current: "",
    search: null,
    searchLoaded: false,
    explorer: null
  };

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function stripMd(s) {
    return String(s || "")
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/[#>*_`~\-]/g, " ")
      .replace(/\s+/g, " ");
  }

  function linkify(text) {
    return esc(text).replace(/(https?:\/\/[^\s<>"）)；;]+)/g, function (u) {
      return '<a href="' + u + '" target="_blank" rel="noopener">' + u + "</a>";
    });
  }

  function getJSON(path) {
    return fetch(path, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error("加载失败：" + path + " (" + r.status + ")");
      return r.json();
    });
  }

  /* ---------------- 侧栏与品牌 ---------------- */
  function renderBrand() {
    var s = state.site;
    var brand = $("#brand");
    if (brand && s) {
      brand.innerHTML =
        '<span class="brand-mark">' + esc(s.mark || "书") + "</span>" +
        '<span class="brand-text"><strong>' + esc(s.title) + "</strong><span>" + esc(s.subtitle || "拆书笔记") + "</span></span>";
    }
    if (s) document.title = s.title + " · 拆书实验室";
  }

  function flattenNav(nav) {
    var out = [];
    (nav.groups || []).forEach(function (g) {
      (g.items || []).forEach(function (it) {
        out.push({ title: it.title, path: it.path, group: g.title, tag: it.tag || "" });
      });
    });
    return out;
  }

  function renderSidebar() {
    var s = state.site, nav = state.nav;
    var html = "";
    html += '<div class="book-card">';
    html += '<div class="eyebrow">' + esc(s.kicker || "BOOK NOTES") + "</div>";
    html += "<h1>" + esc(s.title) + "</h1>";
    html += "<p>" + esc(s.description) + "</p>";
    html += '<div class="stats">' + (s.stats || []).map(function (x) { return "<span>" + esc(x) + "</span>"; }).join("") + "</div>";
    html += "</div>";

    (nav.groups || []).forEach(function (g) {
      html += '<div class="nav-group">';
      html += '<div class="nav-group-title">' + esc(g.title) + "</div>";
      html += '<ul class="nav-list">';
      (g.items || []).forEach(function (it) {
        html += '<li><a href="' + esc(it.path.indexOf("#/") === 0 ? it.path : "#/page/" + it.path) + '" data-path="' + esc(it.path) + '">';
        html += '<span class="dot"></span><span>' + esc(it.title) + "</span>";
        if (it.tag) html += '<span class="tag">' + esc(it.tag) + "</span>";
        html += "</a></li>";
      });
      html += "</ul></div>";
    });

    html += '<div class="sidebar-foot">' + (s.sidebarFoot || "基于当前可解析内容整理<br>仅用于学习与讨论") + "</div>";
    sidebar.innerHTML = html;

    $$("a[data-path]", sidebar).forEach(function (a) {
      a.addEventListener("click", function () {
        sidebar.classList.remove("open");
      });
    });
  }

  function setActive(path) {
    $$("a[data-path]", sidebar).forEach(function (a) {
      a.classList.toggle("active", a.getAttribute("data-path") === path);
    });
  }

  /* ---------------- 首页 ---------------- */
  function renderHome() {
    var s = state.site;
    state.current = "";
    setActive("");
    var h = s.hero || {};
    var html = '<section class="hero">';
    html += '<span class="eyebrow">' + esc(h.eyebrow || "拆书笔记") + "</span>";
    html += "<h1>" + esc(h.title || s.title) + "</h1>";
    html += "<p>" + esc(h.lead || s.description) + "</p>";
    html += '<div class="meta">' + (h.meta || []).map(function (m) { return "<span>" + m + "</span>"; }).join("") + "</div>";
    html += "</section>";

    if (s.cards && s.cards.length) {
      html += '<div class="home-grid">';
      s.cards.forEach(function (c) {
        var href = c.href.indexOf("#/") === 0 ? c.href : "#/page/" + c.href;
        html += '<a class="home-card" href="' + esc(href) + '">';
        html += '<span class="card-kicker">' + esc(c.kicker || "") + "</span>";
        html += "<h3>" + esc(c.title) + "</h3>";
        html += "<p>" + esc(c.desc) + "</p>";
        html += '<span class="arrow">进入 →</span></a>';
      });
      html += "</div>";
    }

    if (s.mermaid) {
      html += '<div class="home-map"><div class="home-map-title">知识地图</div>';
      html += '<div class="mermaid-wrap"><div class="mermaid">' + esc(s.mermaid) + "</div></div></div>";
    }

    if (s.homeNote) html += '<div class="callout tip"><span class="callout-title">阅读提示</span><p>' + s.homeNote + "</p></div>";
    html += footer();
    app.innerHTML = html;
    document.title = s.title + " · 拆书实验室";
    renderMermaid();
    window.scrollTo(0, 0);
  }

  /* ---------------- Markdown 页面 ---------------- */
  function getRoute() {
    var hash = location.hash || "#/";
    if (hash === "#" || hash === "#/") return { type: "home" };
    if (hash.indexOf("#/page/") === 0) {
      var raw = decodeURI(hash.slice(7));
      var qi = raw.indexOf("?a=");
      var anchor = qi >= 0 ? raw.slice(qi + 3) : "";
      return { type: "page", path: qi >= 0 ? raw.slice(0, qi) : raw, anchor: anchor };
    }
    if (hash.indexOf("#/passages") === 0) return { type: "explorer", kind: "passages" };
    if (hash.indexOf("#/tips") === 0) return { type: "explorer", kind: "tips" };
    if (hash.indexOf("#/dict") === 0) return { type: "explorer", kind: "dict" };
    if (hash.indexOf("#/all") === 0) return { type: "all" };
    return { type: "home" };
  }

  function route() {
    var r = getRoute();
    if (!state.site) return;
    if (r.type === "home") return renderHome();
    if (r.type === "page") return renderPage(r.path, r.anchor);
    if (r.type === "explorer") return renderExplorer(r.kind);
    if (r.type === "all") return renderAllPages();
  }

  function renderPage(path, anchor) {
    state.current = path;
    setActive(path);
    app.innerHTML = '<div class="loading">正在加载笔记…</div>';
    fetch(path, { cache: "no-cache" })
      .then(function (r) {
        if (!r.ok) throw new Error("找不到这篇笔记：" + path);
        return r.text();
      })
      .then(function (md) {
        var html = marked.parse(md, { gfm: true, breaks: false });
        app.innerHTML = '<article class="markdown-body">' + html + "</article>" + pager(path) + footer();
        afterRender();
        var h1 = $(".markdown-body h1");
        var title = h1 ? h1.textContent.trim() : path;
        document.title = title + " · " + state.site.title;
        if (anchor) {
          var target = document.getElementById(anchor);
          if (target) {
            var jump = function () { target.scrollIntoView({ block: "start" }); };
            setTimeout(jump, 60);
            // 图片加载会改变布局，加载完再对齐一次
            $$(".markdown-body img").forEach(function (img) {
              if (!img.complete) img.addEventListener("load", jump);
            });
          }
        } else {
          window.scrollTo(0, 0);
        }
      })
      .catch(function (err) {
        app.innerHTML = '<div class="callout warn"><span class="callout-title">加载失败</span><p>' + esc(err.message) + "</p><p><a href=\"#/\">返回首页</a></p></div>";
      });
  }

  function afterRender() {
    // 把 Markdown 里的 ```mermaid 代码块转成图表容器
    $$(".markdown-body pre > code.language-mermaid, .markdown-body pre > code.lang-mermaid").forEach(function (code) {
      var pre = code.parentNode;
      var div = document.createElement("div");
      div.className = "mermaid";
      div.textContent = code.textContent;
      if (pre.parentNode) pre.parentNode.replaceChild(div, pre);
    });

    // 代码块复制按钮
    $$(".markdown-body pre").forEach(function (pre) {
      if (pre.querySelector(".copy-btn")) return;
      var btn = document.createElement("button");
      btn.className = "copy-btn";
      btn.textContent = "复制";
      btn.addEventListener("click", function () {
        var code = pre.querySelector("code");
        var text = code ? code.textContent : pre.textContent;
        navigator.clipboard.writeText(text).then(function () {
          btn.textContent = "已复制";
          setTimeout(function () { btn.textContent = "复制"; }, 1200);
        });
      });
      pre.appendChild(btn);
    });

    // 站内 Markdown 链接
    $$(".markdown-body a[href]").forEach(function (a) {
      var href = a.getAttribute("href");
      if (!href || href.indexOf("http") === 0 || href.indexOf("#") === 0) {
        if (href && href.indexOf("http") === 0) { a.target = "_blank"; a.rel = "noopener"; }
        return;
      }
      if (/\.md($|#)/.test(href)) {
        a.addEventListener("click", function (e) {
          e.preventDefault();
          var base = state.current.split("/").slice(0, -1).join("/");
          var parts = href.split("#");
          var clean = parts[0];
          var anchor = parts[1] || "";
          var resolved = new URL(clean, "https://x.local/" + base + "/").pathname.slice(1);
          location.hash = "#/page/" + resolved + (anchor ? "?a=" + encodeURIComponent(anchor) : "");
        });
      }
    });

    // 把 Markdown 里的相对图片路径改成站点根目录相对路径
    // （页面在 content/xx/ 下、站点入口在仓库根目录，直接按 ../ 解析会跑出站点）
    var pageDir = state.current.split("/").slice(0, -1).join("/");
    $$(".markdown-body img").forEach(function (img) {
      var src = img.getAttribute("src") || "";
      if (!src || /^(https?:|data:|\/|#)/.test(src)) return;
      try {
        var resolved = new URL(src, "https://x.local/" + pageDir + "/").pathname.slice(1);
        img.src = resolved;
      } catch (e) { /* ignore */ }
    });

    renderMermaid();
  }

  function pager(path) {
    var pages = state.flat.filter(function (x) { return x.path.indexOf("content/") === 0; });
    var i = pages.findIndex(function (x) { return x.path === path; });
    if (i < 0) return "";
    var prev = pages[i - 1], next = pages[i + 1];
    var h = '<div class="pager">';
    h += prev ? '<a href="#/page/' + prev.path + '" class="prev"><span class="pager-label">上一篇</span><span class="pager-title">' + esc(prev.title) + "</span></a>" : "<span></span>";
    h += next ? '<a href="#/page/' + next.path + '" class="next"><span class="pager-label">下一篇</span><span class="pager-title">' + esc(next.title) + "</span></a>" : "<span></span>";
    h += "</div>";
    return h;
  }

  function footer() {
    return '<footer class="site-footer">' + (state.site.footer || "") + "</footer>";
  }

  /* ---------------- Mermaid ---------------- */
  function renderMermaid() {
    if (!window.mermaid) return;
    try {
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "loose",
        theme: "base",
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
        themeVariables: {
          primaryColor: "#eff6ff",
          primaryTextColor: "#1f2933",
          primaryBorderColor: "#2563eb",
          lineColor: "#94a3b8",
          secondaryColor: "#f7f5f0",
          tertiaryColor: "#fffdf9",
          fontSize: "14px"
        },
        flowchart: { curve: "basis", htmlLabels: true, useMaxWidth: true },
        mindmap: { useMaxWidth: true }
      });
    } catch (e) { /* ignore */ }

    $$(".mermaid").forEach(function (node, idx) {
      if (node.getAttribute("data-processed")) return;
      node.setAttribute("data-processed", "1");
      var code = node.textContent;
      var id = "mmd-" + Date.now() + "-" + idx;
      try {
        mermaid.render(id, code).then(function (res) {
          node.innerHTML = res.svg;
          if (res.bindFunctions) res.bindFunctions(node);
        }).catch(function (err) {
          node.innerHTML = '<div class="mermaid-error">图表渲染失败：' + esc(err.message || err) + "</div>";
        });
      } catch (err) {
        node.innerHTML = '<div class="mermaid-error">图表渲染失败：' + esc(err.message || err) + "</div>";
      }
    });
  }

  /* ---------------- 搜索 ---------------- */
  function openSearch() {
    searchModal.classList.add("open");
    setTimeout(function () { searchInput.focus(); }, 30);
    if (!state.searchLoaded) {
      getJSON("data/search.json").then(function (data) {
        state.search = data;
        state.searchLoaded = true;
        runSearch("");
      }).catch(function () {
        searchResults.innerHTML = '<div class="search-empty">搜索索引加载失败</div>';
      });
    } else {
      runSearch(searchInput.value);
    }
  }

  function closeSearch() {
    searchModal.classList.remove("open");
    searchInput.value = "";
  }

  function runSearch(q) {
    if (!state.search) return;
    q = q.trim().toLowerCase();
    var items = state.search;
    if (q) {
      var terms = q.split(/\s+/);
      items = items.filter(function (it) {
        var hay = (it.title + " " + it.text + " " + (it.group || "")).toLowerCase();
        return terms.every(function (t) { return hay.indexOf(t) >= 0; });
      });
    }
    if (!items.length) {
      searchResults.innerHTML = '<div class="search-empty">没有找到相关笔记</div>';
      return;
    }
    searchResults.innerHTML = items.slice(0, 14).map(function (it) {
      var idx = q ? it.text.toLowerCase().indexOf(q) : 0;
      var start = Math.max(0, idx - 30);
      var snippet = it.text.slice(start, start + 110);
      var href = "#/page/" + it.path + (it.anchor ? "?a=" + encodeURIComponent(it.anchor) : "");
      return '<a class="search-item" href="' + href + '">' +
        '<div class="si-title">' + esc(it.title) + "</div>" +
        '<div class="si-path">' + esc(it.group || "") + "</div>" +
        '<div class="si-snippet">' + (start > 0 ? "…" : "") + esc(snippet) + "…</div></a>";
    }).join("");
    $$(".search-item", searchResults).forEach(function (a) {
      a.addEventListener("click", closeSearch);
    });
  }

  /* ---------------- 速查：真题 ---------------- */
  function explorerData() {
    var cfg = state.site.explorer || {};
    if (!cfg.data) return Promise.reject(new Error("未配置速查数据"));
    return getJSON(cfg.data);
  }

  function renderExplorer(kind) {
    state.current = "#/" + kind;
    setActive(state.current);
    app.innerHTML = '<div class="loading">正在加载速查数据…</div>';
    explorerData().then(function (data) {
      if (kind === "passages") renderPassages(data);
      else if (kind === "tips") renderTips(data);
      else if (kind === "dict") renderDict(data);
      var title = (state.site.explorer && state.site.explorer.title) || "速查";
      document.title = title + " · " + state.site.title;
    }).catch(function (err) {
      app.innerHTML = '<div class="callout warn"><span class="callout-title">加载失败</span><p>' + esc(err.message) + "</p></div>";
    });
  }

  function renderPassages(data) {
    var cfg = state.site.explorer;
    var years = Array.from(new Set(data.map(function (x) { return x.year; }))).sort().reverse();
    var papers = Array.from(new Set(data.map(function (x) { return x.paper; })));
    var html = headerBlock(cfg.title, cfg.desc);
    html += '<div class="toolbar">';
    html += '<input type="search" id="ex-search" placeholder="搜索年份、卷别、主题…">';
    html += '<select id="ex-year"><option value="">全部年份</option>' + years.map(function (y) { return '<option value="' + esc(y) + '">' + esc(y) + "</option>"; }).join("") + "</select>";
    html += '<select id="ex-paper"><option value="">全部卷别</option>' + papers.map(function (p) { return '<option value="' + esc(p) + '">' + esc(p) + "</option>"; }).join("") + "</select>";
    html += '<span class="count" id="ex-count"></span></div>';
    html += '<div class="tips-grid" id="ex-grid"></div>';
    html += footer();
    app.innerHTML = html;

    function draw() {
      var q = $("#ex-search").value.trim().toLowerCase();
      var y = $("#ex-year").value, p = $("#ex-paper").value;
      var rows = data.filter(function (x) {
        if (y && x.year !== y) return false;
        if (p && x.paper !== p) return false;
        if (q && (x.title + " " + x.paper + " " + x.theme + " " + x.year).toLowerCase().indexOf(q) < 0) return false;
        return true;
      });
      $("#ex-count").textContent = rows.length + " 篇";
      $("#ex-grid").innerHTML = rows.map(function (x) {
        return '<a class="tip-card" href="#/page/' + x.path + '">' +
          '<div class="tip-meta"><span class="badge sec">' + esc(x.year) + "</span>" +
          '<span class="badge">' + esc(x.paper) + " · " + esc(x.part) + "</span>" +
          (x.questionCount ? '<span class="badge">' + x.questionCount + " 题</span>" : "") + "</div>" +
          "<h3>" + esc(x.theme || x.title) + "</h3>" +
          "<p>" + esc(x.summary || "") + "</p>" +
          '<div class="tip-foot"><span>' + esc(x.title) + "</span><span>拆解 →</span></div></a>";
      }).join("") || '<div class="search-empty">没有符合条件的真题</div>';
    }
    ["#ex-search", "#ex-year", "#ex-paper"].forEach(function (s) {
      $(s).addEventListener("input", draw);
      $(s).addEventListener("change", draw);
    });
    draw();
  }

  /* ---------------- 速查：建议 ---------------- */
  function renderTips(data) {
    var cfg = state.site.explorer;
    var sections = data.sections || [];
    var html = headerBlock(cfg.title, cfg.desc);
    html += '<div class="toolbar">';
    html += '<input type="search" id="ex-search" placeholder="搜索建议、成本、收益… 例如：血压 / 保险 / 密码">';
    html += '<select id="ex-section"><option value="">全部章节</option>' + sections.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.num + ". " + s.title) + "</option>"; }).join("") + "</select>";
    html += '<div class="chip-group" id="ex-ev"><button class="chip active" data-ev="">全部等级</button><button class="chip" data-ev="A">A 级</button><button class="chip" data-ev="B">B 级</button><button class="chip" data-ev="C">C 级</button></div>';
    html += '<span class="count" id="ex-count"></span></div>';
    html += '<div class="tips-grid" id="ex-grid"></div>';
    html += footer();
    app.innerHTML = html;

    var ev = "";
    $$("#ex-ev .chip").forEach(function (b) {
      b.addEventListener("click", function () {
        $$("#ex-ev .chip").forEach(function (x) { x.classList.remove("active"); });
        b.classList.add("active");
        ev = b.getAttribute("data-ev");
        draw();
      });
    });

    function draw() {
      var q = $("#ex-search").value.trim().toLowerCase();
      var sec = $("#ex-section").value;
      var rows = data.items.filter(function (x) {
        if (sec && String(x.section) !== sec) return false;
        if (ev && x.evidence !== ev) return false;
        if (q && (x.title + " " + x.oneLine + " " + x.cost + " " + x.benefit + " " + x.note).toLowerCase().indexOf(q) < 0) return false;
        return true;
      });
      $("#ex-count").textContent = rows.length + " 条";
      $("#ex-grid").innerHTML = rows.slice(0, 400).map(function (x) {
        return '<button class="tip-card tip-button" data-id="' + esc(x.id) + '">' +
          '<div class="tip-meta"><span class="badge sec">' + esc(x.sectionNum + ". " + x.sectionTitle) + "</span>" +
          '<span class="badge ev-' + esc((x.evidence || "c").toLowerCase()) + '">证据 ' + esc(x.evidence || "?") + "</span></div>" +
          "<h3>" + esc(x.title) + "</h3>" +
          "<p>" + esc(x.oneLine) + "</p>" +
          '<div class="tip-foot"><span>' + esc(x.cost || "") + "</span><span>展开 →</span></div></button>";
      }).join("") || '<div class="search-empty">没有符合条件的建议</div>';
      $$(".tip-button", app).forEach(function (b) {
        b.addEventListener("click", function () { showTip(b.getAttribute("data-id")); });
      });
    }
    draw();
  }

  function showTip(id) {
    explorerData().then(function (data) {
      var x = data.items.find(function (v) { return v.id === id; });
      if (!x) return;
      var h = '<div class="detail-head"><span class="badge sec">' + esc(x.sectionNum + ". " + x.sectionTitle) + '</span><span class="badge ev-' + esc((x.evidence || "c").toLowerCase()) + '">证据 ' + esc(x.evidence || "?") + "</span></div>";
      h += "<h2>" + esc(x.title) + "</h2>";
      h += '<div class="detail-block"><h4>一句话</h4><p>' + linkify(x.oneLine) + "</p></div>";
      h += '<div class="detail-grid">';
      h += '<div class="detail-block"><h4>成本</h4><p>' + linkify(x.cost) + "</p></div>";
      h += '<div class="detail-block"><h4>收益</h4><p>' + linkify(x.benefit) + "</p></div>";
      h += "</div>";
      h += '<div class="detail-block"><h4>证据与来源</h4><p>' + linkify(x.source) + "</p></div>";
      if (x.note) h += '<div class="detail-block"><h4>备注</h4><p>' + linkify(x.note) + "</p></div>";
      h += '<div class="detail-foot"><a href="#/page/' + x.path + '">在章节中阅读 →</a></div>';
      detailBody.innerHTML = h;
      detailModal.classList.add("open");
    });
  }

  /* ---------------- 速查：词源词典 ---------------- */
  function renderDict(data) {
    var cfg = state.site.explorer;
    var letters = Array.from(new Set(data.map(function (x) { return x.letter; }))).sort();
    var html = headerBlock(cfg.title, cfg.desc);
    html += '<div class="toolbar">';
    html += '<input type="search" id="ex-search" placeholder="搜索单词、释义、词源故事… 例如：bank / 神话 / 莎士比亚">';
    html += '<div class="chip-group" id="ex-letter"><button class="chip active" data-letter="">全部</button>' + letters.map(function (l) { return '<button class="chip" data-letter="' + esc(l) + '">' + esc(l) + "</button>"; }).join("") + "</div>";
    html += '<span class="count" id="ex-count"></span></div>';
    html += '<div class="dict-layout"><div class="dict-list" id="dict-list"></div><div class="dict-detail" id="dict-detail"><div class="dict-empty">从左侧选择一个词条</div></div></div>';
    html += footer();
    app.innerHTML = html;

    var letter = "";
    $$("#ex-letter .chip").forEach(function (b) {
      b.addEventListener("click", function () {
        $$("#ex-letter .chip").forEach(function (x) { x.classList.remove("active"); });
        b.classList.add("active");
        letter = b.getAttribute("data-letter");
        draw();
      });
    });

    function draw() {
      var q = $("#ex-search").value.trim().toLowerCase();
      var rows = data.filter(function (x) {
        if (letter && x.letter !== letter) return false;
        if (q && (x.word + " " + x.def + " " + x.origin).toLowerCase().indexOf(q) < 0) return false;
        return true;
      });
      $("#ex-count").textContent = rows.length + " 条";
      $("#dict-list").innerHTML = rows.map(function (x) {
        return '<div class="dict-item" data-word="' + esc(x.word) + '">' +
          '<div><span class="di-word">' + esc(x.word) + '</span><span class="di-ipa">' + esc(x.ipa) + "</span></div>" +
          '<div class="di-def">' + esc(x.def) + "</div></div>";
      }).join("") || '<div class="search-empty">没有找到词条</div>';
      $$(".dict-item", app).forEach(function (el) {
        el.addEventListener("click", function () { showWord(el.getAttribute("data-word")); });
      });
      if (rows.length) showWord(rows[0].word);
    }

    function showWord(word) {
      var x = data.find(function (v) { return v.word === word; });
      if (!x) return;
      $$(".dict-item", app).forEach(function (el) { el.classList.toggle("active", el.getAttribute("data-word") === word); });
      var h = "<h2>" + esc(x.word) + "</h2>";
      h += '<div class="dd-ipa">' + esc(x.ipa) + " " + esc(x.pos || "") + "</div>";
      h += '<div class="dd-def">' + esc(x.def) + "</div>";
      if (x.origin) h += '<div class="dd-block"><h4>词源故事</h4><p>' + linkify(x.origin) + "</p></div>";
      if (x.example) h += '<div class="dd-block"><h4>例句</h4><p>' + linkify(x.example) + "</p></div>";
      h += '<div class="detail-foot"><a href="#/page/' + x.path + '">在本字母页中阅读 →</a></div>';
      $("#dict-detail").innerHTML = h;
    }

    $("#ex-search").addEventListener("input", draw);
    draw();
  }

  function headerBlock(title, desc) {
    return '<div class="page-head"><div class="eyebrow">QUICK FIND</div><h1>' + esc(title || "速查") + "</h1><p>" + esc(desc || "") + "</p></div>";
  }

  /* ---------------- 全部笔记 ---------------- */
  function renderAllPages() {
    state.current = "#/all";
    setActive(state.current);
    var groups = state.nav.groups || [];
    var html = headerBlock("全部笔记", "按目录顺序浏览这份拆书仓库。");
    groups.forEach(function (g) {
      html += '<div class="all-group"><h2>' + esc(g.title) + "</h2><ul class=\"all-list\">";
      (g.items || []).forEach(function (it) {
        html += '<li><a href="' + esc(it.path.indexOf("#/") === 0 ? it.path : "#/page/" + it.path) + '">' + esc(it.title) + "</a></li>";
      });
      html += "</ul></div>";
    });
    html += footer();
    app.innerHTML = html;
    document.title = "全部笔记 · " + state.site.title;
  }

  /* ---------------- 事件 ---------------- */
  function bind() {
    $("#menu-btn").addEventListener("click", function () { sidebar.classList.toggle("open"); });
    $("#search-trigger").addEventListener("click", openSearch);
    $("#search-close").addEventListener("click", closeSearch);
    searchModal.addEventListener("click", function (e) { if (e.target === searchModal) closeSearch(); });
    searchInput.addEventListener("input", function () { runSearch(searchInput.value); });
    document.addEventListener("keydown", function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openSearch(); }
      if (e.key === "Escape") { closeSearch(); detailModal.classList.remove("open"); }
    });
    if (detailModal) {
      detailModal.addEventListener("click", function (e) { if (e.target === detailModal) detailModal.classList.remove("open"); });
      $("#detail-close").addEventListener("click", function () { detailModal.classList.remove("open"); });
    }
    window.addEventListener("scroll", function () {
      var h = document.documentElement;
      var max = h.scrollHeight - h.clientHeight;
      progress.style.width = (max > 0 ? (h.scrollTop / max) * 100 : 0) + "%";
    }, { passive: true });
    window.addEventListener("hashchange", function () { route(); if (window.innerWidth <= 860) sidebar.classList.remove("open"); });
  }

  function boot() {
    Promise.all([getJSON("data/site.json"), getJSON("data/nav.json")]).then(function (res) {
      state.site = res[0];
      state.nav = res[1];
      state.flat = flattenNav(state.nav);
      renderBrand();
      renderSidebar();
      bind();
      route();
    }).catch(function (err) {
      app.innerHTML = '<div class="callout warn"><span class="callout-title">初始化失败</span><p>' + esc(err.message) + "</p></div>";
    });
  }

  boot();
})();
