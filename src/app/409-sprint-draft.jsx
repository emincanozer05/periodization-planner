// Unfinished sprint analyses stay in this browser. Clips are far too big for the synced state, and
// they must not leave the device before the coach archives them. `heads` is the small list shown in
// the panel, `parts` holds the marks (id/state) and the clips (id/side.file, id/side.copy, ...).
// Saved analyses keep their video here too, and next to it what the model saw in it (id/video.raw).
// Written once with the first save of an analysis and never changed, a stored one is passed on as it is.
// The pictures of the camera check stay out.
const sprintRaw = (data, clip) => {
  if (data.v) return data;
  const { raw, w, h, key } = data;
  return { v: 1, raw, w, h, key, clip };
};
const sprintTrialStore = (ath, date, trial) => ['trial', ath, date, trial].join('-');
const SprintDrafts = (() => {
  let opened,
    line = Promise.resolve();
  function open() {
    opened ||= new Promise((resolve, reject) => {
      const r = indexedDB.open('coachos-sprint', 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore('heads', { keyPath: 'id' });
        r.result.createObjectStore('parts');
      };
      r.onsuccess = () => {
        r.result.onclose = () => (opened = null);
        r.result.onversionchange = () => {
          r.result.close();
          opened = null;
        };
        resolve(r.result);
      };
      r.onerror = () => reject(r.error);
    }).catch((e) => {
      opened = null;
      throw e;
    });
    return opened;
  }
  async function run(mode, fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['heads', 'parts'], mode);
      let out;
      tx.oncomplete = () => resolve(out);
      tx.onerror = tx.onabort = () => reject(tx.error || Error('Taslak kaydedilemedi.'));
      try {
        out = fn(tx.objectStore('heads'), tx.objectStore('parts'));
      } catch (e) {
        tx.abort();
        reject(e);
      }
    });
  }
  // One at a time and in order, so a list asked for right after a save already includes it.
  const queue = (mode, fn) => {
    const job = line.then(() => run(mode, fn));
    line = job.catch(() => {});
    return job;
  };
  const range = (id) => IDBKeyRange.bound(id + '/', id + '/\uffff');
  const drop = (heads, parts, id) => {
    heads.delete(id);
    parts.delete(range(id));
  };
  return {
    list: async (scope) =>
      (await queue('readonly', (heads) => heads.getAll())).result
        .filter((h) => h.scope === scope)
        .sort((a, b) => b.updated - a.updated),
    // `clips` holds only what changed since the last save, null removes a clip.
    save: (head, state, clips) =>
      queue('readwrite', (heads, parts) => {
        for (const [slot, clip] of Object.entries(clips)) {
          if (clip) parts.put(clip, head.id + '/' + slot);
          else parts.delete(head.id + '/' + slot);
        }
        parts.put(state, head.id + '/state');
        heads.put(head);
      }),
    async load(id) {
      const [keys, values] = await queue('readonly', (_, parts) => [
        parts.getAllKeys(range(id)),
        parts.getAll(range(id)),
      ]);
      const all = Object.fromEntries(keys.result.map((k, i) => [k.slice(id.length + 1), values.result[i]]));
      const { state, ...clips } = all;
      if (!state || Object.keys(state.views).some((k) => !clips[k + '.file']))
        throw Error('Taslağın videosu bu cihazda bulunamadı.');
      return { id, state, clips };
    },
    remove: (id) => queue('readwrite', (heads, parts) => drop(heads, parts, id)),
    clear: (uid) =>
      queue('readwrite', (heads, parts) => {
        heads.getAll().onsuccess = (e) =>
          e.target.result.forEach((h) => h.uid === uid && drop(heads, parts, h.id));
      }),
  };
})();
