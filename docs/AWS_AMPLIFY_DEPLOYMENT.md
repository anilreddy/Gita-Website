# AWS Amplify Gen 3 deployment

This repository supports two independent SvelteKit deployment targets:

- Cloudflare Workers remains the default and continues to use `@sveltejs/adapter-cloudflare`.
- AWS Amplify Gen 3 uses the AWS-maintained `@aws-amplifygen3/adapter-sveltekit` package and emits the Gen 3 deployment bundle under `.amplify/`.

## Amplify Gen 3 configuration

The root `amplify.jsonc` is the Gen 3 build configuration. It defines:

- `deploy.install`: `npm ci`
- `deploy.build`: `npm run build:amplify-gen3`
- `deploy.output_directory`: `.amplify`

The SvelteKit adapter is selected only when `DEPLOY_TARGET=amplify-gen3`. This keeps the Cloudflare build and preview deployment unchanged.

## Verify the bundle locally

```bash
npm ci
npm run build:amplify-gen3
test -s .amplify/deployment-manifest.json
test -s .amplify/compute/default/index.js
test -d .amplify/static
```

For PowerShell:

```powershell
$env:DEPLOY_TARGET = "amplify-gen3"
npm run build:amplify-gen3
```

The generated `.amplify/` directory is build output and must not be committed. Amplify Gen 3 reads the output directory from `amplify.jsonc`; the Classic Hosting `amplify.yml` configuration is not used for this deployment target.

## Runtime and backend

Use Node.js 22 or later for the build. Configure environment-specific public URLs and server-side secrets in the Amplify Gen 3 environment settings; never commit secrets. After deployment, verify SSR routes, static assets, service worker behavior, and server-side API calls.

The Go API and PostgreSQL database are separate services in this repository. This hosting configuration deploys the SvelteKit web app only; it does not provision or migrate the API or database.
