# Aru Verma · Solar system

Open index.html directly. The page is self-contained and works offline apart from the outgoing links. The Sun is home. Earth, Saturn and Neptune open #about, #projects and #contact. Escape returns from the Endurance to Saturn and from each planet to the solar system.

Edit src/site.html, src/sky.css and src/orbits.js. The rotating close-ups use procedural textures from src/globe.js. Run `blood check` and `blood run` at the repository root to bundle the styles and script into index.html. Commit the generated file alongside the sources for static hosting.

Verified with Blood 0.0.28. Use the Solar system link or Escape to reverse the camera flight. Reduced motion skips the flight.

Drag a planet on the map to move it, or drag a close-up horizontally to spin it. Release to return to the current orbit and rotation. Click or tap to navigate.

Earth uses public-domain [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) land boundaries from [world-atlas](https://cdn.jsdelivr.net/npm/world-atlas@2/land-110m.json). src/earth.js stores land spans by latitude for offline rendering. Colors are illustrative.

The Endurance orbits Saturn every 96 seconds on the map and in the Projects view. Select it to open #films. Blood embeds src/endurance.png directly into the page so the model stays available offline.

Select Earth, then click the globe to open #travel. The travel log and Earth highlights share the visits list in src/travel.js. Each entry contains a three-digit country code, label, map center and zoom. The offline borders in src/countries.json use Natural Earth geometry from [world-atlas countries, 1:110m](https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json).
