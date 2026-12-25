# Painel de TV · Grupo Global Care

Tela de TV corporativa na **vertical** (1080×1920) que o marketing controla por um painel na internet.

A TV mostra, o tempo todo, relógio, clima, cotação do dólar e do euro e notícias. No centro fica a área de
destaque, onde passam em sequência os vídeos e as fotos da semana, a agenda cultural, os aniversariantes e as
contagens regressivas.

| Endereço | Quem usa | Para quê |
| --- | --- | --- |
| `/tv` | A TV | Tela que fica aberta em tela cheia. Não pede senha |
| `/admin` | O marketing | Painel com senha para enviar e organizar o conteúdo |

## Como funciona

1. O marketing entra no `/admin` e envia um vídeo ou uma foto, com data de início e fim.
2. O servidor converte o arquivo para um formato leve e guarda o original.
3. A TV consulta o servidor a cada 15 segundos e coloca o conteúdo novo no ar sozinha.
4. Quando a data acaba, o conteúdo sai do ar. Depois de 30 dias, é apagado para liberar espaço.

Clima, cotações e notícias são buscados pelo servidor em serviços gratuitos, sem chave de acesso.
Se um deles falhar, a tela mantém o último valor recebido.

**Sem internet:** a TV guarda no próprio aparelho a tela, os vídeos e as fotos da programação e os que começam nos
próximos 3 dias. Se a conexão cair, ela continua passando tudo, com dias e horários certos, mesmo se for reiniciada.
Precisa de HTTPS e de um navegador atualizado, com espaço para os arquivos.

## O que dá para fazer no painel

- **Vídeos e fotos:** enviar (um ou vários de uma vez, até 30), ordenar, pausar, excluir e usar "Passar agora". Uma campanha **permanente** passa
  todo dia, sem olhar as datas. Uma linha no topo conta o que sai e o que entra nos **próximos 7 dias**, e avisa se algum dia ficar sem nada. Dá para limitar a certos **dias da semana e horários** (opcional): sem isso, passa sempre.
- **Agenda cultural:** enviar uma planilha CSV com os eventos. O modelo é baixado no próprio painel, e cada
  evento sai do ar depois da data final.
- **Aniversários:** planilha CSV com nome, dia e setor. A TV dá os parabéns no dia e mostra todos do mês.
  Na segunda, lembra também quem fez aniversário no sábado e no domingo.
- **Boas-vindas:** recebe quem acabou de entrar, nos primeiros dias. As pessoas entram uma a uma pelo painel ou por
  planilha CSV com nome, data de entrada e setor. A foto é opcional: o rosto é enquadrado no próprio painel. Ela é
  apagada com a pessoa ou algum tempo depois das boas-vindas (o mesmo prazo da limpeza automática).
- **Contagem regressiva:** "Faltam 5 dias para…", com a data que você escolher e o número ou o nome do evento em destaque.
  O fundo pode ser o vermelho da marca ou uma arte enviada ali mesmo, com os lugares da contagem e do QR code.
- **QR code:** vídeos, fotos, comunicados, eventos e contagens aceitam um link, que vira QR code na tela. Em vídeos e
  fotos são 9 lugares para escolher; em comunicados e contagens, embaixo ou de um dos lados.
- **Contagem em cima da arte:** qualquer foto ou vídeo pode mostrar "Faltam 12 dias", em 3 formatos, 3 cores e no lugar
  escolhido. Depois do dia do evento, a arte sai do ar sozinha.
- **Modelo para a arte:** uma imagem de 1080×1350 para baixar, com o espaço do QR code e da contagem em branco. Quem cria
  a arte já sabe onde não pôr nada importante.
- **Comunicados:** título e texto no modelo do boletim da empresa. Passam na mesma sequência dos vídeos e das fotos, com
  datas, dias e horários, tempo na tela, opção permanente e QR code. Texto longo
  passa em mais de uma página.
- **Certificados:** autorizações, licenças e outros documentos, em PDF, JPG ou PNG. Passam no meio dos vídeos, e o vencido
  sai da TV sozinho. A partir de 14 dias antes de vencer, o painel mostra uma faixa fixa e uma janela que volta a cada
  10 minutos, até o documento ser renovado ou excluído. O aviso aparece só no painel, nunca na TV.
- **Dicas conforme o clima:** tempestade, chuva, ar seco, calor, sol forte e frio. Entram sozinhas quando o tempo pede, e os
  textos podem ser trocados. Sem medição recente, não aparecem.
- **Rodapé:** recados curtos que correm junto com as notícias, com datas opcionais, e a velocidade da faixa.
- **Fitas:** uma fita pequena com o nome da campanha ("Dezembro Vermelho", por exemplo), ao lado do logo. São 9 modelos
  de cor livre, ou um ícone próprio (PNG, SVG, WebP ou JPG), com título e data para entrar e sair. Cabem duas por vez.
  O modelo **Natal** traz junto uma neve leve no topo da TV.
- **O que é de hoje primeiro:** o aniversariante do dia, a contagem que chegou e quem entrou hoje aparecem mais que as outras páginas.
- **Fixar na TV:** deixa uma coisa só no destaque entre duas datas (vídeo, foto, comunicado, contagem, agenda
  ou a lista de aniversariantes, para a festa do mês) e depois volta ao normal.
