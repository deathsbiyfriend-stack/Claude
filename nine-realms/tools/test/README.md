# Offline tests

These drive the built userscript against a minimal YouTube-shaped page served
through Playwright routing, with no requests to the real YouTube. That avoids its
bot checks and keeps the run repeatable.

```sh
# one-time: a 30-second test clip for the fake player
ffmpeg -f lavfi -i "testsrc2=size=640x360:rate=24:duration=30" -f lavfi -i "sine=frequency=330:duration=30" \
       -c:v libvpx -b:v 300k -c:a libvorbis -shortest tools/test/clip.webm
python3 tools/build.py
node tools/test/mock.js     # boot, storm, filters, eggs, realms, watch tools, SPA, recovery
node tools/test/eggs.js     # Throg, goats, Loki, Blake, export, Odinsleep
```

The mock DOM has no YouTube layout, so its screenshots look plain. They exist to
check behaviour, not appearance. For appearance, see `docs/screens/`, which was
captured on live YouTube.
