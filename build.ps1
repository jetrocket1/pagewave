param([switch]$Test, [switch]$Package, [switch]$ConnectPreview)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
if($ConnectPreview -and ($Test -or $Package)){throw 'Choose only one build target.'}
$out = if ($Test) { 'build/preview' } elseif ($Package) { 'build/package' } elseif($ConnectPreview) { 'Pagewave Connect Preview' } else { 'Pagewave' }
New-Item -ItemType Directory -Force -Path 'build',"$out/app" | Out-Null
if (!(Test-Path 'build/sdk/lib/net462/Microsoft.Web.WebView2.Core.dll')) {
    $version = '1.0.4370.26'
    Invoke-WebRequest -UseBasicParsing "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -OutFile build/webview.zip
    if ((Get-FileHash build/webview.zip).Hash -ne '1C0DACAC84B70109B3FD42F90C53A0BA942ABC3A87590D7A4E0CCD86E4A06CF4') {
        throw 'WebView2 SDK checksum mismatch'
    }
    Expand-Archive -LiteralPath build/webview.zip -DestinationPath build/sdk -Force
}
Copy-Item build/sdk/lib/net462/Microsoft.Web.WebView2.Core.dll,build/sdk/lib/net462/Microsoft.Web.WebView2.WinForms.dll,build/sdk/runtimes/win-x64/native/WebView2Loader.dll,build/sdk/LICENSE.txt,build/sdk/NOTICE.txt $out
Copy-Item app/* "$out/app" -Force
if ($ConnectPreview) { Copy-Item docs/connect.md "$out/Start here.txt" -Force }
Add-Type -AssemblyName System.Drawing
$icon = [IO.BinaryWriter]::new([IO.File]::Create("$PSScriptRoot/build/book.ico"))
try {
    $icon.Write([byte[]](0,0,1,0,1,0,0,0,0,0,1,0,32,0))
    $bmp = [Drawing.Bitmap]::new(256,256)
    $g = [Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = 'AntiAlias'
    $green = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#193f37'))
    $g.FillRectangle($green,8,52,240,152)
    $g.FillRectangle($green,52,8,152,240)
    foreach ($x in 8,160) { foreach ($y in 8,160) { $g.FillEllipse($green,$x,$y,88,88) } }
    # The sidebar and Windows icon share the same filled paths in the 256-unit SVG.
    [xml]$logo = Get-Content -LiteralPath 'app/pagewave.svg' -Raw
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
    $green.Dispose()
    $g.Dispose()
    $stream = [IO.MemoryStream]::new()
    $bmp.Save($stream,[Drawing.Imaging.ImageFormat]::Png)
    $icon.Write([int]$stream.Length)
    $icon.Write([int]22)
    $icon.Write($stream.ToArray())
    $stream.Dispose()
    $bmp.Dispose()
} finally { $icon.Dispose() }
$extra = @('AssemblyInfo.cs','Connect.cs')
if ($ConnectPreview) { $extra += '/define:CONNECT_PREVIEW' }
if ($Test) { $extra += @('/define:TEST','tests\Smoke.cs','tests\ConnectTest.cs') }
& "$env:WINDIR/Microsoft.NET/Framework64/v4.0.30319/csc.exe" /nologo /target:winexe /platform:x64 /optimize+ /nowarn:0649 /win32icon:build/book.ico /win32manifest:app.manifest /out:"$out/Pagewave.exe" /r:System.Web.Extensions.dll /r:System.Web.dll /r:System.Security.dll /r:System.Net.Http.dll /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll /r:"$out/Microsoft.Web.WebView2.Core.dll" /r:"$out/Microsoft.Web.WebView2.WinForms.dll" Bookrest.cs Audio.cs Epub.cs Sources.cs Updates.cs Covers.cs @extra
if ($LASTEXITCODE -ne 0) { throw 'Compile failed' }
