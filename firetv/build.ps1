param([string]$Jdk,[string]$Sdk,[switch]$Test)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath "$PSScriptRoot\.."
$work="$PWD\build\android"
if(!$Jdk){$Jdk=(Get-ChildItem "$work\jdk" -Directory | Select-Object -First 1).FullName}
if($Sdk){$bt="$Sdk\build-tools\35.0.0"; $platform="$Sdk\platforms\android-35\android.jar"}
else{$bt="$work\build-tools\android-15"; $platform="$work\platform-35\android-35\android.jar"}
if(!(Test-Path "$Jdk\bin\javac.exe") -or !(Test-Path "$bt\aapt2.exe") -or !(Test-Path $platform)){
    throw 'Provide -Jdk and -Sdk paths to JDK 17 and Android SDK with API 35 and build tools 35.0.0.'
}
function Invoke-BuildStep {
    $file=$args[0]
    $parameters=$args[1..($args.Length-1)]
    & $file @parameters
    if($LASTEXITCODE -ne 0){throw "Build step failed: $file"}
}
$java="$Jdk\bin\java.exe"
if($Test){
    if(!(Test-Path build/fixtures/read.epub)){
        New-Item -ItemType Directory -Force build/fixtures | Out-Null
        & .\tests\epub.ps1
    }
    $json="$work\json.jar"
    if((Get-FileHash $json).Hash -ne '3EA61B2A06E31EDF1C91134FE9106B0EBB16628BE169F3DB75BC7A2B06B45796'){throw 'Expected org.json 20250517 for JVM test.'}
    New-Item -ItemType Directory -Force "$work\test" | Out-Null
    Invoke-BuildStep "$Jdk\bin\javac.exe" -encoding UTF-8 -cp $json -d "$work\test" firetv/src/Connect.java firetv/src/BookRequests.java tests/BookRequestsTest.java firetv/src/ServerHealth.java firetv/src/TVShelf.java firetv/src/ReadingPages.java firetv/src/Epub.java firetv/src/ProfileGrid.java firetv/src/Provider.java firetv/src/Offline.java firetv/src/AacHeader.java tests/FireTest.java tests/ProviderTest.java tests/AacHeaderTest.java tests/ProviderSessionTest.java
    Invoke-BuildStep $java -cp "$work\test;$json" app.pagewave.tv.BookRequestsTest
    Invoke-BuildStep $java -cp "$work\test;$json" app.pagewave.tv.ProviderSessionTest
    Invoke-BuildStep $java -cp "$work\test;$json" app.pagewave.tv.AacHeaderTest
    Invoke-BuildStep $java -cp "$work\test;$json" app.pagewave.tv.ProviderTest
    Invoke-BuildStep $java -cp "$work\test;$json" app.pagewave.tv.FireTest
    exit 0
}
$out="$PWD\Pagewave TV"
$temp="$work\apk-$([guid]::NewGuid().ToString('N'))"
$res="$temp\res\drawable-nodpi"
New-Item -ItemType Directory -Force $out,$res,"$temp\gen","$temp\classes","$temp\dex" | Out-Null
if(!(Test-Path build/book.ico)){throw 'Build the Pagewave Connect preview first to generate the Windows icon.'}
Add-Type -AssemblyName System.Drawing
# build.ps1 embeds one 256px PNG in the ICO. GDI+ Icon.ToBitmap cannot read it.
$bytes=[IO.File]::ReadAllBytes("$PWD\build\book.ico")
$icon=[IO.MemoryStream]::new($bytes,[BitConverter]::ToInt32($bytes,18),[BitConverter]::ToInt32($bytes,14))
$mark=[Drawing.Image]::FromStream($icon)
$mark.Save("$res\icon.png",[Drawing.Imaging.ImageFormat]::Png)
$banner=[Drawing.Bitmap]::new(320,180)
$g=[Drawing.Graphics]::FromImage($banner)
$g.Clear([Drawing.ColorTranslator]::FromHtml('#0b0d12'))
$g.SmoothingMode=[Drawing.Drawing2D.SmoothingMode]::AntiAlias
$gold=[Drawing.Pen]::new([Drawing.Color]::FromArgb(95,255,210,141),1)
for($line=0;$line -lt 9;$line++){
    $g.DrawBezier($gold,-5,(55+$line*5),112,(0+$line*3),174,(161-$line*7),331,(35+$line*6))
}
$gold.Dispose()
$g.InterpolationMode=[Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.TextRenderingHint=[Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$g.DrawImage($mark,110,12,100,100)
$font=[Drawing.Font]::new('Georgia',40,[Drawing.GraphicsUnit]::Pixel)
$brush=[Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#fff0cb'))
$width=$g.MeasureString('Pagewave',$font).Width
$g.DrawString('Pagewave',$font,$brush,[single]((320-$width)/2),[single]104)
$banner.Save("$res\banner.png",[Drawing.Imaging.ImageFormat]::Png)
$g.Dispose();$font.Dispose();$brush.Dispose();$banner.Dispose();$mark.Dispose();$icon.Dispose()
Invoke-BuildStep node firetv/portraits.cjs $temp
Invoke-BuildStep "$bt\aapt2.exe" compile --dir "$temp\res" -o "$temp\compiled.zip"
Invoke-BuildStep "$bt\aapt2.exe" link -o "$temp\base.apk" -I $platform --manifest firetv/AndroidManifest.xml --java "$temp\gen" "$temp\compiled.zip"
$sources=(Get-ChildItem firetv/src,"$temp\gen" -Recurse -Filter *.java).FullName
Invoke-BuildStep "$Jdk\bin\javac.exe" -encoding UTF-8 -source 8 -target 8 -bootclasspath "$platform;$bt\core-lambda-stubs.jar" -d "$temp\classes" @sources
Invoke-BuildStep "$Jdk\bin\jar.exe" cf "$temp\app.jar" -C "$temp\classes" .
Invoke-BuildStep $java -cp "$bt\lib\d8.jar" com.android.tools.r8.D8 --min-api 25 --lib $platform --output "$temp\dex" "$temp\app.jar"
Invoke-BuildStep "$Jdk\bin\jar.exe" uf "$temp\base.apk" -C "$temp\dex" classes.dex
Invoke-BuildStep "$bt\zipalign.exe" -f 4 "$temp\base.apk" "$temp\aligned.apk"
# Reuse the local development identity for in-place upgrades. Kept outside the output folder.
$keys="$PSScriptRoot\.local"
New-Item -ItemType Directory -Force $keys | Out-Null
$key="$keys\preview.p12"
$pass="$keys\password"
if(!(Test-Path $key)){
    $random=[byte[]]::new(32)
    $rng=[Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($random);$rng.Dispose()
    [IO.File]::WriteAllText($pass,[Convert]::ToBase64String($random))
    Invoke-BuildStep "$Jdk\bin\keytool.exe" -genkeypair -keystore $key '-storepass:file' $pass '-keypass:file' $pass -alias pagewave -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Pagewave Local Preview'
}
Invoke-BuildStep $java -jar "$bt\lib\apksigner.jar" sign --ks $key --ks-pass "file:$pass" --v4-signing-enabled false --out "$temp\Pagewave.apk" "$temp\aligned.apk"
Invoke-BuildStep $java -jar "$bt\lib\apksigner.jar" verify --verbose "$temp\Pagewave.apk"
Invoke-BuildStep "$bt\zipalign.exe" -c 4 "$temp\Pagewave.apk"
Copy-Item -LiteralPath "$temp\Pagewave.apk" -Destination "$out\Pagewave.apk" -Force
Copy-Item -LiteralPath "$res\banner.png" -Destination "$out\banner.png" -Force
if(Test-Path docs/firetv.md){Copy-Item docs/firetv.md "$out\Start here.txt" -Force}
Copy-Item firetv/install.ps1 "$out\install.ps1" -Force
Copy-Item firetv/install.cmd "$out\Install on Fire TV.cmd" -Force
(Get-FileHash "$out\Pagewave.apk").Hash
