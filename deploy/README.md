# Deploy Clicon next to legendaxad.org

| Address | What |
| --- | --- |
| https://clicon.legendaxad.org | store, admin panel (`/_admin`), seller panel (`/_seller`) |
| https://api-clicon.legendaxad.org | GraphQL API, WebSocket and uploaded pictures |

GitHub builds the two images on every push to `master`, the server only downloads them. The live site's
Nginx serves both addresses. MongoDB runs on Atlas, not on the server. Measured memory: about 180 MB
(API 80, store 55, batch 52).

## Once, in the browser

1. **Namecheap** → Domain List → Manage → Advanced DNS → Add New Record, twice. Change nothing else there.

   | Type | Host | Value | TTL |
   | --- | --- | --- | --- |
   | A Record | `clicon` | `52.141.2.114` | Automatic |
   | A Record | `api-clicon` | `52.141.2.114` | Automatic |

2. **MongoDB Atlas** → create a **free** cluster, in Seoul or the nearest region offered.
   - Database Access: add a user with a generated password (letters and numbers only).
   - Network Access: add `52.141.2.114/32`, not "allow from anywhere".
   - Connect → Drivers: copy the `mongodb+srv://...` address and put the real password in it.

## Once, on the server

As the `deploy` user, after both **Image** workflows on GitHub are green:

```bash
git clone https://github.com/legendaxad/Clicon-Nest.git ~/clicon
cd ~/clicon/deploy
./clicon.sh env      # paste the Atlas address, it stays hidden
./clicon.sh up       # start Clicon, not public yet
./clicon.sh seed     # demo data, prints the demo logins
./clicon.sh cert     # HTTPS certificate, the live site is not stopped
./clicon.sh nginx    # makes both addresses public
./clicon.sh status
```

If `up` cannot download the images, open them on GitHub (profile → Packages) and set them to public.

## Later

- New version: push to `master`, wait for the workflow, then `git -C ~/clicon pull && ~/clicon/deploy/clicon.sh up`.
- Clean demo data again: `./clicon.sh seed`. The home page deals end about 17 days after a seed.
- Demo logins: `./clicon.sh logins`. The passwords in the main README are for local development only.
- Emails are off, so codes for "verify email" and "forgot password" only appear in `docker compose logs clicon-api`.
  To send them, fill in the `MAIL_...` lines in `.env.prod` and run `./clicon.sh up`.
- Take it off the server: `./clicon.sh remove`.
