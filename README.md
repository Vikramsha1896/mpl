# MPL Season 04 Auction

An IPL-style React + Vite live auction app powered by JSON Server (`db.json`).

## Run

```bash
npm install
npm run dev
```

Open `http://localhost:5173` (Live Board) or `http://localhost:5173?view=admin` (Admin Desk).
JSON Server runs at `http://localhost:4000/state`.

## URLs (User vs Admin)

- **User view (audience / projector / players)**: `http://localhost:5173/` — shows **only** `Live board` and `Teams` (read-only).
- **Admin view (auctioneer)**: `http://localhost:5173/admin` (or `http://localhost:5173/?view=admin`) — protected by the Admin login page, shows **all** tabs (`Live board`, `Admin`, `Teams`, `Players`), Excel upload, Sample Excel download, Fresh Start reset, Reserve Rule toggle, CSV exports, and **Logout**.

> Note: JSON Server has no backend authentication server, so the login screen is client-side UI protection for the `/admin` console. Share `/` with spectators and keep the `/admin` credentials private.

## Player upload (Excel / CSV)

Players are **not** pre-loaded by default. Open **Admin** and click **↑ Upload Excel** (or **↓ Download Sample Excel** for the template).

- Accepts `.xlsx`, `.xls`, and `.csv` — including direct Google Form exports (`Form responses 1`) with `Bating Type` and Google Drive photo hyperlinks.
- Sensitive columns (`Timestamp`, `Mobile Number`, `Aadhar Number`, `Email`, `CricHeros MobileNumber`, payment notes) are automatically ignored and never saved to `db.json`.
- Choose **Add new players only** (keeps live progress) or **Replace all players & start fresh**.

## Auction flow

1. Open **Admin** and pick an available player (search, filter by role, or click **Pick random**).
2. The player goes on the block at **Base Price 100 pts** with **no bids yet**.
3. Click any of the **8 team paddles** (or press keys `1`–`8`) to bid directly:
   - The first team click opens bidding at **100 pts**.
   - Every subsequent click by another eligible team increases the bid by **+100 pts**.
   - There is no manual amount input or separate `+100` button.
4. Complete the lot:
   - **SOLD**: Enabled only after at least one bid is placed.
   - **UNSOLD**: Enabled only while **zero bids** are placed; locked automatically once bidding starts.
   - **Undo Bid** (`Z`): Reverts the latest bid (if all bids are undone, `UNSOLD` unlocks again).
   - **Reset to pool**: Returns the player to available (asks confirmation if bids exist).
5. **Re-auction / Round 2**: Switch to the **Unsold** tab to re-auction individual players or re-open all unsold players at once.
6. **Undo last result**: Safely rolls back the latest sold/unsold decision (and refunds team points if it was a sale).

## Built-in IPL rules & validations

- Each team starts with **10,000 points** and up to **15 auction slots** (captains are outside the 15 slots).
- **No self-bidding**: The currently leading team cannot bid against itself.
- **No UNSOLD after bidding starts** and **no SOLD before bidding starts**.
- **Squad cap & purse checks**: Full teams (`15/15`) and teams without enough points are disabled with a clear reason badge.
- **Reserve rule (ON by default, toggleable between lots)**: Ensures each team keeps `100 pts × remaining open slots` so every team can fill its 15-player squad.
- **CSV Export**: Export player directory and team rosters from the **Players** and **Teams** tabs.
- **Live Board** auto-refreshes every 2 seconds with a hammered celebration banner, live bidding war trail, and Top Buys leaderboard.

## Deploy to GitHub Pages

This repo includes [.github/workflows/deploy.yml](.github/workflows/deploy.yml) to deploy automatically when you push to `main`:

1. Push your branch from your terminal:
   ```bash
   git push -u origin main
   ```
2. On GitHub, open **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
3. Your site will publish at `https://<username>.github.io/<repo>/` (Admin at `/<repo>/admin`).

> **Important:** GitHub Pages hosts static files only — it cannot run JSON Server itself.
> - **Without `VITE_API_URL`**: GitHub Pages runs in **Local mode** (`localStorage` + `BroadcastChannel`, 2s fallback check), syncing tabs inside the **same browser**.
> - **For real 2-second JSON Server sync across ALL phones/laptops on GitHub Pages**: deploy `json-server` on Render/Railway (Start command: `npx json-server --watch db.json --host 0.0.0.0 --port $PORT`), add repository variable **`VITE_API_URL`** (`https://your-service.onrender.com`) in **Settings → Secrets and variables → Actions → Variables**, and re-run **Deploy to GitHub Pages**.
> - **For same Wi-Fi without cloud hosting**: run `npm run dev` on the auctioneer laptop and open `http://<laptop-ip>:5173/` on every User device (`http://<laptop-ip>:5173/admin` on Admin). Both poll JSON Server every 2 seconds automatically.

## Important

JSON Server is a lightweight event/local-LAN database. Back up `db.json` before starting your live auction, and avoid running multiple JSON Server instances against the same file.
