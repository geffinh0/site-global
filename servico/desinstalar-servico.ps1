# Remove o serviço do Painel da TV. Os vídeos e configurações (pasta data) ficam guardados.
$ErrorActionPreference = 'Stop'
$pasta = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$id    = 'PainelTV-GlobalCare'
$exe   = Join-Path $pasta "servico\$id.exe"

$svc = Get-Service -Name $id -ErrorAction SilentlyContinue
if ($svc) {
  if ($svc.Status -ne 'Stopped') { Stop-Service -Name $id -Force; (Get-Service $id).WaitForStatus('Stopped', '00:00:30') }
  if (Test-Path $exe) { & $exe uninstall | Out-Null } else { sc.exe delete $id | Out-Null }
  Write-Host 'Serviço removido.' -ForegroundColor Green
} else {
  Write-Host 'O serviço não estava instalado.'
}
Get-NetFirewallRule -DisplayName 'Painel TV Global Care' -ErrorAction SilentlyContinue | Remove-NetFirewallRule
Write-Host 'Os vídeos e configurações continuam na pasta data.'
