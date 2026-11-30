export function replayChanges(base, changes) {
  const value = structuredClone(base);
  for (const change of changes) {
    const { path } = change;
    if (!Array.isArray(path) || !path.length || !path.every(segment => typeof segment === 'string')) {
      throw new Error('Laluan jurnal tidak sah.');
    }
    let parent = value;
    for (const segment of path.slice(0, -1)) {
      if (!parent || !Object.hasOwn(parent, segment)) throw new Error('Asas jurnal tidak sepadan.');
      parent = parent[segment];
    }
    if (!parent || typeof parent !== 'object' || Array.isArray(parent)) throw new Error('Asas jurnal tidak sepadan.');
    const key = path.at(-1);
    if (change.remove === true) delete parent[key];
    else if (Object.hasOwn(change, 'value')) {
      Object.defineProperty(parent, key, { value: change.value, writable: true, enumerable: true, configurable: true });
    } else throw new Error('Perubahan jurnal tidak sah.');
  }
  return value;
}

export async function pullRevisions(cloud, local) {
  let revision = local.revision;
  let value = local.base;
  for (let batch = 0; batch < 10; batch++) {
    const response = await cloud('qira_pull_revisions', { after_revision: revision });
    if (!Number.isSafeInteger(response?.head) || response.head < revision || response.reset === true) return cloud('qira_pull');
    if (response.head === revision) return { revision, value };
    if (!value || !Array.isArray(response.entries) || !response.entries.length) return cloud('qira_pull');
    for (const entry of response.entries) {
      if (entry.revision !== revision + 1 || entry.revision > response.head || !Array.isArray(entry.changes)) return cloud('qira_pull');
      value = replayChanges(value, entry.changes);
      revision = entry.revision;
    }
    if (revision === response.head) return { revision, value };
  }
  return cloud('qira_pull');
}
