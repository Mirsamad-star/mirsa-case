# Deployment files

| File | Purpose |
|---|---|
| `mirsa-case.service` | systemd unit. Default path `/opt/mirsa/MIRSA_CASE`, user `mirsa`, working directory `backend/`. Adjust paths and the user before installing. |
| `nginx.conf` | Example nginx virtual host with HTTPS and WebSocket upgrade for `/ws`. Replace the domain and certificate paths. |
| `start.sh` | Installs dependencies if missing, requires `backend/.env`, builds the frontend and starts the server. |

Steps are described in `../documentation/DEPLOYMENT.md`.
