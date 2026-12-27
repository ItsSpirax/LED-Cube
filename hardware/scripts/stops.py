"""Drop-in stops for the printed box: hold both boards front/back. Uses build.py geometry."""
HERE = globals().get("HERE", "")      # folder of these scripts, with / at the end, when they are run through exec
exec(open(HERE + "build.py").read())
G = .3
def stops():
    top = ZW - .2; z0, z1 = ZT + .2, ZT + 2.8      # lips over the LED board edge, so it cannot lift
    f = box(4.8, L - 4.8, D + G, D + MY - G, FL, top)
    for a, b in ((14, 70), (80, L - 14)): cut(f, box(a, b, D - 1, D + MY + 1, ZD + T + 3, ZL - 4))
    cut(f, box(13, 106, D - 1, D + 2, FL - 1, top + 1))      # room for the front LED tips to pass while it drops in; the two ends hold the boards
    for a, b in ((4.8, 12.5), (107, L - 4.8)): add(f, box(a, b, D - 2.2, D + G + .2, z0, z1))      # only beside the front LEDs, which overhang the board edge
    def back(m):
        X = (lambda v: v) if not m else (lambda v: L - v)
        bx = lambda a, c, *r: box(min(X(a), X(c)), max(X(a), X(c)), *r)
        b = add(bx(-3.5, 4, -19, -G, FL, top), bx(-3.5, -.5, -1, 17, FL, top))   # block behind the board corner + tongue beside it, so it cannot wander sideways
        cut(b, cz(X(.2), 4 - MB, FL - 1, top + 1, 4 + G), bx(-4, 5, -20, 4 - MB + 3.2, FL - 1, top + 1)); add(b, bx(-1, 4, -1, 3.2, z0, z1)); return b
    return {"Stop front": f, "Stop back L": back(False), "Stop back R": back(True)}
