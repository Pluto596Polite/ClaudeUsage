# Dana's Delights

Bakery website with online orders, an owner page at `/admin`, and a cake builder that can start from a customer's picture.

## Run it

Needs Node 20 or newer.

    npm install
    cp .env.example .env      # then set ADMIN_PASSWORD in .env
    node --env-file=.env server.js

Website: http://localhost:3000. Orders: http://localhost:3000/admin

`npm test` checks ordering, sign-in and photo matching (the AI is faked in tests).

## Put it online

It needs a host that runs Node and keeps files between restarts (a "persistent disk" or "volume"). Static hosts such as GitHub Pages or Netlify can show the pages but cannot receive orders.

1. Build command `npm install`, start command `npm start`.
2. Set `ADMIN_PASSWORD`. Use a long one that is used nowhere else.
3. Set `DATA_DIR` to a folder on the persistent disk. **Without this, orders are lost when the host restarts.**
4. Set `TRUST_PROXY=1` when the host puts its own proxy in front (most do). Leave it at 0 otherwise.
5. Use HTTPS, and back up `DATA_DIR`. It holds customers' names, numbers and pictures. Delete old orders in the admin page when they are no longer needed.

## Cake from a picture

- With `ANTHROPIC_API_KEY` set, Claude reads the picture and fills in the whole design. Each picture costs money, so `MATCH_PER_DAY` caps the daily number. Key: https://platform.claude.com
- Without it, the customer's browser matches the outline and main colours only.

## Change things

- 3D cakes: `src/cake3d.js`, then `npm run build`. Homepage cake pictures are made from it with `npm run pictures` (needs Playwright).
- The builder needs WebGL, which nearly all phones and computers have. Without it, a flat drawing is shown.
- Menu and prices: `public/menu.js`. Cake builder sizes and prices: `SIZES` in `public/cake.js`
- Photos: `public/images/`, same file names
