export type Brand = {
  name: string
  color: string
  quote: string
  isLocked: boolean
  isHidden: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'session-brand': { brand: Brand | null }
  }
}
