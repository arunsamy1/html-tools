# பொன்னியின் செல்வன் — self-contained HTML edition

Kalki's five-part novel as a static, offline-first HTML book: 292 chapters
across five volume folders. No build step, no server, no CDN, no fonts or
scripts fetched from the network. Open `index.html` in any browser, including
straight off a USB stick.

## Layout

```
index.html                  book cover, volume cards, "continue reading"
assets/book.css             all styling (light / sepia / dark)
assets/book.js             reader runtime
assets/book-data.js        titles + file names for every chapter
search/vol-1.js … vol-5.js full text, loaded only when full-text search is used
images/                     illustrations — see images/README.md
part-N-…/index.html         volume cover + chapter list
part-N-…/ch-NN.html         one chapter per page
```

| # | Folder | Title | Chapters |
|---|--------|-------|----------|
| 1 | `part-1-puthu-vellam/` | புது வெள்ளம் | 57 |
| 2 | `part-2-suzharkatru/` | சுழற்காற்று | 52 |
| 3 | `part-3-kolai-vaal/` | கொலை வாள் | 46 |
| 4 | `part-4-manimagudam/` | மணிமகுடம் | 46 |
| 5 | `part-5-thiyaga-sigaram/` | தியாகச் சிகரம் | 91 |

Chapter file names follow the numbering of the source text, so part 2 has no
`ch-14.html` — that volume numbers its 52 chapters 1–53, skipping 14, exactly
as the Project Madurai etext does.

## Reading

| | |
|---|---|
| `/` | search |
| `c` | contents drawer |
| `t` | light / sepia / dark |
| `+` `-` | text size |
| `[` `]` | reading width — narrow / medium / wide / full |
| `←` `→` | previous / next chapter |

Text size, reading width and theme are all laid out in the top bar as
segmented controls — every option is visible, with the live one highlighted.
The default column is ~75 characters wide; `full` lets the text run the whole
window, which suits a large monitor. Below 1000px the width control is hidden
and below 860px the column always fills the screen.

Search has two modes: chapter titles (instant) and the full text of all five
volumes (loads ~10 MB of text from `search/` the first time it is used, then
stays in memory). Reading position, finished chapters, theme and text size are
remembered per browser in `localStorage`; nothing leaves the machine.

## Rebuilding

```
python3 build/build.py --src . --out ponniyin-selvan-html
```
