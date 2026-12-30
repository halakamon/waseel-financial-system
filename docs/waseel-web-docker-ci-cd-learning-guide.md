# Waseel Web — Docker, GHCR & CI/CD Guide

This guide explains how the **Next.js (`web/`)** client, the **`shared/`** folder, **Docker**, **GHCR** (GitHub Container Registry), and **GitHub Actions CI/CD** fit together for the Waseel Financial System. You can read it side-by-side while executing each step.

---

## 1. The Big Picture: Why We Separate Build from Deploy

Think of **GitHub** and **GHCR** as two different warehouses:

- **GitHub** stores your **raw source code** (`web/`, `shared/`, `api/`, `mobile/`).
- **GHCR (`ghcr.io`)** stores your **finished, runnable Docker image** (compiled Next.js standalone output—no raw TypeScript, no `devDependencies`, no `shared/` source files).

```text
Your Laptop / PR ──(git push)──▶ GitHub Actions (CI)
                                   │ 1. npm ci + tsc --noEmit + lint
                                   │ 2. docker build (using repo root . + web/Dockerfile)
                                   ▼
                                 GHCR (ghcr.io/<user>/waseel-web)
                                   │ :latest  &  :sha-a1b2c3d
                                   ▼
                             VPS (docker-compose.prod.yml)
                                   │ docker compose pull web
                                   │ docker compose up -d --no-deps web
```

### Why NOT compile Next.js directly on the VPS?

- `npm ci` + `next build` frequently spikes RAM to **1.5–2 GB+**. On a small VPS (1–2 GB RAM), building on the server often crashes with Out-Of-Memory (OOM) errors or slows down your live PostgreSQL 18 + NestJS API.
- Pushing pre-built images to GHCR means your VPS only downloads compressed layers and restarts the container in seconds.
- If a release breaks, you can roll back to the previous commit SHA tag immediately without rebuilding.

---

## 2. How `shared/` Affects Docker & Next.js Builds

Because `web/` imports TypeScript files directly from `../shared/*` (outside `web/`), four specific settings matter:

### A. Build Context Must Be the Repo Root (`.`)

- Running `docker build ./web` **fails**, because Docker can only see files inside the build context directory.
- Instead, we run `docker build` from the **repo root (`.`)** and point Docker to `web/Dockerfile` (`-f web/Dockerfile`).

### B. `web/Dockerfile.dockerignore` Keeps Uploads Lean

- When the build context is `.`, Docker would otherwise send `api/`, `mobile/`, `docs/`, and `.git` into the build daemon.
- With BuildKit, creating `web/Dockerfile.dockerignore` automatically excludes those folders **only** when building `web/Dockerfile`, without touching your `api/` Docker setup.

```text
.git
api
mobile
docs
**/node_modules
web/.next
web/.env*
```

### C. Next.js Standalone Output & `outputFileTracingRoot`

In `web/next.config.ts`:

```ts
import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: path.resolve(process.cwd(), ".."),
  experimental: {
    externalDir: true,
  },
};

export default nextConfig;
```

- **`experimental.externalDir: true`** lets Next.js compile source files imported from `../shared`.
- **`output: 'standalone'`** traces only the exact files needed at runtime and skips copying all of `node_modules` into the final image.
- **`outputFileTracingRoot: path.resolve(process.cwd(), '..')`** tells Next.js to trace from the repo root so files from `../shared` are included properly.
- **Important side effect:** Because tracing starts at the repo root, Next.js mirrors the directory structure inside `.next/standalone/`, so the server entry point is **`.next/standalone/web/server.js`** (not `.next/standalone/server.js`).

### D. `NEXT_PUBLIC_API_URL` Is Baked at Build Time

- Next.js replaces `process.env.NEXT_PUBLIC_*` strings inside browser JavaScript **during `next build`**.
- Passing `NEXT_PUBLIC_API_URL` only in `docker-compose.prod.yml`'s runtime `environment:` block **will not work** for client-side fetches—it must be passed as a Docker build `ARG` (`--build-arg NEXT_PUBLIC_API_URL=...`).
- **Browser URL vs. Internal URL:**
  - Browser requests (`NEXT_PUBLIC_API_URL`) must use your public HTTPS API domain (e.g., `https://api.yourdomain.com/api/v1`), **never** `http://api:3000/api/v1`.
  - Server-side Next.js fetches (if added later) can use a separate runtime variable like `INTERNAL_API_URL=http://api:3000/api/v1` over the internal Docker network.

---

## 3. Line-by-Line Walkthrough of `web/Dockerfile`

