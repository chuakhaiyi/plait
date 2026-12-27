# Contributing to Plait

Bug reports, ideas and pull requests are welcome.

**Reporting a bug:** open an issue with your Plait version (Settings, About), your Windows version, which AI was working, and the steps that cause it. Remove private text from screenshots and logs. For a security problem, follow [SECURITY.md](SECURITY.md) instead.

**Changing the code:** you need Windows and a current Node.js version. Run `npm install`, then `npm start`. For a larger change, open an issue first so we can agree on the approach.

Before you open a pull request:

- Run `npm test`. The tests use no AI plan. Add one when you change logic.
- Use Plait's own controls, icons and colours, never the browser's or Windows' default ones. The rules are in [DESIGN.md](DESIGN.md).
- Drive each vendor's own unmodified program. Changes that read login tokens, share or rotate accounts, or get around usage limits are not accepted, because they break the vendors' rules.

By contributing, you agree that your work is released under the [MIT licence](LICENSE).
