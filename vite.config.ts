import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import type { Plugin } from 'vite'

/**
 * GitHub Pages cannot send headers, so the policy is a <meta> tag. It stops injected scripts from running. It cannot
 * limit where data goes, because users may connect any HTTPS model server.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self'",
  // The PDF export unpacks images in a worker it builds itself.
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob: https: http:",
  // Plain HTTP only for this computer: local model servers and the openmarkdown-mcp bridge. Keep in step with parseBaseUrl.
  "connect-src 'self' https: ws://127.0.0.1:* http://127.0.0.1:* http://localhost:* http://*.localhost:*",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-src 'none'",
  "form-action 'self'",
].join('; ')

/** Builds only: the dev server needs inline scripts for hot reloading. */
const securityPolicy: Plugin = {
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: contentSecurityPolicy }, injectTo: 'head-prepend' }],
}

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), securityPolicy],
})
