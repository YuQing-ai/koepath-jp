param(
  [string]$TextbookRoot = "D:\07.日语口语",
  [string]$OutDir = ""
)

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
if (-not $OutDir) {
  $OutDir = Join-Path $ProjectRoot "data\covers"
}
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

# Load WinRT Windows.Data.Pdf APIs via .NET reflection compatible with PowerShell 5.1
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Data.Pdf.PdfPageRenderOptions, Windows.Data.Pdf, ContentType = WindowsRuntime]

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]

$asTaskAction = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction'
})[0]

function AwaitOp($WinRtTask, $ResultType) {
  $netTask = $asTaskGeneric.MakeGenericMethod($ResultType).Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  return $netTask.Result
}

function AwaitAct($WinRtTask) {
  $netTask = $asTaskAction.Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
}

function RenderCover([string]$PdfPath, [string]$OutPng) {
  if (-not (Test-Path -LiteralPath $PdfPath)) {
    Write-Warning "Missing PDF: $PdfPath"
    return
  }
  $file = AwaitOp ([Windows.Storage.StorageFile]::GetFileFromPathAsync($PdfPath)) ([Windows.Storage.StorageFile])
  $pdf = AwaitOp ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($file)) ([Windows.Data.Pdf.PdfDocument])
  $page = $pdf.GetPage(0)
  $opts = New-Object Windows.Data.Pdf.PdfPageRenderOptions
  $opts.DestinationWidth = 420
  $stream = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
  AwaitAct ($page.RenderToStreamAsync($stream, $opts))
  $stream.Seek(0)
  $netStream = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream)
  $fs = [System.IO.File]::Open($OutPng, [System.IO.FileMode]::Create)
  try {
    $netStream.CopyTo($fs)
  } finally {
    $fs.Close()
    $netStream.Close()
    $stream.Dispose()
    $page.Dispose()
  }
  Write-Output ("[OK] " + (Split-Path $OutPng -Leaf) + " (" + $pdf.PageCount + " pages)")
}

$books = @(
  @{ id = "plan-pdf"; rel = "日语口语10个月蜕变规划_COBOL云迁移赴日专版.pdf" },
  @{ id = "shadow-1"; rel = "02.《シャドーイング もっと話せる日本語》口语\シャドーイング もっと話せる日本語 初～中級編 (古本裕美, 迫田久美子).pdf" },
  @{ id = "shadow-2"; rel = "02.《シャドーイング もっと話せる日本語》口语\シャドーイング もっと話せる日本語 中～上級編 (古本裕美 , 迫田久美子) .pdf" },
  @{ id = "nihao-1"; rel = "01.《你好！日语》口语教材\你好！日语_ 1.pdf" },
  @{ id = "nihao-2"; rel = "01.《你好！日语》口语教材\你好！日语 _ 2.pdf" },
  @{ id = "dekiru-3"; rel = "01.《你好！日语》口语教材\できる日本語　中級 (嶋田和子) (Z-Library).pdf" },
  @{ id = "marugoto-a1-act"; rel = "03.《まるごと》口语系列教材全9本PDF（含音频）\Maruゴト 入門A1 かつどう.pdf" },
  @{ id = "marugoto-a1-comp"; rel = "03.《まるごと》口语系列教材全9本PDF（含音频）\Maruゴト 入門A1 りかい.pdf" },
  @{ id = "marugoto-a2-1-act"; rel = "03.《まるごと》口语系列教材全9本PDF（含音频）\Maruゴト初級1A2 かつどう.pdf" },
  @{ id = "marugoto-a2-1-comp"; rel = "03.《まるごと》口语系列教材全9本PDF（含音频）\Maruゴト 初級１A2 りかい.pdf" },
  @{ id = "marugoto-a2-2-act"; rel = "03.《まるごと》口语系列教材全9本PDF（含音频）\Maruゴト 初級2A2 かつどう.pdf" },
  @{ id = "marugoto-a2-2-comp"; rel = "03.《まるごと》口语系列教材全9本PDF（含音频）\Maruゴト 初级2A2 りかい.pdf" },
  @{ id = "marugoto-a2b1"; rel = "03.《まるごと》口语系列教材全9本PDF（含音频）\Maruゴト 初中級 A2B1 .pdf" },
  @{ id = "marugoto-b1-1"; rel = "03.《まるごと》口语系列教材全9本PDF（含音频）\Maruゴト文化 中級1.pdf" },
  @{ id = "marugoto-b1-2"; rel = "03.《まるごと》口语系列教材全9本PDF（含音频）\Maruゴト 中級２.pdf" }
)

foreach ($b in $books) {
  $pdfPath = Join-Path $TextbookRoot $b.rel
  $outPng = Join-Path $OutDir ($b.id + ".png")
  try {
    RenderCover -PdfPath $pdfPath -OutPng $outPng
  } catch {
    Write-Warning ("Failed " + $b.id + ": " + $_.Exception.Message)
  }
}
