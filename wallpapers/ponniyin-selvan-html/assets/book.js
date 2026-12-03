/* =========================================================================
   பொன்னியின் செல்வன் — reader runtime
   Self-contained: no network, no CDN. Works from file:// (data arrives as
   <script> payloads, never fetch(), so local file access is never blocked).
   ========================================================================= */
(function () {
  "use strict";

  var PAGE = window.PS_PAGE || { kind: "home", root: "" };
  var BOOK = window.PS_BOOK || { volumes: [] };
  var ROOT = PAGE.root || "";
  var LS = "ps:";

  /* ---------- tiny helpers ---------------------------------------------- */
  function $(s, c) { return (c || document).querySelector(s); }
  function el(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }
  function store(k, v) {
    try {
      if (v === undefined) { var r = localStorage.getItem(LS + k); return r == null ? null : JSON.parse(r); }
      localStorage.setItem(LS + k, JSON.stringify(v));
    } catch (e) { return null; }
  }
  function vol(n) { for (var i = 0; i < BOOK.volumes.length; i++) if (BOOK.volumes[i].n === n) return BOOK.volumes[i]; return null; }
  function chapUrl(v, c) { return ROOT + v.slug + "/" + c.file; }

  /* ---------- theme ------------------------------------------------------ */
  var THEMES = ["light", "sepia", "dark"];
  function applyTheme(t) {
    if (THEMES.indexOf(t) < 0) t = "light";
    document.documentElement.setAttribute("data-theme", t);
    store("theme", t);
    mark("#theme-seg", "t", t);
  }
  /* highlight the live option inside a segmented control */
  function mark(sel, attr, val) {
    var g = $(sel); if (!g) return;
    Array.prototype.forEach.call(g.querySelectorAll("button"), function (b) {
      var on = b.getAttribute("data-" + attr) === val;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }
  function cycleTheme() {
    var cur = document.documentElement.getAttribute("data-theme") || "light";
    applyTheme(THEMES[(THEMES.indexOf(cur) + 1) % THEMES.length]);
  }

  /* ---------- font size -------------------------------------------------- */
  var SIZES = [0.9375, 1.0, 1.0625, 1.1875, 1.3125, 1.4375, 1.5625];
  var SIZE_DEFAULT = 3;                       /* must match --fs in book.css */
  function applySize(i) {
    i = Math.max(0, Math.min(SIZES.length - 1, i));
    document.documentElement.style.setProperty("--fs", SIZES[i] + "rem");
    store("fs", i);
    var lbl = $("#fs-lbl");
    if (lbl) lbl.textContent = Math.round(SIZES[i] / SIZES[SIZE_DEFAULT] * 100) + "%";
  }
  function bumpSize(d) { applySize((store("fs") == null ? SIZE_DEFAULT : store("fs")) + d); }

  /* ---------- reading width ---------------------------------------------- */
  var WIDTHS = ["narrow", "medium", "wide", "full"];
  function applyWidth(w) {
    if (WIDTHS.indexOf(w) < 0) w = "medium";
    document.documentElement.setAttribute("data-width", w);
    store("width", w);
    mark("#width-seg", "w", w);
  }

  /* ---------- reading state --------------------------------------------- */
  function readSet() { return store("read") || {}; }
  function markRead(v, c) {
    var r = readSet(); r[v + "-" + c] = 1; store("read", r);
  }
  function isRead(v, c) { return !!readSet()[v + "-" + c]; }

  /* ---------- drawer: contents ------------------------------------------ */
  var drawer, scrim;
  function buildDrawer() {
    scrim = el("div", "scrim");
    scrim.addEventListener("click", closeAll);
    drawer = el("div", "drawer");
    drawer.setAttribute("role", "dialog");
    drawer.setAttribute("aria-label", "பொருளடக்கம்");

    var hd = el("div", "drawer__hd");
    var h = el("h2", null, "பொருளடக்கம்");
    var home = el("a", "btn"); home.href = ROOT + "index.html"; home.innerHTML = icon("home"); home.title = "முதல் பக்கம்";
    var x = el("button", "btn"); x.innerHTML = icon("x"); x.title = "மூடு (Esc)";
    x.addEventListener("click", closeAll);
    hd.appendChild(h); hd.appendChild(home); hd.appendChild(x);

    var vols = el("div", "d-vols");
    BOOK.volumes.forEach(function (v) {
      var a = el("a", "d-vol" + (v.n === PAGE.vol ? " is-current" : ""), "பாகம் " + v.n);
      a.href = ROOT + v.slug + "/index.html";
      a.title = v.short;
      vols.appendChild(a);
    });

    var bd = el("div", "drawer__bd");
    var v = vol(PAGE.vol) || BOOK.volumes[0];
    if (v) {
      bd.appendChild(el("div", "drawer__grp", "பாகம் " + v.n + " · " + v.short));
      v.chapters.forEach(function (c) {
        var a = el("a", "d-item" + (c.n === PAGE.ch ? " is-current" : "") + (isRead(v.n, c.n) ? " is-read" : ""));
        a.href = chapUrl(v, c);
        a.appendChild(el("span", "d-item__n", String(c.n)));
        a.appendChild(el("span", null, c.title));
        bd.appendChild(a);
      });
    }
    drawer.appendChild(hd); drawer.appendChild(vols); drawer.appendChild(bd);
    document.body.appendChild(scrim); document.body.appendChild(drawer);
  }
  function openDrawer() {
    if (!drawer) buildDrawer();
    drawer.classList.add("is-open"); scrim.classList.add("is-open");
    document.body.style.overflow = "hidden";
    var cur = $(".d-item.is-current", drawer);
    if (cur) cur.scrollIntoView({ block: "center" });
  }

  /* ---------- search ----------------------------------------------------- */
  var sheet, sInput, sRes, sStat, mode = "title", loading = false;

  function buildSheet() {
    sheet = el("div", "sheet");
    var box = el("div", "sheet__box");
    var row = el("div", "sheet__row");
    sInput = el("input", "sheet__in");
    sInput.type = "search";
    sInput.placeholder = "அத்தியாயத் தலைப்பு அல்லது சொல்லைத் தேடுங்கள்…";
    sInput.setAttribute("aria-label", "தேடல்");
    var x = el("button", "btn"); x.innerHTML = icon("x"); x.title = "மூடு (Esc)";
    x.addEventListener("click", closeAll);
    row.appendChild(sInput); row.appendChild(x);

    var opts = el("div", "sheet__opts");
    var c1 = el("button", "chip is-on", "தலைப்புகளில்");
    var c2 = el("button", "chip", "முழு நூலிலும்");
    sStat = el("span", "sheet__stat", "");
    c1.addEventListener("click", function () { setMode("title", c1, c2); });
    c2.addEventListener("click", function () { setMode("full", c2, c1); });
    opts.appendChild(c1); opts.appendChild(c2); opts.appendChild(sStat);

    sRes = el("div", "sheet__res");
    box.appendChild(row); box.appendChild(opts); box.appendChild(sRes);
    sheet.appendChild(box);
    document.body.appendChild(sheet);

    var t;
    sInput.addEventListener("input", function () {
      clearTimeout(t); t = setTimeout(run, mode === "full" ? 220 : 60);
    });
    sInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { var f = $(".res", sRes); if (f) f.click(); }
    });
    function setMode(m, on, off) {
      mode = m; on.classList.add("is-on"); off.classList.remove("is-on");
      if (m === "full") ensureFull(run); else run();
    }
  }

  function ensureFull(done) {
    if (window.PS_FULL_READY) return done();
    if (loading) return;
    loading = true;
    var left = BOOK.volumes.length;
    sStat.textContent = "முழு நூலையும் ஏற்றுகிறது…";
    BOOK.volumes.forEach(function (v) {
      var s = document.createElement("script");
      s.src = ROOT + "search/vol-" + v.n + ".js";
      s.onload = s.onerror = function () {
        if (--left === 0) { window.PS_FULL_READY = true; loading = false; sStat.textContent = ""; done(); }
      };
      document.head.appendChild(s);
    });
  }

  function norm(s) { return s.normalize ? s.normalize("NFC") : s; }

  function run() {
    var q = norm(sInput.value.trim());
    sRes.innerHTML = "";
    if (q.length < 2) {
      sStat.textContent = "";
      sRes.appendChild(el("div", "sheet__empty",
        mode === "full" ? "நூல் முழுவதும் தேட இரண்டு எழுத்துகளாவது தட்டச்சு செய்யுங்கள்."
                        : "293 அத்தியாயத் தலைப்புகளில் தேடுங்கள்."));
      return;
    }
    var hits = [], cap = mode === "full" ? 120 : 400;
    BOOK.volumes.forEach(function (v) {
      var texts = (window.PS_FULL || {})[v.n];
      v.chapters.forEach(function (c, i) {
        if (hits.length >= cap) return;
        if (mode === "title") {
          if (norm(c.title).indexOf(q) >= 0) hits.push({ v: v, c: c, snip: null });
        } else if (texts) {
          var t = texts[i] || "", p = t.indexOf(q);
          if (p >= 0) hits.push({ v: v, c: c, snip: snippet(t, p, q), count: occurrences(t, q) });
        }
      });
    });
    sStat.textContent = hits.length ? hits.length + (hits.length >= cap ? "+" : "") + " பொருத்தம்" : "பொருத்தம் இல்லை";
    if (!hits.length) { sRes.appendChild(el("div", "sheet__empty", "“" + q + "” கிடைக்கவில்லை.")); return; }
    var frag = document.createDocumentFragment();
    hits.forEach(function (h) {
      var a = el("a", "res"); a.href = chapUrl(h.v, h.c) + "?q=" + encodeURIComponent(q);
      a.appendChild(el("span", "res__w", "பாகம் " + h.v.n + " · " + h.v.short +
        (h.count > 1 ? "  ·  " + h.count + " இடங்கள்" : "")));
      var t = el("div", "res__t"); t.innerHTML = hi(h.c.n + ". " + h.c.title, q); a.appendChild(t);
      if (h.snip) { var s = el("div", "res__s"); s.innerHTML = hi(h.snip, q); a.appendChild(s); }
      frag.appendChild(a);
    });
    sRes.appendChild(frag);
  }
  function occurrences(t, q) { var n = 0, i = 0; while ((i = t.indexOf(q, i)) >= 0) { n++; i += q.length; } return n; }
  function snippet(t, p, q) {
    var a = Math.max(0, p - 90), b = Math.min(t.length, p + q.length + 130);
    return (a > 0 ? "… " : "") + t.slice(a, b).replace(/\s+/g, " ") + (b < t.length ? " …" : "");
  }
  function esc(s) { return s.replace(/[&<>]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]; }); }
  function hi(s, q) {
    var out = "", i = 0, p;
    while ((p = s.indexOf(q, i)) >= 0) {
      out += esc(s.slice(i, p)) + "<mark>" + esc(s.slice(p, p + q.length)) + "</mark>";
      i = p + q.length;
    }
    return out + esc(s.slice(i));
  }
  function openSearch() {
    if (!sheet) { buildSheet(); run(); }
    sheet.classList.add("is-open");
    document.body.style.overflow = "hidden";
    sInput.focus(); sInput.select();
  }

  function closeAll() {
    if (drawer) { drawer.classList.remove("is-open"); scrim.classList.remove("is-open"); }
    if (sheet) sheet.classList.remove("is-open");
    document.body.style.overflow = "";
  }

  /* ---------- in-chapter highlight of ?q= ------------------------------- */
  function highlightQuery() {
    var m = /[?&]q=([^&]+)/.exec(location.search);
    if (!m) return;
    var q = norm(decodeURIComponent(m[1].replace(/\+/g, " ")));
    if (q.length < 2) return;
    var root = $(".prose"); if (!root) return;
    var first = null, walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (n) {
      var t = n.nodeValue, i = t.indexOf(q);
      if (i < 0) return;
      var frag = document.createDocumentFragment(), pos = 0, p;
      while ((p = t.indexOf(q, pos)) >= 0) {
        if (p > pos) frag.appendChild(document.createTextNode(t.slice(pos, p)));
        var mk = el("mark", "q-hit", t.slice(p, p + q.length));
        frag.appendChild(mk); if (!first) first = mk;
        pos = p + q.length;
      }
      if (pos < t.length) frag.appendChild(document.createTextNode(t.slice(pos)));
      n.parentNode.replaceChild(frag, n);
    });
    if (first) setTimeout(function () { first.scrollIntoView({ block: "center" }); }, 90);
  }

  /* ---------- illustrations (dropped in later) -------------------------- */
  function injectImages() {
    var man = window.PS_IMAGES;
    if (!man || PAGE.kind !== "chapter") return;
    var list = man[PAGE.vol + "-" + PAGE.ch];
    if (!list || !list.length) return;
    var paras = Array.prototype.slice.call(document.querySelectorAll(".prose > p"));
    list.forEach(function (im) {
      var fig = el("figure", "illus");
      var img = el("img");
      img.src = (im.src.indexOf("/") === 0 || /^https?:/.test(im.src)) ? im.src : ROOT + "images/" + im.src;
      img.alt = im.alt || im.caption || "";
      img.loading = "lazy";
      fig.appendChild(img);
      if (im.caption) fig.appendChild(el("figcaption", null, im.caption));
      var after = typeof im.after === "number" ? im.after : 0;
      var anchor = paras[Math.min(after, paras.length - 1)];
      if (anchor) anchor.parentNode.insertBefore(fig, anchor.nextSibling);
      else $(".prose").appendChild(fig);
    });
  }

  /* ---------- progress + resume ----------------------------------------- */
  function chapterRuntime() {
    var bar = el("div", "progress"); document.body.appendChild(bar);
    var v = vol(PAGE.vol), c = v && v.chapters.filter(function (x) { return x.n === PAGE.ch; })[0];
    var saved = store("pos:" + PAGE.vol + "-" + PAGE.ch);
    var restored = false;
    var tick = function () {
      var h = document.documentElement;
      var max = h.scrollHeight - h.clientHeight;
      var pct = max > 40 ? Math.min(1, h.scrollTop / max) : 1;
      bar.style.width = (pct * 100).toFixed(1) + "%";
      if (c) store("last", { v: PAGE.vol, c: PAGE.ch, title: c.title, vshort: v.short,
                             url: v.slug + "/" + c.file, pct: Math.round(pct * 100) });
      store("pos:" + PAGE.vol + "-" + PAGE.ch, h.scrollTop);
      if (pct > 0.85) markRead(PAGE.vol, PAGE.ch);
    };
    var raf = false;
    addEventListener("scroll", function () {
      if (raf) return; raf = true;
      requestAnimationFrame(function () { raf = false; tick(); });
    }, { passive: true });
    tick();
    if (saved && saved > 300 && !location.search && !location.hash) showResumeHint(saved);
    function showResumeHint(y) {
      var t = el("div", "resume");
      t.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:1rem;z-index:80;" +
        "max-width:min(26rem,92vw);margin:0;box-shadow:0 10px 30px -12px var(--shadow-lift);background:var(--paper)";
      var txt = el("div", "resume__txt");
      txt.appendChild(el("strong", null, "முன்பு படித்த இடத்திற்குச் செல்லவா?"));
      txt.appendChild(el("small", null, "இந்த அத்தியாயத்தில் நீங்கள் நின்ற இடம்."));
      var go = el("button", "btn", "செல்"); var no = el("button", "btn"); no.innerHTML = icon("x");
      go.addEventListener("click", function () { scrollTo({ top: y, behavior: "smooth" }); t.remove(); });
      no.addEventListener("click", function () { t.remove(); });
      t.appendChild(txt); t.appendChild(go); t.appendChild(no);
      document.body.appendChild(t);
      setTimeout(function () { if (t.parentNode) t.remove(); }, 9000);
    }
  }

  function homeRuntime() {
    var slot = $("#resume-slot"); if (!slot) return;
    var last = store("last");
    if (!last || !last.url) return;
    var card = el("div", "resume");
    var txt = el("div", "resume__txt");
    txt.appendChild(el("small", null, "தொடர்ந்து படிக்க · பாகம் " + last.v + " · " + (last.vshort || "")));
    txt.appendChild(el("strong", null, last.c + ". " + last.title));
    var a = el("a", "btn", (last.pct ? last.pct + "% · " : "") + "செல் →");
    a.href = ROOT + last.url;
    card.appendChild(txt); card.appendChild(a);
    slot.appendChild(card);
  }

  function markToc() {
    var links = document.querySelectorAll(".toc a[data-ch]");
    if (!links.length) return;
    Array.prototype.forEach.call(links, function (a) {
      if (isRead(+a.dataset.vol, +a.dataset.ch)) a.classList.add("is-read");
    });
    var last = store("last");
    if (last) {
      var cur = document.querySelector('.toc a[data-vol="' + last.v + '"][data-ch="' + last.c + '"]');
      if (cur) cur.classList.add("is-current");
    }
  }

  /* ---------- icons ------------------------------------------------------ */
  function icon(n) {
    var p = {
      menu: '<path d="M3 6h14M3 10h14M3 14h10"/>',
      search: '<circle cx="8.5" cy="8.5" r="5.2"/><path d="M12.4 12.4L17 17"/>',
      type: '<path d="M3 15l4.5-11L12 15M4.6 11.5h5.9M13.5 15l3-7 3 7M14.6 12.8h3.8"/>',
      sun: '<circle cx="10" cy="10" r="3.6"/><path d="M10 2v1.6M10 16.4V18M2 10h1.6M16.4 10H18M4.4 4.4l1.1 1.1M14.5 14.5l1.1 1.1M15.6 4.4l-1.1 1.1M5.5 14.5l-1.1 1.1"/>',
      moon: '<path d="M16.3 11.6A6.6 6.6 0 018.4 3.7a6.6 6.6 0 107.9 7.9z"/>',
      book: '<path d="M10 5.6S8.4 4.2 5.4 4.2H3.2v10.3h2.2c3 0 4.6 1.4 4.6 1.4M10 5.6s1.6-1.4 4.6-1.4h2.2v10.3h-2.2c-3 0-4.6 1.4-4.6 1.4M10 5.6v10.3"/>',
      "w-narrow": '<rect x="2.5" y="4.5" width="15" height="11" rx="1.5" opacity=".45"/><rect x="8" y="6.5" width="4" height="7" rx="1"/>',
      "w-medium": '<rect x="2.5" y="4.5" width="15" height="11" rx="1.5" opacity=".45"/><rect x="6.5" y="6.5" width="7" height="7" rx="1"/>',
      "w-wide":   '<rect x="2.5" y="4.5" width="15" height="11" rx="1.5" opacity=".45"/><rect x="5" y="6.5" width="10" height="7" rx="1"/>',
      "w-full":   '<rect x="2.5" y="4.5" width="15" height="11" rx="1.5" opacity=".45"/><rect x="3.8" y="6.5" width="12.4" height="7" rx="1"/>',
      home: '<path d="M3.5 9.2L10 3.6l6.5 5.6V16a1 1 0 01-1 1h-3.2v-4.4H7.7V17H4.5a1 1 0 01-1-1z"/>',
      x: '<path d="M5 5l10 10M15 5L5 15"/>'
    }[n] || "";
    return '<svg viewBox="0 0 20 20" aria-hidden="true">' + p + "</svg>";
  }

  /* ---------- wire up ---------------------------------------------------- */
  function init() {
    document.documentElement.classList.add("ps-boot");
    var theme0 = store("theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    var width0 = store("width") || "medium";

    var tb = $("#toc-btn"); if (tb) { tb.innerHTML = icon("menu"); tb.title = "பொருளடக்கம் (c)"; tb.addEventListener("click", openDrawer); }
    var sb = $("#search-btn"); if (sb) { sb.innerHTML = icon("search"); sb.title = "தேடல் (/)"; sb.addEventListener("click", openSearch); }
    var minus = $("#fs-minus"), plus = $("#fs-plus");
    if (minus) minus.addEventListener("click", function () { bumpSize(-1); });
    if (plus) plus.addEventListener("click", function () { bumpSize(1); });

    var THEME_ICON = { light: "sun", sepia: "book", dark: "moon" };
    var tseg = $("#theme-seg");
    if (tseg) {
      Array.prototype.forEach.call(tseg.querySelectorAll("button"), function (b) {
        b.innerHTML = icon(THEME_ICON[b.getAttribute("data-t")] || "sun");
        b.addEventListener("click", function () { applyTheme(b.getAttribute("data-t")); });
      });
    }
    var wseg = $("#width-seg");
    if (wseg) {
      Array.prototype.forEach.call(wseg.querySelectorAll("button"), function (b) {
        b.innerHTML = icon("w-" + b.getAttribute("data-w"));
        b.addEventListener("click", function () { applyWidth(b.getAttribute("data-w")); });
      });
    }

    addEventListener("keydown", function (e) {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) {
        if (e.key === "Escape") closeAll();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") return closeAll();
      if (e.key === "/") { e.preventDefault(); return openSearch(); }
      if (e.key === "c" || e.key === "C") { e.preventDefault(); return openDrawer(); }
      if (e.key === "t" || e.key === "T") return cycleTheme();
      if (e.key === "+" || e.key === "=") return bumpSize(1);
      if (e.key === "-") return bumpSize(-1);
      if (e.key === "[" || e.key === "]") {
        var cur = WIDTHS.indexOf(document.documentElement.getAttribute("data-width"));
        if (cur < 0) cur = 1;
        return applyWidth(WIDTHS[Math.max(0, Math.min(WIDTHS.length - 1, cur + (e.key === "]" ? 1 : -1)))]);
      }
      if (e.key === "ArrowRight") { var n = $("#next-link"); if (n) location.href = n.href; }
      if (e.key === "ArrowLeft") { var p = $("#prev-link"); if (p) location.href = p.href; }
    });

    /* applied last: the segmented buttons must exist before they are marked */
    applyTheme(theme0);
    applyWidth(width0);
    applySize(store("fs") == null ? SIZE_DEFAULT : store("fs"));

    if (PAGE.kind === "chapter") { chapterRuntime(); highlightQuery(); injectImages(); }
    if (PAGE.kind === "home") homeRuntime();
    markToc();

    /* rAF does not fire in a background tab, so a timer backs it up —
       otherwise the page could keep transitions disabled indefinitely. */
    var unboot = function () { document.documentElement.classList.remove("ps-boot"); };
    requestAnimationFrame(function () { requestAnimationFrame(unboot); });
    setTimeout(unboot, 150);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
