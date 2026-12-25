# Match review

The actual frame anchors the interface. Align a tactical pitch and inspector alongside it, with the frame and timeline linked as in Touchline. Use deep graphite and mint on the video, team colors and clear markers for uncertainty.

```mermaid
flowchart LR
  Video[Local video] --> Pixels[Decoded frames]
  Pixels --> Detection --> Tracking
  Tracking --> Calibration --> Pitch[Tactical pitch]
  Tracking --> Overlay
  Ball[Ball evidence] --> Possession
  Pitch --> Possession --> Summary
  Tracking --> Export
  Pitch --> Cells[Voronoi areas]
  Pitch --> Routes[Passing clearances]
  Possession --> Routes
  Cells --> Board[Linked tactical board]
  Routes --> Board
  Video --> Board
```

## Dashboard interaction

A pointer over a player identifies the same track on the projected pitch and the original frame. Hover does not commit selection, enable hidden overlays or create positions for missing tracks. The permanent selection ring and the keyboard track picker retain their roles.

The tactical studio pairs a large illuminated turf diagram with an inset drone replay. Depth and shadows are presentational. All distances use the underlying calibrated field. A single selected frame updates the player tokens, the matching camera overlay, the territory and the lane ranking. Swapping views moves the same nodes and retains event handlers. On phones the tactical pitch lies flat for readability. Reduced motion keeps the trajectories and static passing lines while removing the moving dashes.

## Studio pass

Turn camera enlargement into a spatial swap between the tactical view and the source. Anchor both views so an analyst can follow a player between them. Preserve exact frame timing, territory data and track selection. Check both directions and next frame. Use existing native controls, local assets and the same action from touch and keyboard. Keep the target readable if an effect is cancelled. Reduced motion shows the final state directly.

When the views are far apart, a short reveal replaces the swap. The passing lines extend from the selected player in rank order only while paused.
