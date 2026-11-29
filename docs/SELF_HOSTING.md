# Running PrimePipFX on your own server (no monthly hosting bill)

Everything needed is in the repo: `Dockerfile`, `docker-compose.yml` (app + automatic HTTPS), `deploy/` scripts and the
GitHub Action `deploy-vm.yml` (every push to `main` updates the server by itself).

## Recommended: Oracle Cloud "Always Free" (permanent, no expiry)
Up to 4 ARM CPU cores, 24 GB RAM, 200 GB disk, 10 TB/month traffic — about 40x what Render's free plan gives.
1. Sign up at cloud.oracle.com (a card is needed only to verify identity; Always Free resources are never charged). Pick the Singapore or Mumbai region.
2. Create an instance: shape **VM.Standard.A1.Flex**, 4 OCPU / 24 GB, image **Ubuntu 22.04**, paste your SSH public key. In the subnet's security list allow ingress TCP 80 and 443.
   (If Oracle says "out of capacity", retry later or choose another availability domain; the free **VM.Standard.E2.1.Micro** also works for a small start.)
3. SSH in and run: `curl -fsSL https://raw.githubusercontent.com/whbzafar/prime-pip-command-center-level/main/deploy/setup-vm.sh | sudo bash`
4. `sudo nano /opt/primepipfx/.env` — paste the same secrets as on Render. Then `cd /opt/primepipfx && sudo docker compose up -d --build`.
5. DNS: put the domain on Cloudflare (free), add an A record to the server IP (proxy on = free CDN + DDoS shield). Caddy issues HTTPS itself.
6. Auto-deploy: GitHub repo → Settings → Secrets and variables → Actions: variable `VM_HOST` (server IP), optional `VM_USER`, secret `VM_SSH_KEY` (private key).

Nightly backups go to `/opt/primepipfx/backups` (14 days). The app restarts itself after a crash or reboot.

## Growing without limits
- Users and data live in Supabase and Upstash (managed); when they outgrow the free tier, only those two scale up, not the server.
- More traffic: run a second server with the same compose file behind Cloudflare load balancing, or move the same image to any cloud.
- Nothing is locked to one vendor: the same Docker image runs anywhere.
