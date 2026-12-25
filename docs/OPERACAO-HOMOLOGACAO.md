# Operação e homologação

## Verificação local

1. Instale as dependências pelo lockfile e disponibilize Node 22 ou superior, Java e o navegador indicado pelo Playwright ou por `HUB_QA_BROWSER`.
2. Execute `npm test` e `npm run typecheck`.
3. Execute `node scripts/run-qa-production.mjs` para compilar e testar com o projeto fictício.
4. Para incluir a navegação adicional, defina `HUB_QA_UI=true`. Para vídeo, inicie o LiveKit local conforme `docs/QA-HOMOLOGACAO.md` e defina `HUB_QA_LIVEKIT=true`.

O teste utiliza apenas dados sintéticos e portas locais. O script de build usa `.next-qa` e não deve ser utilizado em produção. O verificador `node scripts/check-local-readiness.mjs` aceita somente endereços de loopback.

## Incidentes

1. Registrar horário, versão, sintomas e identificadores técnicos, evitando dados pessoais e segredos.
2. Conferir a saúde e o registro de auditoria com acesso restrito.
3. Se necessário, suspender o módulo afetado pelo painel e considerar o prazo de até dez segundos do cache.
4. Reverter para uma versão previamente validada pelo procedimento da plataforma de hospedagem, com aprovação do responsável pela operação.
5. Validar autenticação, isolamento, funções críticas e registrar o resultado.

## Backup e privacidade

O teste sintético não cobre a exportação gerenciada. Antes de ativá-la, verificar custos, permissões mínimas, localização, retenção e destino autorizado. Ensaiar a restauração em ambiente separado, com dados sintéticos sempre que possível. Nunca restaurar sobre a base ativa sem plano aprovado.

O responsável pela privacidade deve definir finalidade, base legal, prazos, canal de solicitações e procedimentos de exclusão e exportação. Registrar a decisão e revisar o aviso público antes da liberação.

## Liberação

Confirmar regras e IAM implantados, homologação autenticada, restauração, monitoramento, acessibilidade manual e integrações. Registrar a versão aprovada e o plano de retorno. Não ativar recursos tarifados sem autorização específica.
