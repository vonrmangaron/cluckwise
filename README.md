# Cluckwise

Cluckwise is a planner for poultry farms. It holds the farm's jobs, shed preparation, maintenance and batch changeovers in one place, and it's made for everyday farm staff: big buttons, plain words, nothing to learn first.

There are two apps:

| App | Who uses it | Open it at |
|---|---|---|
| **Cluckwise** (manager) | The farm manager, on a computer or phone | `index.html` |
| **Cluckwise Crew** | The crew, on their phones | `crew.html` |

Both work in any modern browser. On a phone, use the browser's **Add to Home Screen** to install them like apps. Each one installs on its own and doesn't replace the other or any other app.

## What it does

- **Planner:** calendar, list and board of the farm's jobs. You can give jobs to people, repeat them, add steps, and move them by dragging.
- **Shed preparation:** a checklist for every shed between batches. It starts by itself on the shed's clean-out day and counts down to the next chicks.
- **Maintenance:** problems reported on the farm, with photos. Each one can be turned into a job, fixed and signed off.
- **Routine:** recurring farm jobs and a log of when they were done.
- **Batches and changeover:** each batch's sheds, chicks-in day, birds placed and clean-out day (52 days by default), weekly weigh-ins, the batch's repeat jobs, and the changeover from one batch to the next, shed by shed.
- **Guide:** temperature, light and water targets for the birds' age, using the Ross 308 standard.
- **Weather:** the farm's forecast on the calendar.
- **History, backups and reports** (PDF, a checklist to print, or a spreadsheet).

## Opening Cluckwise

Cluckwise is a set of plain files: HTML, CSS and JavaScript, with no build step.

- **Online:** the app is published with GitHub Pages at `https://vonrmangaron.github.io/cluckwise/`. The Crew app is at `…/cluckwise/crew.html`.
- **On your own computer:** start a small web server in this folder, then open `http://localhost:8000/`:

  ```
  python3 -m http.server 8000
  ```

  Opening `index.html` straight from the folder won't work, because the app needs a web address.

## Setting up a farm

The first time Cluckwise opens on a device, it's empty and asks what you want to do:

1. **Set up a new farm.** Type the farm's name, your name and a **manager password** (at least 6 characters), then tap **Create farm**. A **crew password** is optional: set it now or later in Settings › Sharing & passwords. Until there is one, the crew can't join the Crew app and a reminder stays on the bell. Creating a farm needs internet: the farm is kept on the Cluckwise sync server from the start, so it works on all your devices.
2. **Join a farm that's already shared.** Use this when the farm is already in Cluckwise on another device. Type the farm name and the manager password.

Then go to **Settings › Farm & staff**:

- **Farm name** and **Manager's name**. Tap **Save** after changing them.
- **Staff:** the people you give jobs to. Crew who join with the Crew app are added by themselves.
- **Clean-out after:** days from chicks-in to clean-out, 52 to start with. Tap **Save** after changing it.
- **Sheds:** your farm's sheds by number. Typing `1-8` adds sheds 1 to 8.
- **Farms on this device:** switch farms, add another farm, or remove a farm from this device.
- **Danger zone › Delete this farm:** deletes the farm for everyone: its jobs, batches, reports, photos, restore points, passwords and every signed-in device. Type the farm's name and the manager password to confirm. Only the manager of a farm can delete it, and only that farm: the server checks the device's manager key and the farm's own manager password, so no one can delete another farm. Other devices see "This farm was deleted" and the Crew app goes back to Join. The name is free to use again afterwards.

### Setting up a batch

Open the **Batch** page (left rail, or Menu on a phone) and tap **New batch**. It goes in five short steps, and nothing is saved until the last one:

1. **Batch:** the batch number and breed (Ross 308 to start with).
2. **Sheds:** tap the sheds in this batch. (Add your farm's sheds first in Settings › Farm & staff.)
3. **Dates & birds:** each shed's chicks-in day and birds placed. Only one shed needs its chicks-in day for the batch to start. A shed still waiting for chicks gets a red alert at the bottom of the screen, a reminder on the bell and a note on the batch list until its date is in; its weigh-ins start then. The clean-out day fills in by itself (chicks-in + the farm's *Clean-out after* days) and you can change it. **Same chicks-in for all**, **Stagger 1 day per shed** and **Same birds for all** fill the rows quickly.
4. **Jobs:** the farm's common repeat jobs (dead birds, shed readings, water meter, order feed, and more) and ready-made one-off jobs for Frequent tasks. Tick what your farm does. Each repeat job runs until the batch's last clean-out and follows the batch if its dates change.
5. **Check:** everything on one page. Tap **Create batch**.

To change a batch later, tap ✎ next to it on the Batch page. You can jump to any step and **Save changes** from any step.

Weigh-ins are added by themselves: one per shed every 7 days, up to its clean-out, each with the Ross 308 target weight for that age.

Cluckwise plans jobs; it doesn't keep production numbers. The guide works out whole-shed feed and water from the birds placed, and says so: real use is a little lower as birds are lost.

