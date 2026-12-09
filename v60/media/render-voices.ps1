param([string]$Ids = '')
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime] | Out-Null
[Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime] | Out-Null
[Windows.Media.SpeechSynthesis.SpeechSynthesisStream, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime] | Out-Null
$taskMethod = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
function Await-WinRT($Operation, $ResultType) {
 $task = $taskMethod.MakeGenericMethod($ResultType).Invoke($null,@($Operation))
 $task.Wait()
 return $task.Result
}
$baseDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$destination = Join-Path $baseDir 'voices'
[System.IO.Directory]::CreateDirectory($destination) | Out-Null
$definition = Get-Content -LiteralPath (Join-Path $baseDir 'voice-lines.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$synth = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
$synth.Voice = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object { $_.Language -eq 'ko-KR' } | Select-Object -First 1
if (-not $synth.Voice) { throw 'Korean voice is unavailable.' }
$selectedIds = @($Ids -split ',' | Where-Object { $_ })
foreach ($line in $definition.lines) {
 if ($selectedIds.Count -gt 0 -and $line.id -notin $selectedIds) { continue }
 $pitch = if ($line.kind -eq 'announcement') {'-2st'} elseif($line.kind -eq 'help') {'-1st'} else {'-3st'}
 $rate = if ($line.kind -eq 'announcement') {'-9%'} elseif($line.id -like 'Subject048*') {'-5%'} elseif($line.id -like 'Intro*') {'-3%'} elseif($line.id -eq 'YoonseoEscapeNow') {'+3%'} else {'-1%'}
 if ($line.ssmlPitch) { $pitch = $line.ssmlPitch }
 if ($line.ssmlRate) { $rate = $line.ssmlRate }
 $escaped = [System.Security.SecurityElement]::Escape($line.spokenText)
 $ssml = '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="ko-KR"><prosody rate="'+$rate+'" pitch="'+$pitch+'">'+$escaped+'</prosody></speak>'
 $stream = Await-WinRT ($synth.SynthesizeSsmlToStreamAsync($ssml)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
 $reader = New-Object Windows.Storage.Streams.DataReader($stream)
 $size = [uint32]$stream.Size
 Await-WinRT ($reader.LoadAsync($size)) ([uint32]) | Out-Null
 $bytes = New-Object byte[] $size
 $reader.ReadBytes($bytes)
 [System.IO.File]::WriteAllBytes((Join-Path $destination ($line.id+'.wav')),$bytes)
 $reader.Dispose();$stream.Dispose()
 Write-Output ($line.id+' '+$size)
}
$synth.Dispose()

Write-Output ('Run python finish-voices.py '+$Ids+' once to trim silence and update metadata.')
