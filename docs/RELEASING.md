# Website and releases

For the maintainer.

## A release

Raise the version in `package.json` and run `npm run build`. It needs [Rust](https://rustup.rs) with `cargo` on the path, for the library in `native/`. Then set `VERSION` and `HASH` in `site/common.js`, run `gh release create v<version> dist/Plait-Setup-<version>.exe -R chuakhaiyi/plait-site`, and publish the website.

## Website

`site/` is Plait's website: `index.html` is the front page and `design.html` shows the design system. It is plain HTML, CSS and JavaScript with nothing to build, so you can open `site/index.html` in a browser or put the folder on any web host. It is not part of the installed app.

It is online at https://plait.convistudio.workers.dev. To publish your changes, run `npx wrangler deploy` in this folder, signed in to the Cloudflare account that owns it. The settings are in `wrangler.jsonc`.

The public repository `chuakhaiyi/plait-site` holds the installers and a copy of `site/`.

The download buttons lead to `site/download.html`, which starts the download and explains the Windows warning. With each release, change `VERSION` and `HASH` at the top of `site/common.js`; `npm test` fails if they do not match `package.json` and the built installer. The installer itself goes in the releases of `chuakhaiyi/plait-site`.

The site copies its icons and colours from the app. `npm test` fails when the two stop matching. The screenshots in `site/img/` show made-up work. The design rules are in [DESIGN.md](../DESIGN.md).
