# Website and releases

For the maintainer.

## A release

Commit your changes without raising the version, write the release notes into a file, and run:

```sh
npm run release -- 1.23.0 notes.md
```

It runs the tests, raises the version, builds the installer, runs the tests again with that installer, and only then pushes, releases and publishes the website. **A failed test stops it before anything leaves your computer.** It is not tried again: find out why it failed first. With `--check` at the end it does everything except the publishing.

The build needs [Rust](https://rustup.rs) with `cargo` on the path, for the library in `native/`. You must be signed in to `gh` and `wrangler`.

If it stops after the push, it says what is done already. The rest by hand: `gh release create v<version> dist/Plait-Setup-<version>.exe -R chuakhaiyi/plait-site`, copy `site/` into that repository, and `npx wrangler deploy`.

## Website

`site/` is Plait's website: `index.html` is the front page and `design.html` shows the design system. It is plain HTML, CSS and JavaScript with nothing to build, so you can open `site/index.html` in a browser or put the folder on any web host. It is not part of the installed app.

It is online at https://plait.convistudio.workers.dev. To publish your changes, run `npx wrangler deploy` in this folder, signed in to the Cloudflare account that owns it. The settings are in `wrangler.jsonc`.

The public repository `chuakhaiyi/plait-site` holds the installers and a copy of `site/`.

The download buttons lead to `site/download.html`, which starts the download and explains the Windows warning. The release sets `VERSION` and `HASH` at the top of `site/common.js`; `npm test` fails if they do not match `package.json` and the built installer. The installer itself goes in the releases of `chuakhaiyi/plait-site`.

The site copies its icons and colours from the app. `npm test` fails when the two stop matching. The screenshots in `site/img/` show made-up work. The design rules are in [DESIGN.md](../DESIGN.md).
