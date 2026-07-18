---
name: devops
department: web-development
description: Guides the AI agent in building, reviewing, and refactoring CI/CD pipelines and deployment config — detects and applies the right conventions for GitHub Actions + AWS, GitHub Actions + Kubernetes, or GitLab CI, whichever the codebase actually uses.
tags: [ci, cd, github-actions, gitlab-ci, docker, kubernetes, aws, devops, deploy]
---

# DevOps Skill

## Purpose
Give the AI agent authoritative, project-specific knowledge of how to write, review, and refactor CI/CD pipelines, Dockerfiles, and deployment configuration — without needing to ask which CI platform or infrastructure target the project uses.

## When to use
Load this skill when a task involves any of the following:
- Creating or modifying a CI/CD pipeline (`.github/workflows/*.yml`, `.gitlab-ci.yml`)
- Writing or updating a `Dockerfile`, a Kubernetes manifest, or a Helm chart
- Adding or changing a deployment job, environment config, or secrets reference
- Reviewing a PR that touches any of the above

## Instructions

### Stack detection
Detect the project's actual setup before applying anything below — never assume:
- **GitHub Actions + Docker + AWS**: `.github/workflows/*.yml` present, a `Dockerfile` present, and AWS-specific deploy config present — one or more of an `.aws/` directory, a `buildspec.yml`, an ECS/EKS task definition, or Terraform files (`*.tf`) referencing an `aws` provider.
- **GitHub Actions + Docker + Kubernetes**: `.github/workflows/*.yml` present, a `Dockerfile` present, and Kubernetes manifests present — a `k8s/` directory, any YAML file containing `kind: Deployment`, or a `Chart.yaml`/Helm chart.
- **GitLab CI + Docker**: `.gitlab-ci.yml` present and a `Dockerfile` present.
- If none of these match — no recognizable CI config, or a `Dockerfile` with no CI platform wired to it — say so explicitly and skip the variant-specific sections rather than forcing GitHub Actions or GitLab conventions onto an unrelated setup.
- If a project genuinely runs two variants at once (rare — e.g. mid-migration from GitLab CI to GitHub Actions), apply both sections to their respective files and call this out rather than picking one silently.
- Apply **only** the matching variant's subsection below — the others are out of scope for this codebase.

### Reusability and modular structure
- **Reuse before you build.** Before writing a new pipeline job or deploy step, check whether an equivalent already exists as a reusable workflow or composite action. Extend or call it rather than writing a near-duplicate.
- **No duplicated pipeline steps copy-pasted across workflow files.** A `build`+`test`+`lint` sequence that appears verbatim in both `ci.yml` and `deploy.yml` is exactly the kind of duplication this package's other modules already forbid for application code — the same rule applies here. Extract it into:
  - GitHub Actions: a composite action at `.github/actions/<name>/action.yml`, or a reusable workflow at `.github/workflows/_reusable-<name>.yml` (called via `uses: ./.github/workflows/_reusable-<name>.yml`).
  - GitLab CI: a shared job template pulled in via `include:` (local or from a shared config repo) and applied to concrete jobs with `extends:`.
- A second copy of the same 10-line build step is a violation, not a style preference — flag it the same way you'd flag a duplicated service function in application code.

### One canonical Dockerfile per deployable app
- Each deployable app has exactly one `Dockerfile`, using a multi-stage build: a `build` stage (installs dependencies, compiles/builds the app) and a slim `runtime` stage (copies only the built artifacts, installs production dependencies only).
- The final `runtime` stage runs as a non-root user (`USER node`, a dedicated `USER appuser`, or equivalent — never the default root).
- No secret, token, or credential value is ever baked into any image layer — not via `ENV`, not via a file copied in during `build`, not even in a stage that gets discarded (build cache can still leak it).
- Never more than one `Dockerfile` per app unless genuinely building distinct images for distinct purposes (e.g. a `Dockerfile` for the app and a separate `Dockerfile.migrate` for a one-off migration job) — don't fork a second Dockerfile just to tweak one build arg.

