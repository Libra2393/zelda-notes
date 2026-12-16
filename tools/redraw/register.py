#!/usr/bin/env python3
"""Registers one of our redrawn maps (src/core/redraws.ts) over the world: where its drawing lies in the game's X and
Z, and for a drawing by floors each floor's starting height. It fits the pins' places in the player's own game (the
dev log's `pin <map> ...` lines, from a dev run with the map opened) to where those pins sit on our drawing.

The places on the drawing come from a points file the person registering writes from the app's render they measured
the drawing against (their own reference, never kept here): one line a pin,
    <type> <u> <v> [floor]
in the drawing's own units (its SVG viewBox), e.g. `chest 512.4 330.0 1F`. Pins are matched by type and fitted by
RANSAC as a north-up similarity (one scale for X and Z, each axis either way round): X = sx*u + x0, Z = sz*v + z0.

usage: register.py LOG MAP POINTS WIDTH HEIGHT
prints the registration (left, right, top, bottom) and, with floors, each floor's height, ready for redraws.ts."""
import re, sys, itertools, random

log, mapname, ptsfile, W, H = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4]), float(sys.argv[5])
pins = []   # (type, x, y, z, id)
pat = re.compile(r'pin (\S+) (\S+) (\S+) ".*?" at \((-?[\d.]+), (-?[\d.]+), (-?[\d.]+)\)')
for line in open(log, errors="replace"):
    m = pat.search(line)
    if m and m.group(1) == mapname:
        pins.append((m.group(2), float(m.group(4)), float(m.group(5)), float(m.group(6)), m.group(3)))
pins = list({p[4]: p for p in pins}.values())
pts = []    # (type, u, v, floor)
for line in open(ptsfile):
    f = line.split("#")[0].split()
    if len(f) >= 3: pts.append((f[0], float(f[1]), float(f[2]), f[3] if len(f) > 3 else None))
if len(pins) < 2 or len(pts) < 2: sys.exit(f"need two pins each side: {len(pins)} in the log for {mapname}, {len(pts)} points")

def fit(pairs, sgx, sgz):
    # least squares for one scale s and offsets, with fixed signs: X = sgx*s*u + x0, Z = sgz*s*v + z0
    n = len(pairs)
    mu = sum(p[1] for p, _ in pairs) / n; mv = sum(p[2] for p, _ in pairs) / n
    mx = sum(q[1] for _, q in pairs) / n; mz = sum(q[3] for _, q in pairs) / n
    num = sum(sgx * (p[1] - mu) * (q[1] - mx) + sgz * (p[2] - mv) * (q[3] - mz) for p, q in pairs)
    den = sum((p[1] - mu) ** 2 + (p[2] - mv) ** 2 for p, _ in pairs)
    s = num / den if den else 0
    return s, mx - sgx * s * mu, mz - sgz * s * mv

def err(model, p, q):
    s, x0, z0, sgx, sgz = model
    return ((sgx * s * p[1] + x0 - q[1]) ** 2 + (sgz * s * p[2] + z0 - q[3]) ** 2) ** 0.5

best = None
random.seed(1)
same = [(p, q) for p in pts for q in pins if p[0] == q[0]] or [(p, q) for p in pts for q in pins]
for sgx, sgz in itertools.product((1, -1), (1, -1)):
    for _ in range(4000):
        a, b = random.sample(same, 2)
        if a[0] is b[0] or a[1] is b[1]: continue
        s, x0, z0 = fit([a, b], sgx, sgz)
        if s <= 0: continue
        model = (s, x0, z0, sgx, sgz)
        tol = 0.02 * s * max(W, H)
        used_p, used_q, inl = set(), set(), []
        for p, q in sorted(same, key=lambda pq: err(model, *pq)):
            if err(model, p, q) > tol: break
            if id(p) in used_p or q[4] in used_q: continue
            used_p.add(id(p)); used_q.add(q[4]); inl.append((p, q))
        if len(inl) >= 2 and (best is None or len(inl) > len(best[1])):
            best = (model, inl)
if not best: sys.exit("no fit")
(s, x0, z0, sgx, sgz), inl = best
s, x0, z0 = fit(inl, sgx, sgz)
model = (s, x0, z0, sgx, sgz)
res = [err(model, p, q) for p, q in inl]
print(f"{len(inl)} of {len(pts)} points matched to {len(pins)} pins; rms {((sum(r*r for r in res)/len(res))**0.5):.2f} world units")
left, right = x0, sgx * s * W + x0
top, bottom = z0, sgz * s * H + z0
print(f"at: {{ left: {left:.1f}, right: {right:.1f}, top: {top:.1f}, bottom: {bottom:.1f} }}")
floors = {}
for p, q in inl:
    if p[3]: floors.setdefault(p[3], []).append(q[2])
if floors:
    order = sorted(floors, key=lambda k: -min(floors[k]))            # top floor first
    for i, k in enumerate(order):
        below = max(floors[order[i + 1]]) if i + 1 < len(order) else None
        y = (min(floors[k]) + below) / 2 if below is not None else min(floors[k]) - 50
        print(f"floor {k}: y {y:.1f}   (its pins {min(floors[k]):.1f} to {max(floors[k]):.1f})")
for p, q in inl:
    print(f"  {p[0]} ({p[1]:.0f},{p[2]:.0f}) -> {q[4]} ({q[1]:.0f},{q[3]:.0f}) off {err(model, p, q):.1f}")
