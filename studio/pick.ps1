param([ValidateSet('folder','model')][string]$Kind)
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Windows.Forms
$start=$env:TELA_PICK_START
if($start -and [IO.File]::Exists($start)){$start=[IO.Path]::GetDirectoryName($start)}
$owner=New-Object Windows.Forms.Form
$owner.TopMost=$true
$owner.ShowInTaskbar=$false
if($Kind -eq 'folder'){
  $dialog=New-Object Windows.Forms.FolderBrowserDialog
  if($start -and [IO.Directory]::Exists($start)){$dialog.SelectedPath=$start}
}else{
  $dialog=New-Object Windows.Forms.OpenFileDialog
  $dialog.Filter='Safetensors (*.safetensors)|*.safetensors'
  if($start -and [IO.Directory]::Exists($start)){$dialog.InitialDirectory=$start}
}
try{
  if($dialog.ShowDialog($owner) -eq [Windows.Forms.DialogResult]::OK){
    if($Kind -eq 'folder'){[Console]::Write($dialog.SelectedPath)}else{[Console]::Write($dialog.FileName)}
  }
}finally{$dialog.Dispose();$owner.Dispose()}

