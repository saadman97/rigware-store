# RIGWARE store

The RIGWARE online shop: home page, Nanocore product pages, cart, checkout without an account, order tracking and an admin portal. Plain HTML, CSS and JavaScript with no build step, hosted on GitHub Pages from `main`.

Every change goes straight to `main`. Don't make a branch for each update.

- `index.html`, `cart.html`, `track.html`, `404.html`: the shop. `css/store.css` styles them and `js/` runs them
- `nanocore/`: the product pages, copied from [Website-Practice-](https://github.com/rms1585/Website-Practice-). `shop.css` holds what the shop added
- `admin/`: orders, prices and stock, behind a password
- `backend/Code.gs`: stores orders in a private Google Sheet and emails them to rigwarebd@gmail.com. Set it up with [backend/README.md](backend/README.md)
- `js/config.js`: the address of that backend. While it is empty, the shop shows "Price coming soon" and sends people to WhatsApp

The header and footer are repeated in each page, so change them in every file. Prices and delivery charges are never in the code. Set them in the admin portal.

Never put the admin password or customer details in this repo. It is public.

## Try it on your computer

You need Node.js. Nothing has to be installed.

```
node tests/serve.js                 # http://localhost:8000, with a pretend backend and sample prices
node --test tests/backend.test.js   # checks the order rules
```
