"""LED cube enclosure and the electronics inside it, as built. mm. x left-right (from the back), y back->front, z up. Edit the block below, re-run."""
import adsk.core, adsk.fusion, math
L, D, T = 150.0, 100.0, 1.6          # perfboard
GAP = 28.5                           # between the boards (tallest part + 7 mm wire ends)
FL, W = 1.2, globals().get('WALL', 1.75); UNDER = 10.0        # floor, wall, room under driver board
MX, MY, MB = 3.8, 9.0, 23.0                    # board edge -> inner wall
BTN_BODY, BTN_TOP, BTN_R, BTN_SQ = 3.5, 7.3, 3.5, 3.84
CT = 1.8; RISE = 2.0                 # cover thickness, cap free rise
UW, UL, UT = 16.0, 20.2, 1.6            # USB-C breakout: width, length, board thickness
UX, SX, ZB = 112.0, 84.0, 6.0          # positions, height of the USB block
SZ, SP = 14.0, 14.84                    # slide switch (measured for the LoRa handheld): height, screw spacing
hx = lambda c: (L - 55 * 2.54) / 2 + (c - 1) * 2.54
hy = lambda r: (D - 35 * 2.54) / 2 + (r - 1) * 2.54
ZD = FL + UNDER; ZL = ZD + T + GAP; ZT = ZL + T
FLZ = ZT + BTN_BODY + .7; ZW = FLZ + 1 + RISE     # cap flange bottom, wall top = cover underside
X0, X1, Y0, Y1 = -MX - W, L + MX + W, -MB - W, D + MY + W; R = 8.0
COL = [(x, y) for y in (4 - MB, D + 5) for x in (.2, L - .2)]
RW = [2, 10, 18, 26, 34]; BX, BY = hx(49.5), hy(27); NX = hx(51)
P3 = adsk.core.Point3D.create; tm = None; BO = adsk.fusion.BooleanTypes
def box(x0, x1, y0, y1, z0, z1):
    c = P3((x0 + x1) / 20, (y0 + y1) / 20, (z0 + z1) / 20); V = adsk.core.Vector3D.create
    return tm.createBox(adsk.core.OrientedBoundingBox3D.create(c, V(1, 0, 0), V(0, 1, 0), abs(x1 - x0) / 10, abs(y1 - y0) / 10, abs(z1 - z0) / 10))
def cyl(a, b, r, r2=None): return tm.createCylinderOrCone(P3(*[v / 10 for v in a]), r / 10, P3(*[v / 10 for v in b]), (r if r2 is None else r2) / 10)
def cz(x, y, z0, z1, r, r2=None): return cyl((x, y, z0), (x, y, z1), r, r2)
def add(a, *bs):
    for b in bs: assert tm.booleanOperation(a, b, BO.UnionBooleanType)
    return a
def cut(a, *bs):
    for b in bs: assert tm.booleanOperation(a, b, BO.DifferenceBooleanType)
    return a
def rbox(x0, x1, y0, y1, z0, z1, r):
    return add(box(x0 + r, x1 - r, y0, y1, z0, z1), box(x0, x1, y0 + r, y1 - r, z0, z1), *[cz(x, y, z0, z1, r) for x in (x0 + r, x1 - r) for y in (y0 + r, y1 - r)])
def moved(b, x, y, z):
    q = tm.copy(b); m = adsk.core.Matrix3D.create(); m.translation = adsk.core.Vector3D.create(x / 10, y / 10, z / 10); assert tm.transform(q, m); return q
def union(bs):
    bs = list(bs)
    while len(bs) > 1: bs = [add(bs[i], bs[i + 1]) if i + 1 < len(bs) else bs[i] for i in range(0, len(bs), 2)]
    return bs[0]
