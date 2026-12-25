# HUB Digital Cambuí — auditoria e relatório por fase

Base de revisão em 25/12/2026. Alterações destinadas à branch de homologação. A inspeção cobre rotas de autorização empresarial, reservas, comunicação, integrações, testes, configuração e dependências. A revisão estática e a homologação sintética não comprovam toda a operação publicada.

## Fase 1 — Identidade e isolamento

Corrigido o acesso empresarial de contas verificadas cujo perfil ainda estava pendente. As rotas empresariais exigem aprovação global e as operações transacionais revalidam o perfil junto aos vínculos. Convites verificam também o perfil do destinatário. Teste com um proprietário já vinculado e perfil pendente confirmou a recusa de acesso à agenda, atividades, mensagens, conexões, auditoria, inscrições e vídeo.

## Fase 2 — Proteção de entradas

Leituras de corpo das rotas empresariais revisadas passaram a limitar bytes durante o recebimento, inclusive sem Content-Length confiável. O limite é aplicado antes da montagem do corpo. Os testes de limites e os testes adversariais locais fazem parte da validação.

## Fase 3 — Dependências e compilação

TypeScript e build de homologação concluídos. A consulta ao registro npm não indicou vulnerabilidades nas dependências de produção. A árvore de desenvolvimento apresentou sete entradas moderadas, transitivas do Firebase CLI, envolvendo glob e minimatch. A correção automática sugeriu uma mudança principal para uma versão antiga do CLI. A alteração foi evitada por risco de incompatibilidade com os emuladores. Acompanhar a atualização upstream e repetir npm audit após a troca.

## Fase 4 — Operação e integrações

O endpoint de encerramento possui credencial na prévia e cursor de retomada. A proteção Vercel impediu a chamada direta da máquina com HTTP 302 e o trabalhador Docker permanece desligado. Não foram alteradas as proteções. O envio de e-mail, o bucket privado e backups reais continuam sem comprovação. Os testes de contrato de e-mail e restauração sintética não equivalem a entrega ou restauração de produção.

## Fase 5 — Qualidade e acessibilidade

O teste de navegação com acessibilidade passou a respeitar a opção explícita HUB_QA_UI. A execução sem navegador anterior falhou por ausência do Chromium do Playwright. A validação completa de mídia e recuperação no navegador continua pendente de uma execução concluída com navegador disponível. A revisão manual de teclado, leitor de tela e dispositivos móveis permanece necessária.

A suíte local com Auth e Firestore emulados concluiu com 22 testes aprovados e 5 ignorados, incluindo os testes de navegador e transporte de vídeo desabilitados nessa execução. A compilação de homologação também concluiu. Em execução separada com Chrome, a navegação autenticada e a análise automatizada WCAG passaram nas páginas de agenda empresarial e convites.

Os 86 testes unitários passaram. O adaptador de testes sintéticos foi atualizado para representar corpos HTTP em fluxo e a aprovação do perfil.

O Chrome recuperou uma cópia local sintética e confirmou que a cópia de outra conta não aparece. Na captura com LiveKit local houve uma execução que conectou, iniciou e salvou a gravação. As tentativas completas de captura e download na mesma execução ainda falharam por tempo de espera. O teste foi ajustado para usar a mesma aba e acionamento por teclado.

## Etapas restantes

1. P0 — Validar autorização e regras efetivamente implantadas, revogação, MFA administrativo e isolamento com contas de homologação. Revisar permissões IAM e registros de auditoria.
2. P0 — Definir mecanismo autorizado de agendamento compatível com o plano existente. Validar encerramento no provedor e repetição após falha. A prévia protegida não aceita a chamada direta atual.
3. P0 — Confirmar bucket privado existente, permissões mínimas, CORS, retenção e política de acesso. Validar gravação, recuperação e publicação restrita com dados sintéticos.
4. P0 — Confirmar provedor de e-mail e domínio autorizado, testar entrega controlada e idempotência. Configurar somente se já houver credenciais e capacidade autorizadas.
5. P0 — Confirmar política de backup existente, executar restauração isolada e medir RPO/RTO. Não ativar recursos cobrados sem autorização.
6. P1 — Testar mídia, áudio, tela e reconexão nas quatro salas simultâneas. Validar acessibilidade manual e desempenho com usuários representativos.
7. P1 — Formalizar responsáveis, retenção e direitos dos titulares com a área de privacidade. Rever contratos e fornecedores.
8. P2 — Revisar avisos transitivos do CLI, executar CI e homologação, preparar reversão e promover por etapas após os critérios P0. A produção permanece sem promoção nesta fase.
