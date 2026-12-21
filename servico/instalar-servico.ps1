# Instala o Painel da TV como serviço do Windows (usando o WinSW).
# Rode pelo arquivo instalar-servico.bat, na pasta principal.

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$pasta      = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$servicoDir = Join-Path $pasta 'servico'
$id         = 'PainelTV-GlobalCare'
$exe        = Join-Path $servicoDir "$id.exe"
$xml        = Join-Path $servicoDir "$id.xml"
$winswUrl   = 'https://github.com/winsw/winsw/releases/download/v2.12.0/WinSW-x64.exe'
$winswSha   = '05B82D46AD331CC16BDC00DE5C6332C1EF818DF8CEEFCD49C726553209B3A0DA'

function Passo($t) { Write-Host ''; Write-Host "== $t" -ForegroundColor Cyan }
function Falha($t) { Write-Host ''; Write-Host $t -ForegroundColor Red; exit 1 }
function X($s) { [System.Security.SecurityElement]::Escape([string]$s) }

# 1. Conferências
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) { Falha 'Execute como administrador (botão direito > Executar como administrador).' }

$node = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $node) { Falha 'O Node.js não está instalado. Instale a versão LTS de https://nodejs.org e rode de novo.' }
$nodePath = $node.Source
$nodeVer = (& $nodePath -p 'process.versions.node').Trim()
if ([int]($nodeVer.Split('.')[0]) -lt 20) { Falha "O Node.js $nodeVer é antigo. Instale a versão LTS de https://nodejs.org e rode de novo." }

$cfg = Join-Path $pasta 'configuracao.txt'
if (-not (Test-Path $cfg)) { Falha 'Não encontrei o configuracao.txt na pasta do painel.' }
if (Select-String -Path $cfg -Pattern '^\s*ADMIN_PASSWORD\s*=\s*(troque-esta-senha)?\s*$' -Quiet) {
  Falha 'Antes de instalar, abra o configuracao.txt e troque a senha (ADMIN_PASSWORD).'
}
$porta = 3000
$m = Select-String -Path $cfg -Pattern '^\s*PORT\s*=\s*(\d+)'
if ($m) { $porta = [int]$m.Matches[0].Groups[1].Value }

# 2. Para a versão antiga (tarefa agendada ou serviço), se existir
$tarefa = Get-ScheduledTask -TaskName $id -ErrorAction SilentlyContinue
if ($tarefa) {
  Passo 'Removendo a versão antiga (tarefa agendada)'
  Stop-ScheduledTask -TaskName $id -ErrorAction SilentlyContinue
  Unregister-ScheduledTask -TaskName $id -Confirm:$false
  Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like "*$pasta*server.js*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}
$svc = Get-Service -Name $id -ErrorAction SilentlyContinue
if ($svc) {
  Passo 'Parando o serviço atual'
  if ($svc.Status -ne 'Stopped') { Stop-Service -Name $id -Force; (Get-Service $id).WaitForStatus('Stopped', '00:00:30') }
  if (Test-Path $exe) { & $exe uninstall | Out-Null } else { sc.exe delete $id | Out-Null }
  for ($i = 0; $i -lt 20 -and (Get-Service -Name $id -ErrorAction SilentlyContinue); $i++) { Start-Sleep -Milliseconds 500 }
}

# 3. Dependências (inclui o conversor de vídeo)
Passo 'Instalando dependências (precisa de internet)'
Push-Location $pasta
& npm.cmd install --omit=dev --no-audit --no-fund
$npmOk = ($LASTEXITCODE -eq 0)
Pop-Location
if (-not $npmOk) { Falha 'A instalação das dependências falhou. Confira a internet do servidor e rode de novo.' }

# 4. WinSW (programa que roda o painel como serviço), conferido pela assinatura
if (-not (Test-Path $exe) -or (Get-FileHash $exe -Algorithm SHA256).Hash -ne $winswSha) {
  Passo 'Baixando o WinSW'
  Invoke-WebRequest -Uri $winswUrl -OutFile $exe -UseBasicParsing
  if ((Get-FileHash $exe -Algorithm SHA256).Hash -ne $winswSha) {
    Remove-Item $exe -Force
    Falha 'O arquivo do WinSW baixado não confere com o esperado. Nada foi instalado.'
  }
}

# 5. Configuração do serviço
$logs = Join-Path $pasta 'logs'
New-Item -ItemType Directory -Force -Path $logs | Out-Null
$conteudo = @"
<service>
  <id>$id</id>
  <name>Painel da TV - Global Care</name>
  <description>Tela da TV e painel do marketing do Grupo Global Care.</description>
  <executable>$(X $nodePath)</executable>
  <arguments>"$(X (Join-Path $pasta 'server.js'))"</arguments>
  <workingdirectory>$(X $pasta)</workingdirectory>
  <startmode>Automatic</startmode>
  <delayedAutoStart>true</delayedAutoStart>
  <onfailure action="restart" delay="10 sec"/>
  <onfailure action="restart" delay="30 sec"/>
  <onfailure action="restart" delay="60 sec"/>
  <resetfailure>1 hour</resetfailure>
  <stoptimeout>15 sec</stoptimeout>
  <logpath>$(X $logs)</logpath>
  <log mode="roll-by-size">
    <sizeThreshold>10240</sizeThreshold>
    <keepFiles>5</keepFiles>
  </log>
</service>
"@
[IO.File]::WriteAllText($xml, $conteudo, (New-Object Text.UTF8Encoding $false))

Passo 'Instalando e ligando o serviço'
& $exe install
if ($LASTEXITCODE -ne 0) { Falha 'Não foi possível instalar o serviço.' }
& $exe start
if ($LASTEXITCODE -ne 0) { Falha "O serviço não ligou. Veja os arquivos na pasta $logs." }

# 6. Firewall: libera a porta só para a rede da empresa (domínio e privada)
Get-NetFirewallRule -DisplayName 'Painel TV Global Care' -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName 'Painel TV Global Care' -Direction Inbound -Protocol TCP -LocalPort $porta -Action Allow -Profile Domain,Private | Out-Null

# 7. Confere se está respondendo
$ok = $false
for ($i = 0; $i -lt 30 -and -not $ok; $i++) {
  Start-Sleep -Seconds 1
  try { Invoke-WebRequest -Uri "http://localhost:$porta/api/state" -UseBasicParsing -TimeoutSec 3 | Out-Null; $ok = $true } catch {}
}
if (-not $ok) { Falha "O serviço foi instalado, mas o painel não respondeu. Veja os arquivos na pasta $logs." }

$sufixo = if ($porta -eq 80) { '' } else { ":$porta" }
$ips = Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } | Select-Object -ExpandProperty IPAddress
Write-Host ''
Write-Host 'Pronto! O Painel da TV está instalado como serviço do Windows.' -ForegroundColor Green
Write-Host 'Ele liga sozinho com o servidor e volta sozinho se cair.'
Write-Host ''
foreach ($ip in $ips) {
  Write-Host "  TV:        http://$ip$sufixo/tv"
  Write-Host "  Marketing: http://$ip$sufixo/admin"
}
Write-Host "  (pelo nome do servidor: http://$($env:COMPUTERNAME.ToLower())$sufixo/tv)"
Write-Host ''
Write-Host "Logs: $logs"
