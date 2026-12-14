/* Personal annotations. Browser storage is local to this site and this device. */
(function (root) {
  "use strict";

  const FORMAT = "study-companion-annotations";
  const VERSION = 1;
  const MAX_RECORDS = 50000;
  const MAX_TEXT = 100000;
  const MAX_IMAGE = 1500000;
  const IMAGE_DATA_URL = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
  const STORE = "annotations";
  const copy = value => JSON.parse(JSON.stringify(value));
  const own = (value, name) => Object.prototype.hasOwnProperty.call(value, name);

  function fail(message, code = "INVALID_ANNOTATION") {
    const error = new Error(message);
    error.code = code;
    return error;
  }

  function sitePath() {
    let path = root.location?.pathname || "/";
    if (/\/[^/]+\.[^/]+$/.test(path)) path = path.slice(0, path.lastIndexOf("/") + 1);
    if (!path.endsWith("/")) path += "/";
    return path.replace(/\/{2,}/g, "/");
  }

  function time(value, field) {
    const result = typeof value === "number" ? value : typeof value === "string" ? Date.parse(value) : NaN;
    if (!Number.isSafeInteger(result) || result < 0 || result > 8640000000000000) {
      throw fail("批注的 " + field + " 时间无效。");
    }
    return result;
  }

  function text(value, field, maximum = MAX_TEXT) {
    if (typeof value !== "string" || value.length > maximum) throw fail("批注的 " + field + " 无效或过长。");
    return value;
  }

  function unit(value, field) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < -0.000001 || value > 1.000001) {
      throw fail("批注的 " + field + " 必须是 0 到 1 之间的页面坐标。");
    }
    return Math.max(0, Math.min(1, value));
  }

  function identifier(value, field, maximum) {
    if (typeof value !== "string" || !value.length || value.length > maximum || !/^[a-zA-Z0-9][a-zA-Z0-9_.:-]*$/.test(value)) {
      throw fail("批注的 " + field + " 标识无效。");
    }
    return value;
  }

  function validate(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw fail("批注记录必须是对象。");
    const record = {
      id: identifier(value.id, "id", 160),
      course: identifier(value.course, "course", 80),
      deck: identifier(value.deck, "deck", 160),
      page: value.page,
      type: value.type,
      surface: value.surface,
    };
    if (!Number.isSafeInteger(record.page) || record.page < 1 || record.page > 100000) throw fail("批注页码无效。");
    if (!["highlight", "text", "image"].includes(record.type)) throw fail("不支持的批注类型。");
    if (!["slide", "notes"].includes(record.surface)) throw fail("批注位置无效。");
    if (own(value, "quote")) {
      const quote = value.quote;
      if (!quote || typeof quote !== "object" || Array.isArray(quote)) throw fail("高亮文字锚点无效。");
      record.quote = { exact: text(quote.exact, "quote.exact") };
      for (const name of ["prefix", "suffix"]) {
        if (own(quote, name)) record.quote[name] = text(quote[name], "quote." + name, 2000);
      }
      if (own(quote, "start") || own(quote, "end")) {
        if (!Number.isSafeInteger(quote.start) || !Number.isSafeInteger(quote.end) || quote.start < 0 || quote.end < quote.start || quote.end > 100000000) {
          throw fail("高亮文字偏移无效。");
        }
        record.quote.start = quote.start;
        record.quote.end = quote.end;
      }
    }
    if (own(value, "rects")) {
      if (!Array.isArray(value.rects) || value.rects.length > 10000) throw fail("高亮矩形列表无效。");
      record.rects = value.rects.map(rect => {
        if (!rect || typeof rect !== "object") throw fail("高亮矩形无效。");
        const result = { x: unit(rect.x, "x"), y: unit(rect.y, "y"), width: unit(rect.width, "width"), height: unit(rect.height, "height") };
        if (result.x + result.width > 1.000001 || result.y + result.height > 1.000001) throw fail("高亮矩形超出课件页面。");
        result.width = Math.min(result.width, 1 - result.x);
        result.height = Math.min(result.height, 1 - result.y);
        return result;
      });
    }
    for (const name of ["x", "y", "width"]) if (own(value, name)) record[name] = unit(value[name], name);
    if (own(value, "aspect")) {
      if (typeof value.aspect !== "number" || !Number.isFinite(value.aspect) || value.aspect < 0.05 || value.aspect > 20) {
        throw fail("图片比例无效。");
      }
      record.aspect = value.aspect;
    }
    for (const name of ["text", "comment"]) if (own(value, name)) record[name] = text(value[name], name);
    if (own(value, "image")) {
      if (typeof value.image !== "string" || value.image.length > MAX_IMAGE || !IMAGE_DATA_URL.test(value.image)) {
        throw fail("插入图片格式无效或体积过大。");
      }
      record.image = value.image;
    }
    record.createdAt = time(value.createdAt, "createdAt");
    record.updatedAt = time(value.updatedAt, "updatedAt");
    if (record.updatedAt < record.createdAt) throw fail("批注更新时间早于创建时间。");
    if (own(value, "deletedAt") && value.deletedAt != null) {
      record.deletedAt = time(value.deletedAt, "deletedAt");
      if (!record.deletedAt || record.deletedAt < record.createdAt) throw fail("批注删除时间无效。");
      record.updatedAt = Math.max(record.updatedAt, record.deletedAt);
    }
    if (!record.deletedAt && record.type === "highlight" && !record.quote?.exact && !record.rects?.length) {
      throw fail("高亮需要文字锚点或页面矩形。");
    }
    if (!record.deletedAt && record.type === "text" && (record.surface !== "slide" || record.x == null || record.y == null || record.text == null)) {
      throw fail("插入文字需要课件位置与文字内容。");
    }
    if (!record.deletedAt && record.type === "image" && (record.surface !== "slide" || record.x == null || record.y == null || record.width == null || record.width <= 0 || !record.image)) {
      throw fail("插入图片需要课件位置与有效图片数据。");
    }
    return record;
  }

  function identity(record) {
    return JSON.stringify([record.course, record.deck, record.page, record.type, record.surface]);
  }

  function choose(a, b) {
    if (!a) return b;
    if (!b) return a;
    // A deleted ID stays deleted. Restoring a note deliberately requires a new ID.
    // This also prevents an old tab or an old export from resurrecting a deletion.
    if (Boolean(a.deletedAt) !== Boolean(b.deletedAt)) return a.deletedAt ? a : b;
    if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? a : b;
    return JSON.stringify(a) >= JSON.stringify(b) ? a : b;
  }

  function decode(data) {
    if (typeof data === "string") {
      try { data = JSON.parse(data); } catch (_) { throw fail("批注文件不是有效的 JSON。"); }
    }
    if (!data || typeof data !== "object" || data.format !== FORMAT || data.version !== VERSION || !Array.isArray(data.records) || data.records.length > MAX_RECORDS) {
      throw fail("批注文件格式或版本不受支持。");
    }
    const records = new Map();
    for (const source of data.records) {
      const record = validate(source);
      const previous = records.get(record.id);
      if (previous && identity(previous) !== identity(record)) throw fail("同一个批注 ID 对应了不同的课件位置。");
      records.set(record.id, choose(previous, record));
    }
    return [...records.values()];
  }

  class StudyAnnotationStore {
    constructor() {
      this.site = sitePath();
      this.key = "study-annotations:" + this.site + ":v1";
      this._records = new Map();
      this._listeners = new Set();
      this._dirty = new Set();
      this._clock = Date.now();
      this._db = null;
      this._storage = null;
      this._channel = null;
      this._localCorrupt = false;
      this._state = { ready: false, localStorage: "unavailable", indexedDB: "opening", pending: 0, lastError: null, savedAt: null };
      try {
        this._storage = root.localStorage;
        if (this._storage) this._state.localStorage = "ready";
      } catch (error) { this._state.lastError = String(error.message || error); }
      this._refreshLocal();
      this._onStorage = event => {
        if (event.key !== this.key || !event.newValue || (event.storageArea && event.storageArea !== this._storage)) return;
        try {
          const changed = this._merge(decode(event.newValue));
          if (changed) {
            this._notify("remote");
            // Reconcile whole-snapshot localStorage races by writing the union.
            // Identical snapshots are never written, avoiding cross-tab loops.
            this._persist("remote").catch(() => {});
          }
        } catch (error) { this._state.lastError = error.message; this._notify("error"); }
      };
      root.addEventListener?.("storage", this._onStorage);
      // Storage events cover localStorage. BroadcastChannel also reconciles
      // tabs when only the IndexedDB fallback is available.
      try {
        if (root.BroadcastChannel) {
          this._channel = new root.BroadcastChannel(this.key);
          this._channel.onmessage = event => {
            try {
              if (this._merge(decode(event.data))) {
                this._notify("remote");
                this._persist("remote").catch(() => {});
              }
            } catch (error) { this._state.lastError = error.message; this._notify("error"); }
          };
        }
      } catch (_) { /* Storage events still provide the primary cross-tab path. */ }
      this.ready = this._initialize();
    }

    _nextTime() {
      this._clock = Math.max(Date.now(), this._clock + 1);
      return this._clock;
    }

    _merge(records) {
      let changed = 0;
      for (const record of records) {
        this._clock = Math.max(this._clock, record.updatedAt);
        const old = this._records.get(record.id), next = choose(old, record);
        if (!old || JSON.stringify(old) !== JSON.stringify(next)) {
          this._records.set(record.id, next);
          this._dirty.add(record.id);
          changed++;
        }
      }
      return changed;
    }

    _refreshLocal() {
      if (!this._storage) return false;
      try {
        const raw = this._storage.getItem(this.key);
        if (!raw) return true;
        const records = decode(raw);
        this._localCorrupt = false;
        this._merge(records);
        this._markSaved(records);
        return true;
      } catch (error) {
        this._state.localStorage = "error";
        this._state.lastError = error.message;
        if (error.code === "INVALID_ANNOTATION") this._localCorrupt = true;
        return false;
      }
    }

    _snapshot() {
      return [...this._records.values()].sort((a, b) => a.id.localeCompare(b.id));
    }

    _envelope() {
      return { format: FORMAT, version: VERSION, site: this.site, records: this._snapshot() };
    }

    _markSaved(records) {
      for (const record of records) {
        const current = this._records.get(record.id);
        if (current && JSON.stringify(current) === JSON.stringify(record)) this._dirty.delete(record.id);
      }
    }

    _writeLocal() {
      if (!this._storage) return false;
      this._refreshLocal();
      if (this._localCorrupt) {
        // Do not overwrite malformed existing notes; a healthy IndexedDB copy
        // can still be read/exported, while the original bytes remain recoverable.
        this._state.lastError = "已有本机批注数据损坏，原数据未覆盖。请先导出可读批注。";
        return false;
      }
      try {
        const value = JSON.stringify(this._envelope());
        if (this._storage.getItem(this.key) !== value) this._storage.setItem(this.key, value);
        this._state.localStorage = "ready";
        this._state.savedAt = Date.now();
        this._markSaved(this._snapshot());
        return true;
      } catch (error) {
        this._state.localStorage = "error";
        this._state.lastError = error.message;
        return false;
      }
    }

    async _initialize() {
      try {
        if (!root.indexedDB) {
          this._state.indexedDB = "unavailable";
        } else {
          this._db = await this._openDatabase();
          const records = await this._readDatabase();
          this._merge(records);
          this._markSaved(records);
          this._state.indexedDB = "ready";
          // Reconcile either backup recovering a newer version of a record.
          this._writeLocal();
          const merged = await this._writeDatabase(this._snapshot());
          this._merge(merged);
          this._markSaved(merged);
          this._writeLocal();
        }
      } catch (error) {
        this._state.indexedDB = "error";
        this._state.lastError = error.message;
      }
      this._state.ready = true;
      this._notify("ready");
      return this;
    }

    _openDatabase() {
      return new Promise((resolve, reject) => {
        let settled = false;
        const timer = root.setTimeout(() => finish(fail("本机批注数据库暂时无法打开。", "STORAGE_UNAVAILABLE")), 4000);
        const finish = (error, db) => {
          if (settled) { db?.close(); return; }
          settled = true;
          root.clearTimeout(timer);
          if (error) reject(error); else resolve(db);
        };
        let request;
        try { request = root.indexedDB.open(this.key, VERSION); } catch (error) { finish(error); return; }
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: "id" });
        };
        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => {
            db.close();
            if (this._db === db) this._db = null;
            this._state.indexedDB = "unavailable";
            this._notify("status");
          };
          finish(null, db);
        };
        request.onerror = () => finish(request.error || fail("本机批注数据库无法打开。", "STORAGE_UNAVAILABLE"));
        request.onblocked = () => finish(fail("本机批注数据库被另一个页面占用，请关闭旧页面后重试。", "STORAGE_UNAVAILABLE"));
      });
    }

    _readDatabase() {
      return new Promise((resolve, reject) => {
        let transaction;
        try { transaction = this._db.transaction(STORE, "readonly"); } catch (error) { reject(error); return; }
        const request = transaction.objectStore(STORE).getAll();
        let records = [], invalid = null;
        request.onsuccess = () => {
          for (const value of request.result) {
            try { records.push(validate(value)); } catch (error) { invalid = error; }
          }
        };
        transaction.oncomplete = () => {
          if (invalid) this._state.lastError = "部分本机批注数据无法读取，原记录仍保留。";
          resolve(records);
        };
        transaction.onerror = () => reject(transaction.error || request.error || fail("读取本机批注失败。", "STORAGE_UNAVAILABLE"));
        transaction.onabort = transaction.onerror;
      });
    }

    _writeDatabase(records) {
      if (!this._db) return Promise.reject(fail("本机批注数据库不可用。", "STORAGE_UNAVAILABLE"));
      return new Promise((resolve, reject) => {
        let transaction;
        try { transaction = this._db.transaction(STORE, "readwrite"); } catch (error) { reject(error); return; }
        const objectStore = transaction.objectStore(STORE), saved = [];
        for (const record of records) {
          const request = objectStore.get(record.id);
          request.onsuccess = () => {
            let previous;
            try { if (request.result) previous = validate(request.result); } catch (_) {}
            const winner = choose(previous, record);
            saved.push(winner);
            objectStore.put(winner);
          };
        }
        transaction.oncomplete = () => resolve(saved);
        transaction.onerror = () => reject(transaction.error || fail("保存本机批注失败。", "STORAGE_UNAVAILABLE"));
        transaction.onabort = transaction.onerror;
      });
    }

    _persist(reason) {
      // This part intentionally runs before returning a Promise: navigation or
      // closing the tab immediately after an edit must not lose a local write.
      const localOK = this._writeLocal();
      const records = this._snapshot();
      this._state.pending++;
      return (async () => {
        let databaseOK = false;
        try {
          await this.ready;
          if (this._db) {
            try {
              const saved = await this._writeDatabase(records);
              databaseOK = true;
              const changed = this._merge(saved);
              this._markSaved(saved);
              this._state.indexedDB = "ready";
              this._state.savedAt = Date.now();
              if (changed) this._writeLocal();
            } catch (error) {
              this._state.indexedDB = "error";
              this._state.lastError = error.message;
            }
          }
          if (!localOK && !databaseOK) throw fail("批注尚未保存：本机存储不可用或已满。请立即导出备份后重试。", "STORAGE_UNAVAILABLE");
          if (localOK && (databaseOK || this._state.indexedDB === "unavailable")) this._state.lastError = null;
          if (reason !== "remote") {
            try { this._channel?.postMessage(this._envelope()); } catch (_) {}
          }
          return true;
        } finally {
          this._state.pending--;
          this._notify(this._dirty.size ? "error" : reason === "remote" ? "remote-saved" : "saved");
        }
      })();
    }

    all() {
      return copy(this._snapshot().filter(record => !record.deletedAt));
    }

    list(filter = {}) {
      return this.all().filter(record => ["course", "deck", "page", "surface", "type"].every(name => filter[name] == null || record[name] === filter[name]));
    }

    put(value) {
      try {
        this._refreshLocal();
        const now = this._nextTime();
        const id = value?.id || root.crypto?.randomUUID?.() || "note-" + now + "-" + Math.random().toString(36).slice(2);
        const previous = this._records.get(id);
        if (previous?.deletedAt) throw fail("这条批注已删除。请重新创建批注。", "ANNOTATION_DELETED");
        const record = validate({ ...value, id, createdAt: previous?.createdAt ?? value?.createdAt ?? now, updatedAt: now });
        if (record.deletedAt) throw fail("删除批注请使用 remove()。");
        if (previous && identity(previous) !== identity(record)) throw fail("已有批注不能更改所属课件或批注类型。");
        if (!previous && this._records.size >= MAX_RECORDS) throw fail("批注数量已达到上限，请先导出备份。", "STORAGE_LIMIT");
        this._records.set(id, record);
        this._dirty.add(id);
        const saving = this._persist("change");
        this._notify("change");
        return saving.then(() => {
          const saved = this._records.get(id);
          if (saved.deletedAt) throw fail("这条批注已在其他页面删除。", "ANNOTATION_DELETED");
          return copy(saved);
        });
      } catch (error) { return Promise.reject(error); }
    }

    remove(id) {
      try {
        identifier(id, "id", 160);
        this._refreshLocal();
        const previous = this._records.get(id);
        if (!previous || previous.deletedAt) return Promise.resolve(false);
        const now = this._nextTime();
        this._records.set(id, { ...previous, updatedAt: now, deletedAt: now });
        this._dirty.add(id);
        const saving = this._persist("change");
        this._notify("change");
        return saving.then(() => true);
      } catch (error) { return Promise.reject(error); }
    }

    exportData() {
      return copy({ ...this._envelope(), exportedAt: new Date().toISOString() });
    }

    importData(data) {
      try {
        // Validate the entire import before making any changes.
        const records = decode(data);
        this._refreshLocal();
        for (const record of records) {
          const previous = this._records.get(record.id);
          if (previous && identity(previous) !== identity(record)) throw fail("导入文件中的批注 ID 与另一课件冲突。");
        }
        const newCount = records.filter(record => !this._records.has(record.id)).length;
        if (this._records.size + newCount > MAX_RECORDS) throw fail("导入后的批注数量超过上限。", "STORAGE_LIMIT");
        const changed = this._merge(records);
        const saving = this._persist("import");
        this._notify("import");
        return saving.then(() => ({ imported: newCount, merged: changed, skipped: records.length - changed, total: this.all().length }));
      } catch (error) { return Promise.reject(error); }
    }

    status() {
      return {
        ...this._state,
        durable: this._dirty.size === 0 && (this._state.localStorage === "ready" || this._state.indexedDB === "ready"),
        unsaved: this._dirty.size,
        count: [...this._records.values()].filter(record => !record.deletedAt).length,
        scope: "this-browser",
        namespace: this.key,
      };
    }

    subscribe(listener) {
      if (typeof listener !== "function") throw new TypeError("批注订阅者必须是函数。");
      this._listeners.add(listener);
      return () => this._listeners.delete(listener);
    }

    _notify(type) {
      const event = { type, status: this.status() };
      for (const listener of this._listeners) {
        try { listener(event); } catch (error) { root.console?.error("Annotation listener failed", error); }
      }
    }

    destroy() {
      root.removeEventListener?.("storage", this._onStorage);
      this._listeners.clear();
      this._channel?.close();
      this._channel = null;
      this._db?.close();
      this._db = null;
    }
  }

  root.StudyAnnotationStore = StudyAnnotationStore;
  if (typeof module === "object" && module.exports) module.exports = StudyAnnotationStore;
})(typeof window === "undefined" ? globalThis : window);
