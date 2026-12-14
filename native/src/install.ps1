$ErrorActionPreference = 'Stop'
# Windows PowerShell 5.1 providers do not accept verbatim drive prefixes.
function Get-UpdatePath([string]$path) {
  if ($path.StartsWith('\\?\UNC\')) { return '\\' + $path.Substring(8) }
  if ($path.StartsWith('\\?\')) { return $path.Substring(4) }
  return $path
}
$stage = Get-UpdatePath $env:VN_STAGE
$app = Get-UpdatePath $env:VN_APP
$next = Get-UpdatePath $env:VN_NEXT
if ((Split-Path $stage -Parent) -ne (Split-Path $app -Parent) -or (Split-Path $stage -Leaf) -notlike '.vocanomi-native-*') { exit 1 }
$previous = Join-Path $stage 'previous.exe'
$ready = Join-Path $stage 'healthy'
$owner = Get-Process -Id ([int]$env:VN_PID) -ErrorAction SilentlyContinue
if ($owner -and !$owner.WaitForExit(60000)) { exit 1 }
Set-Location -LiteralPath (Split-Path $app -Parent)
[Environment]::CurrentDirectory = (Split-Path $app -Parent)
try {
  [IO.File]::Replace($next, $app, $previous)
  $proc = Start-Process -FilePath $app -ArgumentList @('--native-ready', ('"' + $stage + '"')) -PassThru
  for ($i=0; $i -lt 120; $i++) {
    if (Test-Path -LiteralPath $ready) { Remove-Item -LiteralPath $stage -Recurse -Force; exit 0 }
    if ($proc.HasExited) { throw 'Startup failed' }
    Start-Sleep -Seconds 1
  }
} catch {
  if ($proc -and !$proc.HasExited) { exit 1 }
  if (Test-Path -LiteralPath $previous) { [IO.File]::Replace($previous, $app, (Join-Path $stage 'failed.exe')) }
  Start-Process -FilePath $app
  exit 1
}
