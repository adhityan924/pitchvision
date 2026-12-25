# Reproduce the local study

From the PitchVision folder on macOS, use the raw 900-frame SoccerTrack video and corresponding CSV from the README. The Swift interpreter uses AVFoundation and ImageIO from the local SDK. No external libraries are required.

```sh
swift analysis/frames.swift 1 > .analysis/first.rgba
swift analysis/frames.swift 40 | node analysis/study.mjs --dev
swift analysis/frames.swift 150 | node analysis/study.mjs
node --test
```

The optional first command extracts one development frame for inspecting kit colors. The second measures the first 40 sampled frames for tuning. The third streams uncompressed 1280 by 720 RGBA frames into the same tracker used for browser uploads and writes web/tracks.json. The sampler also creates local JPEGs in web/frames for playback only. Exclude all footage and extracted frames from distribution. Keep the final 110 samples separate for reporting.

## What the tracker measures

The camera looks almost straight down at the entire pitch. The sampler takes source frames 1, 7, 13 and so on through 895, one every 0.2002 seconds. It checks each decoded timestamp within half a source frame. The source lasts 30.03 seconds. Playback JPEGs are separate from the RGBA input.

1. Find small groups of blue or white pixels and measure each group's center. Red near the left goal counts as white team. Yellow near the right goal counts as blue team. These are kit assumptions specific to this match. A bright pitch line or an official can still look like a player.
2. Map the center to a pitch using four fixed corners in clockwise order from top left. The inverse bilinear map approximates the overhead view. Distances use an assumed 105 by 68 meter pitch. Camera motion, perspective and the choice of corners affect these distances.
3. Compare each candidate with recent tracks of the same team. Reject a move greater than 0.9 meters plus 10 meters per elapsed second. Greedily assign the nearest predicted positions first, with a penalty for older tracks. Each observation and track gets at most one match. Update velocity by averaging the prior and observed velocities. Unmatched tracks stay eligible for 0.65 seconds. Missing players have no plotted location. A new ID can mean the same player reappeared.
4. Use only the sample's annotated ball center to estimate possession. Assign the nearest player within 2.5 meters unless an opponent is less than 0.5 meters farther away. A missing ball, an out-of-pitch ball, a distant player or a close contest yields unknown. Uploaded video without a ball annotation cannot show possession. Passes in flight and physical control are unresolved.

## Validation

Player labels enter the evaluator only after detection and tracking. The detector never receives a reference player's identity or position. Development used the first 40 samples. The remaining 110 samples start at 8.008 seconds, with tracking state carried forward from the opening play.

A match requires the same team and a center within 8 pixels on the 1280 by 720 image. Match closest pairs first and use each reference and detection at most once. Count an ID change whenever the next matched detection for a reference player has a different track ID, including after gaps.

| Held-out measure | Result |
| --- | ---: |
| Correct detections | 2,332 |
| Extra detections | 152 |
| Missed player observations | 88 |
| Precision | 2,332 / 2,484 = 93.9% |
| Recall | 2,332 / 2,420 = 96.4% |
| ID changes | 10 |

Across all 150 samples the estimate assigned 68 to blue and 16 to white. The remaining 66 samples were unknown. All samples had a ball annotation. These counts do not measure possession accuracy.

This is one time split within one clip. The results do not establish performance on new matches, different kit colors, moving cameras or sideline views. The tracker works best on 1280 by 720 overhead frames with similar lighting and scale. It rejects scenes with more than 256 candidate regions to bound matching cost. Decoding and color conversion may differ across platforms.

## Check a browser export

Open the original sample MP4 through **Open clip** and mark the same four pitch corners clockwise. Export JSON after the analysis finishes. From the project folder, use the following command with that file path. This comparison only makes sense for the same SoccerTrack source. It never writes the study.

```sh
node analysis/study.mjs --browser "$HOME/Downloads/pitchvision (2).json"
```

The browser samples every 0.2 seconds with an 8 ms seek offset. The check uses the corresponding nominal source frame at 30000/1001 frames per second. Browser timestamps and pixel conversion can vary. This is an approximate replay check on the same clip. It is separate from the timestamp-verified offline study. The comparison excludes the first 40 samples in both runs.

| Browser resize | Matched / detected | Precision | Recall against 2,420 labels | ID changes |
| --- | --- | --- | --- | --- |
| Default | 2,410 / 2,959 | 81.4% | 99.6% | 6 |
| High quality | 2,399 / 2,636 | 91.0% | 99.1% | 4 |

The higher quality setting cut extra detections from 549 to 237 at the cost of 11 fewer matches. The interface uses that setting. Both exports had 150 samples without ball positions, owners or assigned possession.

## Frame geometry

The tactical board clips a 105 by 68 meter rectangle against the perpendicular bisector between each pair of detected positions. Each resulting Voronoi cell belongs to its closest candidate. Exact duplicates contribute only once, in detection order. Team area is the sum of polygon areas divided by 7,140 square meters. The percentage is withheld when either team has no detections. A player outside the camera view cannot influence this estimate.

Passing lanes include at most three teammates within 40 meters of the origin. For each rival, project the rival position onto the line, clamp to the endpoints and measure Euclidean distance to that point. Rank by the minimum of those distances, then by shorter length. Without opposition or a visible origin there is no ranking. This ignores movement, offside, interception time and intent. A failed detection can materially change clearance. No training or validation labels are used for either geometry calculation. Only automatic origin selection uses the labeled ball through the existing possession estimate.
