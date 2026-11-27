import { ref, watch, type Ref } from 'vue'

/** Ref salvato in localStorage (preferenze dell'utente, non dati critici). */
export function usePersistentRef<T>(key: string, initial: T): Ref<T> {
  let value = initial
  try {
    const raw = localStorage.getItem(key)
    if (raw !== null) value = JSON.parse(raw) as T
  } catch {
    /* storage non disponibile: si usa il default */
  }
  const r = ref(value) as Ref<T>
  watch(r, (v) => {
    try {
      localStorage.setItem(key, JSON.stringify(v))
    } catch {
      /* ignorato */
    }
  })
  return r
}
