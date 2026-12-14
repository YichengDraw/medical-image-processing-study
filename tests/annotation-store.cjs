"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../annotation-store.js"), "utf8");
const json = value => JSON.parse(JSON.stringify(value));

function storageHub() {
  const values = new Map(), tabs = [], events = [];
  let frozen = null;
  return {
    values, tabs, events,
    freeze() { frozen = new Map(values); },
    unfreeze() { frozen = null; },
    tab(pathname = "/medical-image-processing-study/", indexedDB = undefined) {
      const listeners = new Set();
      const tab = { failWrites: false, indexedDB, location: { pathname }, setTimeout, clearTimeout, console };
      tab.localStorage = {
        getItem(key) { return (frozen || values).get(key) ?? null; },
        setItem(key, value) {
          if (tab.failWrites) throw new Error("QuotaExceededError");
          values.set(key, value);
          for (const other of tabs) if (other !== tab) events.push([other, { key, newValue: value, storageArea: other.localStorage }]);
        },
      };
      tab.addEventListener = (type, listener) => { if (type === "storage") listeners.add(listener); };
      tab.removeEventListener = (type, listener) => listeners.delete(listener);
      tab.dispatch = event => listeners.forEach(listener => listener(event));
      tabs.push(tab);
      vm.runInNewContext(source, { window: tab, setTimeout, clearTimeout, console });
      tab.store = new tab.StudyAnnotationStore();
      return tab;
    },
    async flush() {
      let delivered = 0;
      while (events.length) {
        if (++delivered > 100) throw new Error("Cross-tab reconciliation loop");
        const [tab, event] = events.shift();
        tab.dispatch(event);
        await Promise.resolve();
      }
      await new Promise(resolve => setTimeout(resolve, 0));
    },
  };
}

// A bounded asynchronous IndexedDB double: transactions complete only after
// their get/put callbacks, so these tests catch prematurely acknowledged writes.
function memoryDatabase() {
  const databases = new Map();
  const factory = { failTransactions: false, databases };
  factory.open = name => {
    const request = {};
    queueMicrotask(() => {
      const fresh = !databases.has(name);
      if (fresh) databases.set(name, new Map());
      const records = databases.get(name);
      request.result = {
        close() {},
        objectStoreNames: { contains() { return !fresh; } },
        createObjectStore() {},
        transaction() {
          if (factory.failTransactions) throw new Error("Database write blocked");
          let pending = 0, finished = false;
          const transaction = {};
          function complete() {
            queueMicrotask(() => {
              if (!pending && !finished) { finished = true; transaction.oncomplete?.(); }
            });
          }
          function operation(run) {
            pending++;
            const action = {};
            queueMicrotask(() => {
              action.result = run();
              action.onsuccess?.();
              pending--;
              complete();
            });
            return action;
          }
          transaction.objectStore = () => ({
            getAll() { return operation(() => json([...records.values()])); },
            get(id) { return operation(() => records.has(id) ? json(records.get(id)) : undefined); },
            put(record) { return operation(() => { records.set(record.id, json(record)); return record.id; }); },
          });
          complete();
          return transaction;
        },
      };
      if (fresh) request.onupgradeneeded?.();
      request.onsuccess?.();
    });
    return request;
  };
  return factory;
}

const highlight = (id, extra = {}) => ({
  id, course: "bmeb316", deck: "lec3p2", page: 29,
  type: "highlight", surface: "notes",
  quote: { exact: "邻近像素", prefix: "例如", suffix: "更重要", start: 2, end: 6 },
  comment: "保留中心权重", ...extra,
});