LC, LB, CY, CZ = 16.3, 5.63, 2.7, 3.0      # lowest LED centre above the board, LED base in front of the upright wires, cathode wire position
def framework():
    """The soldered cube as built: 125 LEDs, bent leads, 75 upright colour wires, 25 cathode wires, 10 ties, 5 insulated layer wires. Panels 1, 3 and 5 (front, middle, back) have the cathode wire above the LEDs, 2 and 4 are upside down."""
    zl = lambda k: ZT + LC + 20.32 * k; xc = lambda i: hx(6 + 8 * i); xl, xr = xc(0) - 8, xc(4) + 8; o = {}
    led = add(cyl((0, LB, 0), (0, LB + 1, 0), 2.9), cyl((0, LB, 0), (0, LB + 6.35, 0), 2.45), tm.createSphere(P3(0, (LB + 6.35) / 10, 0), .245))
    def leads(s): return union([cyl((s * a, LB, 0), (s * c, 0, 0), .25) for a, c in ((1.9, 5.08), (-.63, 0), (-1.9, -5.08))] + [cyl((s * .63, LB, 0), (s * .63, CY, -s * CZ), .25)])
    lead = {s: leads(s) for s in (1, -1)}; at = [(xc(i), r, zl(k), 1 if n % 2 else -1) for n, r in enumerate(RW) for i in range(5) for k in range(5)]
    o["mock LEDs"] = union(moved(led, x, hy(r), z) for x, r, z, s in at); o["mock LED leads"] = union(moved(lead[s], x, hy(r), z) for x, r, z, s in at)
    w = [cz(xc(i) + d, hy(r), ZL - 7, zl(4) + 3, .32) for r in RW for i in range(5) for d in (-5.08, 0, 5.08)]
    for k in range(5):
        zt = zl(k) - CZ - .5
        for x in (xl + .3, xr - .3): w.append(cyl((x, hy(2) + CY - 3, zt), (x, hy(34) + CY + 2, zt), .32))
        for n, r in enumerate(RW):
            zc = zl(k) + (-CZ if n % 2 else CZ); w.append(cyl((xl, hy(r) + CY, zc), (xr, hy(r) + CY, zc), .32))
            if not n % 2: w += [cz(x, hy(r) + CY, zt, zc, .25) for x in (xl + .3, xr - .3)]
    o["mock Wires"] = union(w)
    o["mock Layer wires"] = union(add(cz(hx(2), hy(r), ZL - 5, zl(k) - CZ - .5, .8), cyl((hx(2), hy(r), zl(k) - CZ - .5), (xl + .3, hy(r), zl(k) - CZ - .5), .32)) for k, r in enumerate((6, 14, 22, 30, 32)))
    return o
def hardware():
    z = ZD + T
    def header(cells):
        q = [(hx(c), hy(r)) for c, r in cells]; xs, ys = zip(*q)
        return add(box(min(xs) - 1.27, max(xs) + 1.27, min(ys) - 1.27, max(ys) + 1.27, z, z + 2.54), *[box(x - .32, x + .32, y - .32, y + .32, z, z + 8.5) for x, y in q])
    ins = union(cut(cz(x, y, ZW - 6.3, ZW, 2.1), cz(x, y, ZW - 7, ZW + 1, 1.5)) for x, y in COL)       # M3 heat-set, drawn at hole size
    scr = union(add(cz(x, y, ZW + CT - 5.2, ZW + CT + .1, 1.45), cz(x, y, ZW + CT, ZW + CT + 2, 2.75)) for x, y in COL)       # M3 x 5.2, flat 5.5 x 2 head
    return {"mock Power pins": header([(19, 19), (20, 19), (21, 19)]), "mock Button pins": header([(56, 6), (56, 7)]), "mock Inserts": ins, "mock Screws": scr}
