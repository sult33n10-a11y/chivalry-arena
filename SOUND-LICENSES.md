# Sound Licenses

The sword-swing effort sounds in `sounds/` are short clips trimmed from the
Internet Archive collection **"Red Library: Voices Men 1"**, digitized from the
USC Cinema / Sunset Editorial sound library.

- Source item: https://archive.org/details/Red_Library_Voices_Men_1
- License: CC0 1.0 Universal (public domain dedication)
  https://creativecommons.org/publicdomain/zero/1.0/
- No attribution required.

| File | Source track | Description |
| --- | --- | --- |
| `sounds/effort-1.mp3` | R15-31-Man Growling and Grunting | short grunt |
| `sounds/effort-2.mp3` | R15-31-Man Growling and Grunting | short grunt |
| `sounds/effort-3.mp3` | R15-31-Man Growling and Grunting | longer growl |
| `sounds/effort-4.mp3` | R15-34-Man Straining | heavy strain |

Each clip was trimmed, loudness-normalized and encoded to 44.1 kHz mono MP3
(96 kbps) with ffmpeg. All other audio in the game is synthesized in-browser
(Web Audio), with no external recordings.

The reactive crowd (cheers on a perfect parry, a counter, low health, the end of
a bout, and a tournament title) uses that same in-browser crowd noise and voice
synthesis. No new recording was added. Cheers follow the volume and mute settings.

Map ambience beds (crowd, birds, wind, lava, market) and the quiet match score
are also synthesized in the browser with Web Audio. They follow the same volume
and mute settings. No new recording was added.