### Secrets management
- Never a literal secret, token, or credential value committed in any workflow YAML, `Dockerfile`, or config file — this includes API keys, database URLs with embedded passwords, and cloud provider access keys.
- GitHub Actions: secrets are always referenced via `${{ secrets.<NAME> }}`, sourced from repo/org/environment secrets — never a hardcoded value, even "temporarily" or "for testing."
- GitLab CI: secrets are always referenced via masked and protected CI/CD variables (`$CI_<NAME>`), configured in the project's CI/CD settings — never inlined in `.gitlab-ci.yml`.
- Runtime secrets (as opposed to CI-time secrets) go through a dedicated secrets manager matching whichever infra variant is detected: AWS Secrets Manager (or SSM Parameter Store) for the AWS variant, Kubernetes `Secret` objects (ideally synced from an external secrets manager, not committed manifests) for the Kubernetes variant.

### Environment consistency
- One naming convention for environments, used everywhere: `development`, `staging`, `production`. Never mix these with abbreviated forms (`dev`, `stage`/`stg`, `prod`) in some files and full names in others.
- Applied consistently across:
  - GitHub Actions environment names (`environment: production` in a job, not `environment: prod` in one workflow and `environment: production` in another).
  - Environment variable names (`NODE_ENV=production`, `DEPLOY_ENV=staging`) — no file using `ENV=stg` alongside another using `ENVIRONMENT=staging`.
  - Deploy config / Kubernetes namespace or Helm values-file naming (`values.staging.yaml`, `values.production.yaml`, not `values.stg.yaml` next to `values.production.yaml`).

### Keeping the codebase clean
- When a pipeline step, environment, or deployment target is removed, remove in the same change:
  - Its workflow job(s) or `.gitlab-ci.yml` job entries.
  - Any secrets references that existed only to support it.
  - Any now-unused reusable workflow, composite action, or shared job template that has no remaining caller.
- Don't leave an orphaned `.github/workflows/old-deploy.yml` (or a `.gitlab-ci.yml` job commented out) behind "just in case" — dead pipeline config rots the same way dead application code does, and it still has permissions and secrets access attached to it.

### GitHub Actions + AWS conventions
- Shared steps live in `.github/actions/<name>/action.yml` (composite actions) or `.github/workflows/_reusable-<name>.yml` (reusable workflows); concrete workflows (`ci.yml`, `deploy.yml`) call into them via `uses:`.
- Deploy jobs are gated by branch (`if: github.ref == 'refs/heads/main'`) and/or a GitHub Environment with required reviewers/protection rules configured on `production` — a deploy job never runs unguarded on every push.
- AWS credentials are obtained via OIDC federation (`aws-actions/configure-aws-credentials` with `role-to-assume`) wherever the AWS account supports it, rather than long-lived `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` secrets. Where long-lived keys are still required, they're always `${{ secrets.AWS_ACCESS_KEY_ID }}` / `${{ secrets.AWS_SECRET_ACCESS_KEY }}`, never inlined.
- The Docker image is always tagged with the git SHA (`${{ github.sha }}`) at build and push time, and that same SHA-tagged image is what gets deployed — never rely on `:latest` for a deploy, since it makes rollbacks and "what's actually running" impossible to answer.

### GitHub Actions + Kubernetes conventions
- Shared steps live in the same `.github/actions/<name>/action.yml` / `.github/workflows/_reusable-<name>.yml` locations as the AWS variant.
- Deploy jobs are gated the same way — branch conditions and/or GitHub Environment protection rules on `production` — and additionally scoped to the correct cluster/namespace via a step that sets kubeconfig context explicitly (never relying on whatever context happens to be current).
- Manifests/Helm values are environment-specific (`values.staging.yaml`, `values.production.yaml`, or `k8s/overlays/<environment>/` for Kustomize) rather than one shared file mutated in place by string substitution.
- The Docker image is tagged with the git SHA (`${{ github.sha }}`) and that literal tag is written into the manifest/Helm values before `kubectl apply`/`helm upgrade` — never deploy with an image reference that resolves to `:latest`.

### GitLab CI conventions
- Shared job templates live in a top-level `.gitlab-ci.yml` `include:` (local file, project, or remote template) and are applied to concrete jobs with `extends:` — never copy-pasted job definitions across stages.
- Deploy jobs are gated with `rules:` keyed on branch/tag (e.g. `if: $CI_COMMIT_BRANCH == "main"`) combined with a protected `environment:` (GitLab environments support their own required-approval protection, configured in project settings) — never an unconditional deploy job that runs on every pipeline.
- The Docker image is tagged with `$CI_COMMIT_SHA` at build/push time, and that same tag is what the deploy job references — never `:latest`.

