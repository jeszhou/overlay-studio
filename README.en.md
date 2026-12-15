# Overlay Studio

**Free edition · Source available** · [v1.5.0](https://github.com/jeszhou/overlay-studio/releases/tag/v1.5.0) · December 15, 2026

[简体中文](README.md) · [Project homepage](https://jeszhou.github.io/overlay-studio/en.html) · [Releases and downloads](https://github.com/jeszhou/overlay-studio/releases)

[![Overlay Studio Free · motion graphics workstation](docs/share.png)](https://jeszhou.github.io/overlay-studio/en.html)

Turn timestamped subtitles into editable motion graphics. Adjust any of the 25 built-in cards in the local editor, then export a transparent MOV or WebM to layer over your footage in a video editor.

**v1.5.0** adds favorites, a search box for card settings, and the option to export just the selected timeline card. See the [update guide (Chinese)](更新指南.md) for existing projects. [Earlier releases](https://github.com/jeszhou/overlay-studio/releases) remain available.

## Quick start

### Ask AI to install it

Open the full repository folder in an AI tool that can read files and run terminal commands. If you have yet to download the project, open the folder where you want to put it, then share this prompt.

```text
Install and launch Overlay Studio Free v1.5.0 on this computer. Use the source in the current folder if it matches this version.
Otherwise, download OverlayStudioFree-v1.5.0-source.zip from https://github.com/jeszhou/overlay-studio/releases/tag/v1.5.0 and extract it into a new folder. Keep older versions and personal files intact.
Check Node.js (22.12 or later), npm, FFmpeg, and ffprobe. Use official installation methods for missing tools.
In motion-playground, run npm ci using package-lock.json, then run npm run dev.
Verify that http://localhost:5177 opens and keep the server running. Tell me the install path, how to restart it, and how to open the demo and export a transparent MOV.
```

### Install manually

1. [Download the v1.5.0 source ZIP](https://github.com/jeszhou/overlay-studio/releases/download/v1.5.0/OverlayStudioFree-v1.5.0-source.zip) and extract it, or run `git clone https://github.com/jeszhou/overlay-studio.git` to follow the main branch.
2. Install [Node.js](https://nodejs.org/) 22.12 or later, plus FFmpeg and ffprobe. On Windows, run `winget install --id Gyan.FFmpeg -e` in PowerShell. On macOS with Homebrew, run `brew install ffmpeg`. Reopen the terminal afterward.
3. Open the source folder’s `motion-playground` directory. On Windows, double-click `start-overlay-studio.bat`, or run `npm.cmd ci` and `npm.cmd run dev` in PowerShell. On macOS, run `npm ci` and `npm run dev` in Terminal.
4. Keep the terminal running and open [localhost:5177](http://localhost:5177/). Choose **导入 → 载入示例编排** (Import → Load demo) in the top bar and press Space to preview. Open **导出** (Export), check the output folder, then select **导出透明 MOV** (Export transparent MOV). Export requires FFmpeg. The first installation also downloads Chromium for rendering.

## Create overlays from your own subtitles

1. Export an `.srt` file with timestamps from your video editor.
2. Open the full Overlay Studio repository in your AI tool. Share your SRT and ask it to generate an overlay JSON with the bundled `overlay-fx-generator` Skill.
3. In the editor, use **导入** (Import) to open the JSON, then import your video. Adjust the cards and choose **导出 → 保存工程** (Export → Save project). The same menu lets you export the selected card or the full timeline. For a WebM copy, expand **高级导出选项** (Advanced export options) and check **附加 WebM** (Include WebM).

The repository includes project-level Skill entry points for Codex, Claude Code, CodeBuddy, and WorkBuddy. [Editor guide (Chinese)](操作指南.md)

## Releases and maintenance

- [Changelog (Chinese)](CHANGELOG.md) · [Release notes](https://jeszhou.github.io/overlay-studio/releases.en.html)
- The [v1.5.0 release](https://github.com/jeszhou/overlay-studio/releases/tag/v1.5.0) includes `OverlayStudioFree-v1.5.0-source.zip` for local editing and export, `OverlayStudioFree-v1.5.0-dist.zip` for static previews, and `SHA256SUMS` for checking the downloads.
- [Compare editions](https://jeszhou.github.io/overlay-studio/versions.en.html) · [Get Pro](https://www.overlaystudio.cn/purchase/#checkout)
- To package a candidate, run `python3 scripts/package-release.py --ref HEAD --output ../overlay-free-release` from the repository root. After editing build inputs, stage the intended source changes and run `npm run build:manifest` from `motion-playground`. Review and commit the manifest with the source changes.

## License and credits

Free to use. Resale is prohibited. You can use the videos you make commercially. See [LICENSE-EN](LICENSE-EN) for the full terms and the [sound effect credits](motion-playground/public/sfx-default/来源与授权.txt) for individual sound licenses.

Created by 一页枝鸥. The original idea was inspired by public work shared by 茂茂AI.