def make():
    global tm; tm = adsk.fusion.TemporaryBRepManager.get(); o = {}
    # ---- body
    b = rbox(X0, X1, Y0, Y1, 0, ZW, R); cut(b, rbox(X0 + W, X1 - W, Y0 + W, Y1 - W, FL, ZW + 5, R - W))
    for x, y in COL: add(b, cz(x, y, FL - .2, ZW, 4))
    for xa, xb in ((-MX - .2, -.8), (L + .8, L + MX + .2)):
        for ya in (17.3, 80.4): add(b, box(xa, xb, ya, ya + 2.3, FL - .2, ZW - 8))
    yi = -MB
    def pocket(xc, w, d, h, slot):      # open-top pocket on a block: side walls, and rear corner posts that take the push force
        x0, x1, y1 = xc - w / 2 - .2, xc + w / 2 + .2, yi + d + .25
        add(b, box(x0 - 1.8, x1 + 1.8, yi - .2, y1 + 1.5, FL - .2, ZB + h)); cut(b, box(x0, x1, yi, y1, ZB, ZB + h + 1), box(xc - slot / 2, xc + slot / 2, y1 - .1, y1 + 3, ZB, ZB + h + 1))
    pocket(UX, UW, UL, UT + 2.4, UW - 4)
    zu = ZB + UT + 1.6
    cut(b, box(UX - 4.9, UX + 4.9, Y0 - 1, yi + .1, zu - 2, zu + 2), box(UX - 6.8, UX + 6.8, Y0 - 1, Y0 + .8, zu - 4, zu + 4))   # USB-C hole + recess for the plug body
    cut(b, box(SX - 4.2, SX + 4.2, Y0 - 1, yi + .1, SZ - 1.85, SZ + 1.85), *[cyl((SX + d, Y0 - 1, SZ), (SX + d, yi + .1, SZ), 1.2) for d in (-SP / 2, SP / 2)])   # lever slot, 2 x M2
    zn = ZD + T + 14.4; cut(b, box(NX - 7, NX + 7, Y0 - 1, yi + 1, zn - 6, zn + 6))                                            # Nano USB
    for x, y in COL: cut(b, cz(x, y, ZW - 8, ZW + 1, 2.1))
    for i in range(6): cut(b, box(35, 95, 22 + i * 11, 24.5 + i * 11, -1, FL + 1))
    o["Body"] = b
    # ---- end frames
    def frame(m):
        X = (lambda v: v) if not m else (lambda v: L - v)
        bx = lambda a, c, *r: box(min(X(a), X(c)), max(X(a), X(c)), *r)
        f = bx(-3.6, -.4, 20, 80, FL, ZW - .2)
        for z0, z1 in ((ZD - 2.2, ZD - .15), (ZD + T + .15, ZD + T + 2.2), (ZL - 2.2, ZL - .15), (ZT + .15, ZT + 2.2)): add(f, bx(-.6, 2.2, 20, 80, z0, z1))
        cut(f, bx(-4, 0, 32, 68, ZD + 7, ZL - 7), bx(-4, 3, 42, 61, ZD + T + .1, ZL - 5)); return f      # second cut: room for the 1000 uF at the board edge
    o["End clip L"] = frame(False); o["End clip R"] = frame(True)
    # ---- cover (comb)
    c = rbox(X0, X1, Y0, Y1, ZW, ZW + CT, R)
    for r in RW: cut(c, box(X0 - 5, hx(41) - 3, hy(r) - 3.2, hy(r) + 3.2, ZW - 1, ZW + 9), cz(hx(41) - 3, hy(r), ZW - 1, ZW + 9, 3.2))
    for a, bb in ((6, 6), (14, 14), (22, 22), (30, 32)): cut(c, box(X0 - 5, hx(2) + 3.2, hy(a) - 3.2, hy(bb) + 3.2, ZW - 1, ZW + 9))
    for x, y in COL: cut(c, cz(x, y, ZW - 1, ZW + 9, 1.7))
    cut(c, cz(BX + .4, BY, ZW - 1, ZW + 9, 6.0)); o["Cover"] = c
    k = add(cz(BX, BY, FLZ, ZW + CT + 3, 5.2), cz(BX, BY, FLZ, FLZ + 1, 7.2)); cut(k, cz(BX, BY, FLZ - 1, ZT + BTN_BODY + 2.2, BTN_R + .5), box(BX - BTN_SQ / 2 - .18, BX + BTN_SQ / 2 + .18, BY - BTN_SQ / 2 - .18, BY + BTN_SQ / 2 + .18, FLZ - 1, ZT + BTN_TOP)); o["Button cap"] = k
    # ---- mock electronics
    o["mock Driver board"] = box(0, L, 0, D, ZD, ZD + T); o["mock LED board"] = box(0, L, 0, D, ZL, ZT)
    z = ZD + T; ch = None
    for i in range(5):
        for ya, yb in ((8, 11), (22, 25)):
            q = box(hx(2 + 9 * i) - 1.2, hx(9 + 9 * i) + 1.2, hy(ya) - 1.2, hy(yb) + 1.2, z, z + 8); ch = q if ch is None else add(ch, q)
    o["mock Chips"] = ch
    o["mock Nano"] = add(box(hx(48) - 1.3, hx(54) + 1.3, hy(3) - 3, hy(17) + 3, z + 11, z + 12.6), box(hx(48) - 1.2, hx(48) + 1.2, hy(3) - 1.2, hy(17) + 1.2, z, z + 11), box(hx(54) - 1.2, hx(54) + 1.2, hy(3) - 1.2, hy(17) + 1.2, z, z + 11), box(NX - 4.5, NX + 4.5, 2, 11, z + 12.6, z + 15.8))
    o["mock 1000uF"] = cz(hx(2), hy(19), z, z + 17.5, 5.2)
    o["mock Button"] = add(box(BX - 6, BX + 6, BY - 6, BY + 6, ZT, ZT + BTN_BODY), cz(BX, BY, ZT, ZT + BTN_BODY + 1.6, BTN_R), box(BX - BTN_SQ / 2, BX + BTN_SQ / 2, BY - BTN_SQ / 2, BY + BTN_SQ / 2, ZT, ZT + BTN_TOP))
    o["mock USB-C"] = add(box(UX - UW / 2, UX + UW / 2, -MB, -MB + UL, ZB, ZB + UT), box(UX - 4.5, UX + 4.5, -MB - 1.12, -MB + 6.5, ZB + UT, ZB + UT + 3.25))
    o["mock Switch"] = add(box(SX - 9.8, SX + 9.8, -MB, -MB + .42, SZ - 2.3, SZ + 2.3), box(SX - 5.27, SX + 5.27, -MB + .4, -MB + 5.65, SZ - 2.78, SZ + 2.78), box(SX - .7, SX + 2.26, -MB - 5, -MB + .1, SZ - 1.48, SZ + 1.48), box(SX - 3.8, SX + 3.8, -MB + 5.6, -MB + 7.9, SZ - .5, SZ + .5))
    for d in (-SP / 2, SP / 2): cut(o["mock Switch"], cyl((SX + d, -MB - 1, SZ), (SX + d, -MB + 1, SZ), 1.0))
    o.update(framework()); o.update(hardware())
    return o
def vol(a, b, d=(0, 0, 0)):
    q = tm.copy(a)
    if any(d): m = adsk.core.Matrix3D.create(); m.translation = adsk.core.Vector3D.create(*[v / 10 for v in d]); tm.transform(q, m)
    tm.booleanOperation(q, b, BO.IntersectionBooleanType); return q.volume * 1000 if q.faces.count else 0.0
