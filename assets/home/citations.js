(() => {
  const source = document.getElementById('scholar-data');
  const seed = JSON.parse(source.textContent);
  const papers = document.querySelectorAll('article[data-scholar-id]');
  const template = document.getElementById('citation');
  const author = seed.scholar_id;
  const day = 86400000;
  let updated = 0;

  function display(data) {
    const stamp = Date.parse(data.updated);
    if (data.scholar_id !== author || !(stamp > updated) || !data.publications) return;
    const records = Object.entries(data.publications).filter(([id]) => id.startsWith(author + ':'));
    if (!records.length) return;
    updated = stamp;

    for (const paper of papers) {
      // Prefer the Scholar ID even when the paper has been retitled. For new
      // entries, accept a title only when it identifies exactly one record.
      const id = author + ':' + paper.dataset.scholarId;
      let entry = data.publications[id];
      if (!entry) {
        const title = paper.querySelector('h3').textContent.trim().toLowerCase();
        const matches = records.filter(([, item]) => item.bib?.title?.toLowerCase() === title);
        if (matches.length === 1) entry = matches[0][1];
      }
      const count = entry?.num_citations;
      const previous = paper.querySelector('.citation');
      if (!Number.isSafeInteger(count) || count <= 10 || !/^\d+(,\d+)*$/.test(entry.cites)) {
        previous?.remove();
        continue;
      }

      const link = previous || template.content.firstElementChild.cloneNode(true);
      link.querySelector('span').textContent = 'Cited by ' + count.toLocaleString('en-US');
      link.href = 'https://scholar.google.com/scholar?hl=en&cites=' + entry.cites;
      link.title = 'Google Scholar · ' + data.updated.slice(0, 10);
      if (!previous) paper.querySelector('.venue').after(link);
    }
  }

  display(seed);
  if (location.protocol === 'file:') return;

  const {repository, cdn, local} = source.dataset;
  const file = 'google-scholar-stats/gs_data.json';
  const feeds = local ? [local] : ['https://raw.githubusercontent.com/' + repository + '/' + file];
  if (!local && cdn === 'true') feeds.unshift('https://cdn.jsdelivr.net/gh/' + repository + '@' + file);

  async function refresh() {
    for (const url of feeds) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), local ? 24000 : 7000);
      try {
        const response = await fetch(url, {cache: 'no-cache', credentials: 'omit', signal: controller.signal});
        if (!response.ok) continue;
        const data = await response.json();
        display(data);
        if (data.scholar_id === author && Date.now() - Date.parse(data.updated) < day) break;
      } catch {
        // Retain the last valid figures if the cache or network is unavailable.
      } finally {
        clearTimeout(timeout);
      }
    }
  }
  refresh();
  setInterval(refresh, day);
})();
