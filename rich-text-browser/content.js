(function () {
  'use strict';

  const PANEL_ID = 'rtb-root';
  const existing = document.getElementById(PANEL_ID);
  if (existing) {
    existing.style.display = existing.style.display === 'none' ? 'block' : 'none';
    return;
  }

  /* ── Extraction via clipboard RTF / fallback ─────────────────────── */

  async function extractHTML() {
    const sel = window.getSelection();
    const savedRanges = [];
    for (let i = 0; i < sel.rangeCount; i++) {
      savedRanges.push(sel.getRangeAt(i).cloneRange());
    }

    sel.selectAllChildren(document.body);

    let html = null;

    // Primary: grab the browser's serialised selection (same data the clipboard would get)
    try {
      const range = sel.getRangeAt(0);
      const fragment = range.cloneContents();
      const wrapper = document.createElement('div');
      wrapper.appendChild(fragment);
      html = wrapper.innerHTML;
    } catch (_) { /* ignore */ }

    // Attempt clipboard read for even cleaner output (resolved styles, absolute URLs)
    try {
      document.execCommand('copy');
      const items = await navigator.clipboard.read();
      for (const item of items) {
        if (item.types.includes('text/html')) {
          const blob = await item.getType('text/html');
          html = await blob.text();
          break;
        }
      }
    } catch (_) { /* clipboard read may fail without focus / gesture – that's fine */ }

    // Restore original selection
    sel.removeAllRanges();
    savedRanges.forEach(function (r) { sel.addRange(r); });

    return html || document.body.innerHTML;
  }

  /* ── Parse extracted HTML ────────────────────────────────────────── */

  function parseContent(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const base = document.baseURI;

    // Text blocks – merge adjacent short text nodes, keep paragraphs
    const textBlocks = [];
    doc.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, td, th, blockquote, pre, figcaption, dt, dd, span, div, label, a').forEach(function (el) {
      const t = el.textContent.replace(/\s+/g, ' ').trim();
      if (t.length > 1 && !textBlocks.includes(t)) textBlocks.push(t);
    });

    // Links
    const links = [];
    const seenHref = new Set();
    doc.querySelectorAll('a[href]').forEach(function (a) {
      let href = a.getAttribute('href') || '';
      try { href = new URL(href, base).href; } catch (_) { /* keep as-is */ }
      if (href && !seenHref.has(href)) {
        seenHref.add(href);
        links.push({ href: href, text: a.textContent.trim() || href });
      }
    });

    // Images
    const images = [];
    const seenSrc = new Set();
    doc.querySelectorAll('img[src], picture source[srcset], [style*="background-image"]').forEach(function (el) {
      let src = '';
      if (el.tagName === 'IMG') {
        src = el.getAttribute('src') || '';
      } else if (el.tagName === 'SOURCE') {
        src = (el.getAttribute('srcset') || '').split(',')[0].trim().split(/\s/)[0];
      } else {
        const m = (el.getAttribute('style') || '').match(/url\(["']?([^"')]+)["']?\)/);
        if (m) src = m[1];
      }
      try { src = new URL(src, base).href; } catch (_) { /* keep */ }
      if (src && !seenSrc.has(src)) {
        seenSrc.add(src);
        images.push({ src: src, alt: el.getAttribute('alt') || '' });
      }
    });

    // Videos
    const videos = [];
    const seenVid = new Set();
    doc.querySelectorAll(
      'video[src], video source[src], iframe[src*="youtube"], iframe[src*="youtu.be"], iframe[src*="vimeo"], iframe[src*="dailymotion"], [data-video-src]'
    ).forEach(function (el) {
      let src = el.getAttribute('src') || el.getAttribute('data-video-src') || '';
      try { src = new URL(src, base).href; } catch (_) { /* keep */ }
      if (src && !seenVid.has(src)) {
        seenVid.add(src);
        videos.push({ src: src, type: el.tagName.toLowerCase() });
      }
    });

    return { textBlocks: textBlocks, links: links, images: images, videos: videos };
  }

  /* ── UI helpers ──────────────────────────────────────────────────── */

  function esc(s) {
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }

  function copyText(text) {
    navigator.clipboard.writeText(text).catch(function () {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    });
  }

  /* ── Build panel (Shadow DOM) ────────────────────────────────────── */

  function buildPanel(data) {
    const host = document.createElement('div');
    host.id = PANEL_ID;
    host.style.cssText = 'all:initial;position:fixed;top:16px;right:16px;z-index:2147483647;font-family:system-ui,-apple-system,sans-serif;';
    document.body.appendChild(host);

    const shadow = host.attachShadow({ mode: 'closed' });

    const style = document.createElement('style');
    style.textContent = `
      :host { all: initial; }
      * { box-sizing: border-box; margin: 0; padding: 0; }

      .panel {
        width: 420px;
        max-height: 80vh;
        display: flex;
        flex-direction: column;
        background: rgba(18, 18, 24, 0.92);
        backdrop-filter: blur(24px) saturate(1.6);
        -webkit-backdrop-filter: blur(24px) saturate(1.6);
        border: 1px solid rgba(255,255,255,0.08);
        border-radius: 14px;
        box-shadow: 0 24px 80px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.04) inset;
        color: #e4e4e8;
        font-size: 13px;
        line-height: 1.5;
        overflow: hidden;
        animation: rtb-in 0.25s ease;
      }
      @keyframes rtb-in {
        from { opacity: 0; transform: translateY(-10px) scale(0.97); }
        to   { opacity: 1; transform: translateY(0) scale(1); }
      }

      /* ── Header ── */
      .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 12px 16px 10px;
        cursor: grab;
        user-select: none;
        border-bottom: 1px solid rgba(255,255,255,0.06);
      }
      .header:active { cursor: grabbing; }
      .header h1 {
        font-size: 14px;
        font-weight: 600;
        color: #fff;
        letter-spacing: -0.01em;
      }
      .header-actions { display: flex; gap: 6px; }
      .header-actions button {
        width: 28px;
        height: 28px;
        border-radius: 8px;
        border: none;
        background: rgba(255,255,255,0.06);
        color: #aaa;
        cursor: pointer;
        display: grid;
        place-items: center;
        font-size: 15px;
        transition: background 0.15s, color 0.15s;
      }
      .header-actions button:hover { background: rgba(255,255,255,0.12); color: #fff; }

      /* ── Tabs ── */
      .tabs {
        display: flex;
        padding: 0 12px;
        gap: 2px;
        border-bottom: 1px solid rgba(255,255,255,0.06);
      }
      .tab {
        padding: 8px 12px;
        font-size: 12px;
        font-weight: 500;
        color: #888;
        cursor: pointer;
        border-bottom: 2px solid transparent;
        transition: color 0.15s, border-color 0.15s;
        user-select: none;
        white-space: nowrap;
      }
      .tab:hover { color: #bbb; }
      .tab.active { color: #7c9aff; border-bottom-color: #7c9aff; }
      .badge {
        display: inline-block;
        min-width: 18px;
        height: 18px;
        line-height: 18px;
        padding: 0 5px;
        border-radius: 9px;
        background: rgba(124,154,255,0.15);
        color: #7c9aff;
        font-size: 10px;
        font-weight: 600;
        text-align: center;
        margin-left: 5px;
      }

      /* ── Search ── */
      .search-wrap {
        padding: 8px 12px;
        border-bottom: 1px solid rgba(255,255,255,0.04);
      }
      .search-wrap input {
        width: 100%;
        padding: 7px 10px;
        border-radius: 8px;
        border: 1px solid rgba(255,255,255,0.08);
        background: rgba(255,255,255,0.04);
        color: #ddd;
        font-size: 12px;
        outline: none;
        transition: border-color 0.2s;
      }
      .search-wrap input::placeholder { color: #666; }
      .search-wrap input:focus { border-color: rgba(124,154,255,0.4); }

      /* ── Content ── */
      .content {
        flex: 1;
        overflow-y: auto;
        padding: 6px 0;
        min-height: 120px;
      }
      .content::-webkit-scrollbar { width: 5px; }
      .content::-webkit-scrollbar-track { background: transparent; }
      .content::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 3px; }
      .tab-pane { display: none; }
      .tab-pane.active { display: block; }
      .empty {
        padding: 32px 16px;
        text-align: center;
        color: #555;
        font-size: 12px;
      }

      /* ── Items ── */
      .item {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding: 8px 14px;
        border-bottom: 1px solid rgba(255,255,255,0.03);
        transition: background 0.12s;
      }
      .item:hover { background: rgba(255,255,255,0.03); }
      .item-body { flex: 1; min-width: 0; }
      .item-text {
        word-break: break-word;
        color: #ccc;
      }
      .item-meta {
        font-size: 11px;
        color: #666;
        margin-top: 2px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .item-meta a {
        color: #7c9aff;
        text-decoration: none;
      }
      .item-meta a:hover { text-decoration: underline; }

      .copy-btn {
        flex-shrink: 0;
        width: 26px;
        height: 26px;
        border-radius: 6px;
        border: none;
        background: rgba(255,255,255,0.05);
        color: #777;
        cursor: pointer;
        display: grid;
        place-items: center;
        font-size: 12px;
        transition: all 0.15s;
      }
      .copy-btn:hover { background: rgba(124,154,255,0.15); color: #7c9aff; }

      /* ── Image thumbnails ── */
      .thumb {
        width: 48px;
        height: 48px;
        border-radius: 6px;
        object-fit: cover;
        background: rgba(255,255,255,0.04);
        flex-shrink: 0;
      }

      /* ── Video icon ── */
      .vid-icon {
        width: 48px;
        height: 48px;
        border-radius: 6px;
        background: rgba(124,154,255,0.1);
        display: grid;
        place-items: center;
        flex-shrink: 0;
        color: #7c9aff;
        font-size: 20px;
      }

      /* ── Footer ── */
      .footer {
        padding: 8px 14px;
        border-top: 1px solid rgba(255,255,255,0.06);
        font-size: 11px;
        color: #555;
        display: flex;
        justify-content: space-between;
      }
      .footer a { color: #7c9aff; text-decoration: none; cursor: pointer; }
      .footer a:hover { text-decoration: underline; }

      /* ── Resize handle ── */
      .resize-handle {
        position: absolute;
        bottom: 0; left: 0;
        width: 16px; height: 16px;
        cursor: nesw-resize;
        opacity: 0;
      }
    `;
    shadow.appendChild(style);

    const panel = document.createElement('div');
    panel.className = 'panel';
    panel.innerHTML = buildHTML(data);
    shadow.appendChild(panel);

    setupInteractions(shadow, panel, host, data);
  }

  function buildHTML(data) {
    const tabs = [
      { key: 'text',   label: 'Text',   count: data.textBlocks.length },
      { key: 'links',  label: 'Links',  count: data.links.length },
      { key: 'images', label: 'Images', count: data.images.length },
      { key: 'videos', label: 'Videos', count: data.videos.length }
    ];

    let h = '';

    // Header
    h += '<div class="header">';
    h += '<h1>Rich Text Browser</h1>';
    h += '<div class="header-actions">';
    h += '<button class="btn-refresh" title="Re-extract">&#x21bb;</button>';
    h += '<button class="btn-close" title="Close">&times;</button>';
    h += '</div></div>';

    // Tabs
    h += '<div class="tabs">';
    tabs.forEach(function (t, i) {
      h += '<div class="tab' + (i === 0 ? ' active' : '') + '" data-tab="' + t.key + '">';
      h += t.label + '<span class="badge">' + t.count + '</span></div>';
    });
    h += '</div>';

    // Search
    h += '<div class="search-wrap"><input type="text" placeholder="Filter results\u2026" /></div>';

    // Content
    h += '<div class="content">';

    // Text pane
    h += '<div class="tab-pane active" data-pane="text">';
    if (data.textBlocks.length === 0) {
      h += '<div class="empty">No text found</div>';
    } else {
      data.textBlocks.forEach(function (t) {
        h += '<div class="item" data-search="' + esc(t.toLowerCase()) + '">';
        h += '<div class="item-body"><div class="item-text">' + esc(t) + '</div></div>';
        h += '<button class="copy-btn" data-copy="' + esc(t) + '" title="Copy">&#x2398;</button>';
        h += '</div>';
      });
    }
    h += '</div>';

    // Links pane
    h += '<div class="tab-pane" data-pane="links">';
    if (data.links.length === 0) {
      h += '<div class="empty">No links found</div>';
    } else {
      data.links.forEach(function (l) {
        h += '<div class="item" data-search="' + esc((l.text + ' ' + l.href).toLowerCase()) + '">';
        h += '<div class="item-body">';
        h += '<div class="item-text">' + esc(l.text) + '</div>';
        h += '<div class="item-meta"><a href="' + esc(l.href) + '" target="_blank" rel="noopener">' + esc(l.href) + '</a></div>';
        h += '</div>';
        h += '<button class="copy-btn" data-copy="' + esc(l.href) + '" title="Copy URL">&#x2398;</button>';
        h += '</div>';
      });
    }
    h += '</div>';

    // Images pane
    h += '<div class="tab-pane" data-pane="images">';
    if (data.images.length === 0) {
      h += '<div class="empty">No images found</div>';
    } else {
      data.images.forEach(function (img) {
        h += '<div class="item" data-search="' + esc((img.alt + ' ' + img.src).toLowerCase()) + '">';
        h += '<img class="thumb" src="' + esc(img.src) + '" alt="' + esc(img.alt) + '" loading="lazy" />';
        h += '<div class="item-body">';
        if (img.alt) h += '<div class="item-text">' + esc(img.alt) + '</div>';
        h += '<div class="item-meta"><a href="' + esc(img.src) + '" target="_blank" rel="noopener">' + esc(img.src) + '</a></div>';
        h += '</div>';
        h += '<button class="copy-btn" data-copy="' + esc(img.src) + '" title="Copy URL">&#x2398;</button>';
        h += '</div>';
      });
    }
    h += '</div>';

    // Videos pane
    h += '<div class="tab-pane" data-pane="videos">';
    if (data.videos.length === 0) {
      h += '<div class="empty">No videos found</div>';
    } else {
      data.videos.forEach(function (v) {
        h += '<div class="item" data-search="' + esc(v.src.toLowerCase()) + '">';
        h += '<div class="vid-icon">&#x25B6;</div>';
        h += '<div class="item-body">';
        h += '<div class="item-text">' + esc(v.type) + '</div>';
        h += '<div class="item-meta"><a href="' + esc(v.src) + '" target="_blank" rel="noopener">' + esc(v.src) + '</a></div>';
        h += '</div>';
        h += '<button class="copy-btn" data-copy="' + esc(v.src) + '" title="Copy URL">&#x2398;</button>';
        h += '</div>';
      });
    }
    h += '</div>';

    h += '</div>'; // .content

    // Footer
    h += '<div class="footer">';
    h += '<span>Extracted from clipboard RTF</span>';
    h += '<a class="btn-export">Export JSON</a>';
    h += '</div>';

    return h;
  }

  /* ── Interactions ────────────────────────────────────────────────── */

  function setupInteractions(shadow, panel, host, data) {
    // Tabs
    shadow.querySelectorAll('.tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        shadow.querySelectorAll('.tab').forEach(function (t) { t.classList.remove('active'); });
        shadow.querySelectorAll('.tab-pane').forEach(function (p) { p.classList.remove('active'); });
        tab.classList.add('active');
        shadow.querySelector('[data-pane="' + tab.dataset.tab + '"]').classList.add('active');
      });
    });

    // Close
    shadow.querySelector('.btn-close').addEventListener('click', function () {
      host.style.display = 'none';
    });

    // Refresh
    shadow.querySelector('.btn-refresh').addEventListener('click', function () {
      host.remove();
      main();
    });

    // Copy buttons
    shadow.addEventListener('click', function (e) {
      var btn = e.target.closest('.copy-btn');
      if (!btn) return;
      copyText(btn.dataset.copy);
      btn.textContent = '\u2713';
      btn.style.color = '#5cff7c';
      setTimeout(function () { btn.innerHTML = '&#x2398;'; btn.style.color = ''; }, 1200);
    });

    // Search / filter
    var searchInput = shadow.querySelector('.search-wrap input');
    searchInput.addEventListener('input', function () {
      var q = searchInput.value.toLowerCase();
      shadow.querySelectorAll('.tab-pane').forEach(function (pane) {
        var visibleCount = 0;
        var items = pane.querySelectorAll('.item');
        items.forEach(function (item) {
          var match = !q || (item.dataset.search || '').indexOf(q) !== -1;
          item.style.display = match ? '' : 'none';
          if (match) visibleCount++;
        });

        var tabKey = pane.dataset.pane;
        var badge = shadow.querySelector('.tab[data-tab="' + tabKey + '"] .badge');
        if (badge) {
          var totalCount = 0;
          if (tabKey === 'text') totalCount = data.textBlocks.length;
          else if (tabKey === 'links') totalCount = data.links.length;
          else if (tabKey === 'images') totalCount = data.images.length;
          else if (tabKey === 'videos') totalCount = data.videos.length;

          badge.textContent = q ? visibleCount : totalCount;
        }
      });
    });

    // Export JSON
    shadow.querySelector('.btn-export').addEventListener('click', function () {
      var json = JSON.stringify(data, null, 2);
      var blob = new Blob([json], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'rtb-extract-' + Date.now() + '.json';
      a.click();
      URL.revokeObjectURL(a.href);
    });

    // Drag
    var header = shadow.querySelector('.header');
    var dragging = false, dx = 0, dy = 0;

    header.addEventListener('mousedown', function (e) {
      if (e.target.closest('button')) return;
      dragging = true;
      var rect = host.getBoundingClientRect();
      dx = e.clientX - rect.left;
      dy = e.clientY - rect.top;
      e.preventDefault();
    });

    document.addEventListener('mousemove', function (e) {
      if (!dragging) return;
      host.style.left = (e.clientX - dx) + 'px';
      host.style.top = (e.clientY - dy) + 'px';
      host.style.right = 'auto';
    });

    document.addEventListener('mouseup', function () {
      dragging = false;
    });

    // Prevent host-page key capture while focused
    panel.addEventListener('keydown', function (e) { e.stopPropagation(); });
  }

  /* ── Main ────────────────────────────────────────────────────────── */

  async function main() {
    // Show loading indicator
    var loadHost = document.createElement('div');
    loadHost.id = PANEL_ID;
    loadHost.style.cssText = 'all:initial;position:fixed;top:16px;right:16px;z-index:2147483647;font-family:system-ui;';
    document.body.appendChild(loadHost);
    var loadShadow = loadHost.attachShadow({ mode: 'closed' });
    loadShadow.innerHTML = '<div style="background:rgba(18,18,24,0.92);backdrop-filter:blur(24px);border-radius:14px;padding:24px 32px;color:#888;font-size:13px;box-shadow:0 24px 80px rgba(0,0,0,0.55);border:1px solid rgba(255,255,255,0.08);display:flex;align-items:center;gap:12px;"><svg width="18" height="18" viewBox="0 0 24 24" style="animation:spin 0.8s linear infinite;flex-shrink:0"><style>@keyframes spin{to{transform:rotate(360deg)}}</style><circle cx="12" cy="12" r="10" fill="none" stroke="#7c9aff" stroke-width="2.5" stroke-dasharray="50 20" stroke-linecap="round"/></svg>Extracting page content\u2026</div>';

    try {
      var html = await extractHTML();
      var data = parseContent(html);
      loadHost.remove();
      buildPanel(data);
    } catch (err) {
      console.error('Rich Text Browser:', err);
      loadShadow.innerHTML = '<div style="background:rgba(18,18,24,0.92);backdrop-filter:blur(24px);border-radius:14px;padding:24px 32px;color:#ff6b6b;font-size:13px;box-shadow:0 24px 80px rgba(0,0,0,0.55);border:1px solid rgba(255,255,255,0.08);">Extraction failed: ' + esc(err.message) + '</div>';
    }
  }

  main();
})();
