import { mkdir, copyFile } from 'node:fs/promises'
const directory = new URL('./public/', import.meta.url)
await mkdir(directory, { recursive: true })
// Reuse the exact public storefront icon; never copy user or production data.
await copyFile(new URL('../frontend/public/meditoos-icon.png', import.meta.url), new URL('meditoos-icon.png', directory))
