# Prismat

A touch-friendly light table inspired by Justin Flom’s model train and prism experiment. Send a flashlight around a track, put glass in its path and watch the colors move.

## Play

Open the app in Android Chrome or a desktop browser. It starts paused so you can inspect the first light path.

- Press **Play** to start the train. Tap **1×** to change playback speed.
- Choose **Triangle**, **Cube**, **Crystal**, **Mirror** or **Light**, then tap the table. You can also drag from the toolbar.
- Drag a light or a piece of glass onto a rail to mount it. Drag it off the rail to release it. Mounted lights point inward and keep the aim offset you set.
- Tap an object to edit it. Drag the circular handle to rotate a prism or aim a lamp. A beam width of zero makes a narrow ray.
- Tap **Track** to add a second loop or select a track. The two tracks can have different sizes, speeds and directions.
- Pinch to zoom and drag empty space to pan. Tap the percentage to fit the table. Focus mode hides the editing tools.
- Open **Spectrum Loop** to try another scene or an empty track. Changes are saved in the current browser when local storage is available. You can undo scene changes until the page reloads.

The camera saves the current light show as a PNG. On small screens, look in the three-dot menu for image capture, reset and help. Help also lists the objects, including pieces hidden behind others.

## Run locally

The app is static HTML, CSS and JavaScript. Serve the contents of `public/` over HTTP. No bundler, dependency installation or API keys are needed.

```sh
python3 -m http.server 8000 --directory public --bind 127.0.0.1
```

Open [localhost:8000](http://127.0.0.1:8000/). For a phone, use a static HTTPS host serving that same directory. The app uses relative paths and works in a repository subdirectory.

## How it works

The 2D ray tracer finds the nearest glass face and models refraction, total internal reflection and mirrors. White light separates into 15 color samples. The cube uses crossed color-selective planes. The crystal adds secondary reflections. Dispersion, brightness and the glow of the light paths are stylized for visibility. The simulation is intended for visual experiments.

The renderer caches the track and table, limits canvas resolution and bounds the ray tracing depth. A scene supports six lights, 24 optical pieces and two tracks. Overlapping glass and lights can produce simplified paths.

## Tests

Use Node.js 20 or newer. The geometry and full-lap tests run without any packages.

```sh
npm test
```

The optional touch tests use Playwright and a separate, temporary Chromium profile. They load the files directly into the test browser and check ten screen sizes, including phone portrait and landscape.

```sh
npm install --no-save playwright@1.62.1
npx playwright install chromium
npm run test:touch
```

Set `CHROMIUM_PATH` to test an existing Chromium or Chrome executable instead. Set `TEST_FRAMES` to an output directory to keep the layout screenshots.
