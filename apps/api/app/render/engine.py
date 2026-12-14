"""Render a project's scenes to a vertical 1080x1920 H.264 MP4 with FFmpeg.

Pipeline per scene: a generated background still gets slow zoom and pan, the
scene label and timed subtitle images are overlaid, and FFmpeg encodes it. The
scenes are then joined with the transitions chosen in the editor, a generated
music bed and optional narration are mixed in, and the final file is encoded.
Every progress value comes from FFmpeg's own -progress output.
"""
import hashlib
import json
import math
import os
import re
import shutil
import subprocess
import sys
from dataclasses import dataclass, field

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from . import text as T

ENGINE_VERSION = "2"
W, H, FPS = 1080, 1920, 30
BG_SCALE = 1.15
XFADE = 0.4
PAL = {"mystery": ["#06142b", "#1f4e8c", "#7fd1ff"], "facts": ["#160a0a", "#b5001f", "#ffd400"],
       "stories": ["#1e0b2a", "#6a2bb8", "#ffb3d9"], "entertainment": ["#04212a", "#0f7d8c", "#d9ff4d"]}
LOOK = {"cinematic": "eq=contrast=1.06:saturation=1.05", "documentary": "eq=saturation=0.7:contrast=1.05,colorbalance=rs=.08:bs=-.06",
        "anime": "eq=saturation=1.6:contrast=1.1", "minimal": "eq=saturation=0.25:contrast=1.1"}
XFADE_KIND = {"Fade": "fade", "Zoom": "zoomin", "Slide": "slideleft"}
LABELS = {"en": {"Hook": "Hook", "Fact": "Fact", "Ending": "Ending"}, "si": {"Hook": "ආරම්භය", "Fact": "කරුණ", "Ending": "අවසානය"},
          "ta": {"Hook": "தொடக்கம்", "Fact": "உண்மை", "Ending": "முடிவு"}}
MINT, NAVY = (110, 231, 183), (17, 25, 54)


class RenderError(Exception):
    pass


class Cancelled(Exception):
    pass


@dataclass
class Scene:
    name: str
    seconds: float
    narration: str
    visual: str
    trans: str = "Cut"


@dataclass
class Spec:
    scenes: list[Scene]
    lang: str = "en"
    style: str = "mystery"
    visual: str = "cinematic"
    sub_style: str = "pop"
    sub_pos: str = "low"
    music: str = "ambient"
    music_vol: int = 40
    voice: str = "Narrator 01"
    notes: list[str] = field(default_factory=list)

    @property
    def total(self) -> float:
        return sum(s.seconds for s in self.scenes)

    def hash(self) -> str:
        d = {k: v for k, v in self.__dict__.items() if k != "notes"}
        d["scenes"] = [s.__dict__ for s in self.scenes]
        return hashlib.sha256((ENGINE_VERSION + json.dumps(d, sort_keys=True, ensure_ascii=False)).encode()).hexdigest()


def spec_from_project(p: dict) -> Spec:
    raw = p.get("scenes") or []
    if not raw:
        raise RenderError("This project has no scenes to render.")
    if len(raw) > 30:
        raise RenderError("A video can have at most 30 scenes.")
    scenes = []
    for s in raw:
        secs = float(s.get("end", 0)) - float(s.get("start", 0))
        if secs <= 0:
            raise RenderError(f"Scene \"{s.get('name', '?')}\" has no length.")
        scenes.append(Scene(name=str(s.get("name", "Scene"))[:40], seconds=min(secs, 60.0), narration=str(s.get("narration", ""))[:600],
                            visual=str(s.get("visual", ""))[:200], trans=s.get("trans") if s.get("trans") in XFADE_KIND else "Cut"))
    sp = Spec(scenes=scenes, lang=p.get("lang") if p.get("lang") in LABELS else "en", style=p.get("style") if p.get("style") in PAL else "mystery",
              visual=p.get("visual") if p.get("visual") in LOOK else "cinematic", sub_style="clean" if p.get("subStyle") == "clean" else "pop",
              sub_pos="mid" if p.get("subPos") == "mid" else "low", music=p.get("music") if p.get("music") in ("ambient", "suspense", "none") else "ambient",
              music_vol=int(max(0, min(100, p.get("musicVol", 40) if isinstance(p.get("musicVol", 40), (int, float)) else 40))), voice=str(p.get("voice", "Narrator 01")))
    if sp.total > 180:
        raise RenderError("Videos can be at most 3 minutes long.")
    return sp


