# Running PrimePipFX on your own server (no monthly hosting bill)

Everything needed is in the repo: `Dockerfile`, `docker-compose.yml` (app + automatic HTTPS), `deploy/` scripts and the
GitHub Action `deploy-vm.yml` (every push to `main` updates the server by itself).

## Oracle Cloud Always Free
Check the [current free limits](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) and existing consumption first. The documented continuous A1 allowance is 2 OCPUs and 12 GB total across instances. The 200 GB volume allowance includes boot disks. Capacity varies.
1. Use the tenancy home region. Keep the running server until the replacement passes [capacity and recovery checks](CAPACITY.md).
2. Create an instance only within remaining free allowances: shape **VM.Standard.A1.Flex**, at most 2 OCPU / 12 GB, image **Ubuntu 22.04**, paste your SSH public key. In the subnet's security list allow ingress TCP 80 and 443.
   (If Oracle says "out of capacity", retry later or choose another availability domain; the free **VM.Standard.E2.1.Micro** also works for a small start.)
3. SSH in and run: `curl -fsSL https://raw.githubusercontent.com/whbzafar/prime-pip-command-center-level/main/deploy/setup-vm.sh | sudo bash`
4. `sudo nano /opt/primepipfx/.env` — paste the same secrets as on Render. Then `cd /opt/primepipfx && sudo docker compose up -d --build`.
5. DNS: put the domain on Cloudflare (free), add an A record to the server IP (proxy on = free CDN + DDoS shield). Caddy issues HTTPS itself.
6. Auto-deploy: GitHub repo → Settings → Secrets and variables → Actions: variable `VM_HOST` (server IP), optional `VM_USER`, secret `VM_SSH_KEY` (private key).

The setup script schedules local app volume backups in `/opt/primepipfx/backups` (14 successful dates). Verify cron, off-host recovery and external database backups separately.

## Growing safely
See [capacity planning and recovery](CAPACITY.md) for staging tests, storage budgets and migration order.
