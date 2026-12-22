/** localStorage peut être absent ou plein : le jeu doit marcher sans. */
export function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem('noctiluque:' + key)
    return v === null ? fallback : JSON.parse(v) as T
  } catch { return fallback }
}
export function save(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem('noctiluque:' + key)
    else localStorage.setItem('noctiluque:' + key, JSON.stringify(value))
  } catch { /* tant pis */ }
}