## Examples

### GitHub Actions + Docker + AWS: eliminating duplicated steps, a hardcoded key, and a `:latest` deploy

**Before — anti-pattern to eliminate:**

```yaml
# .github/workflows/ci.yml  (OLD — do not write this)
name: CI
on: [push]
jobs:
  build-test-lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - run: npm ci
      - run: npm run build
      - run: npm test
      - run: npm run lint

# .github/workflows/deploy.yml  (OLD — do not write this)
name: Deploy
on:
  push:
    branches: [main]
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - run: npm ci
      - run: npm run build
      - run: npm test
      - run: npm run lint
      - name: Configure AWS credentials
        env:
          AWS_ACCESS_KEY_ID: AKIAIOSFODNN7EXAMPLE
          AWS_SECRET_ACCESS_KEY: wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY
        run: aws configure set ...
      - run: docker build -t myapp:latest .
      - run: docker push 123456789.dkr.ecr.us-east-1.amazonaws.com/myapp:latest
      - run: aws ecs update-service --cluster prod --service myapp --force-new-deployment
```

This duplicates the entire build+test+lint sequence verbatim across two files, hardcodes a real-shaped AWS access key pair directly in the workflow, and deploys `:latest` with no way to know what's actually running.

**After — correct pattern:**

```yaml
# .github/workflows/_reusable-build-test-lint.yml
name: Reusable build-test-lint
on:
  workflow_call:
jobs:
  build-test-lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - run: npm ci
      - run: npm run build
      - run: npm test
      - run: npm run lint

# .github/workflows/ci.yml
name: CI
on: [push]
jobs:
  build-test-lint:
    uses: ./.github/workflows/_reusable-build-test-lint.yml

# .github/workflows/deploy.yml
name: Deploy
on:
  push:
    branches: [main]
jobs:
  build-test-lint:
    uses: ./.github/workflows/_reusable-build-test-lint.yml
  deploy:
    needs: build-test-lint
    runs-on: ubuntu-latest
    environment: production
    steps:
      - uses: actions/checkout@v4
      - uses: aws-actions/configure-aws-credentials@v4
        with:
          aws-access-key-id: ${{ secrets.AWS_ACCESS_KEY_ID }}
          aws-secret-access-key: ${{ secrets.AWS_SECRET_ACCESS_KEY }}
          aws-region: us-east-1
      - run: docker build -t myapp:${{ github.sha }} .
      - run: docker push 123456789.dkr.ecr.us-east-1.amazonaws.com/myapp:${{ github.sha }}
      - run: aws ecs update-task-definition --image 123456789.dkr.ecr.us-east-1.amazonaws.com/myapp:${{ github.sha }}
      - run: aws ecs update-service --cluster prod --service myapp --force-new-deployment
```

Why it's structured this way:
- The build+test+lint sequence exists in exactly one place (`_reusable-build-test-lint.yml`) and both `ci.yml` and `deploy.yml` call into it — no duplicated steps to drift out of sync.
- `deploy` is gated by `needs: build-test-lint` (the suite must pass first) and a `production` GitHub Environment (which carries its own required-reviewer protection).
- AWS credentials are `${{ secrets.AWS_ACCESS_KEY_ID }}` / `${{ secrets.AWS_SECRET_ACCESS_KEY }}` — never a literal key pair in the file.
- The image is tagged and deployed with `${{ github.sha }}` throughout, so what's running in ECS is always traceable to an exact commit — never `:latest`.

## Notes
- This module targets all three variants — GitHub Actions + Docker + AWS, GitHub Actions + Docker + Kubernetes, and GitLab CI + Docker — always run Stack detection first and apply only the matching variant's rules; don't apply AWS-specific conventions to a Kubernetes deploy or vice versa.
- Pairs well with the `testing` module: the CI pipeline's `build-test-lint` (or equivalent) job should run the project's test suite as a required gate before any deploy job runs, not as an optional or best-effort step.
