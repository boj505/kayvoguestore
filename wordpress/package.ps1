$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$dir = 'kayvogue-sync-private'
$assets = "$dir/store/assets"
Copy-Item wordpress/*.php $dir
Copy-Item wordpress/loader.js $dir
$index = "$dir/store/index.html"
if (!(Test-Path $index)) {throw 'Run npm run build:store in frontend first.'}
$prefix = '/wp-content/plugins/kayvogue-sync-private/store/'
$cdn = '//kayvoguestore.vercel.app/'
$html = (Get-Content -Raw $index).Replace($prefix+'logo.png',$cdn+'logo.png')
Set-Content -LiteralPath $index -Value $html -Encoding utf8NoBOM -NoNewline
$files = @("$dir/customer.php","$dir/payments.php","$dir/storefront.php","$dir/kayvogue-sync.php","$dir/loader.js",$index)
foreach ($file in Get-ChildItem -LiteralPath $assets -File) {
    if ($file.Extension -notin '.js','.css','.woff2') {continue}
    if ($file.Extension -in '.css','.js') {
        $body = Get-Content -Raw -LiteralPath $file.FullName
        foreach ($image in Get-ChildItem $assets -File | Where-Object Extension -in '.jpg','.webp','.png') {
            $body = $body.Replace($prefix+'assets/'+$image.Name,$cdn+'assets/'+$image.Name)
        }
        Set-Content -LiteralPath $file.FullName -Value $body -Encoding utf8NoBOM -NoNewline
    }
    $files += "$assets/$($file.Name)"
}
tar -a -cf KayVogue-Storefront.zip @files
if ($LASTEXITCODE) {throw 'Could not create plugin ZIP.'}
if (Test-Path "$dir/access.php") {
    tar -a -cf kayvogue-sync.zip @files "$dir/access.php"
    if ($LASTEXITCODE) {throw 'Could not create private update.'}
}