- **Configurações:** local do clima (bairro, CEP ou cidade), fontes de notícias (várias ao mesmo tempo), cotações, tempo de cada página
  e limpeza automática.
- **Prévia:** mostra a tela da TV ao vivo. Rodapé, Fitas e Fixar têm uma prévia própria, antes de salvar.

### Formatos aceitos

| Tipo | Formato | Tamanho máximo | O que o servidor faz |
| --- | --- | --- | --- |
| Vídeo | MP4 ou MOV | 2,5 GB | Converte para MP4 (H.264) de até 1080×1350 |
| Foto | JPG, PNG ou WebP | 50 MB | Converte para JPG de até 1080×1350 |

O formato ideal é o vertical **4:5 (1080×1350)**, o mesmo do feed do Instagram. Outros passam com bordas, e nada é esticado.

## O que precisa para rodar

**Servidor**
- Linux com Docker e Docker Compose (Ubuntu 24.04, por exemplo)
- Sugestão: 2 processadores, 4 GB de memória e 100 GB de disco
- Um endereço (domínio ou subdomínio) e um proxy com HTTPS, como Caddy ou nginx
- Saída para a internet, para buscar clima, cotações e notícias

**TV**
- Navegador atualizado (o da própria TV ou de um aparelho ligado nela), com a tela na vertical
- Internet

O Docker já traz o Node.js 20 e o conversor de vídeo (ffmpeg). Não há banco de dados para instalar.

## Instalar

```bash
apt update && apt install -y git docker.io docker-compose-v2 caddy
git clone https://github.com/geffinh0/site-global.git /opt/painel-tv
cd /opt/painel-tv
echo "ADMIN_PASSWORD=$(openssl rand -hex 12)" > .env
mkdir -p data && chown 1000:1000 data
docker compose up -d --build
cat .env   # mostra a senha do painel
```

O painel responde só dentro do servidor, em `127.0.0.1:3100`. Quem publica na internet, com HTTPS, é o proxy.

**Com Caddy**, em `/etc/caddy/Caddyfile` (depois, `systemctl reload caddy`):

```
tv.seudominio.com.br {
  reverse_proxy 127.0.0.1:3100
}
```

**Com nginx**, dentro do `location` do site, para aceitar vídeos grandes:

```nginx
proxy_pass http://127.0.0.1:3100;
client_max_body_size 2600m;
proxy_request_buffering off;
proxy_read_timeout 3h;
proxy_send_timeout 3h;
proxy_set_header Host $host;
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $scheme;
```

Na TV, abra `https://SEU-ENDERECO/tv` em tela cheia e aperte OK uma vez para liberar o som.

## Atualizar

```bash
cd /opt/painel-tv && git pull && docker compose up -d --build
```

## Configuração

| Variável | Para quê | Padrão |
| --- | --- | --- |
| `ADMIN_PASSWORD` | Senha do painel (obrigatória). Fica no arquivo `.env`, que não vai para o Git | |
| `PORT` | Porta do servidor | `3000` |
| `DATA_DIR` | Pasta dos dados | `./data` |
| `MAX_UPLOAD_MB` | Tamanho máximo do vídeo, em MB | `2560` |
| `CONVERT_STUCK_MIN` | Minutos sem resposta para desistir de uma conversão travada | `10` |
| `TRUST_PROXY` | Quantos proxies ficam na frente do painel | |

O `docker-compose.yml` já define o que o Docker precisa, menos a senha.

## Dados e backup

Tudo fica na pasta `data`. Inclua essa pasta no backup do servidor.

| Caminho | O que guarda |
| --- | --- |
| `data/db.json` | Configurações, lista de vídeos, fotos e comunicados, planilhas |
| `data/uploads/` | Vídeos e fotos prontos para a TV |
| `data/originais/` | Arquivos como foram enviados |
| `data/incoming/` | Envios esperando conversão |
| `data/backups/` | Cópia diária do `db.json`, dos últimos 30 dias |

## Segurança

- O painel usa uma senha única. Depois de 5 erros, bloqueia novas tentativas daquele endereço por 5 minutos.
- A tela `/tv` é aberta para quem tiver o link. Pense nisso antes de publicar nomes de aniversariantes.

## Estrutura do código

| Arquivo | O que é |
| --- | --- |
| `server.js` | Servidor: API, envio, conversão e dados externos (Node.js e Express) |
| `public/tv.html` | Tela da TV |
| `public/admin.html` | Painel do marketing |
| `public/sw.js` | Faz a TV funcionar sem internet |
| `public/assets/pdf/` | [PDF.js](https://mozilla.github.io/pdf.js/) 4.10.38, da Mozilla (licença Apache 2.0): abre o PDF dos certificados no painel |
| `public/assets/fitas.js` | Fitas: os modelos da galeria |
| `public/assets/arte.js`, `arte.css` | QR code e contagem em cima da arte, e o modelo para baixar |
| `public/assets/comunicado.js`, `comunicado.css` | Comunicados: o modelo da empresa, usado na TV e no painel |
| `public/assets/dicas.js` | Dicas do clima: quando aparecem e o texto padrão |
| `public/assets/` | Logos, fontes, regras de horário e gerador de QR code |
| `Dockerfile`, `docker-compose.yml` | Como o projeto roda no servidor |

Fontes de dados: Open-Meteo (clima), AwesomeAPI e Frankfurter (cotações) e o RSS dos sites de notícias.
