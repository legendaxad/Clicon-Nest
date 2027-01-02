# Deploy Clicon next to legendaxad.org

| Address                           | What                                                      |
| --------------------------------- | --------------------------------------------------------- |
| https://clicon.legendaxad.org     | store, admin panel (`/_admin`), seller panel (`/_seller`) |
| https://api-clicon.legendaxad.org | GraphQL API, WebSocket and uploaded pictures              |

GitHub builds the two images on every push to `master`, the server only downloads them. The live site's
Nginx serves both addresses. MongoDB runs on Atlas, not on the server. Measured memory: about 180 MB
(API 80, store 55, batch 52).

## Once, in the browser

1. **Namecheap** → Domain List → Manage → Advanced DNS → Add New Record, twice. Change nothing else there.

   | Type     | Host         | Value          | TTL       |
   | -------- | ------------ | -------------- | --------- |
   | A Record | `clicon`     | `52.141.2.114` | Automatic |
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

- New version: merge a pull request into `master`, wait for the **Image** workflow, then `~/clicon/deploy/clicon.sh deploy`.
  With [automatic deploy](#automatic-deploy) on, GitHub runs this last step itself.
- Go back to an older version: `./clicon.sh use api 1a2b3c4` (or `web`), with the first 7 characters of a commit on
  `master`. It stays on that version until `./clicon.sh use api latest`.
- Clean demo data again: `./clicon.sh seed`. The home page deals end about 17 days after a seed.
- Demo logins: `./clicon.sh logins`. The passwords in the main README are for local development only: never load the live database from a computer, use `./clicon.sh seed`.
- Emails are off, so codes for "verify email" and "forgot password" only appear in `docker compose logs clicon-api`.
  To send them, fill in the `MAIL_...` lines in `.env.prod` and run `./clicon.sh up`.
- Card payment and the shopping assistant are off until their keys are in `.env.prod` (see the main README): `STRIPE_SECRET_KEY`,
  `STRIPE_WEBHOOK_SECRET` and `ANTHROPIC_API_KEY`. The Stripe webhook address is `https://api-clicon.legendaxad.org/payment/webhook`.
- When `nginx/clicon.conf.template` changed, run `git -C ~/clicon pull && ~/clicon/deploy/clicon.sh nginx` once. A deploy does not do this. The live chat needs it: without it the chat window says that the chat is not answering.
- Take it off the server: `./clicon.sh remove`.

## Update to version 2

The website and the API of version 2 need each other, so merge both on the same day, the API first.

1. Before the merge, add `WEB_URL=https://clicon.legendaxad.org` to `.env.prod`. A server set up before version 2 does not have this line.
2. Merge the API, wait until it is live, then merge the website. In the minutes between them the old website can show errors at checkout.
3. New fields and collections appear by themselves. The new products, photos and stores come with `./clicon.sh seed`, which **replaces all demo data** and sets the private passwords again.
4. To go back, use `./clicon.sh use` for both, website first.

## Automatic deploy

Off until the variable `DEPLOY_ENABLED` is `true`. It uses its own SSH key that can only start `clicon.sh deploy`,
so a leaked key gives nobody a shell on the server that also runs the live site.

1. On your computer, make the key and read the server's host key:

   ```bash
   ssh-keygen -t ed25519 -f ~/.ssh/clicon_deploy -N "" -C "clicon deploy"
   ssh-keyscan -t ed25519 52.141.2.114 > /tmp/clicon_known_hosts
   ssh-keygen -lf /tmp/clicon_known_hosts   # must match the line in ~/.ssh/known_hosts: ssh-keygen -lF 52.141.2.114
   ```

2. On the server, as `deploy`, run `git -C ~/clicon pull` to get the new `clicon.sh`. Then add one line to `~/.ssh/authorized_keys`: this text, a space, then the content of
   `~/.ssh/clicon_deploy.pub`.

   ```
   restrict,command="/home/deploy/clicon/deploy/clicon.sh deploy"
   ```

3. On GitHub, in **both** repositories: Settings → Environments → `production`.
   - Secrets: `DEPLOY_HOST` (`52.141.2.114`), `DEPLOY_USER` (`deploy`), `DEPLOY_SSH_KEY` (the whole file
     `~/.ssh/clicon_deploy`) and `DEPLOY_KNOWN_HOSTS` (the whole file `/tmp/clicon_known_hosts`).
   - Then Settings → Secrets and variables → Actions → Variables: `DEPLOY_ENABLED` = `true`.

To turn it off, set `DEPLOY_ENABLED` to `false`.
