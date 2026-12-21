// In-memory AsyncStorage for the node test environment
const storage = new Map<string, string>();

export default {
  getItem: async (key: string) => storage.get(key) ?? null,
  setItem: async (key: string, value: string) => {
    storage.set(key, value);
  },
  multiSet: async (entries: ReadonlyArray<readonly [string, string]>) => {
    for (const [key, value] of entries) storage.set(key, value);
  },
  removeItem: async (key: string) => {
    storage.delete(key);
  },
  clear: async () => {
    storage.clear();
  },
};
