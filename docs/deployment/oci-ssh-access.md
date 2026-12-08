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
  ProxyCommand /opt/homebrew/bin/cloudflared access ssh --hostname %h

Host aura-prod
  HostName aura-ssh-prod.gemsforge.com
  HostKeyAlias <prod-public-ip>
  User ubuntu
  IdentityFile ~/.ssh/aura_prod_ed25519
  IdentitiesOnly yes
  ProxyCommand /opt/homebrew/bin/cloudflared access ssh --hostname %h
```

- `HostKeyAlias` reuses the host keys already in `~/.ssh/known_hosts` from the
  direct connection, so SSH still verifies each server's identity. On a new
  workstation, drop the line and confirm the fingerprint on first connect
  against `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` from the OCI
  Cloud Shell or console connection.
- The first connection in each 24 h session opens a browser for the Access
  sign-in. To sign in ahead of time:

  ```bash
  cloudflared access login https://aura-ssh-fit.gemsforge.com
  ```

- `deploy/oci-fit/deploy-fit.sh aura-fit` and `aura-prod` work unchanged; `ssh`
  and `scp` both go through the `ProxyCommand`.

## Public port 22

With tunnel SSH verified on both hosts, the OCI Default Security List has **no**
TCP 22 ingress rule. The hosts keep no public listening service the internet
can reach; `cloudflared` only makes outbound connections.

## Break-glass access

Use this when the tunnel, `cloudflared`, or Cloudflare Access is unavailable:

1. **OCI console:** open the instance and use **Cloud Shell connection** or the
   **Console connection** (serial console) to get a shell without public SSH.
2. **Temporary SSH rule:** in the VCN's Default Security List, add a stateful
   ingress rule for TCP destination port 22 from your current public IPv4 as a
   `/32` (`curl -4 -s https://ifconfig.me`), with a description that says it is
   temporary and dated. Keep `aura-fit-direct` / `aura-prod-direct` entries in
   `~/.ssh/config` that use the public IP directly, connect, fix the tunnel
   (`sudo systemctl restart cloudflared`,
   `sudo journalctl -u cloudflared -n 200 --no-pager`), then **remove the rule**.

## Verify

```bash
ssh aura-fit 'systemctl is-active aura-api cloudflared'
ssh aura-prod 'systemctl is-active aura-api cloudflared'
```

From a workstation, a direct TCP connection to either host's public IP on port
22 should time out (`nc -vz -w 10 <public-ip> 22`). Do not record the IP.
