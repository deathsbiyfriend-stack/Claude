
  /* ------------------------------------------------------------------ *
   * LOCAL RECORDS — all in this browser's localStorage, nothing else.
   *   inscriptions  notes & bookmarks at moments in videos
   *   recent        Mimir's Well: videos you opened, with last position
   *   archives      Royal Archives: collections (folders, tags) + queue
   * ------------------------------------------------------------------ */
  const DEFAULT_CATS = ['Lore', 'Study', 'Craft', 'Music', 'Laughter', 'Later'];
  const data = (() => {
    const notes = () => store.read('inscriptions', []);
    const saveNotes = (v) => { store.write('inscriptions', v); emit('notes'); };
    function addNote({ vid, title = '', ch = '', t = 0, text = '', cat = '', kind = 'note' }) {
      const n = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), vid, title, ch, t: Math.floor(t), text: text.trim(), cat, kind, at: Date.now() };
      saveNotes([n, ...notes()]);
      return n;
    }
    const removeNote = (id) => saveNotes(notes().filter((n) => n.id !== id));
    const updateNote = (id, patch) => saveNotes(notes().map((n) => (n.id === id ? { ...n, ...patch } : n)));
    const notesFor = (vid) => notes().filter((n) => n.vid === vid).sort((a, b) => a.t - b.t);
    const cats = () => { const s2 = new Set(DEFAULT_CATS); for (const n of notes()) if (n.cat) s2.add(n.cat); return [...s2]; };

    const recent = () => store.read('recent', []);
    function touchRecent(rec) {
      if (!rec || !rec.id) return;
      const list = recent().filter((r) => r.id !== rec.id);
      const prev = recent().find((r) => r.id === rec.id) || {};
      list.unshift({ ...prev, ...rec, at: Date.now() });
      store.write('recent', list.slice(0, 250));
      emit('recent');
    }
    const clearRecent = () => { store.write('recent', [], true); emit('recent'); };
    return { notes, addNote, removeNote, updateNote, notesFor, cats, recent, touchRecent, clearRecent };
  })();

  const archives = (() => {
    const read = () => store.read('archives', { collections: [], queue: [] });
    const save = (v) => { store.write('archives', v); emit('archives'); };
    const queue = () => read().queue || [];
    const collections = () => read().collections || [];
    function enqueue(item, quiet) {
      if (!item || !item.id) return;
      const a = read(); if (a.queue.some((x) => x.id === item.id)) { quiet || raven.show({ kicker: 'The Royal Queue', title: 'Already waiting in the queue', ms: 2000 }); return; }
      a.queue = [...a.queue, { id: item.id, title: item.title || '', ch: item.ch || '' }]; save(a);
      quiet || raven.show({ kicker: 'The Royal Queue', title: item.title || item.id, body: `Added — ${a.queue.length} waiting.`, ms: 2400 });
    }
    const dequeue = (id) => { const a = read(); a.queue = a.queue.filter((x) => x.id !== id); save(a); };
    const moveQ = (id, d) => { const a = read(); const i = a.queue.findIndex((x) => x.id === id); const j = i + d; if (i < 0 || j < 0 || j >= a.queue.length) return; [a.queue[i], a.queue[j]] = [a.queue[j], a.queue[i]]; save(a); };
    const clearQ = () => { const a = read(); a.queue = []; save(a); };
    let queueRun = 0; // how many queued videos played back-to-back (for Skurge)
    function playNext(fromEnd = false) {
      const cur = router.page === 'watch' ? new URLSearchParams(location.search).get('v') : null;
      const a = read(); const next = a.queue.find((x) => x.id !== cur);
      if (!next) { if (fromEnd && queueRun >= 5) eggs.skurge(queueRun); queueRun = 0; return false; }
      a.queue = a.queue.filter((x) => x.id !== next.id && x.id !== cur); save(a);
      queueRun = fromEnd ? queueRun + 1 : 1;
      session.set('queueRun', String(queueRun));
      go('/watch?v=' + encodeURIComponent(next.id));
      return true;
    }
    queueRun = +(session.get('queueRun') || 0);
    function createCollection(name, folder = '') {
      const a = read(); const c = { id: 'c' + Date.now().toString(36), name: name.trim() || 'Untitled collection', folder: folder.trim(), tags: [], items: [], created: Date.now() };
      a.collections = [...a.collections, c]; save(a); eggs.achieve('archivist'); return c;
    }
    const updateCollection = (id, patch) => { const a = read(); a.collections = a.collections.map((c) => (c.id === id ? { ...c, ...patch } : c)); save(a); };
    const deleteCollection = (id) => { const a = read(); a.collections = a.collections.filter((c) => c.id !== id); save(a); };
    function addTo(cid, item) {
      const a = read(); const c = a.collections.find((x) => x.id === cid); if (!c || !item || !item.id) return;
      if (!c.items.some((x) => x.id === item.id)) c.items.push({ id: item.id, title: item.title || '', ch: item.ch || '', addedAt: Date.now() });
      save(a); raven.show({ kicker: 'The Royal Archives', title: `Placed in “${c.name}”`, body: item.title || '', ms: 2400 });
    }
    const removeFrom = (cid, vid) => { const a = read(); const c = a.collections.find((x) => x.id === cid); if (!c) return; c.items = c.items.filter((x) => x.id !== vid); save(a); };
    const replaceAll = (v) => save({ collections: v.collections || [], queue: v.queue || [] });
    /** Chooser: queue, an existing collection, or a new one. */
    const chooser = modal({
      id: 'tn-choose-root', label: 'Place in the Royal Archives', kind: 'dialog', cls: 'tn-choose',
      build: (item) => {
        const nameIn = h('input', { class: 'tn-input', placeholder: 'New collection name', 'aria-label': 'New collection name' });
        const folderIn = h('input', { class: 'tn-input', placeholder: 'Folder (optional)', 'aria-label': 'Folder' });
        return h('div', null,
          h('div', { class: 'tn-modal__head' }, h('div', null, h('div', { class: 'tn-inscr', text: 'The Royal Archives' }), h('h2', { class: 'tn-modal__title', text: 'Where shall it be kept?' })), h('button', { type: 'button', class: 'tn-iconbtn', 'aria-label': 'Close', onclick: () => chooser.close() }, ICONS.x())),
          h('p', { class: 'tn-choose__what', text: item.title || item.id }),
          h('div', { class: 'tn-choose__list' },
            h('button', { type: 'button', class: 'tn-choose__opt', onclick: () => { enqueue(item); chooser.close(); } }, ICONS.queue(), h('span', null, h('b', { text: 'The Royal Queue' }), h('small', { text: `Play in order · ${queue().length} waiting` }))),
            collections().map((c) => h('button', { type: 'button', class: 'tn-choose__opt', onclick: () => { addTo(c.id, item); chooser.close(); } }, ICONS.archives(), h('span', null, h('b', { text: c.name }), h('small', { text: `${c.folder ? c.folder + ' · ' : ''}${c.items.length} kept` }))))),
          h('div', { class: 'tn-choose__new' }, nameIn, folderIn, h('button', { type: 'button', class: 'tn-btn tn-btn--gold', text: 'Create & add', onclick: () => { const c = createCollection(nameIn.value, folderIn.value); addTo(c.id, item); chooser.close(); } })));
      },
      onClose: () => chooser.rebuild(),
    });
    const choose = (item) => { if (item && item.id) { chooser.rebuild(); chooser.open(item); } };
    return { queue, enqueue, dequeue, moveQ, clearQ, playNext, collections, createCollection, updateCollection, deleteCollection, addTo, removeFrom, choose, read, replaceAll };
  })();

  /* ------------------------------------------------------------------ *
   * THE BOOK OF THE ODINSON — drawer for notes, bookmarks, Mimir's Well
   * and the Royal Archives, with search, categories, export & import.
   * ------------------------------------------------------------------ */
  const book = (() => {
    let tab = 'notes', q = '', cat = '', body;
    const TABS = [['notes', 'Inscriptions', 'note'], ['well', "Mimir's Well", 'well'], ['archives', 'Royal Archives', 'archives'], ['queue', 'The Royal Queue', 'queue']];
    const videoLink = (vid, t, label) => h('a', { class: 'tn-link', href: `/watch?v=${encodeURIComponent(vid)}${t ? `&t=${Math.floor(t)}s` : ''}`, text: label });
    const match = (...xs) => !q || xs.some((x) => (x || '').toLowerCase().includes(q.toLowerCase()));
    function notesPane() {
      const list = data.notes().filter((n) => (!cat || n.cat === cat || (cat === '__bm' && n.kind === 'bookmark')) && match(n.text, n.title, n.ch, n.cat));
      const byVid = new Map(); for (const n of list) { if (!byVid.has(n.vid)) byVid.set(n.vid, []); byVid.get(n.vid).push(n); }
      if (!list.length) return emptyNote(q || cat ? 'No inscription matches.' : 'No inscriptions yet. On any video, press Alt+N to write a note at the current moment, or Alt+B to bookmark it.');
      return h('div', { class: 'tn-book__groups' }, [...byVid.entries()].map(([vid, ns]) => h('article', { class: 'tn-book__group' },
        h('header', { class: 'tn-book__ghead' }, h('img', { class: 'tn-book__thumb', src: thumbUrl(vid), alt: '', loading: 'lazy' }), h('div', null, videoLink(vid, 0, ns[0].title || vid), h('div', { class: 'tn-book__ch', text: ns[0].ch || '' }))),
        h('ul', { class: 'tn-book__notes' }, ns.sort((a, b) => a.t - b.t).map((n) => h('li', { class: 'tn-book__note tn-book__note--' + n.kind },
          videoLink(vid, n.t, fmtTime(n.t)),
          h('div', { class: 'tn-book__ntext' }, n.kind === 'bookmark' && !n.text ? h('em', { text: 'Bookmark' }) : h('span', { text: n.text }), n.cat ? h('span', { class: 'tn-tag', text: n.cat }) : null),
          h('select', { class: 'tn-select tn-select--sm', 'aria-label': 'Category', onchange: (e) => data.updateNote(n.id, { cat: e.target.value }) }, h('option', { value: '', text: '—' }), data.cats().map((c) => h('option', { value: c, text: c, selected: c === n.cat ? true : null }))),
          h('button', { type: 'button', class: 'tn-iconbtn', 'aria-label': 'Delete inscription', onclick: () => data.removeNote(n.id) }, ICONS.trash())))))));
    }
    function wellPane() {
      const list = data.recent().filter((r) => match(r.title, r.ch));
      if (!list.length) return emptyNote('Mimir’s Well is still. Videos you open will be remembered here — locally, with where you stopped.');
      return h('div', null,
        h('div', { class: 'tn-book__bar' }, h('span', { class: 'tn-muted', text: `${list.length} remembered` }), h('button', { type: 'button', class: 'tn-btn tn-btn--sm tn-btn--ghost', text: 'Empty the well', onclick: () => { if (confirm('Forget the local list of recently opened videos? (YouTube’s own history is not touched.)')) data.clearRecent(); } })),
        h('ul', { class: 'tn-book__rows' }, list.slice(0, 150).map((r) => h('li', { class: 'tn-book__row' },
          h('img', { class: 'tn-book__thumb', src: thumbUrl(r.id), alt: '', loading: 'lazy' }),
          h('div', { class: 'tn-book__rowtext' }, videoLink(r.id, r.t > 30 && (!r.d || r.t < r.d - 20) ? r.t : 0, r.title || r.id), h('div', { class: 'tn-book__ch', text: `${r.ch || ''}${r.ch ? ' · ' : ''}${fmtDate(r.at)}${r.t > 30 && r.d ? ` · stopped at ${fmtTime(r.t)} of ${fmtTime(r.d)}` : ''}` }),
            r.d ? h('div', { class: 'tn-book__prog' }, h('i', { style: { width: clamp((r.t / r.d) * 100, 0, 100) + '%' } })) : null),
          h('button', { type: 'button', class: 'tn-iconbtn', 'aria-label': 'Place in the Royal Archives', onclick: () => archives.choose(r) }, ICONS.plus())))));
    }
    function archivesPane() {
      const cs = archives.collections();
      const nameIn = h('input', { class: 'tn-input', placeholder: 'Name a new collection', 'aria-label': 'New collection name' });
      const folderIn = h('input', { class: 'tn-input', placeholder: 'Folder (optional)', 'aria-label': 'Folder' });
      const head = h('div', { class: 'tn-book__new' }, nameIn, folderIn, h('button', { type: 'button', class: 'tn-btn tn-btn--gold', text: 'Create', onclick: () => { if (nameIn.value.trim()) archives.createCollection(nameIn.value, folderIn.value); } }));
      if (!cs.length) return h('div', null, head, emptyNote('No collections yet. These are yours alone, kept in this browser, independent of YouTube playlists.'));
      const folders = new Map(); for (const c of cs) { const f = c.folder || 'Unfiled'; if (!folders.has(f)) folders.set(f, []); folders.get(f).push(c); }
      return h('div', null, head, [...folders.entries()].map(([f, list]) => h('div', { class: 'tn-book__folder' }, h('div', { class: 'tn-inscr tn-book__fname', text: f }),
        list.map((c) => {
          const items = c.items.filter((it) => match(it.title, it.ch, c.name, (c.tags || []).join(' ')));
          if (q && !items.length && !match(c.name)) return null;
          const tagIn = h('input', { class: 'tn-input tn-input--sm', placeholder: 'tags, comma-separated', value: (c.tags || []).join(', '), 'aria-label': 'Tags for ' + c.name });
          tagIn.addEventListener('change', () => archives.updateCollection(c.id, { tags: tagIn.value.split(',').map((t) => t.trim()).filter(Boolean) }));
          return h('details', { class: 'tn-book__coll', open: q ? true : null },
            h('summary', null, h('b', { text: c.name }), h('span', { class: 'tn-muted', text: ` · ${c.items.length}` }), (c.tags || []).map((t) => h('span', { class: 'tn-tag', text: t }))),
            h('div', { class: 'tn-book__collbar' }, tagIn,
              h('button', { type: 'button', class: 'tn-btn tn-btn--sm', text: 'Queue all', onclick: () => { for (const it of c.items) archives.enqueue(it, true); raven.show({ kicker: 'The Royal Queue', title: `${c.items.length} queued from “${c.name}”`, ms: 2400 }); } }),
              h('button', { type: 'button', class: 'tn-btn tn-btn--sm tn-btn--ghost', text: 'Rename', onclick: () => { const n = prompt('Rename collection', c.name); if (n) archives.updateCollection(c.id, { name: n }); } }),
              h('button', { type: 'button', class: 'tn-btn tn-btn--sm tn-btn--ghost', text: 'Folder…', onclick: () => { const n = prompt('Move to folder (empty for Unfiled)', c.folder || ''); if (n !== null) archives.updateCollection(c.id, { folder: n.trim() }); } }),
              h('button', { type: 'button', class: 'tn-btn tn-btn--sm tn-btn--danger', text: 'Delete', onclick: () => { if (confirm(`Delete the collection “${c.name}”? The videos themselves are unaffected.`)) archives.deleteCollection(c.id); } })),
            h('ul', { class: 'tn-book__rows' }, items.map((it) => h('li', { class: 'tn-book__row' },
              h('img', { class: 'tn-book__thumb', src: thumbUrl(it.id), alt: '', loading: 'lazy' }),
              h('div', { class: 'tn-book__rowtext' }, videoLink(it.id, 0, it.title || it.id), h('div', { class: 'tn-book__ch', text: it.ch || '' })),
              h('button', { type: 'button', class: 'tn-iconbtn', 'aria-label': 'Add to the queue', onclick: () => archives.enqueue(it) }, ICONS.queue()),
              h('button', { type: 'button', class: 'tn-iconbtn', 'aria-label': 'Remove from collection', onclick: () => archives.removeFrom(c.id, it.id) }, ICONS.trash())))));
        }))));
    }
    function queuePane() {
      const qq = archives.queue();
      if (!qq.length) return emptyNote('The queue is empty. Hover any video and choose “Archive”, or press Alt+Q on a video page.');
      return h('div', null,
        h('div', { class: 'tn-book__bar' }, h('button', { type: 'button', class: 'tn-btn tn-btn--gold tn-btn--sm', onclick: () => { book.close(); archives.playNext(); } }, ICONS.play(), 'Play the queue'), h('button', { type: 'button', class: 'tn-btn tn-btn--sm tn-btn--ghost', text: 'Clear', onclick: () => archives.clearQ() })),
        h('ol', { class: 'tn-book__rows tn-book__rows--q' }, qq.map((it, i) => h('li', { class: 'tn-book__row' },
          h('span', { class: 'tn-book__idx', text: String(i + 1) }),
          h('img', { class: 'tn-book__thumb', src: thumbUrl(it.id), alt: '', loading: 'lazy' }),
          h('div', { class: 'tn-book__rowtext' }, videoLink(it.id, 0, it.title || it.id), h('div', { class: 'tn-book__ch', text: it.ch || '' })),
          h('button', { type: 'button', class: 'tn-iconbtn', 'aria-label': 'Move up', disabled: i === 0 ? true : null, onclick: () => archives.moveQ(it.id, -1) }, ICONS.up()),
          h('button', { type: 'button', class: 'tn-iconbtn', 'aria-label': 'Move down', disabled: i === qq.length - 1 ? true : null, onclick: () => archives.moveQ(it.id, 1) }, ICONS.down()),
          h('button', { type: 'button', class: 'tn-iconbtn', 'aria-label': 'Remove', onclick: () => archives.dequeue(it.id) }, ICONS.trash())))));
    }
    const emptyNote = (txt) => h('div', { class: 'tn-book__empty' }, eff().art ? crackedHammer('tn-book__emptyart') : null, h('p', { text: txt }));
    function render() {
      if (!body) return;
      body.textContent = '';
      const pane = { notes: notesPane, well: wellPane, archives: archivesPane, queue: queuePane }[tab];
      body.append(pane());
    }
    const m = modal({
      id: 'tn-book-root', label: 'The Book of the Odinson', kind: 'drawer', cls: 'tn-book',
      build: () => {
        const search = h('input', { class: 'tn-input tn-book__search', type: 'search', placeholder: 'Search notes, titles, channels, tags…', 'aria-label': 'Search the Book', value: q });
        search.addEventListener('input', debounce(() => { q = search.value.trim(); render(); }, 160));
        const catSel = h('select', { class: 'tn-select', 'aria-label': 'Category filter' }, h('option', { value: '', text: 'All categories' }), h('option', { value: '__bm', text: 'Bookmarks only' }), data.cats().map((c) => h('option', { value: c, text: c })));
        catSel.value = cat; catSel.addEventListener('change', () => { cat = catSel.value; render(); });
        const tabBar = h('div', { class: 'tn-tabs', role: 'tablist', 'aria-label': 'Book sections' }, TABS.map(([id, label, icon]) => h('button', { type: 'button', role: 'tab', class: 'tn-tab', 'aria-selected': String(id === tab), onclick: (e) => { tab = id; $$('.tn-tab', tabBar).forEach((b) => b.setAttribute('aria-selected', String(b === e.currentTarget))); catSel.hidden = tab !== 'notes'; render(); } }, ICONS[icon](), label)));
        catSel.hidden = tab !== 'notes';
        body = h('div', { class: 'tn-book__body', role: 'tabpanel' });
        render();
        return h('div', { class: 'tn-book__inner' },
          h('header', { class: 'tn-modal__head tn-book__head' },
            h('div', null, h('div', { class: 'tn-inscr', text: 'Personal notes · stored in this browser' }), h('h2', { class: 'tn-modal__title', text: 'The Book of the Odinson' })),
            h('button', { type: 'button', class: 'tn-iconbtn', 'aria-label': 'Close the Book', onclick: () => m.close() }, ICONS.x())),
          tabBar, h('div', { class: 'tn-book__filters' }, search, catSel), body,
          h('footer', { class: 'tn-book__foot' },
            h('button', { type: 'button', class: 'tn-btn tn-btn--sm tn-btn--ghost', text: 'Export everything', onclick: () => council.exportAll() }),
            h('button', { type: 'button', class: 'tn-btn tn-btn--sm tn-btn--ghost', text: 'Import…', onclick: () => council.importAll() })));
      },
    });
    for (const ev of ['notes', 'recent', 'archives']) on(ev, () => { if (m.isOpen()) render(); });
    return { open: (t) => { if (t) tab = t; m.rebuild(); m.open(); }, close: m.close, isOpen: m.isOpen, toggle: () => (m.isOpen() ? m.close() : book.open()) };
  })();
