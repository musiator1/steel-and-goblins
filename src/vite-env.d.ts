/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_PORTAL?: string;
  readonly VITE_GAME_VERSION?: string;
  readonly VITE_PLAYTEST_UNLOCK?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}