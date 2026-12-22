import { decide, type AiInput } from '../../../shared/src/ai'
self.onmessage = (e: MessageEvent<{ id: number; input: AiInput }>) => {
  self.postMessage({ id: e.data.id, action: decide(e.data.input) })
}
