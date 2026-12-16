# Uso:  notificar.ps1 "Titulo" "Texto" [-Ms 5000] [-Icono "✅"]
#   -Ms 0      el aviso se queda hasta que hagas clic en la isla
#   sin -Ms    usa la duración elegida en el menú de la bandeja
param([string]$Titulo = 'Aviso', [string]$Texto = '', [int]$Ms = -1, [string]$Icono = '')
$obj = @{ title = $Titulo; text = $Texto }
if ($Ms -ge 0) { $obj.ms = $Ms }
if ($Icono) { $obj.icon = $Icono }
$bytes = [System.Text.Encoding]::UTF8.GetBytes(($obj | ConvertTo-Json -Compress))
try {
  Invoke-RestMethod -Uri 'http://127.0.0.1:47821/notify' -Method Post -Headers @{ 'X-Boya' = '1' } `
    -ContentType 'application/json; charset=utf-8' -Body $bytes | Out-Null
} catch { Write-Host 'No se pudo enviar el aviso. ¿Está Boya abierta?' }
