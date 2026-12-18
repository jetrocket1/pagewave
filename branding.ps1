# Render Pagewave's filled SVG paths to platform icons. Use -Refresh to update tracked assets.
param([switch]$Refresh)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
[xml]$logo=Get-Content -LiteralPath "$PSScriptRoot/app/pagewave.svg" -Raw
$build=New-Item -ItemType Directory -Force -Path "$PSScriptRoot/build"
$pine=[Drawing.ColorTranslator]::FromHtml('#003a31')

function New-PagewaveArtwork([bool]$square) {
    $bmp=[Drawing.Bitmap]::new(1024,1024)
    $g=[Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode='AntiAlias'
    $g.ScaleTransform(4,4)
    if($square){$g.Clear($pine)}
    else {
        $green=[Drawing.SolidBrush]::new($pine)
        $g.FillRectangle($green,6,50,244,156)
        $g.FillRectangle($green,50,6,156,244)
        foreach ($x in 6,162) { foreach ($y in 6,162) { $g.FillEllipse($green,$x,$y,88,88) } }
        $green.Dispose()
    }
    foreach ($shape in $logo.svg.path) {
        $path = [Drawing.Drawing2D.GraphicsPath]::new()
        $paint = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($shape.fill))
        try {
            $tokens = $shape.d -split ' '
            $i = 0
            while ($i -lt $tokens.Length) {
                $op = $tokens[$i++]
                switch ($op) {
                    'M' { $x=[int]$tokens[$i++]; $y=[int]$tokens[$i++]; $path.StartFigure() }
                    'L' {
                        $nx=[int]$tokens[$i++]; $ny=[int]$tokens[$i++]
                        $path.AddLine($x,$y,$nx,$ny)
                        $x=$nx; $y=$ny
                    }
                    'C' {
                        $x1=[int]$tokens[$i++]; $y1=[int]$tokens[$i++]
                        $x2=[int]$tokens[$i++]; $y2=[int]$tokens[$i++]
                        $nx=[int]$tokens[$i++]; $ny=[int]$tokens[$i++]
                        $path.AddBezier($x,$y,$x1,$y1,$x2,$y2,$nx,$ny)
                        $x=$nx; $y=$ny
                    }
                    'Z' { $path.CloseFigure() }
                    default { throw "Unsupported logo path command $op" }
                }
            }
            $g.FillPath($paint,$path)
        } finally { $paint.Dispose(); $path.Dispose() }
    }

    $g.Dispose()
    return $bmp
}

function Get-PagewavePng($art,[int]$size) {
    $bmp=[Drawing.Bitmap]::new($size,$size)
    $g=[Drawing.Graphics]::FromImage($bmp)
    $stream=[IO.MemoryStream]::new()
    try{
        $g.InterpolationMode='HighQualityBicubic'
        $g.PixelOffsetMode='Half'
        $g.DrawImage($art,0,0,$size,$size)
        $bmp.Save($stream,[Drawing.Imaging.ImageFormat]::Png)
        return ,$stream.ToArray()
    } finally {$stream.Dispose();$g.Dispose();$bmp.Dispose()}
}

$art=New-PagewaveArtwork $false
$icon=[IO.BinaryWriter]::new([IO.File]::Create("$build/book.ico"))
try {
    $sizes=256,128,64,48,32,24,20,16
    $icon.Write([uint16]0);$icon.Write([uint16]1);$icon.Write([uint16]$sizes.Count)
    $offset=6+16*$sizes.Count
    $images=@{}
    foreach ($size in $sizes) {
        $images[$size]=Get-PagewavePng $art $size
        $icon.Write([byte]($size%256));$icon.Write([byte]($size%256))
        $icon.Write([uint16]0);$icon.Write([uint16]1);$icon.Write([uint16]32)
        $icon.Write([int]$images[$size].Length);$icon.Write([int]$offset)
        $offset+=$images[$size].Length
    }
    foreach ($size in $sizes){$icon.Write([byte[]]$images[$size])}
    [IO.File]::WriteAllBytes("$build/pagewave.png",$images[256])
} finally {$icon.Dispose();$art.Dispose()}

if($Refresh){
    # Inline SVG paths allow animated groups in offline WebView2 and Safari alike.
    $parts=@()
    foreach($part in $logo.svg.path){$parts+=,@([string]$part.fill,[string]$part.d)}
    if($parts.Count -ne 12){throw 'Check fox layers before regenerating the mascot'}
    $file="$PSScriptRoot/app/fox.js"
    $script=[IO.File]::ReadAllText($file)
    $data=ConvertTo-Json -InputObject $parts[0..8] -Compress
    $script=$script -replace '(?s)/\* fox paths \*/.*?/\* end fox paths \*/',('/* fox paths */'+$data+'/* end fox paths */')
    [IO.File]::WriteAllText($file,$script)

    $square=New-PagewaveArtwork $true
    try{[IO.File]::WriteAllBytes("$PSScriptRoot/app/companion.png",(Get-PagewavePng $square 256))}
    finally{$square.Dispose()}
    $banner="$PSScriptRoot/docs/images/pagewave.svg"
    $svg=[IO.File]::ReadAllText($banner)
    $paths=($logo.svg.path | ForEach-Object {'      <path fill="'+$_.fill+'" d="'+$_.d+'"/>'}) -join [char]10
    $match='(?s)(<g transform="translate\(38 40\) scale\(\.73\)">).*?(    </g>)'
    if($svg -notmatch $match){throw 'Cannot find the GitHub logo group'}
    $svg=$svg -replace $match,('$1'+[char]10+$paths+[char]10+'$2')
    [IO.File]::WriteAllText($banner,$svg)
}
