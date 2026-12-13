# Build the Windows x64 installer from a source checkout.
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$tools = Join-Path $PWD 'build\installer'
New-Item -ItemType Directory -Path $tools -Force | Out-Null
$compiler = Join-Path $tools 'Inno\ISCC.exe'
function Assert-PagewavePublisher([string]$File, [string]$Publisher) {
    $signature = Get-AuthenticodeSignature -LiteralPath $File
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.GetNameInfo('SimpleName', $false) -ne $Publisher) {
        throw "Unexpected signature on $File"
    }
}

if (!(Test-Path -LiteralPath $compiler)) {
    $setup = Join-Path $tools 'innosetup-6.7.4.exe'
    if (!(Test-Path -LiteralPath $setup)) {
        Invoke-WebRequest -UseBasicParsing 'https://github.com/jrsoftware/issrc/releases/download/is-6_7_4/innosetup-6.7.4.exe' -OutFile $setup
    }
    if ((Get-FileHash -LiteralPath $setup).Hash -ne 'A549929319F9120716677C685535CA4671E4B937B5FDC87E2585F32D8EB30E8C') {
        throw 'Inno Setup checksum mismatch'
    }
    Assert-PagewavePublisher $setup 'Pyrsys B.V.'
    $argsList = @('/CURRENTUSER','/PORTABLE=1','/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/NOICONS',('/DIR="'+$tools+'\Inno"'))
    $proc = Start-Process -FilePath $setup -ArgumentList $argsList -WindowStyle Hidden -Wait -PassThru
    if ($proc.ExitCode -ne 0) { throw "Compiler extraction failed ($($proc.ExitCode))" }
}

$bootstrap = Join-Path $tools 'MicrosoftEdgeWebview2Setup.exe'
if (!(Test-Path -LiteralPath $bootstrap)) {
    Invoke-WebRequest -UseBasicParsing 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -OutFile $bootstrap
}
Assert-PagewavePublisher $bootstrap 'Microsoft Corporation'

& .\build.ps1 -Package
$version = (Get-Item 'build/package/Pagewave.exe').VersionInfo.ProductVersion
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw "Invalid release version $version" }
& $compiler /Q "$PSScriptRoot\Pagewave.iss"
if ($LASTEXITCODE -ne 0) { throw 'Installer compilation failed' }
$file = Get-Item "build/release/Pagewave-$version-Setup-x64.exe"
$hash = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
"$hash  $($file.Name)" | Set-Content -LiteralPath ($file.FullName+'.sha256') -Encoding ascii
Write-Output "$($file.FullName) ($($file.Length) bytes)"
Write-Output "SHA256 $hash"
