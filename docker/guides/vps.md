# Plotstead on a 1 GB virtual server

About 20 minutes, no earlier experience with servers needed. Any host's smallest Linux server
works (1 vCPU, 1 GB of memory, 25 GB of disk); Plotstead and its database use about 110 MB when
idle and under 200 MB when busy. These steps use Ubuntu 24.04.

> **Your first sign-in.** The first time you open Plotstead it asks for a setup token, which it
> prints in its log when it first starts; step 4 shows where. These steps keep the app open only on
> the server itself (`APP_BIND`), reached from your computer through an SSH tunnel. To reach it
> from anywhere instead, give it a domain with HTTPS ([the main guide](../README.md), section 2)
> rather than opening its port as it is.

## 1. Create the server

At your host, create a server with Ubuntu 24.04 and add your SSH key when asked (the host's help
pages show how to make one). Note the server's IP address, shown as `203.0.113.10` below.

## 2. Connect and install Docker

From your computer's terminal:

```bash
ssh root@203.0.113.10
```

On the server, update it, install Docker and allow only SSH in the firewall:

```bash
apt update && apt upgrade -y
curl -fsSL https://get.docker.com | sh
ufw allow OpenSSH && ufw --force enable
```

A 1 GB server builds the image more reliably with some swap. Add 2 GB once:

```bash
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

## 3. Start Plotstead

```bash
git clone https://github.com/2001Aswin89/plotstead.git
cd plotstead/docker
cp .env.example .env
sed -i "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 24)/" .env
docker compose up -d --build
```

The first start takes a few minutes while the image builds. `docker compose ps` shows both
services as `healthy` when it is ready.

## 4. Open it from your computer

In a new terminal on your computer, open a tunnel and leave it running:

```bash
ssh -N -L 3000:localhost:3000 root@203.0.113.10
```

Then open <http://localhost:3000/app> in your browser. It asks for the setup token; on the
server, this shows it:

```bash
cd /root/plotstead/docker && docker compose logs app | grep -A 2 "setup token"
```

Enter it with your name, email, a password and your workspace's name; that makes your account and
signs you in. Close the tunnel with Ctrl+C when you are done; Plotstead keeps running on the server.

## 5. Keep it safe

- **Backups:** every night, keep a database dump (on the server, as root):

  ```bash
  mkdir -p /root/backups
  (crontab -l 2>/dev/null; echo '0 3 * * * cd /root/plotstead/docker && docker compose exec -T db pg_dump -U plotstead -Fc plotstead > /root/backups/plotstead-$(date +\%F).dump') | crontab -
  ```

  Copy the files off the server from time to time, for example with
  `scp root@203.0.113.10:/root/backups/* .` from your computer.
- **Upgrades:** back up first, then `git pull` and `docker compose up -d --build` in
  `/root/plotstead/docker` ([the main guide](../README.md#4-upgrading) has the details).
- **Moving elsewhere:** Settings, Your data, Download export gives one file that any Plotstead
  installation can load.

Everything else, settings included, is in [the main guide](../README.md).
