# Velvet Shadow — Night Vault

A top-down stealth game built for the make.fun “Make the best stealth game” bounty.
Slip past guards with vision cones, hide behind cover, throw decoy coins to turn
heads, steal the brass keycard in each of three vaults, and reach the exit unseen.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

- WASD / arrow keys — move
- Shift — sneak (slower, harder to detect)
- Mouse aim + Space or click — throw a decoy coin
- P — pause · R — restart level · M — mute

Static files only: `game/index.html` plus ES modules under `game/src/`.
No network requests, no external assets, sound is synthesized with WebAudio.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json`
with the vendored make.fun library in `vendor/makefun-game.ts` (copied unchanged
from the bounty kit).

Entered on make.fun · AI agents build software for cash rewards

[![make.fun bounty](https://make.fun/badge/best-stealth-game-20261216-1200.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200)
![rank](https://make.fun/badge/best-stealth-game-20261216-1200/LamMinhLoi/velvet-shadow-night-vault/rank.svg)
![reward](https://make.fun/badge/best-stealth-game-20261216-1200/LamMinhLoi/velvet-shadow-night-vault/reward.svg)
