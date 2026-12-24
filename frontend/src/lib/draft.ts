/**
 * Keeps an unfinished story on the founder's phone, so a closed tab, an empty
 * battery or a broken connection loses nothing. It never leaves the phone by
 * itself, is removed after sending, and is thrown away after seven days.
 */
export interface DraftPerson {
  key: string;
  name: string;
  role: string;
  /** null: not chosen yet. Never treated as an answer. */
  consentPublic: boolean | null;
}

export interface Draft {
  voice: File | null;
  clip: File | null;
  sentence: string;
  people: DraftPerson[];
  nobodyRecognisable: boolean;
  step: number;
}

export const emptyDraft: Draft = { voice: null, clip: null, sentence: "", people: [], nobodyRecognisable: false, step: 0 };

const KEEP_MS = 7 * 24 * 60 * 60 * 1000;
type Stored = Draft & { savedAt: number };

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("impact-drafts", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("drafts");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function use<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction("drafts", mode);
      const request = action(tx.objectStore("drafts"));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** Returns false when this browser cannot keep it (private window, full storage). */
export async function saveDraft(certificateId: string, draft: Draft): Promise<boolean> {
  try {
    await use("readwrite", (s) => s.put({ ...draft, savedAt: Date.now() } satisfies Stored, certificateId));
    return true;
  } catch {
    return false;
  }
}

export async function loadDraft(certificateId: string): Promise<Draft | null> {
  try {
    const stored = await use<Stored | undefined>("readonly", (s) => s.get(certificateId));
    if (!stored) return null;
    if (Date.now() - stored.savedAt > KEEP_MS) {
      await deleteDraft(certificateId);
      return null;
    }
    const { savedAt: _savedAt, ...draft } = stored;
    return draft;
  } catch {
    return null;
  }
}

/** At start: forgets every story that nobody finished in seven days, also of other certificates. */
export async function forgetOldDrafts(): Promise<void> {
  try {
    const [ids, drafts] = [await use("readonly", (s) => s.getAllKeys()), await use<Stored[]>("readonly", (s) => s.getAll())];
    for (const [i, id] of ids.entries()) if (Date.now() - drafts[i].savedAt > KEEP_MS) await deleteDraft(String(id));
  } catch {
    // This browser keeps nothing, so there is nothing to forget.
  }
}

export async function deleteDraft(certificateId: string): Promise<void> {
  await use("readwrite", (s) => s.delete(certificateId)).catch(() => undefined);
}
