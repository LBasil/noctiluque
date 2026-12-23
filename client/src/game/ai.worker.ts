import { think, type AiInput } from '../../../shared/src/ai'
self.onmessage = (e: MessageEvent<{ id: number; input: AiInput }>) => {
  self.postMessage({ id: e.data.id, ...think(e.data.input) })
}
