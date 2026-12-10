/* Protea Living Background v2 — latent loading, 100ms intent delay, LRU-3 decoded cache, compositor-only */
(function () {
  'use strict';

  var ASSET_VER = 'hv2';
  var INTENT_MS = 100;
  var MAX_CACHE = 3;

  var prefersReduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var isTouchOnly = function () {
    return !!(window.matchMedia && window.matchMedia('(hover: none)').matches);
  };

  // Backdrop with two crossfading compositor layers + dark scrim
  var bg = document.createElement('div');
  bg.className = 'protea-living-bg';
  bg.setAttribute('aria-hidden', 'true');
  var layerA = document.createElement('div');
  layerA.className = 'protea-living-layer';
  var layerB = document.createElement('div');
  layerB.className = 'protea-living-layer';
  var scrim = document.createElement('div');
  scrim.className = 'protea-living-scrim';
  bg.appendChild(layerA);
  bg.appendChild(layerB);
  bg.appendChild(scrim);
  document.body.prepend(bg);

  var activeLayer = layerA;
  var idleLayer = layerB;

  // Proof card
  var card = document.createElement('aside');
  card.className = 'protea-living-card';
  card.setAttribute('role', 'region');
  card.setAttribute('aria-label', 'Proof preview');
  card.setAttribute('aria-live', 'polite');
  document.body.appendChild(card);

  var manifest = null;
  var manifestPromise = null;
  var intentTimer = null;
  var hideTimer = null;
  var loadToken = 0;
  var activeKey = null;
  var cardHovered = false;
  var rafId = 0;
  var pendingMouse = null;

  // LRU cache of decoded Image objects (capped at MAX_CACHE)
  var imgCache = new Map();

  function loadManifest() {
    if (manifest) return Promise.resolve(manifest);
    if (!manifestPromise) {
      manifestPromise = fetch('./portfolio-media.json?v=' + ASSET_VER, { credentials: 'same-origin' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) { manifest = data; return data; })
        .catch(function () { return null; });
    }
    return manifestPromise;
  }

  function findItem(key, data) {
    if (!data || !key) return null;
    var k = String(key).toLowerCase();
    var pools = [data.projects || [], data.highlights || [], data.credentials || []];
    for (var i = 0; i < pools.length; i++) {
      var arr = pools[i];
      for (var j = 0; j < arr.length; j++) {
        var it = arr[j];
        if ((it.id && it.id.toLowerCase() === k) || (it.title && it.title.toLowerCase().indexOf(k) !== -1)) {
          return it;
        }
      }
    }
    return null;
  }

  function loadDecodedImage(src) {
    var versioned = src + (src.indexOf('?') === -1 ? '?v=' + ASSET_VER : '');
    if (imgCache.has(versioned)) {
      var cached = imgCache.get(versioned);
      imgCache.delete(versioned);
      imgCache.set(versioned, cached);
      return Promise.resolve(versioned);
    }
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.decoding = 'async';
      img.onload = function () {
        var done = function () {
          if (imgCache.size >= MAX_CACHE) {
            var oldestKey = imgCache.keys().next().value;
            imgCache.delete(oldestKey);
          }
          imgCache.set(versioned, img);
          resolve(versioned);
        };
        if (typeof img.decode === 'function') {
          img.decode().then(done, done);
        } else {
          done();
        }
      };
      img.onerror = reject;
      img.src = versioned;
    });
  }

  function esc(str) {
    return String(str || '').replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function applyBackdrop(styleVal) {
    idleLayer.style.backgroundImage = styleVal;
    idleLayer.classList.add('visible');
    activeLayer.classList.remove('visible');
    var tmp = activeLayer;
    activeLayer = idleLayer;
    idleLayer = tmp;
    bg.classList.add('active');
    document.body.classList.add('protea-living-active');
  }

  function renderCard(item) {
    var kindLabel = item.kind === 'project'
      ? (item.preview_image ? 'Live Project Preview' : 'Project Proof')
      : ((item.posts && item.posts.length) ? 'LinkedIn Post Proof' : 'Verified Credential Proof');

    var metaParts = [];
    if (item.issuer) metaParts.push(item.issuer);
    if (item.issued_at) metaParts.push(item.issued_at);
    var metaHtml = metaParts.length ? '<div class="protea-card-meta">' + esc(metaParts.join(' · ')) + '</div>' : '';

    var chips = (item.skills || item.highlights || []).slice(0, 4);
    var chipsHtml = chips.length
      ? '<div class="protea-card-chips">' + chips.map(function (c) { return '<span class="protea-card-chip">' + esc(c) + '</span>'; }).join('') + '</div>'
      : '';

    var links = [];
    if (item.live_url) links.push('<a href="' + esc(item.live_url) + '" target="_blank" rel="noopener noreferrer">View live ↗</a>');
    if (item.repo_url && !item.is_private) links.push('<a href="' + esc(item.repo_url) + '" target="_blank" rel="noopener noreferrer">View repo ↗</a>');
    if (item.url) links.push('<a href="' + esc(item.url) + '" target="_blank" rel="noopener noreferrer">View proof ↗</a>');
    if (item.posts && item.posts.length && item.posts[0].url) {
      links.push('<a href="' + esc(item.posts[0].url) + '" target="_blank" rel="noopener noreferrer">View post ↗</a>');
    }
    var linksHtml = links.length ? '<div class="protea-living-links">' + links.join('') + '</div>' : '';

    card.innerHTML =
      '<div class="protea-card-head">' +
        '<span class="protea-card-kicker">' + esc(kindLabel) + '</span>' +
        '<button type="button" class="protea-card-close" aria-label="Close preview">×</button>' +
      '</div>' +
      '<div class="protea-card-title">' + esc(item.title) + '</div>' +
      metaHtml +
      '<div class="protea-card-summary">' + esc(item.summary || '') + '</div>' +
      chipsHtml +
      linksHtml;

    var closeBtn = card.querySelector('.protea-card-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        hideNow();
      });
    }
    card.classList.add('open');
  }

  function showByKey(key) {
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
    var myToken = ++loadToken;
    activeKey = key;

    loadManifest().then(function (data) {
      if (myToken !== loadToken) return;
      var item = findItem(key, data);
      if (!item) return;

      renderCard(item);

      var accent = item.accent || ['#6d28d9', '#db2777'];
      var fallbackGrad = 'radial-gradient(circle at 26% 24%, ' + accent[0] + ' 0%, ' + accent[1] + ' 46%, #0b0714 92%)';

      if (item.preview_image) {
        // Show accent backdrop immediately, then crossfade to decoded WebP
        applyBackdrop(fallbackGrad);
        loadDecodedImage(item.preview_image).then(function (verUrl) {
          if (myToken !== loadToken) return;
          applyBackdrop('url("' + verUrl + '")');
        }).catch(function () {});
      } else {
        applyBackdrop(fallbackGrad);
      }
    });
  }

  function scheduleShow(key, immediate) {
    if (intentTimer) { clearTimeout(intentTimer); intentTimer = null; }
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
    if (immediate) {
      showByKey(key);
    } else {
      intentTimer = setTimeout(function () {
        intentTimer = null;
        showByKey(key);
      }, INTENT_MS);
    }
  }

  function hideNow() {
    if (intentTimer) { clearTimeout(intentTimer); intentTimer = null; }
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
    loadToken++;
    activeKey = null;
    bg.classList.remove('active');
    layerA.classList.remove('visible');
    layerB.classList.remove('visible');
    card.classList.remove('open');
    document.body.classList.remove('protea-living-active');
  }

  function scheduleHide() {
    if (intentTimer) { clearTimeout(intentTimer); intentTimer = null; }
    loadToken++;
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(function () {
      if (!cardHovered) hideNow();
    }, 140);
  }

  card.addEventListener('mouseenter', function () {
    cardHovered = true;
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
  });
  card.addEventListener('mouseleave', function () {
    cardHovered = false;
    scheduleHide();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && activeKey) hideNow();
  });

  function bindAll() {
    var nodes = document.querySelectorAll('[data-protea-proof]');
    nodes.forEach(function (el) {
      if (el.dataset.proteaBound) return;
      el.dataset.proteaBound = '1';
      var key = el.getAttribute('data-protea-proof');
      if (!el.hasAttribute('aria-hidden') && !el.hasAttribute('tabindex')) {
        el.setAttribute('tabindex', '0');
      }
      el.addEventListener('pointerenter', function (e) {
        if (e.pointerType === 'touch') return;
        scheduleShow(key, false);
      });
      el.addEventListener('mouseenter', function () {
        if (isTouchOnly()) return;
        scheduleShow(key, false);
      });
      el.addEventListener('focus', function () {
        scheduleShow(key, false);
      });
      el.addEventListener('pointerleave', function (e) {
        if (e.pointerType === 'touch') return;
        scheduleHide();
      });
      el.addEventListener('mouseleave', function () {
        if (isTouchOnly()) return;
        scheduleHide();
      });
      el.addEventListener('blur', function () {
        scheduleHide();
      });
      el.addEventListener('click', function (e) {
        if (e.target && e.target.closest('a')) return;
        if (isTouchOnly() || window.innerWidth <= 820) {
          if (activeKey === key) hideNow();
          else scheduleShow(key, true);
        }
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindAll);
  } else {
    bindAll();
  }

  // Throttled rAF subtle cursor parallax (compositor-only, zero layout reads per frame)
  if (!prefersReduced) {
    window.addEventListener('mousemove', function (e) {
      if (!activeKey) return;
      pendingMouse = { x: e.clientX, y: e.clientY };
      if (!rafId) {
        rafId = requestAnimationFrame(function () {
          rafId = 0;
          if (!pendingMouse || !activeKey) return;
          var dx = ((pendingMouse.x / (window.innerWidth || 1)) - 0.5) * 14;
          var dy = ((pendingMouse.y / (window.innerHeight || 1)) - 0.5) * 14;
          activeLayer.style.transform = 'translate3d(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px,0) scale(1.03)';
        });
      }
    }, { passive: true });
  }
})();
