# Checks an event reel from `hyperframes timeline --json` after an edit (references/events.md).
# Moments are the videos on lane 0; a caption `<id>-cap` must sit inside moment `<id>`.
# `end` is the value for #root's data-duration: the last moment's end, not the last row's.
# Event outputs keep clip sound on the <video> elements, so every audio row is the music bed.
.timeline.duration as $root
| [.timeline.tracks[].rows[]] as $rows
| ([$rows[] | select(.kind == "video" and .trackIndex == 0)] | sort_by(.absStart)) as $moments
| ($moments | map(.absEnd) | max // 0) as $end
| ($rows | map({key: .id, value: .}) | from_entries) as $byId
| {
    end: $end,
    order: [$moments[] | "\(.id) \(.absStart)-\(.absEnd)"],
    gaps: ([$moments[0] // empty | select(.absStart > 0.001) | "\(.id) starts at \(.absStart), not 0"]
      + [range(1; $moments | length) as $i
        | select(($moments[$i].absStart - $moments[$i - 1].absEnd | fabs) > 0.001)
        | "\($moments[$i - 1].id) ends \($moments[$i - 1].absEnd), \($moments[$i].id) starts \($moments[$i].absStart)"]),
    captions: [$rows[] | select(.id | strings | endswith("-cap"))
      | $byId[.id | rtrimstr("-cap")] as $m
      | select($m == null or .absStart < $m.absStart or .absEnd > $m.absEnd)
      | "\(.id) \(.absStart)-\(.absEnd) is outside \(if $m then "\($m.id) \($m.absStart)-\($m.absEnd)" else "a missing moment" end)"],
    music: [$rows[] | select(.kind == "audio")
      | select((.absEnd - $end | fabs) > 0.001)
      | "\(.id) ends \(.absEnd), the reel ends \($end)"],
    root: [select(($root - $end | fabs) > 0.001) | "#root lasts \($root), the reel ends \($end)"]
  }
| .ok = (.gaps == [] and .captions == [] and .music == [] and .root == [])
