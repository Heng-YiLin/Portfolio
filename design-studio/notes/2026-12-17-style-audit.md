# Style audit: feature/style-pass (off 0080804, the merged PR #17)

House style (CLAUDE.md): `clay()` cool greys with ink edges at 35°, and `paint()` only for the few real colours.

## Fixed (commits 974dd46, 2cd370d, 067827a)
1. **Glass**: the truck used 0x2c3542 and the traffic used 0x3d4a5c. Both now use the shared `GLASS` (0x2c3542) from kit.js. This changes the old car's window too: it is darker, with the same shape.
2. **Lamps**: there were three sizes (truck 0.05×0.08 and 0.05×0.09; van 0.0315×0.045; lorry 0.028×0.04 and 0.035×0.05). There is now one `LAMP_SIZE` [0.04 h, 0.06 w], with the shared `LAMP` and `TAIL` colours.
3. **Extinguisher**: it had no ink edges. It now gets 35° edges on the bottle, valve and lever from one line buffer (the hose has none). The effect is subtle: a lathe makes only rim creases, just as other clay cylinders do.

## Listed, not changed (Henry's call)
4. **Traffic body colours**: the car, van and lorry bodies are `paint()` (muted blue, sage and teal), while the truck and drones are clay. That breaks the "paint only for real colours" rule, but the colours have been on main since the road went in, and they separate the traffic from the factory. Option: switch them to `clay()` (all grey).
5. **The car has no lamps**, while the van, lorry and truck do. Henry didn't approve lamps on the car, so it is left as it is.
6. **Corner rounding**: the truck box is sharp `box()`, while the lorry box is `rbox` r 0.02, and the cab radius is 0.05 on the truck against 0.04 on the traffic. Small; it doesn't read at overview.
7. **Drones vs vehicles**: these are consistent already (clay shell, the same dark clay 0x3b4148 as the truck's darkMat, a small ACCENT nav light). The rotor discs are near-paper `paint(0xf7f9fb)`, which acts as a blur, not a body colour. No change.