(async () => {
  const hub = storageHub(), first = hub.tab(), store = first.store;
  const events = [], unsubscribe = store.subscribe(event => events.push(event.type));
  const saving = store.put(highlight("first"));
  assert.equal(store.all().length, 1, "memory updates before awaiting save");
  assert.equal(JSON.parse(hub.values.get(store.key)).records[0].id, "first", "localStorage is written synchronously");
  await saving;
  await store.ready;
  assert.equal(store.status().durable, true);
  assert.equal(store.status().scope, "this-browser");
  assert.equal(store.status().pending, 0);
  assert.ok(events.includes("change") && events.includes("saved"));
  unsubscribe();

  await store.put(highlight("architecture", { course: "ai301" }));
  assert.deepEqual(json(store.list({ course: "bmeb316", deck: "lec3p2", page: 29 })).map(record => record.id), ["first"]);
  const clone = store.all();
  clone[0].comment = "must not mutate store";
  assert.ok(store.all().every(record => record.comment !== "must not mutate store"));
  const reloaded = hub.tab("/medical-image-processing-study/index.html");
  await reloaded.store.ready;
  assert.equal(reloaded.store.all().length, 2, "reload restores records");
  assert.equal(hub.tab("/another-project/").store.all().length, 0, "other Pages projects have a separate namespace");
  assert.equal(hub.tab("/medical-image-processing-study").store.key, store.key, "canonical URL and index.html use one namespace");

  const staleExport = store.exportData();
  await store.remove("first");
  assert.equal(store.list({ course: "bmeb316" }).length, 0);
  await store.importData(staleExport);
  assert.equal(store.list({ course: "bmeb316" }).length, 0, "old exports cannot resurrect deletions");
  const futureStale = json(staleExport);
  futureStale.records.find(record => record.id === "first").updatedAt += 100000000;
  await store.importData(futureStale);
  assert.equal(store.list({ course: "bmeb316" }).length, 0, "even a future-dated stale tab cannot resurrect a deleted ID");
  await assert.rejects(store.put(highlight("first")), error => error.code === "ANNOTATION_DELETED");
  assert.ok(store.exportData().records.find(record => record.id === "first").deletedAt, "exports retain deletion tombstones");

  const before = JSON.stringify(store.exportData().records);
  const invalid = json(staleExport);
  invalid.records.push({ ...invalid.records[0], id: "bad-coordinate", type: "text", surface: "slide", text: "unsafe coordinate", x: 5, y: 0.2 });
  await assert.rejects(store.importData(invalid), /页面坐标/);
  assert.equal(JSON.stringify(store.exportData().records), before, "invalid imports are atomic");
  await assert.rejects(store.importData({ ...staleExport, version: 999 }), /版本/);
  const collision = json(staleExport);
  collision.records[0].page = 1;
  await assert.rejects(store.importData(collision), /冲突/);
  await hub.flush();
  assert.equal(reloaded.store.list({ course: "bmeb316" }).length, 0, "deletions propagate to another tab");
  console.log("PASS: immediate persistence, reload, course/site isolation, tombstones and atomic import validation.");

  const raceHub = storageHub(), tabA = raceHub.tab(), tabB = raceHub.tab();
  await Promise.all([tabA.store.ready, tabB.store.ready]);
  raceHub.freeze();
  const saveA = tabA.store.put(highlight("from-a")), saveB = tabB.store.put(highlight("from-b"));
  raceHub.unfreeze();
  await Promise.all([saveA, saveB]);
  await raceHub.flush();
  for (const tab of [tabA, tabB]) assert.deepEqual(json(tab.store.all()).map(record => record.id), ["from-a", "from-b"]);
  assert.equal(JSON.parse(raceHub.values.get(tabA.store.key)).records.length, 2, "concurrent snapshots converge without losing either tab's edit");
  console.log("PASS: concurrent localStorage snapshots reconcile to a union without event loops.");

  const failureHub = storageHub(), denied = failureHub.tab();
  denied.failWrites = true;
  await assert.rejects(denied.store.put(highlight("unsaved")), error => error.code === "STORAGE_UNAVAILABLE");
  assert.equal(denied.store.status().durable, false);
  assert.equal(denied.store.status().unsaved, 1);
  assert.equal(denied.store.exportData().records.length, 1, "unsaved notes remain available for an emergency export");
  denied.failWrites = false;
  await denied.store.put(denied.store.all()[0]);
  assert.equal(denied.store.status().durable, true, "a later successful retry clears the unsaved state");
  const damagedHub = storageHub();
  damagedHub.values.set(store.key, "{broken data");
  const damaged = damagedHub.tab();
  await assert.rejects(damaged.store.put(highlight("new-record")), error => error.code === "STORAGE_UNAVAILABLE");
  assert.equal(damagedHub.values.get(store.key), "{broken data", "malformed prior storage must not be overwritten");
  console.log("PASS: storage failures reject visibly, preserve exportable edits and do not overwrite corrupted prior data.");

  const backupHub = storageHub(), indexedDB = memoryDatabase(), primary = backupHub.tab(undefined, indexedDB);
  await primary.store.ready;
  await primary.store.put(highlight("backed-up"));
  assert.equal(indexedDB.databases.get(primary.store.key).size, 1, "save waits for the IndexedDB transaction");
  backupHub.values.clear();
  primary.store.destroy();
  const recovered = backupHub.tab(undefined, indexedDB);
  await recovered.store.ready;
  assert.equal(recovered.store.all()[0].id, "backed-up", "IndexedDB recovers a missing localStorage snapshot");
  assert.equal(JSON.parse(backupHub.values.get(recovered.store.key)).records[0].id, "backed-up");
  recovered.failWrites = true;
  await recovered.store.put(highlight("database-fallback"));
  assert.equal(recovered.store.status().indexedDB, "ready");
  assert.equal(recovered.store.status().localStorage, "error");
  assert.equal(recovered.store.status().durable, true, "a confirmed IndexedDB fallback is a successful local save");
  indexedDB.failTransactions = true;
  await assert.rejects(recovered.store.put(highlight("neither-backend")), error => error.code === "STORAGE_UNAVAILABLE");
  assert.equal(recovered.store.status().durable, false);
  console.log("PASS: IndexedDB transaction acknowledgement, backup recovery, fallback and dual-storage failure.");

  const imgHub = storageHub(), imgTab = imgHub.tab();
  await imgTab.store.ready;
  const samplePng = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  await imgTab.store.put({
    id: "img-1", course: "bmeb316", deck: "lec9", page: 26,
    type: "image", surface: "slide", x: 0.2, y: 0.3, width: 0.35, aspect: 1.0, image: samplePng,
  });
  const imgReloaded = imgHub.tab("/medical-image-processing-study/index.html");
  await imgReloaded.store.ready;
  assert.equal(imgReloaded.store.list({ course: "bmeb316", deck: "lec9", page: 26 }).length, 1, "image note persists and reloads");
  await assert.rejects(imgTab.store.put({
    id: "bad-svg", course: "bmeb316", deck: "lec9", page: 26,
    type: "image", surface: "slide", x: 0.2, y: 0.3, width: 0.35,
    image: "data:image/svg+xml;base64,PHN2Zy8+",
  }), /图片/);
  await assert.rejects(imgTab.store.put({
    id: "zero-width", course: "bmeb316", deck: "lec9", page: 26,
    type: "image", surface: "slide", x: 0.2, y: 0.3, width: 0, image: samplePng,
  }), /图片/);
  await imgTab.store.remove("img-1");
  assert.equal(imgTab.store.all().length, 0, "image note deletes cleanly");
  console.log("PASS: image annotations persist, validate safely against SVG/invalid dimensions, and delete cleanly.");

  for (const group of [hub, raceHub, failureHub, damagedHub, backupHub, imgHub]) for (const tab of group.tabs) tab.store.destroy();
})().catch(error => { console.error(error); process.exitCode = 1; });
