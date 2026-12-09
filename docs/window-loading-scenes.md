# Fishing-window loading scenes

From 1.0.82, while the apps look for fishing windows, Home's **Best fishing window** card and the **Fishing windows**
screen show a small animated sea scene instead of a spinner. Each time a search starts, one of six scenes is picked
at random, never the same one twice in a row:

| # | Scene | What moves |
|---|-------|------------|
| 0 | Out on the water | A boat bobs at sunrise, its line runs to a float that dips now and then, a fish swims past. |
| 1 | Sonar sweep | A fish-finder sweeps round; nearby spots light up as the beam passes, the best one in green. |
| 2 | Scanning the hours | Hourly bars ripple like a forecast chart; a scanner passes and the best three hours fill in. |
| 3 | Lighthouse | A lighthouse on a headland at dusk, its beam turning across the sea, the moon over the water. |
| 4 | School of fish | Underwater: light shafts, kelp, a dangling lure, and a school of fish weaving a figure of eight behind its leader. |
| 5 | Tide gauge | A round gauge fills and drains as the moon circles it; a ring turns round the rim. |

From 1.0.83 the card looks like the other cards on the page: the app's surface colour, 18 dp/pt corners, a 112-high
scene drawn as light line art in the app's blue on a pale backdrop (a dark one in dark mode), then a thin progress
line and two lines of text. The caption steps every 1.8 s through what the search compares: "Reading the tides…",
"Checking the wind…", "Measuring the waves…", "Lining up sunrise and sunset…", "Picking your best window…". Under it
is the old line: "Finding the best times near …" on Home, "Checking hourly forecasts…" (Android) or "Comparing
hourly forecasts…" (iPhone) on the Fishing windows screen. (1.0.82 had a 180-high card in the launch scene's deep
blue, which stood out too much from the light pages.)

With "Remove animations" (Android) or Reduce Motion (iPhone) on, the scene holds still and only the caption changes.
When and how windows load is unchanged; "Getting current location…" still shows its spinner.

## Code

| | Android | iPhone |
|---|---|---|
| Card, picker, scenes | `ui/WindowLoadingScene.kt` (`WindowLoadingCard`, `WindowLoadingScenes`) | `Views/WindowLoadingScene.swift` (same names) |
| Used in | `Screens.kt`: `HomeScreen`, `ResultsScreen` | `CatchCheckRootView.swift`: `bestWindow`, the results list |

The scenes take their colours from the theme (`sceneInk()` on Android, `Ink` on iPhone). Both draw with the same shapes, sizes and timing (Compose `Canvas` driven by `withFrameNanos`; SwiftUI `Canvas` in a
`TimelineView`), so a change to one scene should be made in both files. New captions need the language catalogues
(docs/languages.md).
