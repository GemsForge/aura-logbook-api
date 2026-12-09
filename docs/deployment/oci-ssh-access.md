# SSH to the OCI hosts through Cloudflare Tunnel

The FIT (`aura-fit`) and Production (`aura-prod`) API hosts accept operator SSH
only through their existing Cloudflare Tunnels, behind a Cloudflare Access
sign-in ([#516](https://github.com/GemsForge/aura-logbook-api/issues/516)).
This works from any network, including a mobile hotspot, so the OCI security
list does not need an SSH rule for the operator's current IP address.

Public and home IP addresses, OCIDs, and tokens are intentionally not stored in
this repository.

```mermaid
flowchart LR
  W[Operator workstation<br/>ssh aura-fit] -->|cloudflared access ssh| A[Cloudflare Access<br/>owner email only]
  A --> T[Cloudflare Tunnel]
  T -->|outbound connection| C[cloudflared on the host]
  C --> S[sshd<br/>localhost:22]
```

## Cloudflare configuration

| Item | FIT | Production |
| --- | --- | --- |
| SSH hostname | `aura-ssh-fit.gemsforge.com` | `aura-ssh-prod.gemsforge.com` |
| Tunnel (ingress rule before the 404 catch-all) | `aura-api-fit` → `ssh://localhost:22` | `aura-api-prod` → `ssh://localhost:22` |
| DNS | Proxied CNAME to the tunnel's `cfargotunnel.com` name | Same |
| Access application | **Aura SSH FIT**, 24 h session | **Aura SSH Production**, 24 h session |
| Access policy | Allow: the owner's email only | Allow: the owner's email only |

Both tunnels are remotely managed, so the SSH route is added in Cloudflare Zero
Trust (**Networks → Tunnels → the tunnel → Public hostnames**) with no change
on the host. Create the Access application **before** the public hostname so the
hostname is never reachable without sign-in.

## Workstation setup

Install `cloudflared` (for example `brew install cloudflared`), then point the
existing aliases in `~/.ssh/config` at the SSH hostnames:

```text
Host aura-fit
  HostName aura-ssh-fit.gemsforge.com
  HostKeyAlias <fit-public-ip>
  User ubuntu
  IdentityFile ~/.ssh/aura_fit_ed25519
  IdentitiesOnly yes
  ProxyCommand cloudflared access ssh --hostname %h

Host aura-prod
  HostName aura-ssh-prod.gemsforge.com
  HostKeyAlias <prod-public-ip>
  User ubuntu
  IdentityFile ~/.ssh/aura_prod_ed25519
  IdentitiesOnly yes
  ProxyCommand cloudflared access ssh --hostname %h

# Break-glass only: direct SSH, which works only while a temporary
# port 22 rule exists in the OCI security list (see Break-glass access).
Host aura-fit-direct
  HostName <fit-public-ip>
  HostKeyAlias <fit-public-ip>
  User ubuntu
  IdentityFile ~/.ssh/aura_fit_ed25519
  IdentitiesOnly yes

Host aura-prod-direct
  HostName <prod-public-ip>
  HostKeyAlias <prod-public-ip>
  User ubuntu
  IdentityFile ~/.ssh/aura_prod_ed25519
  IdentitiesOnly yes
```

- `ProxyCommand` runs `cloudflared` from your `PATH`. If SSH cannot find it,
  use the full path from `which cloudflared` (for example
  `/opt/homebrew/bin/cloudflared` on Apple Silicon or `/usr/local/bin/cloudflared`
  on Intel Macs and many Linux installs).
- `HostKeyAlias` reuses the host keys already in `~/.ssh/known_hosts` from the
  direct connection, so SSH still verifies each server's identity. It is only
  a lookup key, so keep it unchanged even if a host's public IP later changes.
  On a new workstation, copy the `<fit-public-ip>` and `<prod-public-ip>` lines
  from an existing workstation's `~/.ssh/known_hosts`, or compare the
  fingerprint shown on first connect with `ssh-keygen -l -F <public-ip>` run
  there. Keep both fingerprints in your password manager so they can be
  checked when no trusted workstation is at hand.
- The first connection in each 24 h session opens a browser for the Access
  sign-in. Sign in to both hosts ahead of time, and always right before a
  deploy:

  ```bash
  cloudflared access login https://aura-ssh-fit.gemsforge.com
  cloudflared access login https://aura-ssh-prod.gemsforge.com
  ```

- `deploy/oci-fit/deploy-fit.sh aura-fit` and `aura-prod` work unchanged; `ssh`
  and `scp` both go through the `ProxyCommand`. The script opens several SSH
  connections, so if the Access session expires mid-run, the next one stops to
  wait for a browser sign-in. Complete it and the run continues; if no browser
  is available, cancel and rerun after signing in. A run cancelled while waiting
  to connect has not switched the release; at most an uploaded archive is left
  in `/tmp` on the host.

## Public port 22

With tunnel SSH verified on both hosts, the OCI Default Security List has **no**
TCP 22 ingress rule. The hosts keep no public listening service the internet
can reach; `cloudflared` only makes outbound connections.

## Break-glass access

Use this when the tunnel, `cloudflared`, or Cloudflare Access is unavailable:

1. **Temporary SSH rule (primary path):** in the OCI console, open the VCN's
   Default Security List and add a stateful ingress rule for TCP destination
   port 22 from your current public IPv4 as a `/32`
   (`curl -4 -s https://ifconfig.me`), with a description that says it is
   temporary and dated. The hosts' public IPs are ephemeral and change after an
   instance stop/start, so first read the current one from the instance's
   details page in the OCI console and, if it changed, update only `HostName`
   in the `-direct` alias (leave `HostKeyAlias` as is so the saved host key
   still matches). Connect with the `aura-fit-direct` / `aura-prod-direct`
   aliases from [Workstation setup](#workstation-setup), fix the tunnel
   (`sudo systemctl restart cloudflared`,
   `sudo journalctl -u cloudflared -n 200 --no-pager`), then **remove the rule**.
   This needs only the OCI console and your SSH key. The same kind of rule gave
   direct access while #516 set up the tunnel, but recovery from a real tunnel
   outage has not been rehearsed.
2. **Serial console (last resort):** the instance's **Console connection** (also
   opened through **Cloud Shell connection**) gives a login prompt, not an
   SSH-key login. The Ubuntu image's `ubuntu` user has no password, so this
   works only if a local console password was set on the host beforehand and is
   kept in your password manager (never in this repository). Without one, use
   option 1.

## Verify

```bash
ssh aura-fit 'systemctl is-active aura-api cloudflared'
ssh aura-prod 'systemctl is-active aura-api cloudflared'
```

From a workstation, a direct TCP connection to either host's public IP on port
22 should time out. On macOS use `nc -vz -G 10 <public-ip> 22` (BSD `nc -w`
does not limit the connect wait); on Linux use `timeout 15 nc -vz <public-ip> 22`.
Do not record the IP.