```dockerfile
# Stage 1: Builder — has full Node toolchain, devDependencies, and shared/ source
FROM node:22-alpine AS builder
WORKDIR /app

# Copy shared/ and web lockfiles first so Docker caches `npm ci` when only source changes
COPY shared ./shared
COPY web/package.json web/package-lock.json ./web/

WORKDIR /app/web
RUN npm ci

# Now copy the rest of web/ source code
COPY web ./

# Accept public API URL at build time and expose it to `next build`
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_TELEMETRY_DISABLED=1

RUN npm run build

# Stage 2: Runner — tiny production image with only compiled standalone output
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME="0.0.0.0"
ENV PORT=3000

COPY --from=builder /app/web/.next/standalone ./
COPY --from=builder /app/web/.next/static ./web/.next/static
COPY --from=builder /app/web/public ./web/public

EXPOSE 3000
CMD ["node", "web/server.js"]
```

**Why multi-stage builds matter:**

- Stage 1 (`builder`) installs dev tools, TypeScript, Tailwind, and compiles `web/` + `shared/`.
- Stage 2 (`runner`) throws away Stage 1's source code and dev dependencies, keeping only the minimal runtime bundle.

---

## 4. The 4 Credentials & Variables (Keep Their Scopes Separate)

| Where Used                       | Name                                              | Type                           | Purpose                                                                                                                                 |
| -------------------------------- | ------------------------------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| **GitHub Actions → GHCR (push)** | `secrets.GITHUB_TOKEN`                            | Built-in, automatic            | Provided automatically when the job sets `permissions: packages: write`. No manual setup needed.                                        |
| **VPS → GHCR (pull)**            | Classic PAT (`read:packages`)                     | One-time `docker login` on VPS | Required only if the GHCR package is **private**. Give it read-only `read:packages` scope.                                              |
| **GitHub Actions → VPS (SSH)**   | `VPS_HOST`, `VPS_USER`, `VPS_PORT`, `VPS_SSH_KEY` | GitHub Actions **Secrets**     | Dedicated `ed25519` SSH deploy keypair. Public key goes in VPS `~/.ssh/authorized_keys`; private key goes in GitHub Secrets.            |
| **Inside `next build`**          | `NEXT_PUBLIC_API_URL`                             | GitHub Actions **Variable**    | Public HTTPS API URL (e.g., `https://api.yourdomain.com/api/v1`). Stored as a Variable (not a Secret) because it ends up in browser JS. |

### One-Time VPS Prep (Do This When Your VPS Is Ready)

1. **Generate a dedicated SSH deploy key on your laptop** (leave passphrase empty so GitHub Actions can use it):

   ```powershell
   ssh-keygen -t ed25519 -C "waseel-gh-actions" -f "$env:USERPROFILE\.ssh\waseel_deploy"
   ```

   - Copy the contents of `waseel_deploy.pub` into `~/.ssh/authorized_keys` on your VPS.
   - Copy the contents of `waseel_deploy` (the private key) into GitHub: **Settings → Secrets and variables → Actions → New repository secret** as `VPS_SSH_KEY`.
   - Also add `VPS_HOST`, `VPS_USER`, and `VPS_PORT` (usually `22`) as repository secrets.
   - Add `NEXT_PUBLIC_API_URL` under the **Variables** tab.

2. **Log Docker into GHCR on the VPS once** (only needed if the image package is private):

   ```bash
   echo "YOUR_READ_PACKAGES_PAT" | docker login ghcr.io -u YOUR_GITHUB_USERNAME --password-stdin
   ```

   Docker stores this in `~/.docker/config.json`, so future `docker compose pull` runs work automatically.

---

## 5. Option A: Build on Your Laptop & Push to GHCR (Manual / Hotfix)

Useful for testing the production container early or pushing a quick hotfix. Always pass `--platform linux/amd64` if your VPS is x86_64/amd64.

Run from `C:\projects\waseel\waseel-financial-system`:

```powershell
# 1. Login once (classic PAT with write:packages)
$env:GHCR_TOKEN = "YOUR_WRITE_PACKAGES_PAT"
$env:GHCR_TOKEN | docker login ghcr.io -u YOUR_GITHUB_USERNAME --password-stdin

# 2. Build from repo root (.) and push both :latest and :sha-<short>
$sha = (git rev-parse --short HEAD).Trim()
$img = "ghcr.io/your-github-username/waseel-web" # MUST be lowercase

docker buildx build `
  --platform linux/amd64 `
  -f web/Dockerfile `
  --build-arg NEXT_PUBLIC_API_URL=https://api.yourdomain.com/api/v1 `
  -t "${img}:latest" `
  -t "${img}:sha-${sha}" `
  --push .
