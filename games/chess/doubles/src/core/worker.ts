import { handleSearch } from './engine'

self.onmessage = ({ data }: MessageEvent<unknown>) => {
  const response = handleSearch(data)
  if (response) self.postMessage(response)
}
