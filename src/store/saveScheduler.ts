import AsyncStorage from '@react-native-async-storage/async-storage';

// The player save and the unfinished games are written together, in one storage call, after the same
// delay: written apart, a crash in between left a saved game one move ahead of, or behind, the coins it
// earned. On Android that call is one transaction; on iOS it writes both before updating the index.
const SAVE_DELAY_MS = 300;

export type SaveKind = 'player' | 'games';
// A storage key and the value to write there
export type SaveEntry = [key: string, value: string];

// Read when the saves are written, so the latest state is saved. Null writes nothing.
const pending = new Map<SaveKind, () => SaveEntry | null>();
let timeout: ReturnType<typeof setTimeout> | null = null;

// Saves are grouped: only the last save of each kind is written, when the changes stop
export function scheduleSave(kind: SaveKind, toEntry: () => SaveEntry | null) {
  pending.set(kind, toEntry);
  if (timeout) clearTimeout(timeout);
  timeout = setTimeout(flushSaves, SAVE_DELAY_MS);
}

// Writes every pending save now: the app is going to the background and may be closed there
export async function flushSaves(): Promise<void> {
  if (timeout) clearTimeout(timeout);
  timeout = null;
  const entries = [...pending.values()]
    .map((toEntry) => toEntry())
    .filter((entry): entry is SaveEntry => entry !== null);
  pending.clear();
  if (entries.length === 0) return;
  try {
    await AsyncStorage.multiSet(entries);
  } catch (e) {
    console.warn('Failed to save:', e);
  }
}