### Using more than one device, and the Crew app

A new farm is on the sync server from the start, with your manager password. To use it on another device, choose **Join a farm that's already shared** there and type the farm name and the manager password. To give your crew the Crew app, set a **crew password** in **Settings › Sharing & passwords** if you didn't when you created the farm.

Farms made with Cluckwise 1.2 or earlier may still be **on this device only**. Open **Settings › Sharing & passwords** and choose:

- a **manager password**, for you on other devices;
- a **crew password**, for the crew in the Crew app (optional; you can add it later).

Then tap **Share this farm**. Everything already in the farm comes along.

To invite the crew, use **Settings › Crew app › Copy invite** and send it in a message. Crew open the link, type the farm name and the crew password, then their name. After that they see their jobs for the day, tick them off and report problems.

## Where the data is kept

- **A farm on this device only:** everything stays in this browser on this device, in the browser's storage. Download backups from **Settings › Backup & reports**. Clearing the browser's data deletes the farm.
- **A shared farm:** the farm's data is kept by the Cluckwise sync server (below), in a private data repository, one folder per farm. Each device also keeps its own copy, so the app works with no signal and catches up when the signal comes back.
- **Photos** of problems are shrunk before saving. On a device-only farm they're kept inside the report; on a shared farm the sync server keeps them for 180 days.

Cluckwise stores data only under its own names:
- browser storage names start with `cluckwise_app_`;
- the Crew app's photo queue is a browser database named `cluckwise_app_crew_photos`;
- offline copies are caches named `cluckwise-app-…`.

So Cluckwise can share a web address with other apps, such as ProdWise, without reading, changing or deleting their data, or they its data.

## The sync server (one-time setup, for whoever runs Cluckwise)

Sharing needs the Cluckwise sync server, `worker/cluckwise-sync.js`, running as a Cloudflare Worker. It's separate from every other app's server and data. To set it up:

1. **Create the data repository:** a **private** GitHub repository, for example `cluckwise-data`. Add a first file such as a README, so it isn't empty.
2. **Create a GitHub token:** a fine-grained token with access to that one repository and **Contents: Read and write**.
3. **Create the worker:** in Cloudflare, go to **Workers & Pages › Create › Worker**, name it `cluckwise-sync`, and paste in the contents of `worker/cluckwise-sync.js`. Deploy it.
4. **Create two KV namespaces:** under **Storage & Databases › KV**, create `cluckwise-keys` and `cluckwise-photos`.
5. **Connect them:** in the worker's **Settings**:
   - **Variables and Secrets:** add `GITHUB_TOKEN` as a *Secret* with the token from step 2, and `REPO` as *Text* with `your-name/cluckwise-data`.
   - **Bindings:** add the KV namespace `cluckwise-keys` as `KEYS`, and `cluckwise-photos` as `PHOTOS`.
6. **Check the address:** make sure `SYNC_URL` in `js/config.js` matches the worker's address, for example `https://cluckwise-sync.<your-account>.workers.dev`.

A farm's name can't be the start of another farm's name with a dash ("demo" and "demo-test-farm"), so one farm can never be mistaken for another.

Every farm has a manager password from the start; the crew password can come later (the crew can't join until it's set). Each device signs in once and gets its own key, so the server never lets one farm's devices see another farm's data.

## How the code is organised

| File | What it holds |
|---|---|
| `index.html`, `css/manager.css`, `js/manager.js` | The manager app: page, look, behaviour |
| `crew.html`, `css/crew.css`, `js/crew.js` | The Crew app |
| `js/config.js` | Settings both apps share: the sync server's address and the storage prefix |
| `js/store.js` | Cluckwise's storage on the device (`CWStore`); every name gets the `cluckwise_app_` prefix |
| `js/localfarm.js` | The farms on this device (`CWFarms`), and "this device only" farms answered without a server |
| `js/farmsync.js`, `js/taskstore.js` | Syncing a farm's file, and merging changes made on two devices at once |
| `js/farmkey.js` | Signing in to a shared farm (manager and crew passwords) |
| `js/guide.js`, `js/guide-edit.js` | The farm guide and its editor |
| `js/core.js` | Small shared helpers (dates, 12-hour times, safe text) |
| `sw.js`, `manifest.json`, `manifest-crew.json` | The offline copy and home-screen install for each app |
| `worker/cluckwise-sync.js` | The sync server (Cloudflare Worker) |
| `tests/` | Browser tests with made-up farms |

**Releasing a change:** bump `CACHE_VERSION` in `sw.js`, so phones pick up the new files.

**Running the tests** (needs Node and Google Chrome):

```
cd tests
npm install
npm run libs        # once: local copies of the two libraries the app loads
npm run web         # in one terminal: serves the folder that contains cluckwise/ on port 18768
npm run sync        # in another: a local copy of the sync server (restart it before each run: it keeps farms in memory)
npm test
```

The tests block everything except these two local servers, so nothing reaches the internet.
