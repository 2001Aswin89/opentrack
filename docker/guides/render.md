# OpenTrack on Render

About 10 minutes and no command line. Render builds OpenTrack from this repository, gives it a
Postgres database and an HTTPS address, and keeps it running. It costs the price of Render's
smallest paid web service and database each month; the free ones sleep or expire, which loses
work.

> **Your first sign-in.** Render makes a setup token for you, and OpenTrack asks for it the first
> time you open it; step 3 shows where to read it. `APP_BIND` does not apply here: Render opens the
> app only through its own HTTPS address.

## 1. Make a copy of the repository

Render deploys from a repository on your GitHub account. Sign in to GitHub and fork the
OpenTrack repository (the Fork button at the top of its page). Your copy carries `render.yaml`,
which tells Render what to make.

## 2. Create the blueprint

1. Sign in to <https://dashboard.render.com> with your GitHub account.
2. Choose **New**, then **Blueprint**, and pick your copy of the repository.
3. Render lists what `render.yaml` asks for: a web service called `opentrack` and a database
   called `opentrack-db`. Choose **Apply**.

The first build takes about ten minutes. When the service shows **Live**, it has applied its
migrations and passed its health check.

## 3. Sign in for the first time

1. In the dashboard, open the `opentrack` service, then **Environment**, and copy the value of
   `SETUP_TOKEN`.
2. Open the service's address (it ends in `onrender.com`, at the top of the service's page).
3. Paste the setup token, then give the workspace a name and the owner's email and password.

You can now invite the rest of your team from Settings, Members.

## Your own domain

Under the service's **Settings**, **Custom Domains**, add the domain and create the DNS record
Render shows. Render gets the HTTPS certificate itself. Invite links use the address people open,
so make new ones after the switch.

## Backups

Render backs up paid databases every day; see the database's **Recovery** tab. For a copy you
keep yourself, choose **Download export** in OpenTrack's Settings, Your data. Any OpenTrack server
of the same or a newer version can load that file ([backups](../README.md#3-backups)).

## Upgrades

Render rebuilds the app each time your copy of the repository changes. To take a new release,
choose **Sync fork** on your copy's GitHub page; Render deploys it and the app applies any new
migrations as it starts. Read the release notes first, and keep a backup from the day before.
