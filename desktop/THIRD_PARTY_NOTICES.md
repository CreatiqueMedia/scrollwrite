# Third-party notices: ScrollWrite Studio desktop app

ScrollWrite Studio is © 2026 CreatiqueMedia LLC. The desktop app includes the third-party software below. Each part keeps its own license.

## FFmpeg and FFprobe (GPL)

The desktop app ships unmodified, separately executable builds of **FFmpeg** and **FFprobe**. ScrollWrite runs them as separate programs to join clips and read media; it does not link to them.

These builds are configured with `--enable-gpl --enable-version3`, so they are licensed under the **GNU General Public License, version 3 or later**. The license text ships next to the FFmpeg binary (`ffmpeg.LICENSE` / `ffmpeg.exe.LICENSE` inside the app's `app.asar.unpacked/node_modules/ffmpeg-static/`) and is published at https://www.gnu.org/licenses/gpl-3.0.html.

You may copy, modify and redistribute FFmpeg under the GPL. **Source code:** the FFmpeg source for every release is at https://ffmpeg.org/download.html and https://git.ffmpeg.org/ffmpeg.git (mirror: https://github.com/FFmpeg/FFmpeg). The Windows FFmpeg 6.1.1 build is FFmpeg commit https://github.com/FFmpeg/FFmpeg/commit/e38092ef93. The builds come from:

| Binary | Package | Built by |
|---|---|---|
| FFmpeg 6.1.1, Windows x64 | [`ffmpeg-static`](https://github.com/eugeneware/ffmpeg-static) 5.x, release [b6.1.1](https://github.com/eugeneware/ffmpeg-static/releases/tag/b6.1.1) | Gyan Doshi, https://www.gyan.dev/ffmpeg/builds/ |
| FFmpeg 6.1.1, macOS x64 | same | Helmut K. C. Tessarek, https://evermeet.cx/ffmpeg/ |
| FFmpeg 6.1.1, macOS arm64 | same | https://osxexperts.net/ |
| FFprobe 4.x, Windows and macOS | [`ffprobe-static`](https://github.com/joshwnj/ffprobe-static) 3.1.0 | Windows: the former Zeranoe builds; macOS: https://evermeet.cx/ffmpeg/ |

On request, CreatiqueMedia LLC will provide the corresponding source code for the FFmpeg and FFprobe builds in this app for at least three years from the date you received it. Write to the address on https://theawakenedhybrid.com.

FFmpeg is a trademark of Fabrice Bellard, originator of the FFmpeg project.

## Electron and Chromium

Electron (MIT License, https://github.com/electron/electron) includes Chromium and Node.js. Their licenses ship with the app as `LICENSE.electron.txt` and `LICENSES.chromium.html` in the install folder.

## JavaScript packages

The Studio's server and page are built with Next.js and React (MIT) and use pdf.js (Apache-2.0), tesseract.js (Apache-2.0), kokoro-js (Apache-2.0), mp4-muxer (MIT), Mediabunny (MPL-2.0, unmodified; source at https://github.com/Vanilagy/mediabunny), marked (MIT), DOMPurify (MPL-2.0 or Apache-2.0), JSZip (MIT or GPL-3.0) and Serwist (MIT). The desktop app also uses electron-updater (MIT), ffmpeg-static (GPL-3.0-or-later) and ffprobe-static (MIT). Each package's license is in its folder inside the app.