```

Then on the VPS:

```bash
cd /opt/waseel
docker compose -f docker-compose.prod.yml pull web
docker compose -f docker-compose.prod.yml up -d --no-deps web
```

### How Rollbacks Work

In `docker-compose.prod.yml`, use a variable for the tag:

```yaml
services:
  web:
    image: ghcr.io/your-github-username/waseel-web:${WEB_IMAGE_TAG:-latest}
    ports:
      - "127.0.0.1:3001:3000"
    depends_on:
      - api
    restart: unless-stopped
```

If a new deploy has a bug, roll back immediately to the previous working commit tag:

```bash
WEB_IMAGE_TAG=sha-previous123 docker compose -f docker-compose.prod.yml up -d --no-deps web
```

---

## 6. Option B: Automated GitHub Actions CI/CD (`.github/workflows/web-ci-cd.yml`)

This workflow runs three jobs:

1. **`ci`** — Runs on PRs and pushes touching `web/**` or `shared/**`. Verifies `npm ci`, `npx tsc --noEmit`, and `npm run lint`.
2. **`build-and-push`** — Runs only on `main` after `ci` passes. Builds `web/Dockerfile` from `.`, caches layers in GitHub Actions cache, and pushes `:latest` + `:sha-<short>` to GHCR.
3. **`deploy`** — Runs only on `main` after `build-and-push` passes. SSHs into the VPS and swaps **only** the `web` container (`--no-deps` keeps `db` and `api` running).

```yaml
name: Web CI/CD

on:
  pull_request:
    paths:
      - "web/**"
      - "shared/**"
      - ".github/workflows/web-ci-cd.yml"
  push:
    branches: ["main"]
    paths:
      - "web/**"
      - "shared/**"
      - ".github/workflows/web-ci-cd.yml"
  workflow_dispatch:

concurrency:
  group: web-ci-cd-${{ github.ref }}
  cancel-in-progress: true

env:
  REGISTRY: ghcr.io
  IMAGE_NAME: your-github-username/waseel-web # MUST be lowercase

jobs:
  ci:
    name: Typecheck & Lint
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: web
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
          cache-dependency-path: web/package-lock.json

      - run: npm ci
      - run: npx tsc --noEmit
      - run: npm run lint

  build-and-push:
    name: Build & Push Image to GHCR
    needs: ci
    if: github.event_name != 'pull_request' && github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@v4
      - uses: docker/setup-buildx-action@v3

      - uses: docker/login-action@v3
        with:
          registry: ${{ env.REGISTRY }}
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      - id: meta
        uses: docker/metadata-action@v5
        with:
          images: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}
          tags: |
            type=raw,value=latest
            type=sha,prefix=sha-,format=short

      - uses: docker/build-push-action@v6
        with:
          context: .
          file: web/Dockerfile
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
          build-args: |
            NEXT_PUBLIC_API_URL=${{ vars.NEXT_PUBLIC_API_URL }}
          cache-from: type=gha
          cache-to: type=gha,mode=max

  deploy:
    name: Deploy Web to VPS
    needs: build-and-push
    if: github.event_name != 'pull_request' && github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - name: Pull & restart web container
        uses: appleboy/ssh-action@v1.2.0
        with:
          host: ${{ secrets.VPS_HOST }}
          username: ${{ secrets.VPS_USER }}
          port: ${{ secrets.VPS_PORT }}
          key: ${{ secrets.VPS_SSH_KEY }}
          script: |
            set -e
            cd /opt/waseel
            docker compose -f docker-compose.prod.yml pull web
            docker compose -f docker-compose.prod.yml up -d --no-deps web
            docker image prune -f
```

---

## 7. Quick Troubleshooting Checklist

- **`Module not found: @shared/...` during Docker build:** Make sure `context: .` is set and `COPY shared ./shared` runs before `npm run build`.
- **GHCR rejects push with `repository name must be lowercase`:** Lowercase `IMAGE_NAME` completely (even if your GitHub username has capital letters).
- **Browser calls `localhost:3000` in production:** `NEXT_PUBLIC_API_URL` was missing or empty during `docker build`. Remember it is baked at build time via `ARG`, not runtime `environment:`.
- **`Cannot find module '/app/web/server.js'`:** Check that `output: 'standalone'` and `outputFileTracingRoot: path.resolve(process.cwd(), '..')` are both set in `web/next.config.ts`.
- **VPS `docker compose pull` says `unauthorized`:** Run `docker login ghcr.io` on the VPS with a classic PAT that has `read:packages`.
