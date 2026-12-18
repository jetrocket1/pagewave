#define Payload "..\build\package"
#define Version GetStringFileInfo(Payload + "\Pagewave.exe", "ProductVersion")
#define Project "https://github.com/jetrocket1/pagewave"
#define FFmpeg "ffmpeg-9.1-essentials_build"
#define FFmpegURL "https://github.com/GyanD/codexffmpeg/releases/download/9.1/" + FFmpeg + ".7z"
#define FFmpegSHA "835b9a733445ba7a56a37a26cf7bde84e2f3ce7da2a8ec984276bb2abb1b922c"

[Setup]
AppId={{61817B68-88D7-41FC-9E97-F24AF0B55790}
AppName=Pagewave
AppVersion={#Version}
AppPublisher=jetrocket1
AppPublisherURL={#Project}
AppUpdatesURL={#Project}/releases
AppSupportURL={#Project}/issues
VersionInfoVersion={#Version}.0
VersionInfoDescription=Pagewave Setup
VersionInfoProductName=Pagewave
DefaultDirName={localappdata}\Programs\Pagewave
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
CloseApplications=yes
RestartApplications=no
DisableProgramGroupPage=yes
DisableDirPage=auto
DisableWelcomePage=no
AllowNoIcons=yes
WizardStyle=modern dynamic
SetupIconFile=..\build\book.ico
UninstallDisplayIcon={app}\Pagewave.exe
OutputDir=..\build\release
OutputBaseFilename=Pagewave-{#Version}-Setup-x64
Compression=lzma2
SolidCompression=yes
ArchiveExtraction=enhanced/nopassword
SetupLogging=no
ChangesAssociations=no

[Messages]
WelcomeLabel1=Welcome to Pagewave
WelcomeLabel2=Set up Pagewave {#Version} for your Windows account. Your existing books, shelves and listening positions will be preserved.%n%nIf needed, Setup downloads FFmpeg audio tools and the Microsoft Edge WebView2 Runtime. Keep your PC online during installation.
FinishedLabel=Pagewave is ready. Open it from the Start menu to add audiobooks and read along with an EPUB.

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked

[Files]
Source: "..\build\book.ico"; DestDir: "{app}"; DestName: "Pagewave-fox.ico"; Flags: ignoreversion
Source: "{#Payload}\Pagewave.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#Payload}\WebView2Loader.dll"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#Payload}\Microsoft.Web.WebView2.Core.dll"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#Payload}\Microsoft.Web.WebView2.WinForms.dll"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#Payload}\LICENSE.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#Payload}\NOTICE.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#Payload}\app\index.html"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\app.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\welcome.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\fox.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\fox.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\personal.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\atmosphere.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\habits.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\celebrate.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\wrapped.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\insights.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\journey-sync.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\rating-sync.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\journal.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\journey.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\charts.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\tools.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\settings.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\settings.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\covers.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\covers.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\appearance.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\appearance.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\journey.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\coastline.svg"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\pagewave.svg"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\updates.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\features.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\intelligence.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\explore.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\explore.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\requests.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\series-picker.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\features.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\requests.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\connections.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\audiobookshelf.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\audiobookshelf.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\library.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\reader.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\codex.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\extras.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\discovery.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\timing.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\sidebar.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\sidebar.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\connect.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\connect.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\tv.html"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\tv.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\companion.webmanifest"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\companion.png"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\tv.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\desk.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\desk.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\player.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\player-tools.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\waveform.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\listen.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\sound.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\studio.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\captions.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\story-scenes.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\environments.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\environments.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\navigation.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\edition.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\edition.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\navigation.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\portraits.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\profiles.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\profiles.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\listen.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\player.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\bookcase.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\bookcase.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\ornaments.js"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\wood.svg"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\style.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\reading.css"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#Payload}\app\shelf.svg"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "..\build\installer\MicrosoftEdgeWebview2Setup.exe"; Flags: dontcopy
Source: "{tmp}\{#FFmpeg}\bin\ffmpeg.exe"; DestDir: "{app}"; Flags: external ignoreversion; ExternalSize: 112000000; Check: InstallAudioTools
Source: "{tmp}\{#FFmpeg}\bin\ffprobe.exe"; DestDir: "{app}"; Flags: external ignoreversion; ExternalSize: 112000000; Check: InstallAudioTools
Source: "{tmp}\{#FFmpeg}\LICENSE"; DestDir: "{app}"; DestName: "FFmpeg-LICENSE.txt"; Flags: external ignoreversion; ExternalSize: 36000; Check: InstallAudioTools

[Icons]
Name: "{userprograms}\Pagewave"; Filename: "{app}\Pagewave.exe"; IconFilename: "{app}\Pagewave-fox.ico"; WorkingDir: "{app}"; Comment: "Listen to audiobooks and read along"
Name: "{userdesktop}\Pagewave"; Filename: "{app}\Pagewave.exe"; IconFilename: "{app}\Pagewave-fox.ico"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\Pagewave.exe"; Description: "{cm:LaunchProgram,Pagewave}"; WorkingDir: "{app}"; Flags: nowait postinstall skipifsilent

[Code]
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usUninstall then
    RegDeleteValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Run', 'PagewaveConnect');
end;
const
  RuntimeKey = 'SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}';
var
  Downloads: TDownloadWizardPage;
  NeedTools: Boolean;

function RuntimePresent(Root: Integer): Boolean;
var
  Version: String;
begin
  Result := RegQueryStringValue(Root, RuntimeKey, 'pv', Version) and
    (Version <> '') and (Version <> '0.0.0.0');
end;

function HasWebView: Boolean;
begin
  Result := RuntimePresent(HKLM32) or RuntimePresent(HKCU);
end;

function InitializeSetup: Boolean;
var
  Release: Cardinal;
begin
  Result := RegQueryDWordValue(HKLM32, 'SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full', 'Release', Release) and
    (Release >= 528040);
  if not Result then
    SuppressibleMsgBox('Pagewave requires .NET Framework 4.8 or later. Install it through Windows Update and run Setup again.', mbError, MB_OK, IDOK);
end;

procedure InitializeWizard;
begin
  Downloads := CreateDownloadPage('Setting up audio tools', 'Downloading and verifying FFmpeg from GitHub...', nil);
  Downloads.ShowBaseNameInsteadOfUrl := True;
  NeedTools := (FileSearch('ffprobe.exe', GetEnv('PATH')) = '') or
               (FileSearch('ffmpeg.exe', GetEnv('PATH')) = '');
end;

function InstallAudioTools: Boolean;
begin
  Result := NeedTools;
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  ExitCode: Integer;
begin
  Result := '';
  if not HasWebView then begin
    ExtractTemporaryFile('MicrosoftEdgeWebview2Setup.exe');
    if (not Exec(ExpandConstant('{tmp}\MicrosoftEdgeWebview2Setup.exe'), '/silent /install', '', SW_HIDE, ewWaitUntilTerminated, ExitCode)) or
       (not HasWebView) then begin
      Result := 'WebView2 installation failed. Check your connection or install the Microsoft Edge WebView2 Evergreen Runtime and retry.';
      Exit;
    end;
  end;

  if NeedTools and (not FileExists(ExpandConstant('{tmp}\{#FFmpeg}\bin\ffprobe.exe'))) then begin
    Downloads.Clear;
    Downloads.Add('{#FFmpegURL}', '{#FFmpeg}.7z', '{#FFmpegSHA}');
    Downloads.Show;
    try
      try
        Downloads.Download;
        Downloads.SetText('Extracting audio tools...', '');
        ExtractArchive(ExpandConstant('{tmp}\{#FFmpeg}.7z'), ExpandConstant('{tmp}'), '', True, nil);
      except
        Result := 'Could not prepare FFmpeg. Check your internet connection and retry. ' + GetExceptionMessage;
      end;
    finally
      Downloads.Hide;
    end;
  end;
end;
