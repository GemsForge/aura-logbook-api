# Automatic FIT API deploys

[#522](https://github.com/GemsForge/aura-logbook-api/issues/522). The
`Deploy FIT API` workflow (`.github/workflows/deploy-fit-api.yml`) deploys the
Aura API to the FIT host whenever API code lands on `staging`. Cloudflare Pages
already deploys the FIT UI from `staging`, so after one merge both halves of the
FIT site at `https://aura-staging.gemsforge.com` update together.

Status: **In progress.** The workflow is in the repository; it runs only after
the one-time setup below is done.

```mermaid
flowchart LR
  P[Push to staging<br/>API paths] --> T[dotnet test]
  T --> D[deploy-fit.sh aura-fit --env fit]
  D -->|ssh via cloudflared<br/>Access service token| A[Access: Aura SSH FIT]
  A --> TN[Tunnel aura-api-fit]
  TN --> H[FIT host sshd<br/>backup, switch, health check]
```

## What it does and does not do

- Runs on pushes to `staging` that change `AuraLogbook.Api/**`,
  `AuraLogbook.Api.Tests/**`, the solution, `deploy/oci-fit/deploy-fit.sh`, or
  the workflow. A manual **Run workflow** button appears in the Actions tab once
  the file is also on `master`.
- Runs the API test suite first. A failing suite deploys nothing.
- Calls the same `deploy/oci-fit/deploy-fit.sh` the workstation uses, with
  `--env fit`: pre-deploy backup, atomic release switch, loopback health check,
  automatic revert if the new release is unhealthy.
- One deploy at a time. A newer push waits for the running deploy to finish.
- **Never deploys Production.** Production stays a manual, reviewed deploy from
  `origin/master` ([OCI production host](oci-prod-host.md)). The FIT host also
  refuses any `--env` other than `fit`.
- Does not open public port 22. The runner reaches SSH through the existing
  Tunnel route `aura-ssh-fit.gemsforge.com` ([SSH access](oci-ssh-access.md)).

## One-time owner setup

Do these in order. No value below belongs in the repository, an issue, or chat.

1. **Deploy SSH key.** On your workstation create a key used only by this
   workflow, and authorize it on the FIT host:

   ```bash
   ssh-keygen -t ed25519 -N '' -C aura-fit-github-deploy -f ~/.ssh/aura_fit_github_deploy
   ssh aura-fit 'cat >> ~/.ssh/authorized_keys' < ~/.ssh/aura_fit_github_deploy.pub
   ```

   Revoke it later by deleting the `aura-fit-github-deploy` line from
   `~/.ssh/authorized_keys` on the host.

2. **Pinned host key.** Print the FIT host's ed25519 key and check its
   fingerprint against the one in your password manager:

   ```bash
   ssh aura-fit 'cat /etc/ssh/ssh_host_ed25519_key.pub; ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub'
   ```

   The known-hosts value is the label `aura-fit-host`, a space, then the key
   type and key from the first line, for example
   `aura-fit-host ssh-ed25519 AAAA...` (drop the trailing `root@...` comment).

3. **Access service token.** In Cloudflare Zero Trust, **Access → Service
   credentials → Service tokens**, create `aura-fit-github-deploy` with a
   duration you are willing to rotate (for example one year). Copy the Client ID
   and Client Secret; the secret is shown once.

4. **Access policy.** Open the **Aura SSH FIT** application and add a policy:
   action **Service Auth**, include **Service Token** = `aura-fit-github-deploy`.
   Keep the existing owner-email policy. Do not add this token to the
   Production SSH or any UI application.

5. **GitHub environment.** In the repository, **Settings → Environments → New
   environment** `fit`. Under **Deployment branches and tags**, choose
   **Selected branches** and add `staging`. Add these environment secrets:

   | Secret | Value |
   | --- | --- |
   | `FIT_SSH_PRIVATE_KEY` | Contents of `~/.ssh/aura_fit_github_deploy` (private key) |
   | `FIT_SSH_KNOWN_HOSTS` | The `aura-fit-host ssh-ed25519 ...` line from step 2 |
   | `FIT_ACCESS_CLIENT_ID` | Service token Client ID from step 3 |
   | `FIT_ACCESS_CLIENT_SECRET` | Service token Client Secret from step 3 |

   Then delete the local private key copy if you do not need it elsewhere.

## Verify

- Merge a small API change into `staging` (or, once the file is on `master`,
  use **Run workflow** on `staging`). The run should end with
  `Release <sha>-<stamp> is healthy.`
- `ssh aura-fit 'readlink /opt/aura-api/current'` shows the new release.
- Open the FIT site on a phone, sign in, and use a synthetic client.
- Negative check: `cloudflared access ssh --hostname aura-ssh-fit.gemsforge.com`
  run with a wrong `TUNNEL_SERVICE_TOKEN_SECRET` and no browser session is
  denied.

If the run fails with `Missing fit environment secrets`, finish step 5. If SSH
fails with a host key error, recheck step 2 rather than disabling host key
checking. Roll back a bad release with
`deploy/oci-fit/deploy-fit.sh aura-fit --rollback` from the workstation.

## Rotation and revocation

Rotate the service token before it expires: create a new one, add it to the
Service Auth policy, update the two `FIT_ACCESS_*` secrets, run a deploy, then
delete the old token. To stop automatic deploys at once, delete the service
token or disable the workflow in the Actions tab.
