# AWS Amplify Hosting deployment

This repository supports two independent SvelteKit deployment targets:

- Cloudflare Workers remains the default and continues to use `@sveltejs/adapter-cloudflare`.
- AWS Amplify Hosting uses the community-maintained `amplify-adapter` and emits the Amplify Hosting deployment specification under `build/`.

## Amplify Console setup

1. Connect the repository and select the branch to deploy.
2. Use the committed root-level `amplify.yml` build specification. It pins the build to Node.js 22 via `.nvmrc`, runs `npm ci`, and builds with `DEPLOY_TARGET=amplify`.
3. Confirm the artifact directory is `build` (not `public` or `.svelte-kit`). The adapter creates `build/deploy-manifest.json`, `build/static/`, and `build/compute/default/`.
4. Enable SSR application logs in Amplify's advanced settings and attach an IAM service role that permits Amplify to publish logs to CloudWatch.
5. Configure the application environment variables in Amplify. At minimum, set the public site URL for the deployed environment. Keep server secrets in Amplify environment variables; never commit them.
6. After deployment, verify SSR routes, static assets, service worker behavior, and server-side API calls. Configure the Go API and PostgreSQL separately; Amplify Hosting deploys the SvelteKit web app and does not provision this repository's Go API or database.

## Build locally

```bash
npm ci
DEPLOY_TARGET=amplify npm run build
test -s build/deploy-manifest.json
test -s build/compute/default/index.js
test -d build/static
```

For PowerShell:

```powershell
$env:DEPLOY_TARGET = "amplify"
npm run build
```

Unset `DEPLOY_TARGET` (or set it to another value) to retain the existing Cloudflare adapter.

## Adapter support note

AWS documents the community `amplify-adapter` for SvelteKit SSR. The adapter is not maintained by AWS. This repository pins the adapter through `package-lock.json` and runs an independent Amplify bundle validation in GitHub Actions. The adapter's documented deployment artifact size limit is 200 MB; monitor the generated bundle size as content and dependencies grow.
