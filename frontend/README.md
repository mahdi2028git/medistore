# Medistore — Nuxt 3 migration scaffold

Nuxt 3 + Vue 3 + JavaScript (no TypeScript) + Nitro server routes + Cloudflare Workers + existing D1. The legacy root HTML and backend remain untouched as rollback options.

## Setup

```sh
cd web
npm install
npm run dev
npm run build
npx wrangler deploy
```

Cloudflare D1 binding `DB` uses the existing `medistore-db` database. Local dev requires D1-compatible binding setup; Nuxt dev alone does not provision remote D1. For a realistic local preview use Wrangler and appropriate local D1 configuration. **Do not deploy until the build, route compatibility, auth and security tests pass.**

The `web/wrangler.toml` is a deployment starting point: confirm the installed Nuxt/Nitro Cloudflare output and Worker asset binding configuration before deployment. No deployment has been executed by adding this file.

No product seed data or admin user is provisioned. The current app supports customer login/registration, order requests and admin order listing; payment, stock reservations, email verification, password reset, rate limiting, CSRF defenses, and production hardening are pending.
