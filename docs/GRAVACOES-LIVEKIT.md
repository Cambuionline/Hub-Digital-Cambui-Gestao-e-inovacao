# Salas e gravações do HUB

## Uso

1. No Painel Gestor, abra Salas virtuais e agende a atividade. O botão **Copiar link da sala** copia o endereço interno do estúdio.
2. O participante confirma a inscrição e abre o estúdio pela agenda ou pelo link. O acesso à transmissão respeita a janela de 15 minutos antes do início até o término.
3. O gestor entra no vídeo nativo, ativa câmera, microfone ou compartilhamento conforme necessário e confirma o aviso aos participantes antes de iniciar a gravação.
4. Ao encerrar, abra **Gerenciar gravações** na atividade. A cópia local pode ser baixada ou enviada ao armazenamento privado. Revise o vídeo e selecione o público antes de publicar.
5. Os participantes encontram vídeos autorizados em **Gravações**. A publicação pode ser retirada pelo gestor.

## Condições de operação

- A gravação no navegador usa as faixas recebidas ou publicadas pelo apresentador. Mantenha a aba aberta. Suspensão, queda da conexão e limites do navegador podem interromper ou degradar a gravação. Os segmentos são gravados no IndexedDB local. Faça uma cópia em dispositivo confiável e exclua a cópia local após confirmar a publicação.
- O limite por arquivo é 1 GB. Formatos aceitos são WebM e MP4. A compatibilidade do player depende do codec utilizado.
- O envio e a reprodução compartilhada exigem um bucket privado existente configurado em `HUB_RECORDINGS_BUCKET`. A conta de serviço deve poder criar e ler objetos e assinar URLs. Configure CORS apenas para as origens HTTPS autorizadas do HUB. A política assinada restringe tamanho e tipo. A reprodução usa URL assinada temporária vinculada à geração do objeto.
- Não torne o bucket público. Verifique IAM, CORS, custos de armazenamento e tráfego e política de retenção antes de habilitar o uso real. Nenhum bucket ou serviço foi criado automaticamente.
- A captura depende do navegador do apresentador. Gravação independente de navegador requer LiveKit Egress e armazenamento configurados separadamente.
- O link externo continua opcional. A sala nativa usa `LIVEKIT_URL`, `LIVEKIT_API_KEY` e `LIVEKIT_API_SECRET`. Configure os segredos no servidor e mantenha o URL em WSS válido.

## Verificação e privacidade

O Painel Gestor oferece **Testar API LiveKit** para consultar a API autenticada sem criar salas. Esse teste não comprova transporte WebRTC. Verifique mídia entre dois dispositivos em redes reais, inclusive sob NAT e redes corporativas.

Antes de gravar, informe finalidade, público, retenção e canal de contato. Revise o conteúdo e as autorizações antes de publicar. A política jurídica e o prazo de retenção exigem validação do responsável pela privacidade. A retirada da publicação bloqueia novas URLs pelo HUB. URLs já emitidas podem permanecer válidas por até uma hora.

O botão **Consultar e-mail e backups** realiza consultas de leitura. Um domínio verificado não comprova entrega de mensagens. A existência de backups não comprova restauração. Faça uma restauração isolada com autorização e verifique a entrega por meio do fluxo de mensagens existente.
