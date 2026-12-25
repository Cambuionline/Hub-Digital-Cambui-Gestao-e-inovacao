# HUB Digital Cambuí — Relatório de fases

## Fase 1 — Segurança e correções

Configurações inválidas passam a bloquear módulos. O superadministrador pode recuperar a configuração com todos os módulos inicialmente desativados. A API de mensagens legadas limita envios por usuário em transação e limita a leitura dos corpos. Mantida a validação das reivindicações administrativas atuais.

O cache de funcionalidades pode levar até dez segundos para refletir uma alteração em uma instância. As regras versionadas negam acesso direto ao Firestore. As APIs usam Admin SDK e devem manter seus controles próprios.

## Fase 2 — Isolamento e concorrência

Homologação com Firebase Auth e Firestore emulados e contas sintéticas. Foram verificados bloqueio de perfil, negação entre organizações, concorrência de inscrições, solicitações duplicadas e limite de mensagens. O teste de quatro solicitações simultâneas criou uma única conexão.

## Fase 3 — Recuperação

O teste restaurou documentos sintéticos e uma subcoleção em emulador, preservando o timestamp. A recuperação de configuração inválida também foi exercitada. Isso não valida um backup gerenciado completo, suas permissões ou uma restauração de produção.

## Fase 4 — Interface e acessibilidade

O aplicativo compilado foi executado localmente com Chrome. Passaram navegação autenticada, fluxo de membros e diretório, e verificações automatizadas axe-core nas páginas de agenda e convites. Ainda são necessários testes manuais com teclado, leitor de tela e dispositivos reais.

## Fase 5 — Integrações

O LiveKit local transmitiu uma faixa de vídeo sintético entre participantes autorizados. A imagem já existente foi executada em contêiner temporário com portas em loopback. O contrato Resend foi testado com transporte simulado e chave de idempotência. Nenhum e-mail real foi enviado.

## Fase 6 — Operação e entrega

O build de homologação usa diretório separado e projeto Firebase fictício. O verificador local confere saúde, configurações públicas, negação administrativa e cabeçalhos. A suíte local compilada passou com 17 testes, sem testes ignorados. Na revalidação dos arquivos preparados para publicação, 16 testes passaram e o teste de vídeo excedeu o prazo. Após ajustar o encerramento do navegador e a geração de quadros, o vídeo passou em execução separada. O comando de build e homologação também foi validado. A publicação desta fase é destinada à branch de homologação.

## Pendências de liberação

- Conferir regras e IAM efetivamente implantados e executar testes autorizados em ambiente gerenciado isolado.
- Validar entrega real de e-mail e configuração real de vídeo apenas em infraestrutura existente com custo previamente verificado.
- Testar backup e restauração gerenciados, documentando responsáveis, retenção, RPO e RTO.
- Revisar o aviso de privacidade, canal de atendimento, retenção e descarte com o responsável jurídico e de proteção de dados.
- Configurar alertas e monitoramento contínuo dentro dos limites gratuitos confirmados.
- Concluir testes manuais de acessibilidade e aprovar a liberação com plano de reversão.

Nenhum serviço pago foi contratado e nenhum dado de produção foi alterado nesta fase.
