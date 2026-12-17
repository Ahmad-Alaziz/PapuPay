# Suggestion box

Open `scene.rml` in the Rive CLI project. The `SuggestionBox` artboard has two state machines. `Idle` loops while the note is editable. `Deliver` plays once after the server accepts the note. An unsuccessful request leaves the original message and illustration in place.

From the repo root, using the same Rive CLI 1.8.0 export workflow as the other guest motions:

```sh
rive packages/motion/suggestion-box --verify
rive packages/motion/suggestion-box --once
cp packages/motion/suggestion-box/build/suggestion-box.riv packages/motion/suggestion-box/runtime/
```

The app, App Clip and web guest share the runtime assets. The transparent 960 × 582 PNGs are the idle pose and the final delivered pose (frame 99) at 3×. They also cover Reduced Motion and loading errors.
