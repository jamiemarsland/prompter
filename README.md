# Prompter

Teleprompter at https://prompter.space.fast with a script inbox your Grok bot posts to.

- `index.html` – the whole app (voice + steady scrolling, appearance, library).
- `functions/api/scripts/` – Spacefast functions: `GET/POST /api/scripts`, `GET/PUT/DELETE /api/scripts/:id`. Rows live in the space's built-in database.
- `.prompter-key` – the inbox key (also stored as the `PROMPTER_KEY` env var on the space). Never publish it.
- `dev/mock.py` – local stand-in for the API (key `test`) for UI work: `python3 dev/mock.py .` then open http://localhost:8765.

Deploy: `./build.sh && sf publish dist`

Rotate the key: `openssl rand -hex 16 > .prompter-key && sf env set PROMPTER_KEY --value-from-stdin --space prompter < .prompter-key`

## AI connector (MCP)

`functions/mcp/[...rest].ts` is a stateless MCP server. Connector URL: `https://prompter.space.fast/mcp/<PROMPTER_KEY>` (or `/mcp` with a Bearer header). Tools: `send_script`, `update_script`, `list_scripts`, `get_script`. The UI's "Copy connector link" button copies it.

## Per-person inboxes

Anyone can click "Create my prompter" (`POST /api/inboxes`) to get a private key; scripts are scoped by `inbox` = SHA-256 of the key, so the database never stores raw keys. `PROMPTER_KEY` is just the original owner's inbox (old scripts were migrated to it). Creation is capped at 500 inboxes/hour site-wide.

## Takes (recordings)

