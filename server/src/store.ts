/** Stockage des salons : quelques octets de JSON avec une date d'expiration. */
export interface Store {
  get(key: string): Promise<string | null>
  /** Crée la clé ; faux si elle existe déjà. */
  create(key: string, value: string): Promise<boolean>
  /** Remplace `old` par `value` ; faux si quelqu'un a écrit entre-temps. */
  swap(key: string, old: string, value: string): Promise<boolean>
  del(key: string): Promise<void>
}
export const TTL_S = 24 * 3600

/** En mémoire : développement, tests et hébergement sur une seule machine. */
export class MemoryStore implements Store {
  private map = new Map<string, { v: string; end: number }>()
  // Lecture synchrone : comparer puis écrire doit se faire sans interruption.
  private peek(k: string) {
    const e = this.map.get(k)
    if (!e || e.end < Date.now()) { this.map.delete(k); return null }
    return e.v
  }
  async get(k: string) { return this.peek(k) }
  async create(k: string, v: string) {
    if (this.peek(k) !== null) return false
    for (const [key, e] of this.map) if (e.end < Date.now()) this.map.delete(key)
    this.map.set(k, { v, end: Date.now() + TTL_S * 1000 }); return true
  }
  async swap(k: string, old: string, v: string) {
    if (this.peek(k) !== old) return false
    this.map.set(k, { v, end: Date.now() + TTL_S * 1000 }); return true
  }
  async del(k: string) { this.map.delete(k) }
}

const SWAP = "if redis.call('GET',KEYS[1])==ARGV[1] then redis.call('SET',KEYS[1],ARGV[2],'EX',ARGV[3]) return 1 end return 0"

/** Upstash Redis par son API REST : aucune connexion à garder ouverte. */
export class RedisStore implements Store {
  constructor(private url: string, private token: string) {}
  private async run<T>(...cmd: (string | number)[]): Promise<T> {
    const r = await fetch(this.url, {
      method: 'POST', headers: { authorization: `Bearer ${this.token}`, 'content-type': 'application/json' },
      body: JSON.stringify(cmd), signal: AbortSignal.timeout(8000),
    })
    const d = await r.json() as { result?: T; error?: string }
    if (!r.ok || d.error) throw new Error(`Redis : ${d.error ?? r.status}`)
    return d.result as T
  }
  get(k: string) { return this.run<string | null>('GET', k) }
  async create(k: string, v: string) { return (await this.run('SET', k, v, 'NX', 'EX', TTL_S)) === 'OK' }
  async swap(k: string, old: string, v: string) { return (await this.run<number>('EVAL', SWAP, 1, k, old, v, TTL_S)) === 1 }
  async del(k: string) { await this.run('DEL', k) }
}

/** Accepte les noms de variables de l'intégration Vercel et ceux d'Upstash. */
export function storeFromEnv(env: Record<string, string | undefined>): Store | null {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN
  return url && token ? new RedisStore(url, token) : null
}
