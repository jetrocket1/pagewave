param([string]$Address,[string]$Adb,[switch]$CheckOnly)
$ErrorActionPreference='Stop'
$apk=Join-Path $PSScriptRoot 'Pagewave.apk'
if(!$Adb){$Adb=Join-Path $PSScriptRoot '..\build\android\platform-tools\platform-tools\adb.exe'}
if(!(Test-Path -LiteralPath $Adb)){$Adb=(Get-Command adb.exe -ErrorAction Stop).Source}
if(!(Test-Path -LiteralPath $apk)){throw 'Keep the APK and installer in the same folder.'}
Write-Host 'Pagewave for Fire TV   |   Local preview'
Write-Host 'For Android-based Fire OS 6 and later. Vega OS cannot run this APK.'
Write-Host 'On the Fire TV open Settings > My Fire TV > About > Network.'
if(!$Address){$Address=Read-Host 'Enter the Fire TV IP address (not the PC address)'}
$ip=[Net.IPAddress]::None
if(![Net.IPAddress]::TryParse($Address,[ref]$ip) -or $ip.ToString() -ne $Address -or
    $Address -notmatch '^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)'){
    throw 'Use the private IPv4 address of your own Fire TV, such as 192.168.1.42.'
}
if($CheckOnly){Write-Host 'Installer files and address OK. No connection made.';return}
$target=$Address+':5555'
Write-Host 'Check your TV for the debugging prompt and approve this PC.'
try{
    & $Adb connect $target
    if($LASTEXITCODE){throw 'Connection failed. Check ADB debugging and the TV address.'}
    $ready=$false
    for($i=0;$i -lt 30;$i++){
        $state=& $Adb devices
        if($state -match ('^'+[regex]::Escape($target)+'\s+device\s*$')){$ready=$true;break}
        Start-Sleep -Seconds 1
    }
    if(!$ready){throw 'TV did not authorise this PC. Check the IP address, ADB debugging and on-screen prompt.'}
    $model=(& $Adb -s $target shell getprop ro.product.model)
    $api=(& $Adb -s $target shell getprop ro.build.version.sdk)
    $features=(& $Adb -s $target shell pm list features)
    if($api -notmatch '^\d+$' -or [int]$api -lt 25 -or !($features -match 'feature:amazon.hardware.fire_tv')){
        throw 'The selected device did not identify as a compatible Fire TV. Nothing installed.'
    }
    if((Read-Host "Install and open Pagewave on $model at $Address (Y/N)") -ne 'Y'){return}
    $result=& $Adb -s $target install -r $apk
    $result | Write-Host
    if($LASTEXITCODE -or !($result -match 'Success')){throw 'The TV did not confirm installation. No existing app has been uninstalled.'}
    & $Adb -s $target shell am start -n app.pagewave.tv/.Main
    if($LASTEXITCODE){throw 'Installed. Open Pagewave from your TV apps.'}
    Write-Host 'Open Pagewave Connect on the PC, start sharing and follow the TV prompts.'
}finally{
    & $Adb disconnect $target
    Write-Host 'Turn off ADB debugging when finished.'
}
