# Auditoria crítica do HUB Digital Cambuí

## Escopo

Revisão do código da branch de homologação, rotas de API, controles de acesso, regras Firestore, configuração visual, fluxos de membros e organizações, integrações e testes disponíveis. A inspeção do repositório não comprova quais regras e credenciais estão ativas em produção.

## Correções

| Prioridade | Problema | Correção |
| --- | --- | --- |
| Alta | Token antigo podia conservar o privilégio administrativo após a remoção da reivindicação no Auth | Exigir reivindicação no token e no cadastro atual do Firebase Auth, além dos controles existentes |
| Alta | Uploads e alguns corpos podiam ser integralmente carregados antes de validar o tamanho | Limitar a leitura em fluxo nas configurações, imagens do site, logomarca, rede de membros e webhook LiveKit |
| Alta | Configuração de módulos podia permanecer antiga sob tráfego contínuo | Corrigir a expiração do cache do proxy e ampliar a cobertura das rotas |
| Média | Mensagens entre membros contornavam a desativação global | Verificar a configuração na leitura e no envio |
| Média | Solicitações e mensagens de membros não tinham limitação transacional | Limitar solicitações a 20 por hora e mensagens a 30 por minuto por usuário, com atualização atômica |
| Média | Mudança de situação do remetente podia ocorrer entre autorização e escrita | Revalidar o perfil no início da transação |

O cache do proxy pode levar até aproximadamente 10 segundos para refletir uma alteração. O servidor verifica diretamente a configuração no fluxo de mensagens da rede.

## Evidências e limites

- As regras versionadas do Firestore negam acesso direto de clientes. Os dados passam pelas APIs com Admin SDK, que precisam validar cada operação.
- Testes unitários cobrem reivindicações administrativas e limites de leitura. Os testes de homologação usam Auth e Firestore emulados com dados sintéticos.
- A validação sintética cobre permissões, consentimento e comunicação entre membros, diretório empresarial, configurações e upload. Não comprova funcionamento de provedores reais.
- Não foram alterados dados reais, regras implantadas, credenciais ou pagamentos nesta auditoria.
- A revisão não substitui teste de intrusão independente, validação autenticada no ambiente publicado ou análise jurídica.

## Resultado da execução

- TypeScript e 76 testes unitários passaram no ambiente local.
- Homologação sintética ampliada registrou 9 testes aprovados, 1 falha de navegador por ausência do Chromium e 2 testes ignorados. A revogação de privilégios foi validada separadamente com Auth emulado.
- A repetição com Chrome instalado avançou até a agenda e sua análise automatizada, mas a navegação seguinte excedeu o tempo de espera. A última tentativa excedeu o tempo de login com o servidor de desenvolvimento sob carga. A verificação completa de interface permanece pendente.
- Transporte real de vídeo e entrega real de e-mail permanecem sem validação nesta execução.

## Etapas restantes

### P0 — Antes de liberar produção

1. Confirmar em ambiente isolado as regras efetivamente implantadas, as permissões IAM e a retirada de privilégios com token previamente emitido.
2. Executar testes concorrentes de isolamento, criação de conexões, inscrições e reservas entre organizações, incluindo usuários bloqueados e tentativas simultâneas.
3. Validar autenticação, acesso do superadministrador e papéis de membros em navegador real, incluindo teclado, foco, leitores de tela e telas móveis.
4. Validar LiveKit e e-mail com ambientes de teste autorizados, webhooks assinados, falhas, repetição e entrega. Conferir custos e contratos antes de testes externos.
5. Testar restauração de backup em ambiente isolado e documentar rollback, responsáveis e critérios de liberação.

### P1 — Operação e privacidade

1. Definir retenção, exclusão, exportação, responsáveis e canal de atendimento LGPD com revisão jurídica.
2. Configurar alertas de erros, indisponibilidade, fila de e-mail, custos e eventos de segurança, com acesso restrito aos registros.
3. Aplicar limites de tamanho e frequência às demais rotas de escrita e avaliar proteção na borda, especialmente uploads e autenticação.
4. Revisar acessibilidade e desempenho com dados representativos, incluindo paginação, leituras Firestore e limites de recursos.

### P2 — Entrega controlada

1. Revisar a alteração em pull request, executar CI e homologação autenticada e registrar evidências.
2. Aprovar a publicação por etapas com monitoramento, plano de reversão e teste de fumaça após cada implantação.
3. Acompanhar indicadores e ajustar capacidade com base em uso observado.
