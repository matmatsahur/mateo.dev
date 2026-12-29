# Hidden Gem

A horror game you move through with your arms. You are down an abandoned mine, the lift is dead, and six gems will wake it.
The thing living down there is blind. It hears your hands.

## Play locally

    npm install
    npm start

Then open http://localhost:5173. VR needs an https link, so use the hosted version in a headset.

## Controls

| PC | |
|---|---|
| W A S D | bound along on your knuckles |
| Mouse 1 / 2 | grab with left / right hand, drag to haul yourself |
| Space | leap, or kick off a wall |
| Shift | creep quietly (or look around while holding on) |
| E | pick up / throw a rock |
| F | headlamp |

In VR your real arms do it all: push off the ground and walls, pull down on a wall to climb. Grip holds a rock, right stick turns, A or X is the headlamp.

## What is where

- `game/` is the whole website. Host this folder anywhere.
- `blender/` has the scripts that build every model in Blender and export it for the game.
- `tools/` is the local server and test helpers.

Built with three.js and three-mesh-bvh (both MIT). All sounds are synthesised in the browser.
