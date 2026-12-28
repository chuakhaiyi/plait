# Plait design system

This describes what the app (`ui/`) and the website (`site/`) use today. `site/design.html` shows it live. The values live in `ui/style.css`; `site/plait.css` copies them, and `test/site.test.js` checks that the copies match.

## The idea

A plait is several strands worked into one. Each AI is a strand, and the work is the cord. The cord carries information in the app:

| What you see | What it means |
|---|---|
| Thick strand in the middle | This AI is doing the work |
| Thin strand at the edge | This AI has been here and can come back |
| Two strands crossing | The work changed hands |

On the website the cord also draws the large lettering and runs down the page.

## Colour

Backgrounds stay quiet so that the strands are the loudest thing on the screen. The colours of the AIs mark that AI's work and nothing else.

| Token | Use |
|---|---|
| `--ground` | Behind everything |
| `--sheet` | The raised page that holds the work |
| `--lift` | Raised things: buttons, menus, the chosen row |
| `--well` | Sunken things: your messages, tracks |
| `--ink`, `--soft` | Text, side notes |
| `--accent` | Plait itself |
| `--claude`, `--chatgpt`, `--gemini` | Work by that AI |

Four values let people change the theme: `--th` (background tint), `--tc` (tint strength), `--ah` (accent hue) and `--sd` (depth). In the default theme, every text and background pair measured has a contrast of at least 4.5 to 1; the lowest is 4.62. A person's own colours can fall below that.

## Depth

Light comes from above. Raised things have a bright top edge (`--edge`) and a soft shadow. There are three heights: resting (`--s1`), floating (`--s2`) and in your hand (`--s3`). Height says what can move, so do not use it as decoration.

## Motion

- `--spring`, 450 ms, for things you press. They pass their place slightly and settle.
- `--out`, 380 ms, for things that arrive. They never overshoot.
- With reduced motion on, both are instant and the website's cord is drawn complete.

## Icons

One line, 1.7 wide on a 24 grid, with round ends. Where a line passes under another, it stops short. Each AI has its own symbol: the three that come with Plait have a knot, and people can choose from 36 in Settings. The symbols are Plait's drawings and must not be replaced with the companies' logos.

## Type

The app and the site use the Windows font, Segoe UI Variable, with system fonts as the fallback. Weight and size make the hierarchy. The cord lettering (`a` to `z`, in `site/cord.js`) is for one or two words at display size, never for text people need to read; the real words are always in the page for screen readers.

## Words

Say what happened, without blame, and give the next step. "Claude is out until 4:10 PM. Continue with ChatGPT?" is right. "Rate limit exceeded (429)" is not.
