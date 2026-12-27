"""Final lid: corrected button hole + hexagon glow inlay (0.9 mm, flush) and the button cap. Uses build.py geometry."""
import math
HERE = globals().get("HERE", "")      # folder of these scripts, with / at the end, when they are run through exec
exec(open(HERE + "build.py").read())
IN = .9
def hexes():
    """(x, y, size) in model mm; size = centre to corner. u = 150 - x is measured from the left seen from the front."""
    out = []; cu, cv = L - (BX + .4), -BY
    slots = [(hy(r), L - (hx(41) - 3)) for r in RW]; posts = [(L - x, -y) for x, y in COL]
    for c in range(8):
        for r in range(-1, 18):
            u = 4 + c * 6.6; v = -103 + (r + (c % 2) / 2) * 7.62; s = 3.62 + (1.3 - 3.62) * min(1, c / 6.2)
            ok = -1.5 + s < u and -106.5 + s * .87 < v < 20.5 - s * .87 and math.hypot(u - cu, v - cv) > 8.2 + s
            ok = ok and all(math.hypot(u - a, v - b) > 4.8 + s for a, b in posts)
            for yy, ue in slots:
                d = math.hypot(u - ue, v + yy) if u < ue else abs(v + yy); ok = ok and d > 3.2 + 1.8 + s
            if ok: out.append((L - u, -v, s))
    return out
def hexprism(x, y, s, z0, z1):
    V = adsk.core.Vector3D.create; b = None
    for a in (30, 90, 150):
        c, n = math.cos(math.radians(a)), math.sin(math.radians(a))
        q = tm.createBox(adsk.core.OrientedBoundingBox3D.create(P3(x / 10, y / 10, (z0 + z1) / 20), V(c, n, 0), V(-n, c, 0), s * math.sqrt(3) / 10, s * 3 / 10, (z1 - z0) / 10))
        if b is None: b = q
        else: assert tm.booleanOperation(b, q, BO.IntersectionBooleanType)
    return b
def cap(clr=.09):      # clr = play per side around the square button stem, .09 fits the printed one
    k = add(cz(BX, BY, FLZ, ZW + CT + 3, 5.2), cz(BX, BY, FLZ, FLZ + 1, 7.2)); h = BTN_SQ / 2 + clr
    cut(k, cz(BX, BY, FLZ - 1, ZT + BTN_BODY + 2.0, BTN_R + .25), box(BX - h, BX + h, BY - h, BY + h, FLZ - 1, ZT + BTN_TOP))
    return k
def final():
    o = make(); c = o["Cover"]; top = ZW + CT; H = [hexprism(x, y, s, top - IN, top) for x, y, s in hexes()]
    for h in H: cut(c, h)
    return o, c, H, {"Button cap": cap()}
