# PitchVision

Inspect a football clip, track players and assess possession in a calibrated pitch view. [Design](DESIGN.md) · [Font license](web/geist.LICENSE.txt).

Run `python3 -m http.server 3018 --bind 127.0.0.1 --directory web` and open [PitchVision](http://127.0.0.1:3018/). Use `node --test` for the offline tests. Stop with Control-C.

## Local study

The [SoccerTrack dataset](https://www.kaggle.com/datasets/atomscott/soccertrack) by [Scott et al., CVPR Workshops 2022](https://github.com/keisuke198619/SoccerTrack) provides the unmarked drone footage and reference labels. The analysis uses D_20220220_1_0000_0030. To reproduce from source on macOS, fetch the original assets under the dataset terms and follow [Methods](METHODS.md). Keep the downloads and JPEG frames local. Use only footage you have permission to analyze.

```sh
mkdir -p .analysis web/frames
curl -fsSL 'https://api.kaggle.com/v1/datasets/download/atomscott/soccertrack/top_view%2Fvideos%2FD_20220220_1_0000_0030.mp4' -o .analysis/video.zip
unzip -p .analysis/video.zip > web/sample.mp4
echo '26c3b4016b943219855f2006d4083744a00f2e5f4770bc63a595ae378c444eda  web/sample.mp4' | shasum -a 256 -c -
curl -fsSL 'https://api.kaggle.com/v1/datasets/download/atomscott/soccertrack/top_view%2Fannotations%2FD_20220220_1_0000_0030.csv' -o .analysis/labels.csv
```

## Review a play

The sample review opens at 14.4 seconds. Use **Enlarge tracks** to put the reconstructed camera view first. **Enlarge pitch** brings back the analysis board. Neither operation changes the frame. Press Space to play or pause. Use the arrow keys to move one sample at a time or drag the control strip. Select a player in the image, on the tactical map or in the track selector to see the linked position. The blue, white and gray timeline indicates estimated control by blue, white or neither. A gray segment means uncertain control.

The sample uses reference ball labels and a color-based player tracker. The [validation results](METHODS.md) cover this one clip. Track numbers can change. A track is not a player identity.

## Inspect a passing lane

The territory layer shows the nearest detected player to each point. The area bar uses the full field and both teams, even with one team hidden. The possession bar uses the entire clip and includes unknown intervals. The quantities answer different questions.

The passing layer follows the estimated carrier. Select a player to explore a hypothetical move from their current position, even in a clip without ball labels. The brightest line marks the greatest clearance. Each number is the shortest gap from an opponent to the straight segment in meters. Turn the layers off independently to compare with the tracks. See [methods](METHODS.md) for assumptions.

## Analyze a local video

Use **Open clip** with a fixed overhead view and blue and white kits. Click the corners clockwise from the top left. Check the outline and select **Analyze clip**. The browser samples up to 30 seconds at five samples per second. The video stays in the browser. Imported clips do not have annotated ball positions, so possession remains unknown. Export JSON includes positions and calibration, without images or video. Opening a new clip or reloading clears the imported analysis.

The source archive omits the video and generated playback frames. Use the steps above to recreate the sample, or use **Open clip** directly. The public study redraws the recorded positions on a calibrated field. Only user-selected clips show the original frames.

