# Half a Degree

Why heat can stop a damaged nerve.

Some people with multiple sclerosis find that a hot bath or a warm day blurs their sight or weakens their legs until they cool down (Uhthoff's phenomenon). This is a working model of one nerve fibre. Strip some myelin, warm it by half a degree, and the signal stops.

## Run it

A static page with no build step and no dependencies. Serve the folder with any web server.

    npm test       # needs Node 20 or later, about 40 seconds
    npm run map    # rebuilds map.json, 1 to 2 minutes

## How it works

`nerve.js` is a cable of 21 nodes using the Frankenhaeuser-Huxley (1964) equations, joined by internodes of 8 leaky, capacitive segments each. Thinner myelin means more capacitance and more leak. It is solved with an implicit step of 1 microsecond.

## What was checked

- Resting gate values and spike height match the published node model.
- A finer time step or grid moves the blocking temperature by less than 0.1 °C.
- With 10% of the myelin left on one internode, the signal passes at 37.0 °C and fails at 37.5 °C. Rasminsky (1973) measured reversible block from 0.5 °C rises in demyelinated rat fibres.
- Mildly damaged internodes speed up with heat and badly damaged ones slow down.

## Limits

- The node equations come from toad nerve at 20 °C, scaled with one Q10 of 3. Changing the uncertain constants moves the blocking temperature by as much as 10 °C. The direction of the effect does not change.
- Myelin capacitance and leak are round textbook-style values, and are an assumption.
- It explains a mechanism. It cannot predict symptoms and is not medical advice.

Built December 2026 with Claude Code (AI) writing much of the code. MIT licence.
