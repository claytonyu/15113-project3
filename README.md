# 15-113 Final Capstone - Project 3

Read [`SPEC.md`](SPEC.md) first before reading the others.

Run `npm run dev` and open the local Vite address to play.

## Step 8 appearance and feedback

Change art or sound files in the [asset catalog](src/ui/skin/assets.ts). Change colors and type in the [theme](src/ui/theme.css), and combat motion and sound timing in the [feedback cues](src/ui/skin/cues.ts). Enemy names, sprite keys, and stats are defined in [`src/config.ts`](src/config.ts).

Open [`/step8-preview.html`](step8-preview.html) on the dev server to audition the combat feedback in a repeatable encounter. A correct answer shows a hit. The first wrong answer uses the starting shield and the second deals damage. The sound sample buttons play each clip directly. Game sound is controlled from the title or dungeon HUD, and motion respects the browser's reduced-motion preference.

### Asset credits

The game and preview include the following assets by Kenney (Kenney Vleugels), released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Copies were sourced from the corresponding OpenGameArt archives.

| Pack | Files used |
| --- | --- |
| [Tiny Dungeon](https://kenney.nl/assets/tiny-dungeon) | PNG tiles `0000`–`0003`, `0009`, `0013`, `0015`, `0021`, `0025`–`0027`, `0029`, `0040`, `0045`, `0048`, `0049`, `0089`, `0097`, `0102`, `0108`, `0110`, `0111`, `0121`, `0122`, `0124` |
| [RPG Audio](https://kenney.nl/assets/rpg-audio) | `bookPlace1`, `doorOpen_1`, `dropLeather`, `knifeSlice2`, `metalClick`, `metalLatch` (converted from OGG to mono MP3; `knifeSlice2` and `dropLeather` use a low-pass filter) |
