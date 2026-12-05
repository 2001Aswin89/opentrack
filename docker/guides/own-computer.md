# Plotstead on your own computer

About 15 minutes on Windows, macOS or Linux. Your data stays on your computer, and Plotstead runs
whenever Docker Desktop does.

> **Your first sign-in.** The first time you open Plotstead it asks for a setup token, which it
> prints in its log when it first starts; step 4 shows where. These steps open it to your computer
> only (`APP_BIND`), so other people on your network cannot reach it.

## 1. Install Docker Desktop

Download Docker Desktop from <https://www.docker.com/products/docker-desktop/> and install it
with the defaults. Start it and wait until it says the engine is running. It needs about 6 GB of
free disk space for the first build.

## 2. Get Plotstead

Open a terminal (on Windows, PowerShell; on macOS, Terminal) and run:

```bash
git clone https://github.com/2001Aswin89/plotstead.git
cd plotstead/docker
```

No `git`? Download the ZIP from the repository's green Code button instead, unzip it and open a
terminal in its `docker` folder.

## 3. Set a database password

Copy `.env.example` to `.env` in the `docker` folder, open `.env` in any text editor and put a
long random password after `POSTGRES_PASSWORD=`, for example `POSTGRES_PASSWORD=` followed by 30
letters and digits typed at random. Save it.

## 4. Start it

```bash
docker compose up -d --build
```

The first start takes a few minutes while the image builds. Then open
<http://localhost:3000/app>. It asks for the setup token, which this shows:

```bash
docker compose logs app
```

Enter it with your name, email, a password and your workspace's name; that makes your account and
signs you in. Plotstead starts again by itself whenever Docker Desktop starts.

## 5. Stop, back up and upgrade

- Stop it with `docker compose stop` and start it again with `docker compose start`, in the
  `docker` folder. Your data stays in Docker until you remove it on purpose.
- Back up with Settings, Your data, Download export: one file that any Plotstead installation can
  load. [The main guide](../README.md#3-backups) also shows a full database dump.
- To upgrade, back up first, then download the new version (`git pull`) and run
  `docker compose up -d --build` again.

Everything else, settings included, is in [the main guide](../README.md).
