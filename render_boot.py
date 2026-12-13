"""Run with Python and Pillow to regenerate the 128 px reduced-geometry loop."""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent
MODELS = ("gem", "human", "npu", "buddha")
FRONT_POSE = {"gem": 4, "human": 4, "npu": 49, "buddha": 4}
POSES = 50
FPS, COUNT, OVERLAP = 30, 100, 40
STRIDE = COUNT - OVERLAP
CYCLE = STRIDE * len(MODELS)


def model_box(model):
    # Include all poses, even those skipped by eased 30 fps sampling.
    boxes = []
    for pose in range(POSES):
        with Image.open(ROOT / "frames" / model / f"{pose:02}.png") as src:
            boxes.append(src.getchannel("A").getbbox())
    left, top, right, bottom = zip(*boxes)
    box = min(left), min(top), max(right), max(bottom)
    print(model, box, box[2] - box[0], box[3] - box[1])
    return box


def render(tick, size, boxes):
    layers = []
    for index, model in enumerate(MODELS):
        age = (tick - STRIDE * index) % CYCLE
        if age >= COUNT:
            continue
        phase = age / COUNT
        # Align each model’s chosen pose with peak scale.
        u = abs(2 * phase - 1)
        turn = 0.08 * u + 0.92 * u**3 * (10 - 15*u + 6*u*u)
        delta = round(POSES * turn / 2)
        pose = (FRONT_POSE[model] + (-delta if phase < 0.5 else delta)) % POSES
        rise = 1 - u
        scale = 0.5 + 0.5 * rise * rise * (3 - 2 * rise)
        with Image.open(ROOT / "frames" / model / f"{pose:02}.png") as src:
            crop = src.crop(boxes[model]).convert("RGBa")
            # Fit the longer side, keeping the center fixed throughout the spin.
            w, h = crop.size
            side = max(w, h) / scale
            x, y = (w - side) / 2, (h - side) / 2
            bounds = (x, y, x + side, y + side)
            layer = crop.transform(
                (size, size), Image.Transform.EXTENT, bounds, Image.Resampling.BILINEAR
            )
        layers.append((layer, min(1, age / OVERLAP, (COUNT - age) / OVERLAP)))
    frame = layers[0][0]
    if len(layers) == 2:
        frame = Image.blend(frame, *layers[1])
    return frame.convert("RGBA")


def encode(size, name, boxes):
    # Cut the loop at the front-facing gem, preserving the crossfades.
    frames = [render((t + COUNT // 2) % CYCLE, size, boxes) for t in range(CYCLE)]
    for frame in frames:
        frame.putalpha(frame.getchannel("A").point([round(x / 17) * 17 for x in range(256)]))
    times = [round(t * 1000 / FPS) for t in range(CYCLE + 1)]
    path = ROOT / name
    frames[0].save(path, save_all=True, append_images=frames[1:], loop=0,
                   duration=[b - a for a, b in zip(times, times[1:])],
                   quality=65, method=4)
    with Image.open(path) as result:
        assert result.size == (size, size) and result.info["loop"] == 0
        elapsed = 0
        for i in range(result.n_frames):
            result.seek(i)
            result.load()
            elapsed += result.info["duration"]
        assert elapsed == 8000
        print(name, result.n_frames, path.stat().st_size, elapsed)


if __name__ == "__main__":
    boxes = {model: model_box(model) for model in MODELS}
    encode(128, "boot-small.webp", boxes)
    for stem in ("boot", "boot-small"):
        with Image.open(ROOT / (stem + ".webp")) as loop:
            loop.save(ROOT / (stem + "-gem.png"))
