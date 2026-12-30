(() => {
  const root = document.documentElement;
  const theme = document.getElementById('theme');
  const nav = document.getElementById('navigation');
  const menu = document.getElementById('hamburger');
  const more = nav.querySelector('details');
  const viewer = document.getElementById('viewer');

  for (const link of document.links) {
    if (/^https?:/.test(link.getAttribute('href'))) {
      link.target = '_blank';
      link.rel = 'noopener';
    }
  }

  theme.setAttribute('aria-pressed', root.dataset.theme === 'dark');
  theme.addEventListener('click', () => {
    const dark = root.dataset.theme !== 'dark';
    root.dataset.theme = dark ? 'dark' : 'light';
    theme.setAttribute('aria-pressed', dark);
    try { localStorage.setItem('ly-theme', root.dataset.theme); } catch {}
  });

  function closeMenu() {
    nav.classList.remove('open');
    menu.setAttribute('aria-expanded', 'false');
    more.open = false;
  }
  menu.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    menu.setAttribute('aria-expanded', open);
    if (open) nav.querySelector('a').focus({preventScroll: true});
  });
  document.addEventListener('click', event => {
    if (menu.contains(event.target)) return;
    if (!nav.contains(event.target) || event.target.closest('a')) closeMenu();
    else if (!more.contains(event.target)) more.open = false;
  });
  document.addEventListener('focusin', event => {
    if (!nav.contains(event.target) && event.target !== menu) closeMenu();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (more.open) {
      more.open = false;
      more.querySelector('summary').focus();
    } else if (nav.classList.contains('open')) {
      closeMenu();
      menu.focus();
    }
  });

  // All selected publications are visible until a topic is chosen.
  const filters = document.querySelectorAll('.filters button');
  const papers = document.querySelectorAll('#papers .paper');
  for (const button of filters) {
    button.addEventListener('click', () => {
      const topic = button.dataset.topic;
      for (const filter of filters) filter.setAttribute('aria-pressed', filter === button);
      let count = 0;
      for (const paper of papers) {
        paper.hidden = topic !== 'all' && paper.dataset.topic !== topic;
        if (!paper.hidden) count++;
      }
      document.getElementById('result').textContent = 'Showing ' + count + ' selected publications';
    });
  }

  // The news archive uses whole months because entries have no day of publication.
  for (const list of document.querySelectorAll('[data-limit], [data-months]')) {
    const items = [...list.children];
    let older;
    if (list.dataset.months) {
      const now = new Date();
      const first = new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1 - Number(list.dataset.months), 1));
      const cutoff = first.toISOString().slice(0, 7);
      older = items.filter(item => item.querySelector('time').dateTime < cutoff);
    } else {
      older = items.slice(Number(list.dataset.limit));
    }
    if (!older.length) continue;
    const toggle = document.createElement('button');
    toggle.className = 'list-toggle';
    toggle.setAttribute('aria-controls', list.id);
    list.after(toggle);

    function setExpanded(expanded) {
      for (const item of older) item.hidden = !expanded;
      toggle.setAttribute('aria-expanded', expanded);
      toggle.textContent = expanded ? 'Show less' : 'Show ' + older.length + ' ' + list.dataset.label;
    }
    toggle.addEventListener('click', () => {
      const expand = toggle.getAttribute('aria-expanded') !== 'true';
      setExpanded(expand);
      if (!expand) toggle.scrollIntoView({block: 'nearest', behavior: 'instant'});
    });
    setExpanded(false);
  }

  for (const button of document.querySelectorAll('.expand')) {
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    panel.hidden = true;
    button.addEventListener('click', () => {
      panel.hidden = !panel.hidden;
      button.setAttribute('aria-expanded', !panel.hidden);
      const stars = panel.querySelector('[data-badge]');
      if (stars && !panel.hidden) {
        const badge = new Image();
        badge.alt = stars.textContent;
        badge.referrerPolicy = 'no-referrer';
        badge.onload = () => stars.replaceChildren(badge);
        badge.src = stars.dataset.badge;
        delete stars.dataset.badge;
      }
    });
  }

  if (viewer.showModal) {
    const image = viewer.querySelector('img');
    for (const link of document.querySelectorAll('.enlarge')) {
      link.addEventListener('click', event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        image.src = link.href;
        image.alt = link.querySelector('img').alt;
        viewer.showModal();
      });
    }
    viewer.addEventListener('click', event => {
      if (event.target === viewer || event.target === image) viewer.close();
    });
  }

  root.classList.add('ready');
  const entries = [...nav.querySelectorAll('a')].map(link => [link, document.getElementById(link.hash.slice(1))]);
  const mast = document.querySelector('.mast');
  let current;
  function highlight() {
    mast.classList.toggle('scrolled', window.scrollY > 8);
    const line = mast.offsetHeight + 55;
    const end = window.scrollY + window.innerHeight >= root.scrollHeight - 2;
    let active = entries[0][0];
    for (const [link, section] of entries) {
      if (section.getBoundingClientRect().top <= line || end) active = link;
    }
    if (current === active) return;
    if (current) current.removeAttribute('aria-current');
    current = active;
    current.setAttribute('aria-current', 'location');
    more.classList.toggle('current', more.contains(current));
  }
  // Preserve bookmarks from the previous Markdown headings.
  function followBookmark() {
    const slug = location.hash.slice(1).replace(/^-/, '');
    const aliases = {
      'about-me': 'about', 'research-topics': 'about', educations: 'education',
      'selected-publications': 'publications', 'honors-and-awards': 'honors',
      'invited-talks': 'talks', 'co-authors': 'collaborators', 'academic-service': 'service',
      others: 'other-publications'
    };
    const target = document.getElementById(aliases[slug] || slug);
    if (target && target.id !== location.hash.slice(1)) {
      if (target.tagName === 'DETAILS') target.open = true;
      target.scrollIntoView({behavior: 'instant'});
    }
  }
  window.addEventListener('scroll', highlight, {passive: true});
  window.addEventListener('resize', highlight);
  window.addEventListener('hashchange', followBookmark);
  followBookmark();
  highlight();
})();
