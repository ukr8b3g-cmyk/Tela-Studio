param([Parameter(Mandatory)][string]$Archive,[Parameter(Mandatory)][string]$Destination)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$base = [IO.Path]::GetFullPath($Destination).TrimEnd('\') + '\'
$zip = [IO.Compression.ZipFile]::OpenRead($Archive)
try {
    foreach ($entry in $zip.Entries) {
        $name = $entry.FullName
        if ([IO.Path]::IsPathRooted($name) -or $name.Contains(':') -or
            (($name -split '[/\\]') -contains '..')) { throw 'Unsafe archive member' }
        $path = [IO.Path]::GetFullPath([IO.Path]::Combine($base,$name))
        if (-not $path.StartsWith($base,[StringComparison]::OrdinalIgnoreCase)) { throw 'Unsafe archive member' }
        if (-not $entry.Name) { [IO.Directory]::CreateDirectory($path) | Out-Null; continue }
        [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($path)) | Out-Null
        [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,$path,$false)
    }
} finally { $zip.Dispose() }
