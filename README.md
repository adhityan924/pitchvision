# PitchVision

**When a player receives the ball, which passing lanes look open?** I wanted to examine the moment before a decision. PitchVision maps overhead footage to a football pitch, follows players across frames and ranks nearby teammates by the space defenders leave along each pass.

[Replay the play](https://adhityan924.github.io/pitchvision/web/) · [Analyze your own clip](GUIDE.md) · [Methods and evaluation](METHODS.md) · [Architecture](DESIGN.md)

![PitchVision showing the reconstructed tracking replay and mapped passing lanes](docs/replay.jpg)

## Try it in a minute

1. Press **Play**, then pause as the ball moves. Use **Previous frame** and **Next frame** to inspect the change.
2. Select a player. Turn on the passing layer. Each line represents a possible pass. A larger clearance means the nearest rival is farther from that segment.
3. Toggle territory and compare the two teams. The field is divided by distance to the nearest detected player. This is a geometry estimate. A defender can move before the ball arrives.
4. Choose **Open clip** for your own fixed overhead video. Mark the four corners clockwise from the top left. Processing stays in the browser. Without reference ball labels the app leaves possession unknown.

## From pixels to decisions

| Stage | Implementation | What you can learn |
| --- | --- | --- |
| Detection | [JavaScript and Canvas](web/tracker.mjs) group blue and white kit pixels | Why tuning to one match limits generalization |
| Tracking | Predict movement, match nearby observations and retire stale tracks | How occlusion causes identity changes |
| Calibration | Map four image corners onto a 105 × 68 m rectangle | How camera geometry affects distance estimates |
| Tactics | [Voronoi cells and segment distances](web/tactics.mjs) | How spatial assumptions change the apparent options |

On the last 110 frames of one sampled clip, the tracker matched 2,332 of 2,420 labeled player positions within eight pixels. **Precision was 93.9% and recall was 96.4%, with 10 ID changes.** The first 40 frames informed tuning. These figures measure detection on one clip. They do not measure pass quality or possession accuracy.

## Run locally

```sh
python3 -m http.server 3018 --bind 127.0.0.1 --directory web
```

Visit [PitchVision locally](http://127.0.0.1:3018/). Run `node --test` for the offline checks. The optional [reproduction guide](METHODS.md) covers the macOS frame sampler and evaluation.

## Study credit

The public replay redraws measured track positions. No match video or extracted images are distributed. The ball position comes from annotations. Player positions are outputs of the detector.

The [SoccerTrack dataset](https://www.kaggle.com/datasets/atomscott/soccertrack) by Scott et al. (2022) is listed under LGPL 3.0. The derived [study data](web/tracks.json) includes sampled ball labels and computed tracks, possession and validation results. See [analysis source](analysis/study.mjs), [data license](COPYING.LESSER), [accompanying GPL terms](COPYING) and [Geist license](web/geist.LICENSE.txt).