def label(spec: Spec, name: str) -> str:
    L = LABELS[spec.lang]
    m = re.match(r"^Fact (\d+)$", name)
    return f"{L['Fact']} {m.group(1)}" if m else L.get(name, name)


def chunks(text: str, n=5) -> list[list[str]]:
    w = text.split()
    return [w[i:i + n] for i in range(0, len(w), n)] or [[]]


def rgb(h: str):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def background(spec: Spec, i: int, path: str):
    bw, bh = int(W * BG_SCALE) // 2 * 2, int(H * BG_SCALE) // 2 * 2
    c0, c1, c2 = (np.array(rgb(c), dtype=np.float32) for c in PAL[spec.style])
    yy, xx = np.mgrid[0:bh, 0:bw].astype(np.float32)
    a = math.radians(150 + i * 31)
    t = (xx * math.cos(a) + yy * math.sin(a))
    t = (t - t.min()) / (t.max() - t.min())
    img = c0 * (1 - t[..., None]) + c1 * t[..., None]
    cx, cy = bw * (0.25 + (i * 0.17) % 0.55), bh * 0.3
    g = np.exp(-(((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * (bw * 0.33) ** 2)))[..., None] * 0.55
    img = img * (1 - g) + c2 * g
    im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
    ring = Image.new("L", (bw, bh), 0)
    d = ImageDraw.Draw(ring)
    r = bw * 0.33
    d.ellipse((bw / 2 - r, bh * 0.42 - r, bw / 2 + r, bh * 0.42 + r), outline=70, width=6)
    d.ellipse((bw / 2 - r * 1.25, bh * 0.42 - r * 1.25, bw / 2 + r * 1.25, bh * 0.42 + r * 1.25), outline=30, width=4)
    ring = ring.filter(ImageFilter.GaussianBlur(2))
    im.paste(Image.new("RGB", (bw, bh), (255, 255, 255)), (0, 0), ring)
    im.save(path, compress_level=1)


def label_overlay(spec: Spec, name: str, path: str):
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    txt = label(spec, name)
    T.draw(d, 66, 214, txt, 76, (255, 255, 255, 255), heavy=True, stroke=3, stroke_fill=(0, 0, 0, 110))
    im.save(path, compress_level=1)


def subtitle_overlay(spec: Spec, words: list[str], path: str):
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    if not words:
        im.save(path)
        return
    d = ImageDraw.Draw(im)
    size = 60 if spec.lang in ("si", "ta") else 66
    lines = T.wrap(words, size, 920)
    lh = int(size * 1.45)
    y0 = (H - 330 if spec.sub_pos == "low" else int(H * 0.6)) - lh * (len(lines) - 1)
    key = max(words, key=len)
    space = T.width(" ", size)
    for li, line in enumerate(lines):
        lw = sum(T.width(w, size) for w in line) + space * (len(line) - 1)
        x, y = (W - lw) / 2, y0 + li * lh
        for w in line:
            ww = T.width(w, size)
            if w == key and spec.sub_style == "pop":
                d.rounded_rectangle((x - 12, y - size * 1.02, x + ww + 12, y + size * 0.32), radius=12, fill=MINT + (255,))
                T.draw(d, x, y, w, size, NAVY + (255,))
            else:
                T.draw(d, x, y, w, size, (MINT + (255,)) if (w == key and spec.sub_style == "clean") else (255, 255, 255, 255), stroke=6, stroke_fill=(0, 0, 0, 200))
            x += ww + space
    im.save(path, compress_level=1)


def ffmpeg_exe() -> str:
    exe = os.environ.get("FFMPEG_BINARY")
    if exe:
        return exe
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        found = shutil.which("ffmpeg")
        if found:
            return found
    raise RenderError("FFmpeg is not available. Install the imageio-ffmpeg package (pip install -r requirements.txt).")


def run_ffmpeg(args: list[str], duration: float, on_progress, cwd: str):
    """Run FFmpeg, reporting 0..1 from its -progress stream. on_progress returns False to cancel."""
    cmd = [ffmpeg_exe(), "-hide_banner", "-loglevel", "error", "-y", "-progress", "pipe:1", "-nostats"] + args
    p = subprocess.Popen(cmd, cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
                         creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    try:
        for line in p.stdout:
            if line.startswith("out_time_us=") or line.startswith("out_time_ms="):
                v = line.split("=", 1)[1].strip()
                if v.isdigit() and duration > 0:
                    if on_progress(min(1.0, int(v) / 1e6 / duration)) is False:
                        p.kill()
                        raise Cancelled()
        p.wait()
    finally:
        if p.poll() is None:
            p.kill()
    if p.returncode != 0:
        err = (p.stderr.read() or "").strip().splitlines()[-3:]
        raise RenderError("FFmpeg failed: " + " | ".join(err)[:400])


def narrate(spec: Spec, work: str) -> list[str | None]:
    """Optional narration with the computer's own voices (Windows). Returns one WAV path or None per scene."""
    if sys.platform != "win32":
        spec.notes.append("No narration: system voices are used on Windows only. Subtitles carry the words.")
        return [None] * len(spec.scenes)
    want = {"en": ("en", "english"), "si": ("si", "sinhala"), "ta": ("ta", "tamil")}[spec.lang]
    script = r'''
import json,sys,pyttsx3
job=json.load(open(sys.argv[1],encoding="utf-8"))
e=pyttsx3.init()
match=None
for v in e.getProperty("voices"):
    blob=(str(v.name)+" "+str(getattr(v,"languages",""))+" "+str(v.id)).lower()
    if any(w in blob for w in job["want"]): match=v;break
if not match: print("NOVOICE");sys.exit(0)
e.setProperty("voice",match.id)
for i,t in enumerate(job["texts"]):
    if t.strip(): e.save_to_file(t,job["out"][i])
e.runAndWait();print("OK "+match.name)
'''
    texts = [s.narration for s in spec.scenes]
    outs = [os.path.join(work, f"voice_{i}.wav") for i in range(len(texts))]
    jp = os.path.join(work, "tts.json")
    with open(jp, "w", encoding="utf-8") as f:
        json.dump({"want": list(want), "texts": texts, "out": outs}, f, ensure_ascii=False)
    try:
        r = subprocess.run([sys.executable, "-c", script, jp], capture_output=True, text=True, timeout=180,
                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except Exception:
        spec.notes.append("No narration: the system voice engine could not start.")
        return [None] * len(texts)
    if "NOVOICE" in r.stdout:
        spec.notes.append(f"No narration: this computer has no {want[1].title()} voice installed. Subtitles carry the words.")
        return [None] * len(texts)
    if not r.stdout.startswith("OK"):
        spec.notes.append("No narration: the system voice engine failed.")
        return [None] * len(texts)
    spec.notes.append(f"Narrated with the system voice {r.stdout[3:].strip()}.")
    return [o if os.path.exists(o) and os.path.getsize(o) > 1000 else None for o in outs]


def music_filter(spec: Spec, total: float) -> str:
    vol = 0.14 * spec.music_vol / 100
    if spec.music == "none" or vol <= 0:
        return f"anullsrc=r=44100:cl=stereo,atrim=0:{total:.3f}"
    notes = (110, 164.81, 220, 277.18) if spec.music == "ambient" else (73.42, 110, 146.83, 155.56)
    trem = "" if spec.music == "ambient" else ",tremolo=f=4:d=0.35"
    srcs = "".join(f"sine=f={n}:r=44100:d={total:.3f}[s{i}];" for i, n in enumerate(notes))
    mix = "".join(f"[s{i}]" for i in range(len(notes)))
    return (f"{srcs}{mix}amix=inputs={len(notes)}:normalize=1,lowpass=f=900{trem},volume={vol:.3f},"
            f"afade=t=in:d=1.5,afade=t=out:st={max(0, total - 2):.3f}:d=2,aformat=channel_layouts=stereo")


def render(spec: Spec, work: str, out_path: str, report) -> dict:
    """report(fraction, stage) -> False to cancel."""
    os.makedirs(work, exist_ok=True)
    from PIL import features
    if spec.lang in ("si", "ta") and not features.check_feature("raqm"):
        spec.notes.append("Warning: this Pillow build has no complex text layout (raqm), so Sinhala or Tamil letters may be joined incorrectly.")
    n = len(spec.scenes)
    total = spec.total
    if report(0.01, "Preparing narration") is False:
        raise Cancelled()
    voices = narrate(spec, work)
    weights = [s.seconds / total * 0.8 for s in spec.scenes]
    done = 0.04
    files, lens = [], []
    for i, s in enumerate(spec.scenes):
        ext = XFADE if (i + 1 < n and spec.scenes[i + 1].trans in XFADE_KIND) else 0.0
        dur = s.seconds + ext
        stage = f"Rendering scene {i + 1} of {n}: {label(spec, s.name)}"
        if report(done, stage) is False:
            raise Cancelled()
        bg, lab = os.path.join(work, f"bg_{i}.png"), os.path.join(work, f"label_{i}.png")
        background(spec, i, bg)
        label_overlay(spec, s.name, lab)
        cs = chunks(s.narration)
        step = s.seconds / len(cs)
        subs = []
        for j, c in enumerate(cs):
            sp = os.path.join(work, f"sub_{i}_{j}.png")
            subtitle_overlay(spec, c, sp)
            subs.append((sp, j * step, s.seconds if j == len(cs) - 1 else (j + 1) * step))
        dirn = 1 if i % 2 == 0 else -1
        args = ["-loop", "1", "-framerate", str(FPS), "-t", f"{dur:.3f}", "-i", bg, "-loop", "1", "-framerate", str(FPS), "-t", f"{dur:.3f}", "-i", lab]
        for sp, _, _ in subs:
            args += ["-loop", "1", "-framerate", str(FPS), "-t", f"{dur:.3f}", "-i", sp]
        bw = int(W * BG_SCALE) // 2 * 2
        g = (f"[0:v]scale=w='trunc({bw}*(1+0.07*t/{dur:.3f})/2)*2':h=-2:eval=frame,"
             f"crop={W}:{H}:x='(iw-{W})/2+{dirn}*36*t/{dur:.3f}':y='(ih-{H})/2',{LOOK[spec.visual]},format=rgba[b];[b][1:v]overlay=0:0[v0]")
        for j, (_, a, b) in enumerate(subs):
            g += f";[v{j}][{j + 2}:v]overlay=0:0:enable='between(t,{a:.3f},{b - 0.001:.3f})'[v{j + 1}]"
        g += f";[v{len(subs)}]format=yuv420p[out]"
        out = os.path.join(work, f"scene_{i}.mp4")
        base = done
        run_ffmpeg(args + ["-filter_complex", g, "-map", "[out]", "-r", str(FPS), "-t", f"{dur:.3f}", "-c:v", "libx264",
                           "-preset", "veryfast", "-crf", "20", "-an", out], dur,
                   lambda f, base=base, w=weights[i]: report(base + f * w, stage), work)
        done += weights[i]
        files.append(out)
        lens.append(dur)
    if report(done, "Joining scenes and mixing audio") is False:
        raise Cancelled()
    args = []
    for fpath in files:
        args += ["-i", fpath]
    # Normalise every clip first: xfade and concat need identical time base, frame rate, pixel
    # format and sample aspect ratio on both inputs, and a concat output feeding an xfade does
    # not keep them (FFmpeg then fails with "Error reinitializing filters").
    norm = "fps={fps},settb=1/{fps},setsar=1,format=yuv420p,setpts=PTS-STARTPTS".format(fps=FPS)
    g = "".join(f"[{i}:v]{norm}[n{i}];" for i in range(n))
    vid, L = "[n0]", lens[0]
    for i in range(1, n):
        kind = XFADE_KIND.get(spec.scenes[i].trans)
        if kind:
            g += f"{vid}[n{i}]xfade=transition={kind}:duration={XFADE}:offset={L - XFADE:.3f},{norm}[x{i}];"
            L = L + lens[i] - XFADE
        else:
            g += f"{vid}[n{i}]concat=n=2:v=1:a=0,{norm}[x{i}];"
            L = L + lens[i]
        vid = f"[x{i}]"
    g += f"{music_filter(spec, total)}[music]"
    voice_in = []
    for i, v in enumerate(voices):
        if v:
            idx = n + len(voice_in)
            args += ["-i", v]
            start = sum(x.seconds for x in spec.scenes[:i])
            seg = spec.scenes[i].seconds
            g += f";[{idx}:a]atrim=0:{seg:.3f},adelay={int(start * 1000)}|{int(start * 1000)},aformat=channel_layouts=stereo[a{i}]"
            voice_in.append(f"[a{i}]")
    if voice_in:
        g += f";[music]{''.join(voice_in)}amix=inputs={1 + len(voice_in)}:normalize=0:duration=first[aout]"
    else:
        g += ";[music]anull[aout]"
    run_ffmpeg(args + ["-filter_complex", g, "-map", vid, "-map", "[aout]", "-t", f"{total:.3f}", "-c:v", "libx264", "-preset", "veryfast",
                       "-crf", "21", "-pix_fmt", "yuv420p", "-r", str(FPS), "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out_path],
               total, lambda f: report(done + f * (0.99 - done), "Joining scenes and mixing audio"), work)
    if not os.path.exists(out_path) or os.path.getsize(out_path) < 1000:
        raise RenderError("FFmpeg finished but produced no video file.")
    if spec.music != "none":
        spec.notes.append("Music is a generated ambient tone, not a licensed track.")
    return {"duration": total, "size": os.path.getsize(out_path), "narration": "system" if any(voices) else "none", "notes": spec.notes}