In a timed script, sections follow the script's own ## headings (a long part is split at its longest pauses, never across a heading). A take doesn't stop on the video's clock: when the part's time is up the video holds on its last frame and the take ends once you stop talking, with a warning if you ran more than a second over. A heading that says "To camera" switches on Voice + face for that part, and one that says "[voice-over]" switches it off. With a video loaded, the switch on the video bar picks what Record makes: 🎙 Voice only (your voice, lined up with the video), 📷 Voice + face in a corner (the video with your face in a round bubble and your voice), or 📷 Voice + face 9:16 (the video on top, you below). The face versions are put together live while you record, so the take is the finished video. There is one Record button, and it says what it will record ("Record video", "Record 9:16", "Record voice", "Record voice + face"). The ▾ beside it picks what to record: 16:9, 9:16 Short or Voice only, or with a video loaded, Voice or Voice + face; Over a video… loads one. Camera, mic, look, voice delay, Check sync, voice enhancement and the countdown live in Appearance › Recording, which opens once the first time you record on a computer. The bottom bar's ⋯ holds Back to start, Mirror, Full screen and Float; the video bar's ⋯ holds take length, Auto-time, the video's sound, Change and Remove. Pick 16:9 or 9:16 Shorts (recorded at 1080×1920, centre-cropped), a colour look (painted into the recording, not just the preview; "Load a LUT (.cube)…" at the bottom of the list uses your own grade, which stays in your browser), the camera and the mic, then press Record. The camera records a take while the prompter scrolls. With Enhance your voice on, camera takes get the same clean-up as voiceovers (the browser's call-style processing is turned off first) and the clean voice is put back into the video without re-encoding the picture; the original is kept too. If your voice and lips don't line up (a USB camera's picture usually reaches the browser after the sound, so the delay is usually minus), set Voice delay in the setup bar or Settings: every camera take is saved with its sound moved that many milliseconds earlier ("- enhanced" or "- synced" beside the original), and the picture is copied untouched. Check sync, next to Voice delay, has you clap three times on camera; Prompter finds each clap in the sound and in the picture and sets Voice delay to the gap. In voice mode the Pace light turns the reading line red while you speak faster than your usual pace, which it learns as you read. Make short (in a take's ⋯ menu or the review panel) keeps the take and flags it in your inbox; tell Claude "make my shorts" and it reports back, so the take shows Making short… then Short ready. After each take a review panel lists its files (the enhanced or synced one is tagged "Use this one", each with its own download button), says where the take is saved, and offers Keep ★, Retake and Discard. The takes list groups takes by script with a thumbnail, and says in words whether each is in your folder, downloaded or not saved yet; click a row to review it, and with two or more unsaved takes a banner offers to save them all; pressing X while recording marks a flub.

Video never goes to the server (Spacefast app storage is capped at 5 MiB a file). In Chrome and Edge, Appearance › Save takes to picks a folder and every take is written there as soon as it stops; elsewhere Keep downloads it. The prompter then posts the take's details to `/api/takes`: file name, folder name, length, keeper star, flub times and rough word timings. The connector's `list_takes` and `get_take` tools give those to an editing agent, which finds the file on the user's computer by name.

## Talking points

Send a list with one `- ` line per point instead of a script, and Prompter treats it as talking points. In voice mode it shows one point at a time, ticks it off when it hears you cover it, and moves on when you start talking about the next one. Arrow keys or a click move between points by hand.

## Narration

Drop a video onto Prompter (or press the narrate button) to record a voiceover for it. The video plays muted above the script while only your voice is recorded, with voice following, talking points and flub markers working as usual. You review it as the video with your new voice over it. The audio saves to your takes folder with a `.json` notes file saying which video it belongs to and where in it the voice starts, and your AI gets the same details through `get_take`. The video never leaves your computer.

To watch the video before you record, press **Play** in the bar under it (or P). It plays with its own sound, and if the script is timed (see below) the words move along with the picture.

Once you've recorded a take, **Hear take** (or B) in the same bar plays your latest take over the video right there, with the words following, so you can check it lines up.

In a timed script the script and the video stay together while you're getting ready: scroll the words (or use the arrow keys) and the video jumps to that moment; drag the bar under the video and the words jump to what's due then.

### Film yourself with the video as a guide


### Auto-time

Press **✨ Auto-time** in the video bar and Prompter listens to the video's existing voiceover and writes where each paragraph of your script falls, so the words keep pace with the picture. With no script open, it writes one from what's said, already timed. A video from your computer has its sound boiled down in the browser to a small 16 kHz WAV before it's sent; a linked video is fetched by the speech service directly. Your AI can do the same with the `time_script` tool.

Speech recognition is [Groq](https://groq.com)'s Whisper (`whisper-large-v3-turbo`, word timestamps), paid for by the Space owner, so it only switches on when the Space has a `GROQ_API_KEY` variable:

```bash
pbpaste | sf env set GROQ_API_KEY --value-from-stdin --space prompter
```

Each inbox gets 30 minutes of audio a day (UTC), counted in `autotime_usage`.

### Enhanced audio

Each narration take is cleaned up right after you record it, in your browser: rumble is cut, background noise is removed with [RNNoise](https://github.com/xiph/rnnoise) (the WebAssembly build from [@shiguredo/rnnoise-wasm](https://github.com/shiguredo/rnnoise-wasm), Apache 2.0, in `app/vendor/`), the voice gets a gentle EQ and de-ess, its level is evened out, and the result is set to -16 LUFS with peaks under -1 dBFS. It saves as a 48 kHz WAV beside your original, which is always kept. The review's "Hearing: enhanced / original" button switches between them, and Hear take plays whichever you picked. Turn it off with "Enhance narration audio" in Settings. Nothing is uploaded.

### The video with your voice on it

**Save video with voice** on the review screen (or the Video button beside a take, or the prompt after Keep) makes a copy of the video with your voice laid in where you recorded it. The picture is copied untouched, so there is no quality loss and a five-minute film takes a few seconds. "Video's sound" chooses whether the copy keeps the video's own sound under your voice or has your voice alone. If the video already has a voice on it (Prompter knows when Auto-time heard one), it starts on "removed", so you don't get both voices. If you recorded a section at a time, every kept section goes in. It all happens in the browser (`app/merge.js`, using [Mediabunny](https://mediabunny.dev)); with a takes folder chosen the file is written straight there, otherwise it downloads. A linked video can only be copied if its host allows it; if not, Prompter asks you for the same file from your computer.

### A video from a link

The narrate button also takes a link, as long as it points straight at a video file (one ending in `.mp4`, say) that opens without signing in. A YouTube or Vimeo page won't work. Prompter offers to keep the link with the script, as a paragraph of its own:

```
[video: https://example.com/film.mp4]
```

A script with that line opens with its video already loaded, on any device. An AI can set it with `video_url` on `send_script` or `update_script`. Prompter only stores the link, never the video, and a file you dropped in yourself is never replaced by a script's link.

### Timed sections

Start a paragraph with where it belongs in the video and it becomes a section:

```
[0:00-0:31] I asked for a better-looking cycling game. [0:14] Make it rain.

[0:36-1:08] To explain, we go back two days.
```

- `[m:ss]` or `[m:ss-m:ss]` at the start of a paragraph is the section's cue, and its end if you give one.
- `[m:ss]` inside a paragraph is a pace mark: the words after it are due at that moment.

With a video loaded, Record counts you in 3, 2, 1 and starts the video on the section you are at, then records the section you are on and stops a beat after it ends; the review then offers "Keep, next section". The "Record:" menu in the video bar sets how big a section is: line by line, short (about 10 seconds), long (about 30 seconds), or the whole video in one take. Short and long sections group the timed paragraphs at the longest pauses, so a take never ends mid-thought, and the script itself is unchanged. The times stay out of sight on the prompter and show while you edit. A thin underline moves through the words to show where the picture expects you to be, and in Steady mode the script scrolls at that pace. `[` and `]` choose which section to start from, and "Sound" plays the video's own audio (wear headphones). Each take's file name, notes file and `get_take` details say which section it starts at.

## Remix it

Get your own copy running on Spacefast in one click, with its own database and inboxes:
[Remix Prompter](https://my.spacefast.com/new?git=https%3A%2F%2Fgit.spacefast.com%2Fjamie-team-3%2Fprompter)

## Ideas

See [IDEAS.md](IDEAS.md) for what might come next.

## Licence

MIT. See [LICENSE](LICENSE).
