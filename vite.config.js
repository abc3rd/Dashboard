import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'path'
import { fileURLToPath } from 'url'
const __dirname = path.dirname(fileURLToPath(import.meta.url))
// Sovereign build: no platform vite plugin. Data/auth on Brad's Supabase.
export default defineConfig({ logLevel:'error', plugins:[react()],
  resolve:{ alias:{ '@': path.resolve(__dirname,'./src') } } });
