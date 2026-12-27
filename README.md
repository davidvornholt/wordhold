# Wordhold

Vocabulary practice from photographed textbook pages, with spaced repetition and pronunciation audio.

## Development

Use the Bun version in `package.json`:

```sh
bun install
just dev
```

`just dev` generates the environment, starts PostgreSQL, applies migrations, and starts the app at `http://localhost:3000`. Keep port 3000 free for the configured GitHub OAuth callback. Configuration lives in `config/dev.yaml`, encrypted values in `secrets/dev.yaml`, and machine overrides in ignored `config/dev.local.yaml`; secret shapes are in `secrets/dev.example.yaml`.

Run `bun run check:fix` for the full gate. See [provider operations](apps/web/README.md) for credential rotation and verification. Run `provider:verify` in `apps/web` before deploying a changed judge or sentence provider.

CI doesn't build the flake's `wordhold-cli` package, so after changing `bun.lock` or the Bun version, run `nix build .#wordhold-cli` and update `outputHash` in `nix/package.nix` to the hash the failing build prints.

## Deployment

Merging to `main` releases `https://wordhold.vornholt.online`. `Publish container` builds the image while the `Standards` gate checks the same commit. Once that gate passes, the workflow's `release` job asks prod-1 to run migrations and switch traffic to that exact digest without downtime. The job fails when the release fails; the previous version keeps serving. [personal-infra](https://github.com/davidvornholt/personal-infra) owns the host, the `wordhold` app-release unit, and its runtime configuration. Back up PostgreSQL and `WORDHOLD_DATA_DIR` together; the latter contains original page images and generated audio.

Run the `Roll back` workflow on `main` to switch prod-1 back to the previously live image. It runs no migrations, so every schema change must stay compatible with the previous release (expand, then contract in a later release). Running `Roll back` again returns to the newer image. To move past a bad release for good, revert it on `main`.

To rotate the release SSH key, add the new public key to `services.appRelease.units.wordhold.sshKeys` in personal-infra, replace `ci.app_release.ssh_private_key` in `secrets/ci.yaml`, then remove the old public key after a release succeeds with the new one.

Label a same-repository, non-draft PR `pr-preview` for `https://<number>.pr.wordhold.vornholt.online`. Remove the label to tear it down. The standards `pr-preview` add-on builds and deploys the preview without waiting for the quality gate. `.github/pr-preview.json` configures it, and `scripts/pr-preview-smoke.sh` checks the image's migrations, sample data, health and signed-in start page before it deploys. The deploy workflow's reconcile job removes previews whose teardown failed every six hours.

A preview's database starts empty. After migrating it, the preview host runs `bun run db:seed:preview` from the image root, which runs the `apps/web` script of the same name and fills it with made-up people, courses and practice history dated relative to that moment. Signing in with GitHub account 157214705 opens the sample administrator's courses. The command needs `DATABASE_URL` and the app's `WORDHOLD_OWNER_TIME_ZONE`, and leaves a database that already holds data untouched. Change the sample data in `apps/web/src/features/sample-data/content` when a change needs something new to look at.

## Preview credential rotation

Rotate the preview age identity without creating a decryption gap. First add the new recipient beside the old recipient in `.sops.yaml`, re-encrypt `secrets/pr-preview.yaml` with `sops updatekeys`, and merge that pull request. Then replace the environment's `SOPS_AGE_KEY`. Finally remove the old recipient in a second pull request and re-encrypt with `sops updatekeys` and then `sops rotate -i`, because `updatekeys` alone keeps the data key, which the old identity can still decrypt from git history.

Rotate the preview SSH key in three reviewed steps. First add the new public key to the `personal-infra` Wordhold preview controller. Next replace `ci.ssh_private_key` in `secrets/pr-preview.yaml` and its pinned SHA-256 fingerprint, `deployKey.fingerprint` in `.github/pr-preview.json`. Remove the old public key from `personal-infra` only after a labeled preview deploys through the new key.

When the server SSH host key changes, verify the new fingerprint through the provider console before changing the pinned `host.publicKey` in `.github/pr-preview.json`. Never learn a replacement key from the same network connection it is meant to authenticate.

<!-- Trial. -->

<!-- Trial 2. -->
