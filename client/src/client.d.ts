/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_USE_GTM: "true" | "false";
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
