"""Run with Python and Pillow to regenerate the two tightly cropped Studio loops."""
from pathlib import Path
from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parent
MODELS = ("gem", "human", "npu", "buddha")
FRONT_POSE = {"gem": 1, "human": 3, "npu": 49, "buddha": 3}
FPS, COUNT, OVERLAP = 30, 50, 20
STRIDE = COUNT - OVERLAP
CYCLE = STRIDE * len(MODELS)


def model_box(model):
    # Include all poses, even those skipped by eased 30 fps sampling.
    boxes = []
    for pose in range(COUNT):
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
        pose = (int(COUNT * phase * phase * (3 - 2 * phase)) + COUNT // 2 + FRONT_POSE[model]) % COUNT
        rise = 1 - abs(2 * phase - 1)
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
    # One alpha envelope for the whole cycle preserves rotation and scale.
    mask = Image.new("L", (size, size))
    for frame in frames:
        mask = ImageChops.lighter(mask, frame.getchannel("A"))
    box = mask.getbbox()
    cropped = [frame.crop(box) for frame in frames]
    times = [round(t * 1000 / FPS) for t in range(CYCLE + 1)]
    path = ROOT / name
    cropped[0].save(path, save_all=True, append_images=cropped[1:], loop=0,
                    duration=[b - a for a, b in zip(times, times[1:])],
                    quality=55, method=5)
    with Image.open(path) as result:
        assert result.n_frames == CYCLE and result.info["loop"] == 0
        elapsed = 0
        for i, original in enumerate(frames):
            result.seek(i)
            alpha = Image.new("L", mask.size)
            alpha.paste(result.getchannel("A"), box[:2])
            assert alpha.tobytes() == original.getchannel("A").tobytes()
            elapsed += result.info["duration"]
        assert elapsed == times[-1]
        print(name, box, result.size, path.stat().st_size, elapsed)


if __name__ == "__main__":
    boxes = {model: model_box(model) for model in MODELS}
    encode(160, "boot-small.webp", boxes)
    encode(240, "boot.webp", boxes)
