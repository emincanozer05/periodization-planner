// In-memory adapter for the HTTP handler. No credentials or cloud writes.
const { handle } = require('../sprint');
module.exports = function local() {
  const store = new Map(),
    files = new Map();
  const scope = 'sprintVault/w/teams/t/athletes/a';
  store.set(scope, { videoAllowed: true, originalAllowed: true });
  store.set('workspaces/w', { migrated: true });
  store.set('workspaces/w/members/u', { role: 'coach', teams: ['t'] });
  store.set('workspaces/w/teams/t', {});
  store.set('workspaces/w/teams/t/athletes/a', {});
  function ref(path) {
    return {
      path,
      id: path.split('/').pop(),
      get parent() {
        return ref(path.split('/').slice(0, -1).join('/'));
      },
      doc: (k) => ref(path + '/' + k),
      collection: (k) => ref(path + '/' + k),
      orderBy: () => ({
        limit: () => ({
          get: async () => ({
            docs: [...store.keys()].filter((x) => x.startsWith(path + '/') && store.get(x).sort).map(ref),
          }),
        }),
      }),
      get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
      data: () => store.get(path),
      update(patch) {
        for (const [key, value] of Object.entries(patch)) {
          const chain = key.split('.'),
            last = chain.pop();
          chain.reduce((d, k) => d[k], store.get(path))[last] = value;
        }
      },
    };
  }
  const db = {
    doc: ref,
    runTransaction: (fn) =>
      fn({
        get: (r) => r.get(),
        set: (r, data) => store.set(r.path, data),
        update: (r, data) => r.update(data),
        delete: (r) => store.delete(r.path),
      }),
  };
  const admin = {
    auth: () => ({ verifyIdToken: async (uid) => ({ uid }) }),
    firestore: () => db,
    storage: () => ({
      bucket: () => ({
        file: (key) => ({
          save: async (bytes) => files.set(key, bytes),
          download: async () => [files.get(key)],
          getMetadata: async () => [{ size: files.get(key).length, generation: '1' }],
          delete: async () => files.delete(key),
        }),
      }),
    }),
  };
  async function call(params, body = {}, uid = 'u', mime = 'video/mp4') {
    const req = {
      method: 'POST',
      get: (k) =>
        ({
          'X-Sprint': JSON.stringify({ ws: 'w', team: 't', athlete: 'a', ...params }),
          Authorization: 'Bearer ' + uid,
          'Content-Type': mime,
        })[k],
      rawBody: body,
      body,
    };
    let result;
    const res = {
      set() {},
      type() {
        return res;
      },
      status() {
        return res;
      },
      json: (x) => (result = x),
      send: (x) => (result = x),
    };
    await handle(req, res, admin);
    return result;
  }
  return { call, files, store, scope };
};
