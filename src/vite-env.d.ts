/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CUSTOM_AI_API_URL: string
  readonly VITE_CUSTOM_AI_API_KEY: string
  // more env variables...
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
