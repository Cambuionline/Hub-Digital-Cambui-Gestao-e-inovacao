# Homologação isolada

O comando `npm run test:qa` inicia Auth e Firestore Emulator no projeto fictício
`demo-hub-cambui`. Requer Node 22, Java 25 e Chromium do Playwright
(`npx playwright install chromium`). Também pode ser usado um navegador local
compatível por meio de `HUB_QA_BROWSER`.

O script cria contas e documentos sintéticos nos emuladores, inicia o Next.js
em loopback e encerra os processos ao finalizar. O projeto e os endereços
dos emuladores são validados antes da criação dos dados. A chave de assinatura
do Firebase Admin é gerada em memória para cada execução.

A suíte verifica concorrência de inscrições, isolamento entre organizações,
regras de acesso direto, bloqueio de perfil, revisão empresarial, assinatura
de tokens LiveKit, contrato HTTP do Resend e navegação autenticada com axe-core.
O teste Resend usa transporte simulado. A verificação padrão do LiveKit confere
a assinatura localmente. Para testar também a assinatura de vídeo entre dois
participantes no servidor LiveKit local, habilite `HUB_QA_LIVEKIT=true` após
iniciar o contêiner isolado com a configuração `tests/qa/livekit.local.yaml`.
O servidor deve estar disponível apenas em `127.0.0.1:17880`, com TCP 17881
e UDP 17882. Use a imagem
`livekit/livekit-server@sha256:d5156d09b1053fd51a11d4cb568031185813044ea6a93a19363705fa270b1b3c`.
O teste transmite um vídeo sintético e aguarda a assinatura da faixa pelo
participante autorizado. O teste padrão ignora esta etapa opcional.
Nenhum teste envia e-mails ou acessa serviços de produção.

O workflow manual **Homologação Firebase isolada** executa a mesma suíte sem
segredos de produção. Os emuladores não substituem a validação de índices,
latência e limites do Firestore gerenciado. A avaliação automática de acessibilidade
deve ser complementada por navegação manual com teclado e leitor de tela.
