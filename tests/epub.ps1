Set-Location -LiteralPath $PSScriptRoot/..
Add-Type -AssemblyName System.IO.Compression.FileSystem
$dir='build/epub'
New-Item -ItemType Directory -Force -Path "$dir/META-INF","$dir/OEBPS" | Out-Null
'<container><rootfiles><rootfile full-path="OEBPS/book.opf" /></rootfiles></container>' | Set-Content -Encoding utf8 "$dir/META-INF/container.xml"
'<package xmlns="http://www.idpf.org/2007/opf"><manifest><item id="one" href="first.xhtml"/><item id="two" href="second.xhtml"/></manifest><spine><itemref idref="one"/><itemref idref="two"/></spine></package>' | Set-Content -Encoding utf8 "$dir/OEBPS/book.opf"
@'
<!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml"><body><h1>The invitation</h1><script>window.testLeak=true</script><p>Elin was the only one who still wrote to the old gardener.</p><p>On Monday, a letter addressed to Elin arrived with two keys &amp; a pressed violet.</p></body></html>
'@ | Set-Content -Encoding utf8 "$dir/OEBPS/first.xhtml"
@'
<html xmlns="http://www.w3.org/1999/xhtml"><body>
<h1>Two keys</h1>
<p>In the half-light of a December afternoon, Elin stood on the step of the glasshouse with a key in either hand.</p>
<p>One was made of brass and had left a small, green crescent on her palm. The other was carved from a single piece of wood.</p>
<p>She had tried the brass key first. It was the sensible choice, and her aunt had always said that winter was no time for extravagance.</p>
<p>Beyond the glass, a light went on. For an instant the plants cast long, sharp shadows on the snow. Then a second light appeared, nearer the door.</p>
<p>Someone was expecting Elin.</p>
<p>She slipped the wooden key into the lock. The door swung open, and a slow breath of warm air lifted a strand of hair from her forehead.</p>
<p>From deep within the house came a sound like rain.</p>
</body></html>
'@ | Set-Content -Encoding utf8 "$dir/OEBPS/second.xhtml"
$path="$PWD/build/fixtures/read.epub"
if(Test-Path -LiteralPath $path){[IO.File]::Delete($path)}
[IO.Compression.ZipFile]::CreateFromDirectory("$PWD/$dir",$path)
