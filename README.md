# Painel de TV · Grupo Global Care

Tela para TV na **vertical** (1080×1920), com relógio, clima, previsão, cotações,
notícias e uma **área de destaque** onde os vídeos da semana passam em sequência.
O marketing controla tudo por um painel com senha.

| Endereço | Para quê |
|---|---|
| `/tv` | Abrir no navegador da TV, em tela cheia |
| `/admin` | Painel do marketing (pede senha) |

## Instalar no servidor Windows (recomendado)

O painel roda como um **serviço do Windows** ("Painel da TV - Global Care", em `services.msc`):
liga sozinho com o servidor (sem ninguém logado), volta sozinho se cair e grava logs.

1. Instale o **Node.js LTS** no servidor (https://nodejs.org), versão 20 ou mais nova.
2. Descompacte esta pasta num lugar fixo, por exemplo `C:\PainelTV`.
3. Abra o `configuracao.txt` e **troque a senha**. O instalador não continua com a senha padrão.
   Para o link ficar sem o `:3000`, troque `PORT=3000` por `PORT=80`
   (só se nada mais no servidor usar a porta 80, como o IIS).
4. Dê dois cliques em `instalar-servico.bat` e aceite a permissão de administrador.
   Ele instala as dependências (precisa de internet), baixa o WinSW (programa que transforma
   o painel em serviço, conferido pela assinatura), cria o serviço, libera a porta no
   firewall para a rede interna e mostra os links.

Para aplicar uma mudança no `configuracao.txt` ou atualizar o painel para uma versão nova:
substitua os arquivos (sem apagar a pasta `data`) e rode o `instalar-servico.bat` de novo.

Para remover: `desinstalar-servico.bat`. Os vídeos e configurações ficam na pasta `data`.

Logs: pasta `logs` (arquivos `PainelTV-GlobalCare.out.log` e `.err.log`, com data e hora).

### Link com o domínio da empresa

O TI pode criar no DNS interno um subdomínio (ex.: `tv.suaempresa.com.br`) apontando para
o IP do servidor. Aí os links ficam `http://tv.suaempresa.com.br/tv` e `.../admin`.
Para usar HTTPS nesse endereço, é preciso um certificado; veja com o TI quando for validar.

## Rodar sem instalar (teste rápido)

1. Instale o **Node.js LTS** em https://nodejs.org (é só avançar no instalador).
2. Descompacte esta pasta num lugar fixo, por exemplo `C:\PainelTV`.
3. Abra o `configuracao.txt` e **troque a senha**.
4. Dê dois cliques em `iniciar-windows.bat`. Na primeira vez ele instala o que falta.
   Se o Windows perguntar sobre o firewall, clique em **Permitir** (rede privada).
5. A janela mostra o endereço, algo como `http://192.168.0.15:3000/tv`.
   Abra esse endereço no navegador da TV.

Esse modo depende da janela ficar aberta: serve para testar. Para deixar rodando de vez,
use o `instalar-servico.bat`. Não rode os dois ao mesmo tempo (usam a mesma porta).

Cuidados:
- O computador precisa ficar ligado e **sem entrar em suspensão** (Configurações → Energia).
- Peça ao TI um **IP fixo** para esse computador, senão o endereço da TV pode mudar.
- A TV e quem usa o painel precisam estar na **mesma rede** da empresa.
- Faça backup da pasta `data` de vez em quando: é onde ficam os vídeos.

## Rodar em Linux ou Mac

```bash
npm install --omit=dev
npm start
```

A senha e a porta vêm do `configuracao.txt` ou das variáveis de ambiente
`ADMIN_PASSWORD`, `PORT`, `DATA_DIR` (pasta dos vídeos, padrão `./data`) e
`MAX_UPLOAD_MB` (padrão `2560`).

## Ambiente de teste numa VPS com Docker

Para testar e validar com um link público (por exemplo `tv.seunome.duckdns.org`).

```bash
git clone https://github.com/geffinh0/site-global.git /opt/painel-tv
cd /opt/painel-tv
echo "ADMIN_PASSWORD=$(openssl rand -base64 18)" > .env   # anote a senha: cat .env
mkdir -p data && chown 1000:1000 data
docker compose up -d --build
curl -s localhost:3100/api/state | head -c 80                # deve responder JSON
```

O container escuta só em `127.0.0.1:3100`. O acesso público passa pelo nginx (ou outro proxy) da VPS,
com HTTPS. No nginx, o bloco do site precisa permitir envios grandes e não segurar o upload na memória:

```nginx
client_max_body_size 2600m;
proxy_request_buffering off;
proxy_read_timeout 3h;
proxy_send_timeout 3h;
proxy_set_header Host $host;
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $scheme;
```

Para atualizar depois de mudanças no GitHub: `cd /opt/painel-tv && git pull && docker compose up -d --build`.
Os vídeos e as configurações ficam em `/opt/painel-tv/data` e não se perdem ao atualizar.

## O que o painel faz

- **Vídeos:** enviar (arrastando), definir data de início e fim, reordenar, pausar,
  excluir e "Passar agora" (a TV troca em até 15 s). Vídeo vencido sai do ar sozinho.
- **Avisos e dicas:** cartões de texto que aparecem no destaque quando não há vídeo no ar.
- **Configurações:** cidade do clima (busca por nome), fonte de notícias (RSS), cotações.
- **Prévia:** mostra a tela da TV ao vivo.

## Vídeos: envio e conversão

- Aceita vídeos de até **2,5 GB** (MP4 ou MOV), em qualquer qualidade.
- O servidor **converte sozinho** cada vídeo para um MP4 leve que qualquer TV roda
  (Full HD: cabe em 1080×1350, H.264, até 30 quadros/s). Vídeo menor que isso **não é
  esticado**, fica no tamanho original. O painel mostra "Convertendo X%" e,
  quando termina, o vídeo entra no ar. Um vídeo de alguns minutos em 4K pode levar
  alguns minutos para converter, dependendo do servidor.
- Formato ideal: vertical **4:5 (1080×1350)**, o mesmo do feed do Instagram.
  Outros formatos passam com bordas.
- O conversor (ffmpeg) é baixado automaticamente na instalação (`npm install`), então o
  servidor precisa de internet na hora de instalar.

### Fotos

Fotos (JPG, PNG ou WebP, até 50 MB) entram na mesma sequência dos vídeos, com início, fim, ordem e "Passar agora".
Cada uma tem o seu tempo na tela, de 3 a 120 segundos (padrão 10). O servidor gera um JPG que cabe em 1080×1350,
sem aumentar foto menor, respeita a rotação do celular e guarda o original. Fundo transparente vira branco.
Foto HEIC (iPhone) precisa ser salva como JPG antes.

### Campanha permanente

Vídeo ou foto marcado como **Permanente** passa todo dia, sem olhar as datas, e não é apagado pela limpeza automática.

### Agenda cultural

Na aba **Agenda cultural**, a equipe baixa o modelo, preenche uma linha por evento, salva como CSV e envia.
A TV mostra páginas com 3 eventos no meio da sequência, e cada evento sai sozinho depois da data final.

| Coluna | O que colocar |
| --- | --- |
| `titulo` | Nome do evento (obrigatório) |
| `categoria` | Música, Teatro, Exposição… |
| `local` | Unidade ou endereço |
| `inicio` | Dia em que começa. Em branco, vale desde já |
| `fim` | Último dia. Em branco, é igual ao início |
| `horario` | Texto livre: "Sábado, 17h" |
| `preco` | Texto livre: "Grátis", "R$ 20 a R$ 60" |
| `classificacao` | "Livre", "14 anos"… |
| `descricao` | Uma frase curta (cabem duas linhas na TV) |
| `link` | Opcional: vira um QR code no cartão (no lugar da descrição) |

É preciso preencher `inicio` ou `fim`. Linhas com problema ficam de fora, e o painel diz qual linha e o motivo.

### Aniversários

Planilha com `nome`, `dia` (26/12) e `setor`. A TV mostra quem faz aniversário hoje e nos próximos 7 dias. O ano, se vier, é descartado.
Quem abre o endereço da TV vê esses nomes: em servidor aberto na internet, use só com pessoas que concordaram.

### Contagem regressiva

"Faltam 5 dias para…". Escolha a data e quantos dias antes começa a aparecer. Some sozinha depois do dia.

### QR code

Vídeo, foto, evento da agenda e contagem aceitam um link, que aparece na TV como QR code.

Agenda, aniversários e contagem se revezam: entra uma página a cada X vídeos ou fotos (em Configurações).

### Notícias

Em Configurações dá para marcar várias fontes, e a faixa do rodapé alterna uma notícia de cada, com o nome da fonte na frente.
Outros sites entram pelo link RSS, conferido na hora. Notícia com mais de 30 dias não aparece.
A Secretaria da Saúde de SP não tem um RSS conhecido: as notícias vêm da Agência SP, do Governo do Estado (assunto "saúde").

## Banco de dados, backup e limpeza

Não há banco separado: tudo fica na pasta `data`.

- `data/db.json`: vídeos, avisos e configurações.
- `data/uploads/`: vídeos prontos (já convertidos).
- `data/incoming/`: envios esperando conversão.
- `data/originais/`: o arquivo original de cada vídeo, do jeito que foi enviado. Fica guardado
  até o vídeo ser excluído ou apagado pela limpeza automática, e pode ser baixado pelo painel.
- `data/backups/`: **cópia diária** do `db.json`, guardando os últimos 30 dias.

Todo dia o servidor também apaga os vídeos vencidos há mais de 30 dias (dá para mudar
em Configurações → Limpeza automática; 0 = nunca apaga) e arquivos que sobraram de envios
interrompidos. O painel mostra quanto espaço os vídeos ocupam e avisa quando o disco
está com menos de 5 GB livres.

Inclua a pasta `data` no backup do servidor.

## Acesso de fora da empresa (opcional)

Recomendado: **Tailscale** (gratuito, sem domínio e sem abrir porta no roteador).
Instale o Tailscale no servidor e no computador ou celular de quem vai usar o painel
de fora, entrando com a mesma conta. Aí o painel abre de qualquer lugar pelo endereço
do servidor no Tailscale, como se a pessoa estivesse na empresa, e envia vídeos grandes
sem limite. A TV continua usando a rede interna.

## Na TV

1. Abra `https://SEU-ENDERECO/tv` no navegador da TV ou do aparelho ligado nela.
2. Deixe em tela cheia e aperte OK no controle uma vez para liberar o som dos vídeos.
3. A TV gira a tela sozinha se a imagem estiver de lado: configure a orientação
   como retrato no aparelho (ou no sistema do mini PC).

A página se recarrega todo dia às 04:00 e, se a internet cair, continua mostrando os
últimos dados que recebeu.

## Fontes de dados (gratuitas, sem chave)

- Clima: Open-Meteo
- Cotações: AwesomeAPI
- Notícias: RSS (g1 por padrão)
