$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot/..
New-Item -ItemType Directory -Path build/fixtures -Force | Out-Null
Set-Location -LiteralPath build/fixtures
@'
;FFMETADATA1
title=Winter at the Glasshouse
artist=Erin Wells
[CHAPTER]
TIMEBASE=1/1000
START=0
END=12000
title=The invitation
[CHAPTER]
TIMEBASE=1/1000
START=12000
END=42000
title=Two keys
'@ | Set-Content -Encoding ASCII chapters.txt
ffmpeg -loglevel error -y -f lavfi -i 'sine=frequency=350:duration=42' -i chapters.txt -map_metadata 1 -map_chapters 1 -c:a aac 'Glasshouse #1.m4b'
foreach($n in 1,2,10) {
  ffmpeg -loglevel error -y -f lavfi -i 'sine=frequency=260:duration=5' -metadata 'album=The Last Harbour' -metadata 'artist=J. D. Harlow' -metadata "title=Chapter $n" -metadata "track=$n" "Harbour $n.mp3"
}
$volume=0
foreach($name in 'Kingfisher','The Lost Coast','The Mapmakers','Salt & Stone','To the Lighthouse','The Very Long Night and Other Stories') {
  $volume++
  $series = if ($volume -le 4) { @('-metadata','series=The Islands','-metadata',"series_index=$volume") } else { @() }
  ffmpeg -loglevel error -y -f lavfi -i 'sine=frequency=280:duration=20' -metadata "title=$name" -metadata "artist=Alex Lee" @series "$name.mp3"
}
ffmpeg -loglevel error -y -f lavfi -i 'color=color=gold:size=500x500' -frames:v 1 'Sunset.jpg'
ffmpeg -loglevel error -y -f lavfi -i 'sine=frequency=400:duration=20' -i Sunset.jpg -map 0:a -map 1:v -id3v2_version 3 -c:v copy -disposition:v attached_pic -metadata 'title=Solstice' 'Art.mp3'
