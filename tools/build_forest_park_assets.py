"""Build StrataFlow site assets for Forest Park from public data.

Inputs (scratchpad/data): Terrarium DEM tiles (AWS Open Data / Mapzen), OSM extracts (ODbL).
Outputs (site/assets): terrain.webp, hazard.webp, fp-data.js
"""
import json, math, sys, os, base64, time
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1]
N_FIRES = int(sys.argv[2]) if len(sys.argv) > 2 else 1600
os.makedirs(OUT, exist_ok=True)

W, E, S, N = -122.95, -122.70, 45.515, 45.635
Z = 13
BW = 2000
CELL = 5  # basemap px per sim cell

def mx(lon): return (lon + 180) / 360 * 2 ** Z * 256
def my(lat):
    r = math.radians(lat)
    return (1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * 2 ** Z * 256

X0, X1, Y0, Y1 = mx(W), mx(E), my(N), my(S)
native_w, native_h = X1 - X0, Y1 - Y0
BH = int(round(BW * native_h / native_w / CELL)) * CELL
BW = BW // CELL * CELL
GW, GH = BW // CELL, BH // CELL
m_per_native = 156543.03392 * math.cos(math.radians((N + S) / 2)) / 2 ** Z
m_per_px = m_per_native * native_w / BW
m_per_cell = m_per_px * CELL
print(f"basemap {BW}x{BH}, grid {GW}x{GH}, {m_per_px:.2f} m/px, {m_per_cell:.1f} m/cell")

def to_px(lon, lat):
    return ((mx(lon) - X0) / native_w * BW, (my(lat) - Y0) / native_h * BH)

# ---------------- DEM ----------------
tx0, ty0 = int(X0 // 256), int(Y0 // 256)
tx1, ty1 = int(X1 // 256), int(Y1 // 256)
mos = np.zeros(((ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256), np.float32)
for tx in range(tx0, tx1 + 1):
    for ty in range(ty0, ty1 + 1):
        a = np.asarray(Image.open(f"{HERE}/data/tiles/{Z}_{tx}_{ty}.png").convert("RGB")).astype(np.float32)
        mos[(ty - ty0) * 256:(ty - ty0 + 1) * 256, (tx - tx0) * 256:(tx - tx0 + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
cx0, cy0 = X0 - tx0 * 256, Y0 - ty0 * 256
crop = Image.fromarray(mos).transform((BW, BH), Image.EXTENT, (cx0, cy0, cx0 + native_w, cy0 + native_h), Image.BILINEAR)
elev = np.asarray(crop).astype(np.float32)
def smooth(a, n=2):
    for _ in range(n):
        p = np.pad(a, 1, mode="edge")
        a = (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:] + 2 * p[1:-1, 1:-1]) / 6
    return a.astype(np.float32)
elev = smooth(elev.copy(), 3)
print("elev range", elev.min(), elev.max())

# ---------------- OSM ----------------
els = json.load(open(f"{HERE}/data/osm.json"))["elements"] + json.load(open(f"{HERE}/data/osm2.json"))["elements"]

def join_rings(ways):
    ways = [list(w) for w in ways if len(w) > 1]
    out = []
    key = lambda p: (round(p[0], 7), round(p[1], 7))
    while ways:
        cur = ways.pop(0)
        changed = True
        while changed and key(cur[0]) != key(cur[-1]):
            changed = False
            for i, w in enumerate(ways):
                if key(w[0]) == key(cur[-1]): cur += w[1:]
                elif key(w[-1]) == key(cur[-1]): cur += w[::-1][1:]
                elif key(w[-1]) == key(cur[0]): cur = w[:-1] + cur
                elif key(w[0]) == key(cur[0]): cur = w[::-1][:-1] + cur
                else: continue
                ways.pop(i); changed = True; break
        out.append(cur)
    return out

def polys(e, role="outer"):
    if e["type"] == "way":
        g = e.get("geometry")
        return [[(p["lon"], p["lat"]) for p in g]] if g else []
    ws = [[(p["lon"], p["lat"]) for p in m["geometry"]] for m in e.get("members", [])
          if m["type"] == "way" and m.get("geometry") and m.get("role", "") in (role, "" if role == "outer" else role)]
    return join_rings(ws)

def lines(e):
    if e["type"] == "way" and e.get("geometry"):
        return [[(p["lon"], p["lat"]) for p in e["geometry"]]]
    return [[(p["lon"], p["lat"]) for p in m["geometry"]] for m in e.get("members", []) if m["type"] == "way" and m.get("geometry")]

GRASS = {"grass", "meadow", "farmland", "grassland", "orchard", "cemetery", "farmyard", "greenfield"}
URBAN = {"industrial", "commercial", "retail", "railway", "quarry"}
groups = {k: [] for k in ["park", "grass", "res", "urban", "scrub", "forest", "wetland", "water"]}
roads, trail, park_outline = [], [], []
for e in els:
    t = e.get("tags", {})
    lu, nat, hw = t.get("landuse"), t.get("natural"), t.get("highway")
    if e["type"] == "relation" and e["id"] == 1760140:
        groups["park"].append(e); park_outline += polys(e)
    elif nat == "water" or t.get("waterway") == "riverbank": groups["water"].append(e)
    elif nat == "wetland": groups["wetland"].append(e)
    elif nat == "wood" or lu == "forest": groups["forest"].append(e)
    elif nat == "scrub": groups["scrub"].append(e)
    elif lu in URBAN: groups["urban"].append(e)
    elif lu == "residential": groups["res"].append(e)
    elif lu in GRASS or nat == "grassland": groups["grass"].append(e)
    elif hw:
        rank = 3 if hw.startswith(("motorway", "trunk")) else 2 if hw.startswith(("primary", "secondary")) else 1
        roads += [(rank, l) for l in lines(e)]
    elif t.get("route") == "hiking": trail += lines(e)

# class raster: 0 water,1 forest,2 grass,3 scrub,4 residential,5 urban,6 wetland,7 other
cls_img = Image.new("L", (BW, BH), 7)
d = ImageDraw.Draw(cls_img)
for name, c in [("park", 1), ("grass", 2), ("res", 4), ("urban", 5), ("scrub", 3), ("forest", 1), ("wetland", 6), ("water", 0)]:
    for e in groups[name]:
        for ring in polys(e):
            if len(ring) > 2: d.polygon([to_px(*p) for p in ring], fill=c)
        if name == "water":  # islands
            for ring in polys(e, "inner"):
                if len(ring) > 2: d.polygon([to_px(*p) for p in ring], fill=7)
cls = np.asarray(cls_img).copy()

park_img = Image.new("L", (BW, BH), 0)
dp = ImageDraw.Draw(park_img)
for ring in park_outline:
    if len(ring) > 2: dp.polygon([to_px(*p) for p in ring], fill=1)
park = np.asarray(park_img) > 0
print(f"Forest Park area from OSM: {park.sum() * m_per_px**2 / 4046.86:,.0f} acres")

# ---------------- hillshade ----------------
gy, gx = np.gradient(elev, m_per_px)
zf = 2.2
slope = np.arctan(zf * np.hypot(gx, gy))
aspect = np.arctan2(-gx, gy)
az, alt = math.radians(315), math.radians(42)
hs = np.sin(alt) * np.cos(slope) + np.cos(alt) * np.sin(slope) * np.cos(az - math.pi / 2 - aspect)
hs = np.clip(hs, 0, 1)

PAL = np.array([(14, 26, 36), (36, 66, 44), (70, 70, 46), (52, 66, 42), (48, 46, 44), (42, 42, 46), (30, 52, 48), (44, 48, 42)], np.float32)
def shaded(pal, gray=False, lo=0.32, k=1.0):
    base = pal[cls]
    if gray:
        g = base.mean(-1, keepdims=True); base = base * 0.25 + g * 0.75
    s = (lo + k * hs)[..., None]
    rgb = base * s
    water = (cls == 0)[..., None]
    rgb = np.where(water, pal[0], rgb)
    return rgb

def contours(rgb, alpha_min=0.10, alpha_maj=0.24, color=(225, 218, 200)):
    band = np.floor(elev / 20).astype(np.int32)
    edge = np.zeros_like(band, bool)
    edge[:, 1:] |= band[:, 1:] != band[:, :-1]
    edge[1:, :] |= band[1:, :] != band[:-1, :]
    maj = np.zeros_like(edge)
    b5 = np.floor(elev / 100).astype(np.int32)
    maj[:, 1:] |= b5[:, 1:] != b5[:, :-1]
    maj[1:, :] |= b5[1:, :] != b5[:-1, :]
    a = np.where(maj, alpha_maj, np.where(edge, alpha_min, 0))[..., None] * (cls != 0)[..., None]
    return rgb * (1 - a) + np.array(color) * a

DARK_LINES = dict(road=(190, 180, 160), park=(150, 170, 135, 190), trail=(217, 164, 65, 150))
LIGHT_LINES = dict(road=(110, 100, 88), park=(60, 105, 55, 210), trail=(190, 110, 10, 190))
def overlay_lines(base_rgb, draw_trail=True, road_alpha=1.0, col=DARK_LINES):
    SS = 2
    ov = Image.new("RGBA", (BW * SS, BH * SS), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    def P(p): x, y = to_px(*p); return (x * SS, y * SS)
    for rank, l in sorted(roads, key=lambda r: r[0]):
        w = {1: 1.0, 2: 1.8, 3: 3.0}[rank] * SS
        a = int({1: 40, 2: 80, 3: 120}[rank] * road_alpha)
        od.line([P(p) for p in l], fill=col["road"] + (a,), width=int(w), joint="curve")
    def dashed(pts, col, w, on=7, off=5):
        pts = [P(p) for p in pts]
        acc, draw = 0, True
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            seg = math.hypot(x1 - x0, y1 - y0); t = 0
            while t < seg:
                step = min((on if draw else off) * SS - acc, seg - t)
                if draw:
                    od.line([(x0 + (x1 - x0) * t / seg, y0 + (y1 - y0) * t / seg),
                             (x0 + (x1 - x0) * (t + step) / seg, y0 + (y1 - y0) * (t + step) / seg)], fill=col, width=w)
                t += step; acc += step
                if acc >= (on if draw else off) * SS: acc, draw = 0, not draw
    for ring in park_outline: dashed(ring, col["park"], 2 * SS, 9, 5)
    if draw_trail:
        for l in trail: dashed(l, col["trail"], int(1.3 * SS), 3, 3)
    ov = ov.resize((BW, BH), Image.LANCZOS)
    o = np.asarray(ov).astype(np.float32)
    a = o[..., 3:4] / 255
    return base_rgb * (1 - a) + o[..., :3] * a

terrain = overlay_lines(contours(shaded(PAL)))
Image.fromarray(np.clip(terrain, 0, 255).astype(np.uint8)).save(f"{OUT}/terrain.webp", quality=82, method=6)
print("terrain.webp written")
PAL_L = np.array([(168, 198, 222), (146, 182, 136), (226, 220, 180), (188, 204, 156), (230, 226, 218), (216, 214, 214), (176, 206, 196), (220, 220, 204)], np.float32)
terrain_l = overlay_lines(contours(shaded(PAL_L, lo=0.5, k=0.72), 0.16, 0.32, (120, 92, 64)), col=LIGHT_LINES)
Image.fromarray(np.clip(terrain_l, 0, 255).astype(np.uint8)).save(f"{OUT}/terrain-light.webp", quality=82, method=6)
print("terrain-light.webp written")

# ---------------- sim grid ----------------
def block(a, fn):
    return fn(a.reshape(GH, CELL, GW, CELL), axis=(1, 3))
g_elev = block(elev, np.mean).astype(np.float32)
# fuel class = mode of block
cb = cls.reshape(GH, CELL, GW, CELL).transpose(0, 2, 1, 3).reshape(GH, GW, -1)
counts = np.stack([(cb == k).sum(-1) for k in range(8)], -1)
g_cls = counts.argmax(-1).astype(np.uint8)
g_park = block(park.astype(np.float32), np.mean) > 0.5

road_img = Image.new("L", (GW, GH), 0)
rd = ImageDraw.Draw(road_img)
for rank, l in roads:
    if rank >= 1: rd.line([(to_px(*p)[0] / CELL, to_px(*p)[1] / CELL) for p in l], fill=1, width=1)
for l in trail: rd.line([(to_px(*p)[0] / CELL, to_px(*p)[1] / CELL) for p in l], fill=2, width=1)
g_road = np.asarray(road_img)

# fuel params: 0 water,1 forest,2 grass,3 scrub,4 residential,5 urban,6 wetland,7 other
SPREAD = np.array([0, 0.55, 1.0, 0.8, 0.15, 0.03, 0.10, 0.25], np.float32)
DUR = np.array([0, 14, 4, 8, 10, 6, 5, 8], np.int16)
DIRS = [(1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)]
BASE = float(os.environ.get("BASE", "0.08"))

def shift(a, dx, dy):
    """value at (y,x) becomes a[y-dy, x-dx] (i.e. neighbor that spreads INTO this cell)."""
    out = np.zeros_like(a)
    H, Wd = a.shape[-2:]
    ys = slice(max(dy, 0), H + min(dy, 0)); yd = slice(max(-dy, 0), H + min(-dy, 0))
    xs = slice(max(dx, 0), Wd + min(dx, 0)); xd = slice(max(-dx, 0), Wd + min(-dx, 0))
    out[..., ys, xs] = a[..., yd, xd]
    return out

# static per-direction factor: target fuel * slope factor * diagonal
static = []
for dx, dy in DIRS:
    dist = m_per_cell * (math.sqrt(2) if dx and dy else 1)
    src_elev = shift(g_elev, dx, dy)
    tan = (g_elev - src_elev) / dist
    slopeF = np.clip(np.exp(3.5 * tan), 0.3, 4.0)
    static.append((SPREAD[g_cls] * slopeF * (0.75 if dx and dy else 1.0)).astype(np.float32))
static = np.stack(static)  # (8, GH, GW)

def wind_factors(theta, U):
    """theta = direction wind blows TOWARD (radians, screen coords: x right, y down)."""
    wx, wy = math.cos(theta), math.sin(theta)
    out = []
    for dx, dy in DIRS:
        n = math.hypot(dx, dy)
        out.append(math.exp(1.1 * U * (dx * wx + dy * wy) / n))
    return np.array(out, np.float32)

rng = np.random.default_rng(7)
burnable = (g_cls != 0) & (g_cls != 5)
# ignition sampling: roads & trails near/inside park weighted
yy, xx = np.mgrid[0:GH, 0:GW]
pk = np.argwhere(g_park)
pc_y, pc_x = pk.mean(0)
near = np.zeros_like(g_park)
pk_img = Image.fromarray((g_park * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(41))
near = (np.asarray(pk_img) > 0) & burnable
w_ign = near * (1 + 4 * (g_road == 1) + 3 * (g_road == 2))
w_ign = w_ign.ravel().astype(np.float64); w_ign /= w_ign.sum()

def scenario():
    r = rng.random()
    if r < 0.45:   # east wind event (Columbia Gorge outflow): blowing toward W
        frm = rng.uniform(70, 110); U = rng.uniform(1.0, 1.7); moist = rng.uniform(1.0, 1.25)
    elif r < 0.8:  # typical summer NW wind
        frm = rng.uniform(290, 340); U = rng.uniform(0.5, 1.0); moist = rng.uniform(0.8, 1.05)
    else:
        frm = rng.uniform(0, 360); U = rng.uniform(0.1, 0.4); moist = rng.uniform(0.75, 1.0)
    toward_compass = (frm + 180) % 360
    theta = math.radians(toward_compass - 90)  # compass -> screen angle
    return theta, U, moist

MAX_STEPS = 150
B = 32
burn_count = np.zeros((GH, GW), np.float32)
sizes = []
t0 = time.time()
done = 0
if os.environ.get("SKIP_SIM"):
    bp_saved = np.load(f"{HERE}/data/bp.npy")
    burn_count = bp_saved * N_FIRES
    sizes = [0]
    done = N_FIRES
while done < N_FIRES:
    nb = min(B, N_FIRES - done)
    state = np.zeros((nb, GH, GW), np.uint8)  # 0 unburned,1 burning,2 burnt
    state[:, ~burnable] = 3
    timer = np.zeros((nb, GH, GW), np.int16)
    L = np.empty((8, nb, GH, GW), np.float32)
    for b in range(nb):
        th, U, moist = scenario()
        wf = wind_factors(th, U) * BASE * moist
        L[:, b] = np.log1p(-np.clip(static * wf[:, None, None], 0, 0.95))
        idx = rng.choice(GH * GW, p=w_ign)
        y, x = divmod(idx, GW)
        state[b, y, x] = 1; timer[b, y, x] = DUR[g_cls[y, x]]
    for s in range(MAX_STEPS):
        burning = state == 1
        if not burning.any(): break
        acc = np.zeros((nb, GH, GW), np.float32)
        for k, (dx, dy) in enumerate(DIRS):
            acc += shift(burning, dx, dy) * L[k]
        new = (state == 0) & (rng.random((nb, GH, GW), dtype=np.float32) > np.exp(acc))
        timer[burning] -= 1
        state[burning & (timer <= 0)] = 2
        state[new] = 1
        timer[new] = DUR[np.broadcast_to(g_cls, new.shape)[new]]
    bt = (state == 1) | (state == 2)
    burn_count += bt.sum(0)
    sizes += (bt.sum((1, 2)) * m_per_cell**2 / 4046.86).tolist()
    done += nb
    print(f"  fires {done}/{N_FIRES}  ({time.time() - t0:.0f}s)", flush=True)

bp = burn_count / N_FIRES
if not os.environ.get("SKIP_SIM"): np.save(f"{HERE}/data/bp.npy", bp)
vals = bp[burnable & (bp > 0)]
print("acres p10/p50/p90/p99", np.percentile(sizes, [10, 50, 90, 99]).round())
print("burned cells/fire mean", burn_count.sum() / N_FIRES, "mean acres/fire", burn_count.sum() / N_FIRES * m_per_cell**2 / 4046.86)

# ---------------- hazard map image ----------------
# relative classes by quantile of nonzero burnable cells
qs = np.quantile(vals, [0.35, 0.6, 0.8, 0.93])
klass = np.digitize(bp, qs) + 1
klass[bp <= 0] = 0
klass[~burnable] = 0
HZ = np.array([(0, 0, 0, 0), (120, 150, 110, 70), (214, 196, 92, 130), (235, 142, 52, 165), (226, 82, 36, 190), (170, 26, 32, 215)], np.float32)
hz = HZ[klass]
hz_img = Image.fromarray(hz.astype(np.uint8), "RGBA").resize((BW, BH), Image.NEAREST).filter(ImageFilter.GaussianBlur(2.5))
hz_a = np.asarray(hz_img).astype(np.float32)
base_g = contours(shaded(PAL, gray=True) * 0.85, 0.06, 0.14)
a = hz_a[..., 3:4] / 255
hazard = base_g * (1 - a) + hz_a[..., :3] * a
hazard = overlay_lines(hazard, draw_trail=False, road_alpha=0.8)
Image.fromarray(np.clip(hazard, 0, 255).astype(np.uint8)).save(f"{OUT}/hazard.webp", quality=82, method=6)
print("hazard.webp written")
base_gl = contours(shaded(PAL_L, gray=True, lo=0.55, k=0.6), 0.10, 0.2, (110, 90, 70))
HZL = HZ.copy(); HZL[1:, 3] = np.minimum(255, HZL[1:, 3] * 1.25)
hzl_a = np.asarray(Image.fromarray(HZL[klass].astype(np.uint8), "RGBA").resize((BW, BH), Image.NEAREST).filter(ImageFilter.GaussianBlur(2.5))).astype(np.float32)
al = hzl_a[..., 3:4] / 255
hazard_l = overlay_lines(base_gl * (1 - al) + hzl_a[..., :3] * al, draw_trail=False, road_alpha=0.8, col=LIGHT_LINES)
Image.fromarray(np.clip(hazard_l, 0, 255).astype(np.uint8)).save(f"{OUT}/hazard-light.webp", quality=82, method=6)
print("hazard-light.webp written")

# ---------------- data for the browser ----------------
LABELS = [
    ("Forest Park", -122.775, 45.578, "park"),
    ("Willamette River", -122.744, 45.585, "water"),
    ("Multnomah Channel", -122.835, 45.627, "water"),
    ("Sauvie Island", -122.80, 45.628, "place"),
    ("St. Johns", -122.752, 45.592, "place"),
    ("Linnton", -122.787, 45.598, "place"),
    ("NW Portland", -122.706, 45.533, "place"),
    ("Skyline Blvd", -122.818, 45.574, "road"),
    ("Bethany", -122.865, 45.556, "place"),
    ("Cedar Mill", -122.808, 45.528, "place"),
]
labels = []
for name, lon, lat, kind in LABELS:
    x, y = to_px(lon, lat)
    labels.append({"t": name, "x": round(x / BW, 4), "y": round(y / BH, 4), "k": kind})

ign = np.argwhere((g_road == 1) & g_park | ((g_road == 1) & near & (g_cls == 1)))
ign_idx = (ign[:, 0] * GW + ign[:, 1]).tolist()

e16 = np.clip(np.round(g_elev * 10), 0, 65535).astype("<u2")
payload = {
    "w": GW, "h": GH, "cell": round(m_per_cell, 2),
    "bbox": [W, S, E, N],
    "elev": base64.b64encode(e16.tobytes()).decode(),
    "fuel": base64.b64encode(g_cls.astype(np.uint8).tobytes()).decode(),
    "park": base64.b64encode(np.packbits(g_park.ravel()).tobytes()).decode(),
    "ign": ign_idx[::3],
    "labels": labels,
    "spread": SPREAD.tolist(), "dur": DUR.tolist(),
    "fires": N_FIRES,
}
with open(f"{OUT}/fp-data.js", "w") as f:
    f.write("/* Forest Park grid: elevation from AWS Terrain Tiles (Mapzen), land cover (c) OpenStreetMap contributors, ODbL. */\n")
    f.write("window.FP_DATA=" + json.dumps(payload, separators=(",", ":")) + ";\n")
print("fp-data.js", os.path.getsize(f"{OUT}/fp-data.js") // 1024, "KB; ignition cells", len(ign_idx[::3]))
