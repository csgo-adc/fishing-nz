# Fishing-window loading scenes

From 1.0.82, while the apps look for fishing windows, Home's **Best fishing window** card and the **Fishing windows**
screen show a small animated sea scene instead of a spinner. Each time a search starts, one of six scenes is picked
at random, never the same one twice in a row:

| # | Scene | What moves |
|---|-------|------------|
| 0 | Out on the water | A boat bobs at dawn, its line runs to a float that dips now and then, a fish swims past. Tide, Wind, Waves and Sun chips light up in turn. |
| 1 | Sonar sweep | A fish-finder sweeps round; nearby spots ping as the beam passes, the best one in gold. |
| 2 | Scanning the hours | Hourly bars ripple like a forecast chart; a scanner sweeps across and the best three hours turn gold. |
| 3 | Lighthouse | A lighthouse on a headland at night, its beam turning across the sea under a full moon. |
| 4 | School of fish | Underwater: sunbeams, kelp, a dangling lure, and a school of fish with a gold leader weaving a figure of eight. |
| 5 | Tide gauge | A round gauge fills and drains as the moon circles it; a ring turns round the rim. |

Over every scene a caption steps every 1.8 s through what the search compares: "Reading the tides…", "Checking the
wind…", "Measuring the waves…", "Lining up sunrise and sunset…", "Picking your best window…". Under it is the old
line: "Finding the best times near …" on Home, "Checking hourly forecasts…" (Android) or "Comparing hourly
forecasts…" (iPhone) on the Fishing windows screen. The card is 180 dp/pt tall, in the launch scene's colours, and
looks the same in light and dark mode.

With "Remove animations" (Android) or Reduce Motion (iPhone) on, the scene holds still and only the caption changes.
When and how windows load is unchanged; "Getting current location…" still shows its spinner.

## Code

| | Android | iPhone |
|---|---|---|
| Card, picker, scenes | `ui/WindowLoadingScene.kt` (`WindowLoadingCard`, `WindowLoadingScenes`) | `Views/WindowLoadingScene.swift` (same names) |
| Used in | `Screens.kt`: `HomeScreen`, `ResultsScreen` | `CatchCheckRootView.swift`: `bestWindow`, the results list |

Both draw with the same shapes, sizes and timing (Compose `Canvas` driven by `withFrameNanos`; SwiftUI `Canvas` in a
`TimelineView`), so a change to one scene should be made in both files. New captions need the language catalogues
(docs/languages.md).
