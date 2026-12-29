# Basic Node.js app

A small Express app for practising Node.js deployment on Amazon Linux 2023.

| Route | Returns |
| --- | --- |
| `/` | Web page with a task list |
| `/health` | `{"status":"ok"}` |
| `/api/info` | App version, hostname, Node.js version, uptime |
| `/api/hello/<name>` | JSON greeting |
| `GET /api/tasks` | All tasks |
| `POST /api/tasks` | Adds a task, body `{"title":"..."}` |
| `POST /api/tasks/defaults` | Adds any missing default tasks |
| `PATCH /api/tasks/<id>` | Switches a task between done and not done |
| `DELETE /api/tasks/<id>` | Deletes a task |

A new install starts with four default tasks. Change them in `DEFAULT_TASKS`
in `app.js`.

Tasks are saved in `data/tasks.json` on the server. That file is not in Git.
There is no login, so anyone who can open the page can change the tasks.

## 1. Install Node.js and Git

```bash
sudo dnf install -y nodejs24 nodejs24-npm git
node --version
npm --version
```

## 2. Get the app and install its libraries

```bash
git clone https://github.com/srikanthgudala8/node-js.app.git
cd node-js.app
npm ci
```

## 3. Try it

```bash
npm start
```

From a second terminal on the server:

```bash
curl http://localhost:3000/health
```

Press `Ctrl+C` to stop it before the next step.

## 4. Keep it running with PM2

```bash
sudo npm install -g pm2
pm2 start app.js --name node-app
pm2 status
```

Start it again after a reboot:

```bash
pm2 startup
pm2 save
```

If you are not root, `pm2 startup` prints a `sudo ...` command. Copy and run
that command, then run `pm2 save`.

## 5. Open it in a browser

In the EC2 security group, add an inbound rule: Custom TCP, port 3000,
source "My IP". Then open `http://<EC2-PUBLIC-IP>:3000` (http, not https).

## Useful commands

| Command | What it does |
| --- | --- |
| `pm2 logs node-app` | Show logs |
| `pm2 restart node-app` | Restart |
| `pm2 stop node-app` | Stop |
| `pm2 delete node-app` | Remove from PM2 |

To deploy new code:

```bash
git pull
npm ci
pm2 restart node-app
```
