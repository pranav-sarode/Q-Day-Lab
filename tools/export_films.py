"""
Render each chapter's film to an MP4, with its voiceover when there is one.

Opens the built site in export mode (?film=export), steps the film's clock one frame at a time, saves a JPEG of
the 1280 x 720 stage for every frame, then encodes the frames with ffmpeg (H.264, yuv420p, faststart).

Usage:
    pnpm --filter '@qday/web' exec vite build
    pnpm --filter '@qday/web' exec vite preview --port 4173      (in another terminal)
    python tools/export_films.py http://localhost:4173 apps/web/public/films

Needs: pip install playwright && playwright install chromium, and ffmpeg on the PATH.
"""
import asyncio
import os
import shutil
import subprocess
import sys
import tempfile

from playwright.async_api import async_playwright

CHAPTERS = [
    ('threat', '/'),
    ('shor', '/shor'),
    ('grover', '/grover'),
    ('lattice', '/lattice'),
    ('attack', '/attack'),
    ('kyber', '/kyber'),
    ('proof', '/proof'),
]
FPS = 24


async def render(page, base, chapter, path, out_dir):
    await page.goto(f'{base}{path}?film=export')
    await page.wait_for_function("document.documentElement.dataset.filmReady === 'true'", timeout=60000)
    await page.evaluate('document.fonts.ready')
    await page.wait_for_timeout(400)
    total = await page.evaluate('window.__film.total')
    frames = int(total * FPS)
    stage = page.locator('#film-stage')
    tmp = tempfile.mkdtemp(prefix=f'film-{chapter}-')
    try:
        for i in range(frames + 1):
            await page.evaluate(f'window.__film.seek({i / FPS})')
            await stage.screenshot(path=os.path.join(tmp, f'f{i:05d}.jpg'), type='jpeg', quality=88)
        out = os.path.join(out_dir, f'{chapter}.mp4')
        # The voiceover, if tools/make_voice.py has made one, goes in as the sound track.
        # Its subtitles go in as a track that players such as VLC, QuickTime and Windows' Media Player can switch on.
        voice = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'apps', 'web', 'public', 'films', 'voice', chapter)
        inputs, maps, codecs = [], ['-map', '0:v'], []
        if os.path.exists(voice + '.mp3'):
            inputs += ['-i', voice + '.mp3']
            maps += ['-map', '1:a']
            codecs += ['-c:a', 'aac', '-b:a', '96k']
            if os.path.exists(voice + '.vtt'):
                inputs += ['-i', voice + '.vtt']
                maps += ['-map', '2:s']
                codecs += ['-c:s', 'mov_text', '-metadata:s:s:0', 'language=eng']
        subprocess.run(
            ['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS), '-i', os.path.join(tmp, 'f%05d.jpg'), *inputs, *maps,
             '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', *codecs,
             '-t', f'{total:.3f}', '-movflags', '+faststart', out],
            check=True,
        )
        print(f'{chapter}: {frames + 1} frames, {total:.1f} s -> {out} ({os.path.getsize(out) / 1e6:.1f} MB)', flush=True)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


async def main(base, out_dir, only):
    os.makedirs(out_dir, exist_ok=True)
    async with async_playwright() as p:
        chrome = os.environ.get('CHROME_PATH')
        browser = await p.chromium.launch(executable_path=chrome, args=['--no-sandbox'] if chrome else [])
        page = await browser.new_page(viewport={'width': 1280, 'height': 720}, reduced_motion='no-preference')
        for chapter, path in CHAPTERS:
            if only and chapter not in only:
                continue
            await render(page, base, chapter, path, out_dir)
        await browser.close()


if __name__ == '__main__':
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    asyncio.run(main(sys.argv[1].rstrip('/'), sys.argv[2], set(sys.argv[3:])))