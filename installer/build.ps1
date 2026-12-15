# Build the Windows x64 installer from a source checkout.
param(
    [string]$SigningThumbprint = $env:PAGEWAVE_SIGNING_THUMBPRINT,
    [string]$TimestampUrl = 'http://timestamp.digicert.com',
    [switch]$RequireSigning
)
$ErrorActionPreference = 'Stop'
if ($RequireSigning -and !$SigningThumbprint) { throw 'A trusted code-signing certificate thumbprint is required.' }
if ($SigningThumbprint) {
    $SigningThumbprint = $SigningThumbprint.Replace(' ','')
    if ($SigningThumbprint -notmatch '^[a-f0-9]{40}$') { throw 'Invalid certificate thumbprint.' }
    $cert = Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert | Where-Object { $_.Thumbprint -eq $SigningThumbprint }
    if (!$cert -or !$cert.HasPrivateKey -or !$cert.Verify()) { throw 'A valid, trusted code-signing identity with a private key is required in CurrentUser\My.' }
    $signTool = (Get-Command signtool.exe -ErrorAction SilentlyContinue).Source
    if (!$signTool) {
        $signTool = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\signtool.exe" |
            Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName
    }
    if (!$signTool) { throw 'Install the Windows SDK Signing Tools.' }
}
function Protect-PagewaveBinary([string]$Path) {
    if (!$SigningThumbprint) { return }
    & $signTool sign /sha1 $SigningThumbprint /s My /fd SHA256 /tr $TimestampUrl /td SHA256 /d Pagewave $Path
    if ($LASTEXITCODE) { throw "Signing failed for $Path" }
    & $signTool verify /pa /all /v $Path
    $signed = Get-AuthenticodeSignature -LiteralPath $Path
    if ($LASTEXITCODE -or $signed.Status -ne 'Valid' -or $signed.SignerCertificate.Thumbprint -ne $SigningThumbprint -or !$signed.TimeStamperCertificate) {
        throw "Signature verification failed for $Path"
    }
}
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

# The preview copies the whole app folder, while the installer uses a file list.
# Reject incomplete installers before producing an update.
$manifest = Get-Content -Raw -LiteralPath "$PSScriptRoot\Pagewave.iss"
foreach ($asset in Get-ChildItem -LiteralPath app -File) {
    $entry = 'Source: "{#Payload}\app\' + $asset.Name + '"; DestDir: "{app}\app"; Flags: ignoreversion'
    if (!$manifest.Contains($entry)) { throw "Missing installer entry for $($asset.Name)" }
}
& .\build.ps1 -Package
Protect-PagewaveBinary 'build/package/Pagewave.exe'
$version = (Get-Item 'build/package/Pagewave.exe').VersionInfo.ProductVersion
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw "Invalid release version $version" }
& $compiler /Q "$PSScriptRoot\Pagewave.iss"
if ($LASTEXITCODE -ne 0) { throw 'Installer compilation failed' }
$file = Get-Item "build/release/Pagewave-$version-Setup-x64.exe"
Protect-PagewaveBinary $file.FullName
$hash = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
"$hash  $($file.Name)" | Set-Content -LiteralPath ($file.FullName+'.sha256') -Encoding ascii
Write-Output "$($file.FullName) ($($file.Length) bytes)"
Write-Output "SHA256 $hash"
