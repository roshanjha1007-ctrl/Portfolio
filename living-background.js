/* Protea Living Background controller — hover/focus on desktop, tap-to-open on mobile, lazy media */
(function () {
  const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const bg = document.createElement('div');
  bg.className = 'protea-living-bg';
  bg.setAttribute('aria-hidden', 'true');
  document.body.prepend(bg);

  const card = document.createElement('aside');
  card.className = 'protea-living-card';
  card.setAttribute('role', 'region');
  card.setAttribute('aria-label', 'Proof preview');
  document.body.appendChild(card);

  let manifest = null;
  let cycleTimer = null;

  fetch('./portfolio-media.json')
    .then(r => r.ok ? r.json() : null)
    .then(data => { manifest = data; bindTriggers(); })
    .catch(() => {});

  function findItem(key) {
    if (!manifest || !key) return null;
    const k = key.toLowerCase();
    return (manifest.projects || []).find(p => p.title.toLowerCase().includes(k) || p.id.toLowerCase() === k)
      || (manifest.credentials || []).find(c => c.title.toLowerCase().includes(k) || c.id.toLowerCase() === k);
  }

  function showItem(item) {
    if (!item) return;
    if (cycleTimer) { clearInterval(cycleTimer); cycleTimer = null; }
    if (item.preview_image) {
      bg.style.backgroundImage = `url('${item.preview_image}')`;
      bg.classList.add('active');
    } else {
      bg.style.backgroundImage = 'radial-gradient(circle at 30% 30%, rgba(244,114,182,0.28), rgba(18,12,20,0.92))';
      bg.classList.add('active');
    }
    const links = [];
    if (item.live_url) links.push(`<a href="${item.live_url}" target="_blank" rel="noopener">View live ↗</a>`);
    if (item.repo_url && !item.is_private) links.push(`<a href="${item.repo_url}" target="_blank" rel="noopener">View repo ↗</a>`);
    if (item.url) links.push(`<a href="${item.url}" target="_blank" rel="noopener">View credential ↗</a>`);
    const posts = item.posts || [];
    if (posts.length && posts[0].url) links.push(`<a href="${posts[0].url}" target="_blank" rel="noopener">View post ↗</a>`);

    card.innerHTML = `
      <div style="font-size:11px;opacity:.7;text-transform:uppercase">${item.kind || 'proof'}</div>
      <div style="font-weight:700;font-size:15px;margin-top:2px">${item.title}</div>
      <div style="font-size:13px;opacity:.85;margin-top:4px">${item.summary || item.issuer || ''}</div>
      <div class="protea-living-links">${links.join('')}</div>
    `;
    card.classList.add('open');
  }

  function hideItem() {
    if (cycleTimer) { clearInterval(cycleTimer); cycleTimer = null; }
    bg.classList.remove('active');
    card.classList.remove('open');
  }

  function bindTriggers() {
    document.querySelectorAll('[data-protea-proof]').forEach(el => {
      const key = el.getAttribute('data-protea-proof');
      el.setAttribute('tabindex', el.getAttribute('tabindex') || '0');
      el.addEventListener('mouseenter', () => showItem(findItem(key)));
      el.addEventListener('focus', () => showItem(findItem(key)));
      el.addEventListener('mouseleave', hideItem);
      el.addEventListener('blur', hideItem);
      el.addEventListener('click', (e) => {
        if (window.matchMedia('(hover: none)').matches) {
          e.preventDefault();
          showItem(findItem(key));
        }
      });
    });
  }

  if (!prefersReduced) {
    document.addEventListener('mousemove', (e) => {
      if (!bg.classList.contains('active')) return;
      const x = ((e.clientX / window.innerWidth) - 0.5) * 14;
      const y = ((e.clientY / window.innerHeight) - 0.5) * 14;
      bg.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(1.03)`;
    }, { passive: true });
  }
})();
