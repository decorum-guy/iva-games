// Each local acceptance shard owns its gateway, both upstreams and mailbox.
const custom = process.env.FORPOST_QA_PORT
export const gatewayPort = custom === undefined ? 5274 : Number(custom)
if (!Number.isInteger(gatewayPort) || gatewayPort < 1024 || gatewayPort > 65533) throw new Error('Invalid FORPOST_QA_PORT')
export const realtimePort = custom === undefined ? 4274 : gatewayPort + 1
export const platformPort = custom === undefined ? 4275 : gatewayPort + 2
export const qaOrigin = `http://127.0.0.1:${gatewayPort}`
export const qaMailboxConfig = `.qa/forpost/current-e2e${custom === undefined ? '' : `-${gatewayPort}`}.json`
