/* Personal annotations shared by every course. No course content is rewritten. */
(function (global) {
  'use strict';
  const RED = '#e32636';
  const MAX_HISTORY = 100;
  const cap = (n, min = 0, max = 1) => Math.max(min, Math.min(max, n));
  const cloneRecord = record => record ? JSON.parse(JSON.stringify(record)) : null;
  const samePage = (a, b) => a && b && a.course === b.course && a.deck === b.deck && a.page === b.page;
  const create = (tag, className, text) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const button = (text, className, action) => {
    const el = create('button', className, text);
    el.type = 'button';
    if (action) el.addEventListener('click', action);
    return el;
  };

  function textIndex(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let node, text = '';
    while ((node = walker.nextNode())) {
      if (node.parentElement?.closest('script,style,[data-annotation-ui]')) continue;
      nodes.push({ node, start: text.length, end: text.length + node.data.length });
      text += node.data;
    }
    return { nodes, text };
  }

  function quoteFromRange(root, range) {
    const before = document.createRange();
    before.selectNodeContents(root);
    before.setEnd(range.startContainer, range.startOffset);
    const start = before.toString().length;
    const exact = range.toString();
    const text = textIndex(root).text;
    return { start, end: start + exact.length, exact,
      prefix: text.slice(Math.max(0, start - 48), start),
      suffix: text.slice(start + exact.length, start + exact.length + 48) };
  }

  function resolveQuote(text, quote) {
    if (!quote?.exact) return null;
    const { exact, start, end } = quote;
    if (Number.isInteger(start) && end === start + exact.length && text.slice(start, end) === exact) return { start, end };
    const candidates = [];
    let pos = text.indexOf(exact);
    while (pos !== -1) {
      let score = 0;
      const prefix = quote.prefix || '', suffix = quote.suffix || '';
      for (let i = 1; i <= prefix.length && pos >= i; i++) {
        if (text[pos - i] !== prefix[prefix.length - i]) break;
        score++;
      }
      for (let i = 0; i < suffix.length; i++) {
        if (text[pos + exact.length + i] !== suffix[i]) break;
        score++;
      }
      candidates.push({ start: pos, end: pos + exact.length, score });
      pos = text.indexOf(exact, pos + 1);
    }
    candidates.sort((a, b) => b.score - a.score);
    if (!candidates.length || (candidates.length > 1 && candidates[0].score === candidates[1].score)) return null;
    return candidates[0];
  }

  function rangeForQuote(root, quote) {
    const index = textIndex(root), resolved = resolveQuote(index.text, quote);
    if (!resolved) return null;
    const first = index.nodes.find(n => n.end > resolved.start);
    const last = index.nodes.find(n => n.end >= resolved.end && n.start < resolved.end);
    if (!first || !last) return null;
    const range = document.createRange();
    range.setStart(first.node, resolved.start - first.start);
    range.setEnd(last.node, resolved.end - last.start);
    return range;
  }

  function normalizedRects(range, page) {
    const box = page.getBoundingClientRect();
    if (!box.width || !box.height) return [];
    const rects = [...range.getClientRects()].filter(r => r.width > 0.5 && r.height > 0.5).map(r => {
      const x = cap((r.left - box.left) / box.width), y = cap((r.top - box.top) / box.height);
      return { x, y, width: cap((r.right - box.left) / box.width) - x,
        height: cap((r.bottom - box.top) / box.height) - y };
    }).filter(r => r.width > 0 && r.height > 0).sort((a, b) => a.y - b.y || a.x - b.x);
    const merged = [];
    for (const r of rects) {
      const previous = merged.at(-1);
      if (previous && Math.abs(previous.y - r.y) < 0.003 && Math.abs(previous.height - r.height) < 0.005 && r.x <= previous.x + previous.width + 0.004) {
        const left = Math.min(previous.x, r.x), top = Math.min(previous.y, r.y);
        const right = Math.max(previous.x + previous.width, r.x + r.width);
        const bottom = Math.max(previous.y + previous.height, r.y + r.height);
        Object.assign(previous, { x: left, y: top, width: right - left, height: bottom - top });
      } else merged.push({ ...r });
    }
    return merged;
  }

  class StudyAnnotations {
    constructor(options) {
      this.options = options;
      this.store = new global.StudyAnnotationStore();
      this.page = document.querySelector('#pdf-page');
      this.textLayer = document.querySelector('#pdf-text-layer');
      this.notes = document.querySelector('#guide-container');
      this.highlights = document.querySelector('#pdf-highlights');
      this.textNotes = document.querySelector('#pdf-text-notes');
      this.context = null;
      this.selected = null;
      this.lastPointer = null;
      this.editing = null;
      this.editorSession = null;
      this.slideRects = new Map();
      this.renderQueued = false;
      this.saveVersion = 0;
      this.undoStack = [];
      this.redoStack = [];
      this.liveIds = new Map();
      this.keySeq = 0;
      this.historyQueue = Promise.resolve();
      this.buildUI();
      this.bind();
      this.store.subscribe(event => {
        if (['change', 'import', 'remote', 'ready'].includes(event.type)) this.queueRender();
        else if (this.library.open) this.updateStorageNote();
      });
      this.ready = this.store.ready.then(() => this.queueRender());
      document.fonts?.ready.then(() => this.queueRender());
    }

    buildUI() {
      this.selectionBar = create('div', 'annotation-selection-bar hidden');
      this.selectionBar.id = 'annotation-selection-bar';
      this.selectionBar.setAttribute('role', 'toolbar');
      this.selectionBar.setAttribute('aria-label', '划词标注操作');
      this.selectionBar.addEventListener('pointerdown', e => e.preventDefault());

      this.highlightButton = button('高亮', 'annotation-action annotation-highlight', () => this.addHighlight(false));
      this.highlightButton.id = 'annotation-highlight';
      this.highlightButton.title = '直接绿色高亮（不弹窗）';

      this.commentButton = button('', 'annotation-action annotation-comment', () => this.addHighlight(true));
      this.commentButton.id = 'annotation-comment';
      this.commentButton.title = '绿色高亮并添加评语';
      this.commentButton.innerHTML = '<svg class="annotation-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 3.5h11v7.2H6.7L3.3 13.5v-2.8h-.8z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg><span>评语</span>';

      this.selectionBar.append(this.highlightButton, this.commentButton);
      document.body.append(this.selectionBar);

      this.menu = create('div', 'annotation-context-menu hidden');
      this.menu.id = 'annotation-context-menu';
      this.menu.setAttribute('role', 'menu');
      const insert = button('插入文字', '', () => this.addText());
      insert.setAttribute('role', 'menuitem');
      const insertImage = button('插入图片', '', () => this.pickImage());
      insertImage.setAttribute('role', 'menuitem');
      this.menu.append(insert, insertImage);
      document.body.append(this.menu);

      this.imageInput = create('input', 'hidden');
      this.imageInput.id = 'annotation-image-input';
      this.imageInput.type = 'file';
      this.imageInput.accept = 'image/png,image/jpeg,image/webp,image/gif';
      this.imageInput.addEventListener('change', () => {
        const file = this.imageInput.files?.[0];
        this.imageInput.value = '';
        if (file) this.addImageFile(file, this.insertion);
      });
      document.body.append(this.imageInput);

      this.editor = create('dialog', 'annotation-dialog annotation-editor');
      this.editor.id = 'annotation-editor';
      this.editor.setAttribute('aria-labelledby', 'annotation-editor-title');
      const head = create('div', 'annotation-dialog-head');
      this.editorTitle = create('h2', '', '添加批注');
      this.editorTitle.id = 'annotation-editor-title';
      const close = button('×', 'annotation-close', () => this.closeEditor());
      close.setAttribute('aria-label', '关闭批注');
      head.append(this.editorTitle, close);
      this.quote = create('blockquote', 'annotation-quote');
      const label = create('label', 'annotation-field-label');
      label.htmlFor = 'annotation-input';
      this.inputLabel = label;
      this.input = create('textarea', 'annotation-input');
      this.input.id = 'annotation-input';
      this.input.maxLength = 10000;
      this.input.rows = 5;
      this.input.addEventListener('input', () => this.saveEditor());
      this.saveStatus = create('p', 'annotation-save-status');
      this.saveStatus.setAttribute('role', 'status');
      this.saveStatus.setAttribute('aria-live', 'polite');
      const foot = create('div', 'annotation-dialog-actions');
      this.deleteButton = button('删除标注', 'annotation-danger', () => this.deleteCurrent());
      this.doneButton = button('完成', 'annotation-primary', () => this.closeEditor());
      foot.append(this.deleteButton, this.doneButton);
      this.editor.append(head, this.quote, label, this.input, this.saveStatus, foot);
      this.editor.addEventListener('cancel', e => { e.preventDefault(); this.closeEditor(); });
      this.editor.addEventListener('click', e => {
        if (e.target === this.editor && this.outsideDialog(e, this.editor)) this.closeEditor();
      });
      this.editor.addEventListener('close', () => { this.editing = null; this.editorSession = null; });
      document.body.append(this.editor);

      this.library = create('dialog', 'annotation-dialog annotation-library');
      this.library.id = 'annotation-library';
      this.library.setAttribute('aria-labelledby', 'annotation-library-title');
      const libraryHead = create('div', 'annotation-dialog-head');
      const title = create('h2', '', '我的批注');
      title.id = 'annotation-library-title';
      const libraryClose = button('×', 'annotation-close', () => this.library.close());
      libraryClose.setAttribute('aria-label', '关闭批注列表');
      libraryHead.append(title, libraryClose);
      const toolbar = create('div', 'annotation-library-toolbar');
      this.scope = create('select');
      this.scope.id = 'annotation-scope';
      this.scope.setAttribute('aria-label', '批注范围');
      for (const [value, text] of [['page', '本页'], ['course', '本课程'], ['all', '全部课程']]) {
        const option = create('option', '', text); option.value = value; this.scope.append(option);
      }
      this.scope.addEventListener('change', () => this.renderLibrary());
      toolbar.append(this.scope,
        button('导出备份', 'annotation-secondary', () => this.exportBackup()),
        button('导入备份', 'annotation-secondary', () => this.fileInput.click()));
      this.fileInput = create('input', 'hidden');
      this.fileInput.type = 'file'; this.fileInput.accept = '.json,application/json';
      this.fileInput.addEventListener('change', () => this.importBackup());
      this.storageNote = create('p', 'annotation-storage-note', '自动保存在当前浏览器。清理网站数据或换设备前，请导出备份；导入会合并已有标注。');
      this.list = create('div', 'annotation-list');
      this.list.id = 'annotation-list';
      this.list.setAttribute('aria-live', 'polite');
      this.library.append(libraryHead, toolbar, this.fileInput, this.storageNote, this.list);
      this.library.addEventListener('click', e => {
        if (e.target === this.library && this.outsideDialog(e, this.library)) this.library.close();
      });
      document.body.append(this.library);
      this.toast = create('div', 'annotation-toast hidden');
      this.toast.setAttribute('role', 'status');
      this.toast.setAttribute('aria-live', 'polite');
      document.body.append(this.toast);
      this.tip = create('div', 'annotation-tip hidden');
      this.tip.id = 'annotation-tip';
      this.tip.setAttribute('role', 'tooltip');
      this.tip.dataset.annotationUi = '';
      document.body.append(this.tip);
    }

    commentOf(id) {
      const record = this.store.all().find(r => r.id === id);
      return record?.comment?.trim() || '';
    }

    showTip(target, text) {
      if (!text || this.isEditing()) return this.hideTip();
      if (this.tipTarget === target && !this.tip.classList.contains('hidden')) return;
      this.tipTarget = target;
      this.tip.textContent = text;
      this.tip.classList.remove('hidden');
      const r = target.getBoundingClientRect(), box = this.tip.getBoundingClientRect();
      const left = cap(r.left + r.width / 2 - box.width / 2, 8, Math.max(8, innerWidth - box.width - 8));
      const above = r.top - box.height - 8;
      this.tip.style.left = left + 'px';
      this.tip.style.top = (above >= 8 ? above : r.bottom + 8) + 'px';
    }

    hideTip() { this.tipTarget = null; this.tip.classList.add('hidden'); }

    outsideDialog(event, dialog) {
      const r = dialog.getBoundingClientRect();
      return event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom;
    }

    bind() {
      document.querySelector('#annotations-open')?.addEventListener('click', () => this.openLibrary());
      const scheduleSelection = () => {
        clearTimeout(this.selectionTimer);
        this.selectionTimer = setTimeout(() => this.captureSelection(), 80);
      };
      document.addEventListener('selectionchange', scheduleSelection);
      document.addEventListener('pointerup', e => {
        if (this.selectionBar.contains(e.target)) return;
        scheduleSelection();
      });
      document.addEventListener('pointerdown', e => {
        if (!this.menu.contains(e.target)) this.hideMenu();
      });
      document.addEventListener('scroll', () => { this.selectionBar.classList.add('hidden'); this.hideMenu(); this.hideTip(); }, true);
      this.notes.addEventListener('mouseover', e => {
        const el = e.target.closest('[data-study-highlight],.annotation-dot');
        if (!el) return this.hideTip();
        const ids = (el.dataset.annotationIds || el.dataset.annotationId || '').split(' ');
        this.showTip(el, ids.map(id => this.commentOf(id)).filter(Boolean).join('\n\n'));
      });
      this.notes.addEventListener('mouseleave', () => this.hideTip());
      this.page.addEventListener('mousemove', e => {
        const box = this.page.getBoundingClientRect();
        if (box.width && box.height) {
          this.lastPointer = { x: cap((e.clientX - box.left) / box.width, 0, 1), y: cap((e.clientY - box.top) / box.height, 0, 1) };
        }
        const dot = e.target.closest('.annotation-dot');
        if (dot) return this.showTip(dot, this.commentOf(dot.dataset.annotationId));
        const x = (e.clientX - box.left) / box.width, y = (e.clientY - box.top) / box.height;
        const hit = [...this.slideRects].reverse().find(([id, rects]) => this.commentOf(id) && rects.some(r => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height));
        if (!hit) return this.hideTip();
        const anchor = this.highlights.querySelector('[data-annotation-id="' + hit[0] + '"]');
        this.showTip(anchor || this.page, this.commentOf(hit[0]));
      });
      this.page.addEventListener('mouseleave', () => { this.lastPointer = null; this.hideTip(); });
      document.addEventListener('paste', e => {
        if (!this.context || this.isEditing() || this.page.getAttribute('aria-busy') === 'true') return;
        const active = document.activeElement;
        const inInput = /^(INPUT|TEXTAREA|SELECT)$/.test(active?.tagName || '') || active?.isContentEditable;
        const modalOpen = !document.querySelector('#search-modal')?.classList.contains('hidden') || !document.querySelector('#exam-modal')?.classList.contains('hidden');
        if (inInput || modalOpen) return;
        const items = [...(e.clipboardData?.items || [])];
        let file = items.find(item => item.kind === 'file' && item.type.startsWith('image/'))?.getAsFile() || null;
        if (!file) file = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/')) || null;
        if (!file) return;
        e.preventDefault();
        this.addImageFile(file, this.lastPointer);
      });
      this.page.addEventListener('dragover', e => {
        if (!this.context || this.page.getAttribute('aria-busy') === 'true') return;
        if (e.dataTransfer?.types && [...e.dataTransfer.types].includes('Files')) e.preventDefault();
      });
      this.page.addEventListener('drop', e => {
        if (!this.context || this.page.getAttribute('aria-busy') === 'true') return;
        const file = [...(e.dataTransfer?.files || [])].find(f => f.type.startsWith('image/'));
        if (!file) return;
        e.preventDefault();
        const box = this.page.getBoundingClientRect();
        const pos = box.width && box.height ? { x: cap((e.clientX - box.left) / box.width, 0, 1), y: cap((e.clientY - box.top) / box.height, 0, 1) } : null;
        this.addImageFile(file, pos);
      });
      window.addEventListener('resize', () => { this.hideSelection(); this.hideMenu(); });
      this.page.addEventListener('contextmenu', e => {
        if (!this.context || this.page.getAttribute('aria-busy') === 'true') return;
        e.preventDefault();
        const box = this.page.getBoundingClientRect();
        this.insertion = { x: cap((e.clientX - box.left) / box.width, 0, 0.96), y: cap((e.clientY - box.top) / box.height, 0, 0.95) };
        this.hideSelection();
        this.menu.classList.remove('hidden');
        this.placePopup(this.menu, e.clientX, e.clientY);
        this.menu.querySelector('button').focus({ preventScroll: true });
      });
      this.textLayer.addEventListener('click', e => {
        if (window.getSelection()?.toString().trim()) return;
        const box = this.page.getBoundingClientRect();
        const x = (e.clientX - box.left) / box.width, y = (e.clientY - box.top) / box.height;
        const hit = [...this.slideRects].reverse().find(([, rects]) => rects.some(r => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height));
        if (hit) this.openEditor(this.store.all().find(r => r.id === hit[0]));
      });
      this.notes.addEventListener('click', e => {
        if (window.getSelection()?.toString().trim()) return;
        const mark = e.target.closest('[data-study-highlight]');
        if (mark) this.openEditor(this.store.all().find(r => r.id === mark.dataset.annotationIds.split(' ').at(-1)));
      });
      this.notes.addEventListener('keydown', e => {
        const mark = e.target.closest('[data-study-highlight]');
        if (mark && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault(); e.stopPropagation();
          this.openEditor(this.store.all().find(r => r.id === mark.dataset.annotationIds.split(' ').at(-1)));
        }
      });
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape') { this.hideMenu(); this.hideSelection(); }
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && this.editor.open) { e.preventDefault(); this.closeEditor(); return; }
        if ((e.metaKey || e.ctrlKey) && !e.altKey) {
          const isZ = e.key.toLowerCase() === 'z' || e.code === 'KeyZ';
          const isCtrlY = !e.metaKey && e.ctrlKey && !e.shiftKey && (e.key.toLowerCase() === 'y' || e.code === 'KeyY');
          if (!isZ && !isCtrlY) return;
          const active = document.activeElement;
          const inInput = /^(INPUT|TEXTAREA|SELECT)$/.test(active?.tagName || '') || active?.isContentEditable;
          const modalOpen = this.editor.open || !document.querySelector('#search-modal')?.classList.contains('hidden') || !document.querySelector('#exam-modal')?.classList.contains('hidden');
          if (inInput || modalOpen) return;
          e.preventDefault();
          if (isCtrlY || e.shiftKey) this.redo();
          else this.undo();
        }
      });
    }

    isEditing() { return this.editor.open || this.library.open || !this.menu.classList.contains('hidden'); }

    setPage(context) {
      if (!samePage(this.context, context)) {
        this.closeEditor();
        if (this.library.open) this.library.close();
        this.hideSelection(); this.hideMenu();
        this.slideRects.clear();
        this.highlights.replaceChildren(); this.textNotes.replaceChildren();
        this.context = { ...context };
      }
      this.updateCount();
    }

    afterNotes() {
      this.renderNotes();
      const url = new URL(location.href), id = url.searchParams.get('annotation');
      if (id) {
        const record = this.store.all().find(r => r.id === id);
        if (samePage(record, this.context)) {
          url.searchParams.delete('annotation'); history.replaceState(null, '', url.href);
          if (record.type === 'image') this.focusSlideNote(record.id);
          else this.openEditor(record);
        }
      }
    }

    beforeSlideRender() {
      this.page.setAttribute('aria-busy', 'true');
      this.highlights.replaceChildren(); this.textNotes.replaceChildren();
      this.slideRects.clear(); this.hideSelection();
    }

    afterSlideRender(state = 'ready') {
      this.page.setAttribute('aria-busy', 'false');
      this.page.dataset.textState = state;
      this.page.title = state === 'empty'
        ? '本页没有可提取文字；可直接 ⌘V 粘贴图片，或右键插入文字/图片。'
        : '选中文字后可点「高亮」或「评语」；可直接 ⌘V 粘贴图片，右键插入文字/图片。';
      this.renderSlide();
    }

    queueRender() {
      if (this.renderQueued) return;
      this.renderQueued = true;
      requestAnimationFrame(() => {
        this.renderQueued = false;
        this.renderNotes();
        if (this.page.getAttribute('aria-busy') !== 'true') this.renderSlide();
        this.updateCount();
        if (this.library.open) this.renderLibrary();
      });
    }

    pageRecords() {
      return this.context ? this.store.list(this.context).sort((a, b) => Number(a.updatedAt) - Number(b.updatedAt) || Number(a.createdAt) - Number(b.createdAt)) : [];
    }

    updateCount() {
      const opener = document.querySelector('#annotations-open');
      if (opener) opener.textContent = '批注' + (this.pageRecords().length ? ' · ' + this.pageRecords().length : '');
    }

    captureSelection() {
      if (this.isEditing() || !this.context) return;
      const selection = window.getSelection();
      if (!selection?.rangeCount || selection.isCollapsed || !selection.toString().trim()) { this.hideSelection(); return; }
      const range = selection.getRangeAt(0);
      let surface, root;
      if (this.textLayer.contains(range.startContainer) && this.textLayer.contains(range.endContainer)) {
        if (this.page.getAttribute('aria-busy') === 'true') return;
        surface = 'slide'; root = this.textLayer;
      } else if (this.notes.contains(range.startContainer) && this.notes.contains(range.endContainer)) {
        surface = 'notes'; root = this.notes;
      } else { this.hideSelection(); return; }
      const quote = quoteFromRange(root, range);
      if (quote.exact.length > 50000) { this.hideSelection(); return; }
      const rects = [...range.getClientRects()].filter(r => r.width > 0 && r.height > 0);
      const visible = rects.filter(r => r.bottom > 0 && r.top < innerHeight);
      const anchor = visible.at(-1) || range.getBoundingClientRect();
      this.selected = { surface, quote, rects: surface === 'slide' ? normalizedRects(range, this.page) : [], context: { ...this.context } };
      this.selectionBar.classList.remove('hidden');
      const barWidth = this.selectionBar.getBoundingClientRect().width;
      this.placePopup(this.selectionBar, anchor.left + Math.min(anchor.width, 160) / 2 - barWidth / 2, anchor.bottom + 8);
    }

    placePopup(element, x, y) {
      const box = element.getBoundingClientRect();
      element.style.left = cap(x, 8, Math.max(8, innerWidth - box.width - 8)) + 'px';
      element.style.top = (y + box.height + 8 > innerHeight ? Math.max(8, y - box.height - 30) : Math.max(8, y)) + 'px';
    }

    hideSelection() { this.selected = null; this.selectionBar.classList.add('hidden'); }
    hideMenu() { this.menu.classList.add('hidden'); }

    newRecord(type, surface) {
      const now = new Date().toISOString();
      return { id: crypto.randomUUID(), ...this.context, type, surface, comment: '', createdAt: now, updatedAt: now };
    }

    ensureKey(id) {
      for (const [key, liveId] of this.liveIds) if (liveId === id) return key;
      const key = 'h-' + (++this.keySeq);
      this.liveIds.set(key, id);
      return key;
    }

    pushHistory(entry) {
      this.undoStack.push(entry);
      if (this.undoStack.length > MAX_HISTORY) this.undoStack.shift();
      this.redoStack.length = 0;
    }

    undo() {
      this.historyQueue = this.historyQueue.then(() => this.stepHistory('undo'));
      return this.historyQueue;
    }

    redo() {
      this.historyQueue = this.historyQueue.then(() => this.stepHistory('redo'));
      return this.historyQueue;
    }

    async stepHistory(direction) {
      const from = direction === 'undo' ? this.undoStack : this.redoStack;
      const to = direction === 'undo' ? this.redoStack : this.undoStack;
      const entry = from.pop();
      if (!entry) return false;
      const target = direction === 'undo' ? entry.before : entry.after;
      const fallback = direction === 'undo' ? entry.after : entry.before;
      const liveId = this.liveIds.get(entry.key);
      try {
        if (!target) {
          if (liveId && this.store.all().some(r => r.id === liveId)) await this.store.remove(liveId);
          this.liveIds.delete(entry.key);
        } else {
          const alive = liveId && this.store.all().some(r => r.id === liveId);
          const nextId = alive ? liveId : crypto.randomUUID();
          const payload = cloneRecord(target);
          delete payload.deletedAt;
          payload.id = nextId;
          payload.updatedAt = new Date().toISOString();
          await this.store.put(payload);
          this.liveIds.set(entry.key, nextId);
        }
        to.push(entry);
        const ref = target || fallback;
        if (ref && this.context && ref.course === this.context.course && !samePage(ref, this.context)) {
          this.options.navigate(ref.deck, ref.page);
        }
        this.hideSelection();
        this.notify((direction === 'undo' ? '已回退：' : '已回进：') + entry.label, false, null, 2200);
        return true;
      } catch (error) {
        from.push(entry);
        this.notify((direction === 'undo' ? '回退失败：' : '回进失败：') + error.message, true);
        return false;
      }
    }

    addHighlight(openComment = false) {
      const selected = this.selected;
      if (!selected || !samePage(selected.context, this.context)) return;
      const existing = this.pageRecords().find(r => r.type === 'highlight' && r.surface === selected.surface && r.quote?.exact === selected.quote.exact && r.quote?.start === selected.quote.start && r.quote?.end === selected.quote.end);
      this.hideSelection();
      window.getSelection()?.removeAllRanges();
      if (existing) {
        if (openComment) this.openEditor(existing);
        return;
      }
      const record = { ...this.newRecord('highlight', selected.surface), quote: selected.quote, rects: selected.rects };
      const key = this.ensureKey(record.id);
      if (openComment) {
        this.openEditor(record, { created: true, key });
      } else {
        this.pushHistory({ key, before: null, after: cloneRecord(record), label: '高亮' });
      }
      this.persist(record, openComment ? '高亮已保存；评语可留空。' : '高亮已保存。');
      navigator.storage?.persist?.().catch(() => {});
    }

    addText() {
      if (!this.context || !this.insertion) return;
      const record = { ...this.newRecord('text', 'slide'), ...this.insertion, text: '' };
      this.hideMenu();
      this.openEditor(record, { created: true, key: this.ensureKey(record.id) });
    }

    pickImage() {
      this.hideMenu();
      if (!this.context) return;
      this.imageInput.click();
    }

    readBlobAsDataUrl(blob) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(reader.error || new Error('读取图片失败'));
        reader.readAsDataURL(blob);
      });
    }

    loadImageMeta(file) {
      return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => resolve({ img, width: img.naturalWidth || 1, height: img.naturalHeight || 1, cleanup: () => URL.revokeObjectURL(url) });
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('无法识别该图片格式')); };
        img.src = url;
      });
    }

    drawResizedDataUrl(img, maxDim, quality) {
      const w0 = img.naturalWidth || 1, h0 = img.naturalHeight || 1;
      const scale = Math.min(1, maxDim / Math.max(w0, h0));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(w0 * scale));
      canvas.height = Math.max(1, Math.round(h0 * scale));
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const webp = canvas.toDataURL('image/webp', quality);
      if (webp.startsWith('data:image/webp')) return webp;
      return canvas.toDataURL('image/jpeg', quality);
    }

    async encodeImageFile(file) {
      if (!file || !file.type.startsWith('image/')) throw new Error('仅支持图片文件');
      const meta = await this.loadImageMeta(file);
      try {
        const aspect = cap(meta.height / Math.max(1, meta.width), 0.05, 20);
        let dataUrl = '';
        if (file.size <= 120000 && Math.max(meta.width, meta.height) <= 1200 && /^image\/(?:png|jpeg|webp|gif)$/.test(file.type)) {
          dataUrl = await this.readBlobAsDataUrl(file);
        } else {
          dataUrl = this.drawResizedDataUrl(meta.img, 1200, 0.84);
          if (dataUrl.length > 1450000) dataUrl = this.drawResizedDataUrl(meta.img, 960, 0.68);
        }
        if (!dataUrl || dataUrl.length > 1500000 || !/^data:image\/(?:png|jpeg|webp|gif);base64,/.test(dataUrl)) {
          throw new Error('图片体积过大或格式不受支持（请换 PNG/JPG/WebP）');
        }
        return { dataUrl, width: meta.width, height: meta.height, aspect };
      } finally {
        meta.cleanup();
      }
    }

    async addImageFile(file, anchor = null) {
      if (!this.context) return;
      const targetContext = { ...this.context };
      try {
        const encoded = await this.encodeImageFile(file);
        if (!samePage(targetContext, this.context)) return;
        const pageW = this.page.clientWidth || 800, pageH = this.page.clientHeight || 600;
        const width = cap(encoded.width / Math.max(400, pageW * 1.6), 0.2, 0.52);
        const normHeight = cap(width * encoded.aspect * (pageW / Math.max(1, pageH)), 0.02, 0.92);
        const x = anchor ? cap(anchor.x, 0, Math.max(0, 1 - width - 0.01)) : cap((1 - width) / 2, 0, 1 - width);
        const y = anchor ? cap(anchor.y, 0, Math.max(0, 1 - normHeight - 0.01)) : cap(0.18, 0, Math.max(0, 1 - normHeight - 0.01));
        const record = { ...this.newRecord('image', 'slide'), x, y, width, aspect: encoded.aspect, image: encoded.dataUrl };
        const key = this.ensureKey(record.id);
        this.pushHistory({ key, before: null, after: cloneRecord(record), label: '插入图片' });
        await this.persist(record, '图片已保存。');
        navigator.storage?.persist?.().catch(() => {});
        this.notify('已插入图片，可拖动移动或拖右下角缩放。', false, null, 2600);
      } catch (error) {
        this.notify('插入图片失败：' + error.message, true);
      }
    }

    openEditor(record, options = {}) {
      if (!record) return;
      if (this.library.open) this.library.close();
      this.hideSelection(); this.hideMenu(); this.hideTip();
      this.editing = cloneRecord(record);
      const created = Boolean(options.created);
      const key = options.key || this.ensureKey(record.id);
      this.editorSession = { created, key, before: created ? null : cloneRecord(record), deleted: false };
      const isText = record.type === 'text';
      this.editorTitle.textContent = isText ? 'PPT 文字' : '高亮与评语';
      this.quote.classList.toggle('hidden', isText);
      this.quote.textContent = record.quote?.exact || '';
      this.inputLabel.textContent = isText ? '插入的文字（默认红色）' : '评语（可留空）';
      this.input.placeholder = isText ? '在这页写下你的补充…' : '写下理解、疑问或补充…';
      this.input.value = isText ? record.text || '' : record.comment || '';
      const durable = this.store.status().durable;
      this.saveStatus.textContent = isText && !record.text ? '输入后自动保存，文字出现在右键位置。' : durable ? '已保存在当前浏览器。' : '有标注尚未保存成功，请从「批注」导出备份。';
      this.saveStatus.classList.toggle('error', !durable && Boolean(record.text || record.quote));
      if (!this.editor.open) this.editor.showModal();
      this.input.focus({ preventScroll: true });
    }

    saveEditor() {
      if (!this.editing) return;
      const field = this.editing.type === 'text' ? 'text' : 'comment';
      this.editing = { ...this.editing, [field]: this.input.value, updatedAt: new Date().toISOString() };
      this.persist(this.editing, '已自动保存在当前浏览器。');
    }

    persist(record, message) {
      const version = ++this.saveVersion;
      const id = record.id;
      if (this.editing?.id === id) {
        this.saveStatus.textContent = '正在保存…';
        this.saveStatus.classList.remove('error');
      }
      return this.store.put(record).then(() => {
        if (this.editing?.id === id && this.saveVersion === version) { this.saveStatus.textContent = message; this.saveStatus.classList.remove('error'); }
      }).catch(error => {
        if (this.editing?.id === id && this.saveVersion === version) { this.saveStatus.textContent = '未能保存：' + error.message + '。请先导出备份。'; this.saveStatus.classList.add('error'); }
        this.notify('标注未能写入存储，请从「批注」导出备份。', true);
      });
    }

    closeEditor() {
      if (!this.editor.open) return;
      const record = this.editing;
      const session = this.editorSession;
      const emptyText = record?.type === 'text' && !this.input.value.trim();
      if (emptyText) {
        if (this.store.all().some(r => r.id === record.id)) {
          this.store.remove(record.id).catch(() => this.notify('空文字未能删除，请重试。', true));
        }
        if (session && !session.deleted && !session.created && session.before) {
          this.liveIds.delete(session.key);
          this.pushHistory({ key: session.key, before: session.before, after: null, label: '删除文字' });
        }
      } else if (session && !session.deleted && record) {
        if (session.created) {
          this.pushHistory({
            key: session.key,
            before: null,
            after: cloneRecord(record),
            label: record.type === 'text' ? '插入文字' : (record.comment?.trim() ? '评语' : '高亮'),
          });
        } else if (session.before) {
          const field = record.type === 'text' ? 'text' : 'comment';
          if ((session.before[field] || '') !== (record[field] || '')) {
            this.pushHistory({
              key: session.key,
              before: session.before,
              after: cloneRecord(record),
              label: record.type === 'text' ? '编辑文字' : '编辑评语',
            });
          }
        }
      }
      this.editor.close(); this.editing = null; this.editorSession = null;
      requestAnimationFrame(() => {
        if (this.editor.open || this.library.open) return;
        const target = [...this.notes.querySelectorAll('[data-study-highlight]')].find(el => el.dataset.annotationIds.split(' ').includes(record?.id))
          || [...this.textNotes.querySelectorAll('.slide-text-note')].find(el => el.dataset.annotationId === record?.id)
          || document.querySelector('#annotations-open');
        target?.focus({ preventScroll: true });
      });
    }

    async removeWithUndo(record, label, keyOverride = null) {
      const snapshot = cloneRecord(record);
      const existed = this.store.all().some(r => r.id === snapshot.id);
      if (existed) await this.store.remove(snapshot.id);
      if (existed) {
        const key = keyOverride || this.ensureKey(snapshot.id);
        this.liveIds.delete(key);
        this.pushHistory({ key, before: snapshot, after: null, label });
      }
      return existed;
    }

    async deleteCurrent() {
      if (!this.editing) return;
      const record = cloneRecord(this.editing);
      const session = this.editorSession;
      try {
        const existed = await this.removeWithUndo(record, record.type === 'text' ? '删除文字' : '删除标注', session?.key || null);
        if (session) session.deleted = true;
        this.closeEditor();
        if (existed) this.notify('标注已删除。', false, () => this.undo());
      } catch (error) { this.saveStatus.textContent = '删除未保存：' + error.message; this.saveStatus.classList.add('error'); }
    }

    async deleteImageRecord(record) {
      try {
        const existed = await this.removeWithUndo(record, '删除图片');
        if (existed) this.notify('图片已删除。', false, () => this.undo());
      } catch (error) {
        this.notify('删除图片失败：' + error.message, true);
      }
    }

    renderNotes() {
      if (!this.context) return;
      this.hideTip();
      for (const dot of [...this.notes.querySelectorAll('.annotation-dot')]) dot.remove();
      for (const mark of [...this.notes.querySelectorAll('[data-study-highlight]')]) mark.replaceWith(...mark.childNodes);
      this.notes.normalize();
      const index = textIndex(this.notes);
      const ranges = this.pageRecords().filter(r => r.type === 'highlight' && r.surface === 'notes').map(record => ({ record, range: resolveQuote(index.text, record.quote) })).filter(r => r.range);
      for (const { node, start, end } of index.nodes) {
        const overlaps = ranges.filter(r => r.range.start < end && r.range.end > start);
        if (!overlaps.length) continue;
        const points = [...new Set([0, node.length, ...overlaps.flatMap(r => [Math.max(0, r.range.start - start), Math.min(node.length, r.range.end - start)])])].sort((a, b) => a - b);
        const fragment = document.createDocumentFragment();
        for (let i = 0; i < points.length - 1; i++) {
          const a = points[i], b = points[i + 1];
          if (a === b) continue;
          const records = overlaps.filter(r => r.range.start < start + b && r.range.end > start + a).map(r => r.record);
          if (!records.length) fragment.append(document.createTextNode(node.data.slice(a, b)));
          else {
            const mark = create('mark', 'study-user-highlight' + (records.some(r => r.comment?.trim()) ? ' has-comment' : ''), node.data.slice(a, b));
            mark.dataset.studyHighlight = ''; mark.dataset.annotationIds = records.map(r => r.id).join(' ');
            mark.tabIndex = 0; mark.setAttribute('role', 'button');
            mark.setAttribute('aria-label', '查看批注：' + (records.at(-1).comment || records.at(-1).quote.exact));
            fragment.append(mark);
            const ending = overlaps.find(r => r.record.comment?.trim() && r.range.end === start + b);
            if (ending) fragment.append(this.makeDot(ending.record, 'inline'));
          }
        }
        node.replaceWith(fragment);
      }
    }

    renderSlide() {
      this.hideTip();
      this.highlights.replaceChildren(); this.textNotes.replaceChildren(); this.slideRects.clear();
      if (!this.context) return;
      for (const record of this.pageRecords().filter(r => r.surface === 'slide')) {
        if (record.type === 'highlight') {
          const range = rangeForQuote(this.textLayer, record.quote);
          const rects = range ? normalizedRects(range, this.page) : record.rects || [];
          this.slideRects.set(record.id, rects);
          for (const rect of rects) {
            const mark = create('span', 'slide-user-highlight' + (record.comment?.trim() ? ' has-comment' : ''));
            mark.dataset.annotationId = record.id;
            Object.assign(mark.style, { left: rect.x * 100 + '%', top: rect.y * 100 + '%', width: rect.width * 100 + '%', height: rect.height * 100 + '%' });
            this.highlights.append(mark);
          }
          const last = rects.reduce((best, r) => !best || r.y > best.y + 0.002 || (Math.abs(r.y - best.y) <= 0.002 && r.x + r.width > best.x + best.width) ? r : best, null);
          if (last && record.comment?.trim()) {
            const dot = this.makeDot(record, 'slide');
            Object.assign(dot.style, { left: (last.x + last.width) * 100 + '%', top: last.y * 100 + '%' });
            this.textNotes.append(dot);
          }
        } else if (record.type === 'text' && record.text?.trim()) {
          const note = button(record.text, 'slide-text-note');
          note.dataset.annotationId = record.id;
          note.title = '点击编辑，拖动移动';
          note.setAttribute('aria-label', '编辑 PPT 文字：' + record.text);
          Object.assign(note.style, { left: record.x * 100 + '%', top: record.y * 100 + '%', color: RED });
          this.textNotes.append(note);
          const x = cap(record.x, 0, Math.max(0, 1 - note.offsetWidth / this.page.clientWidth - 0.006));
          const y = cap(record.y, 0, Math.max(0, 1 - note.offsetHeight / this.page.clientHeight - 0.006));
          note.style.left = x * 100 + '%'; note.style.top = y * 100 + '%';
          this.bindTextDrag(note, { ...record, x, y });
        } else if (record.type === 'image' && record.image) {
          const wrap = create('div', 'slide-image-note');
          wrap.dataset.annotationId = record.id;
          wrap.tabIndex = 0;
          wrap.setAttribute('role', 'group');
          wrap.setAttribute('aria-label', '插入的图片（可拖动、缩放或按 Delete 删除）');
          Object.assign(wrap.style, { left: record.x * 100 + '%', top: record.y * 100 + '%', width: record.width * 100 + '%' });
          const img = create('img');
          img.src = record.image;
          img.alt = '插入的图片';
          img.draggable = false;
          const delBtn = button('×', 'slide-image-delete');
          delBtn.setAttribute('aria-label', '删除图片');
          delBtn.title = '删除图片（或按 Delete）';
          const resizeHandle = create('span', 'slide-image-resize');
          resizeHandle.title = '拖动右下角缩放';
          resizeHandle.setAttribute('aria-hidden', 'true');
          wrap.append(img, delBtn, resizeHandle);
          this.textNotes.append(wrap);
          this.bindImageInteraction(wrap, resizeHandle, delBtn, record);
        }
      }
    }

    makeDot(record, variant) {
      const dot = create('button', 'annotation-dot annotation-dot-' + variant);
      dot.type = 'button';
      dot.dataset.annotationId = record.id;
      dot.dataset.annotationUi = '';
      dot.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3.2h10a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H7.2L4 13.8v-2.6H3a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1z" fill="currentColor"/></svg>';
      dot.setAttribute('aria-label', '评语：' + record.comment);
      dot.addEventListener('click', e => { e.stopPropagation(); this.hideTip(); this.openEditor(this.store.all().find(r => r.id === record.id)); });
      dot.addEventListener('focus', () => this.showTip(dot, this.commentOf(record.id)));
      dot.addEventListener('blur', () => this.hideTip());
      return dot;
    }

    bindTextDrag(note, record) {
      let dragging = null, ignoreClick = false;
      note.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        dragging = { x: e.clientX, y: e.clientY, nextX: record.x, nextY: record.y, moved: false };
        note.setPointerCapture(e.pointerId);
      });
      note.addEventListener('pointermove', e => {
        if (!dragging) return;
        const dx = e.clientX - dragging.x, dy = e.clientY - dragging.y;
        if (!dragging.moved && Math.hypot(dx, dy) < 5) return;
        dragging.moved = true;
        const box = this.page.getBoundingClientRect();
        dragging.nextX = cap(record.x + dx / box.width, 0, Math.max(0, 1 - note.offsetWidth / box.width - 0.006));
        dragging.nextY = cap(record.y + dy / box.height, 0, Math.max(0, 1 - note.offsetHeight / box.height - 0.006));
        note.style.left = dragging.nextX * 100 + '%'; note.style.top = dragging.nextY * 100 + '%';
        e.preventDefault();
      });
      note.addEventListener('pointerup', () => {
        if (!dragging) return;
        ignoreClick = dragging.moved;
        if (dragging.moved) {
          const moved = { ...record, x: dragging.nextX, y: dragging.nextY, updatedAt: new Date().toISOString() };
          this.pushHistory({ key: this.ensureKey(record.id), before: cloneRecord(record), after: cloneRecord(moved), label: '移动文字' });
          this.persist(moved, '位置已保存。');
        }
        dragging = null;
      });
      note.addEventListener('pointercancel', () => { dragging = null; this.renderSlide(); });
      note.addEventListener('click', () => { if (ignoreClick) { ignoreClick = false; return; } this.openEditor(record); });
    }

    bindImageInteraction(wrap, resizeHandle, deleteBtn, record) {
      let dragging = null;
      deleteBtn.addEventListener('pointerdown', e => e.stopPropagation());
      deleteBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.deleteImageRecord(record);
      });
      wrap.addEventListener('keydown', e => {
        if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          e.stopPropagation();
          this.deleteImageRecord(record);
        }
      });
      resizeHandle.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        e.stopPropagation();
        e.preventDefault();
        dragging = { mode: 'resize', startX: e.clientX, nextWidth: record.width, moved: false };
        resizeHandle.setPointerCapture(e.pointerId);
      });
      resizeHandle.addEventListener('pointermove', e => {
        if (!dragging || dragging.mode !== 'resize') return;
        const dx = e.clientX - dragging.startX;
        if (!dragging.moved && Math.abs(dx) < 3) return;
        dragging.moved = true;
        const box = this.page.getBoundingClientRect();
        dragging.nextWidth = cap(record.width + dx / Math.max(1, box.width), 0.06, Math.max(0.06, Math.min(0.96, 1 - record.x)));
        wrap.style.width = dragging.nextWidth * 100 + '%';
        e.preventDefault();
      });
      const finishResize = () => {
        if (!dragging || dragging.mode !== 'resize') return;
        const moved = dragging.moved, nextWidth = dragging.nextWidth;
        dragging = null;
        if (moved && Math.abs(nextWidth - record.width) > 0.002) {
          const resized = { ...record, width: nextWidth, updatedAt: new Date().toISOString() };
          this.pushHistory({ key: this.ensureKey(record.id), before: cloneRecord(record), after: cloneRecord(resized), label: '调整图片大小' });
          this.persist(resized, '图片大小已保存。');
        }
      };
      resizeHandle.addEventListener('pointerup', finishResize);
      resizeHandle.addEventListener('pointercancel', () => { dragging = null; this.renderSlide(); });

      wrap.addEventListener('pointerdown', e => {
        if (e.button !== 0 || e.target === deleteBtn || e.target === resizeHandle) return;
        dragging = { mode: 'move', startX: e.clientX, startY: e.clientY, nextX: record.x, nextY: record.y, moved: false };
        wrap.setPointerCapture(e.pointerId);
      });
      wrap.addEventListener('pointermove', e => {
        if (!dragging || dragging.mode !== 'move') return;
        const dx = e.clientX - dragging.startX, dy = e.clientY - dragging.startY;
        if (!dragging.moved && Math.hypot(dx, dy) < 4) return;
        dragging.moved = true;
        const box = this.page.getBoundingClientRect();
        const maxW = Math.max(0, 1 - wrap.offsetWidth / Math.max(1, box.width) - 0.004);
        const maxH = Math.max(0, 1 - wrap.offsetHeight / Math.max(1, box.height) - 0.004);
        dragging.nextX = cap(record.x + dx / Math.max(1, box.width), 0, maxW);
        dragging.nextY = cap(record.y + dy / Math.max(1, box.height), 0, maxH);
        wrap.style.left = dragging.nextX * 100 + '%';
        wrap.style.top = dragging.nextY * 100 + '%';
        e.preventDefault();
      });
      wrap.addEventListener('pointerup', () => {
        if (!dragging || dragging.mode !== 'move') return;
        const moved = dragging.moved, nextX = dragging.nextX, nextY = dragging.nextY;
        dragging = null;
        if (moved) {
          const updated = { ...record, x: nextX, y: nextY, updatedAt: new Date().toISOString() };
          this.pushHistory({ key: this.ensureKey(record.id), before: cloneRecord(record), after: cloneRecord(updated), label: '移动图片' });
          this.persist(updated, '图片位置已保存。');
        }
      });
      wrap.addEventListener('pointercancel', () => { dragging = null; this.renderSlide(); });
    }

    focusSlideNote(id) {
      requestAnimationFrame(() => {
        const el = [...this.textNotes.querySelectorAll('[data-annotation-id]')].find(node => node.dataset.annotationId === id);
        el?.focus({ preventScroll: true });
      });
    }

    openLibrary() {
      this.hideSelection(); this.hideMenu();
      this.renderLibrary(); this.library.showModal();
    }

    renderLibrary() {
      const records = this.store.all().filter(r => this.scope.value === 'all' || (this.scope.value === 'course' ? r.course === this.context?.course : samePage(r, this.context))).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      this.list.replaceChildren();
      if (!records.length) this.list.append(create('p', 'annotation-empty', '还没有标注。选中文字可「高亮」或写「评语」；直接在 PPT 上按 ⌘V 可粘贴图片，右键可插入红字或图片。'));
      for (const record of records) {
        const row = create('article', 'annotation-item');
        const kindLabel = record.type === 'image' ? 'PPT 图片' : record.type === 'text' ? 'PPT 文字' : record.surface === 'slide' ? 'PPT 高亮' : '讲解高亮';
        const metadata = create('div', 'annotation-item-meta', record.course.toUpperCase() + ' · ' + record.deck + ' · P' + record.page + ' · ' + kindLabel);
        row.append(metadata);
        if (record.type === 'image') {
          const img = create('img', 'annotation-item-img');
          img.src = record.image;
          img.alt = '插入的图片';
          row.append(img);
        } else {
          const content = create('p', record.type === 'text' ? 'annotation-item-red' : 'annotation-item-quote', record.type === 'text' ? record.text || '（空文字）' : record.quote?.exact || '');
          row.append(content);
        }
        if (record.comment) row.append(create('p', 'annotation-item-comment', record.comment));
        row.append(button(record.type === 'image' ? '定位查看' : '查看 / 编辑', 'annotation-secondary', () => this.goToRecord(record)));
        this.list.append(row);
      }
      this.updateStorageNote();
    }

    updateStorageNote() {
      const status = this.store.status();
      this.storageNote.classList.toggle('error', !status.durable);
      this.storageNote.textContent = status.durable ? '自动保存在当前浏览器。清理网站数据或换设备前，请导出备份；导入会合并已有标注。' : '浏览器存储不可用，当前标注可能只在本次打开时保留。请立即导出备份。';
    }

    goToRecord(record) {
      this.library.close();
      if (record.course === this.context.course) {
        if (!samePage(record, this.context)) this.options.navigate(record.deck, record.page);
        if (record.type === 'image') this.focusSlideNote(record.id);
        else this.openEditor(record);
      } else {
        const url = new URL(location.href);
        if (record.course === 'bmeb316') url.searchParams.delete('course'); else url.searchParams.set('course', record.course);
        url.searchParams.set('annotation', record.id); url.hash = record.deck + '/' + record.page;
        location.assign(url.href);
      }
    }

    exportBackup() {
      const blob = new Blob([JSON.stringify(this.store.exportData(), null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob), link = create('a');
      link.href = url; link.download = 'study-annotations-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      this.notify('全部课程的标注备份已导出。');
    }

    async importBackup() {
      const file = this.fileInput.files[0]; this.fileInput.value = '';
      if (!file) return;
      try {
        if (file.size > 20 * 1024 * 1024) throw Error('备份文件超过 20 MB');
        await this.store.importData(JSON.parse(await file.text()));
        this.renderLibrary(); this.notify('备份已合并，标注已恢复。');
      } catch (error) { this.notify('导入失败：' + error.message, true); }
    }

    notify(message, error = false, undo = null, duration = null) {
      clearTimeout(this.toastTimer);
      this.toast.replaceChildren(create('span', '', message));
      this.toast.classList.toggle('error', error); this.toast.classList.remove('hidden');
      if (undo) this.toast.append(button('撤销', '', () => Promise.resolve(undo()).catch(() => this.notify('撤销失败，请重试。', true))));
      this.toastTimer = setTimeout(() => this.toast.classList.add('hidden'), duration ?? (error ? 12000 : 6500));
    }
  }
  global.StudyAnnotations = StudyAnnotations;
})(window);
